import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  COURSES_STUDENT_BACKFILL_MIGRATION_KEY,
  DEFAULT_COURSE_ID,
  DEFAULT_COURSE_SLUG,
  ensurePresetCsharpCourse,
  getCourseById,
  getCourseNotionConfig,
  hasCourseAccess,
  listCourses,
  migrateCourses,
  parseCourseProfile,
} from "../src/courses.js";

function createLegacyDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      chapter_no TEXT,
      section_no TEXT,
      notion_page_id TEXT UNIQUE,
      notion_url TEXT,
      status TEXT DEFAULT '待生成',
      student_visible INTEGER NOT NULL DEFAULT 0,
      notion_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('teacher', 'student')),
      authorization_status TEXT NOT NULL DEFAULT 'approved'
        CHECK(authorization_status IN ('pending', 'approved', 'rejected')),
      class_note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE chapter_student_access (
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (chapter_id, student_id)
    );
  `);
  return db;
}

test("旧库无损迁移：chapters 自动归属课程 1，仅回填 approved 学生，且多次运行严格幂等", (t) => {
  const db = createLegacyDb();
  t.after(() => db.close());

  db.exec(`
    INSERT INTO chapters (title, student_visible, notion_archived) VALUES
      ('第1章 计算机概述', 1, 0),
      ('第2章 操作系统', 0, 0),
      ('已归档旧章', 0, 1);
    INSERT INTO users (name, phone, password_hash, role, authorization_status) VALUES
      ('王老师', '13800000001', 'hash', 'teacher', 'approved'),
      ('张三', '13800000002', 'hash', 'student', 'approved'),
      ('李四', '13800000003', 'hash', 'student', 'approved'),
      ('王五', '13800000004', 'hash', 'student', 'pending'),
      ('赵六', '13800000005', 'hash', 'student', 'rejected');
    INSERT INTO chapter_student_access (chapter_id, student_id, granted_by) VALUES (2, 2, 1);
  `);

  migrateCourses(db, {
    notionDefaults: {
      chapterDbId: "db-chap-1",
      originalPageDbId: "db-orig-1",
      rawMaterialsDbId: "db-raw-1",
      examQuestionsDbId: "db-exam-1",
      outlineDbId: "db-out-1",
    },
  });
  // 二次调用验证幂等性，且传入空 defaults 不会清空已写入的 Notion DB ID
  migrateCourses(db, { notionDefaults: {} });

  const courses = listCourses(db, { includeInactive: true });
  assert.equal(courses.length, 1);
  assert.equal(courses[0].id, DEFAULT_COURSE_ID);
  assert.equal(courses[0].slug, DEFAULT_COURSE_SLUG);
  assert.equal(courses[0].notion_chapter_db_id, "db-chap-1");
  assert.equal(courses[0].notion_outline_db_id, "db-out-1");

  const profile = parseCourseProfile(courses[0]);
  assert.equal(profile.subject, "计算机应用基础");
  assert.ok(profile.questionTypes.includes("操作题"));

  const chapters = db.prepare(`SELECT id, course_id FROM chapters ORDER BY id`).all();
  assert.deepEqual(
    chapters.map((row) => row.course_id),
    [1, 1, 1],
  );

  const enrolled = db
    .prepare(
      `SELECT course_id, student_id FROM course_student_access ORDER BY student_id`,
    )
    .all();
  assert.deepEqual(
    enrolled.map((row) => ({ course_id: row.course_id, student_id: row.student_id })),
    [
      { course_id: 1, student_id: 2 },
      { course_id: 1, student_id: 3 },
    ],
  );

  const marker = db
    .prepare(`SELECT key FROM schema_migrations WHERE key = ?`)
    .get(COURSES_STUDENT_BACKFILL_MIGRATION_KEY);
  assert.equal(marker?.key, COURSES_STUDENT_BACKFILL_MIGRATION_KEY);

  const indexes = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`)
    .all()
    .map((row) => row.name);
  assert.ok(indexes.includes("idx_chapters_course_id"));
  assert.ok(indexes.includes("idx_course_student_access_student"));

  assert.deepEqual(db.prepare(`PRAGMA foreign_key_check`).all(), []);

  // 引用完整性触发器校验：禁止插入不存在的 course_id，禁止删除仍有章节的课程
  assert.throws(() => {
    db.prepare(`INSERT INTO chapters (title, course_id) VALUES (?, ?)`).run(
      "非法课程章节",
      999,
    );
  }, /FOREIGN KEY constraint failed/);

  assert.throws(() => {
    db.prepare(`DELETE FROM courses WHERE id = ?`).run(DEFAULT_COURSE_ID);
  }, /FOREIGN KEY constraint failed/);
});

test("重启防覆写：老师撤销学生课程 1 权限后再次运行 migrateCourses 不会重新插回", (t) => {
  const db = createLegacyDb();
  t.after(() => db.close());

  db.exec(`
    INSERT INTO users (name, phone, password_hash, role, authorization_status) VALUES
      ('张三', '13900000001', 'hash', 'student', 'approved'),
      ('李四', '13900000002', 'hash', 'student', 'approved');
  `);

  migrateCourses(db);
  assert.equal(
    db.prepare(`SELECT COUNT(*) AS n FROM course_student_access`).get().n,
    2,
  );

  // 老师撤销学生 1 的课程 1 权限（例如该学生只上 C# 课）
  db.prepare(
    `DELETE FROM course_student_access WHERE course_id = 1 AND student_id = 1`,
  ).run();

  // 模拟 PM2 重启再次执行迁移
  migrateCourses(db);

  const remaining = db
    .prepare(`SELECT student_id FROM course_student_access ORDER BY student_id`)
    .all()
    .map((row) => row.student_id);
  assert.deepEqual(remaining, [2]);
});

test("C# 预设课程不自动创建，显式创建后具备独立题型与 Notion 隔离边界", (t) => {
  const db = createLegacyDb();
  t.after(() => db.close());

  db.exec(`
    INSERT INTO users (name, phone, password_hash, role, authorization_status) VALUES
      ('王老师', '13700000001', 'hash', 'teacher', 'approved'),
      ('张三', '13700000002', 'hash', 'student', 'approved'),
      ('未审批学生', '13700000003', 'hash', 'student', 'pending');
  `);

  migrateCourses(db, {
    notionDefaults: { chapterDbId: "cs-basics-chapter-db" },
  });
  assert.equal(listCourses(db, { includeInactive: true }).length, 1);

  const csharp = ensurePresetCsharpCourse(db, {
    notionDefaults: { chapterDbId: "csharp-chapter-db" },
  });
  // 二次调用幂等返回同一条记录
  const csharpAgain = ensurePresetCsharpCourse(db);
  assert.equal(csharpAgain.id, csharp.id);
  assert.equal(csharp.slug, "csharp");

  const csharpProfile = parseCourseProfile(csharp);
  assert.equal(csharpProfile.codeHighlightLanguage, "csharp");
  assert.ok(csharpProfile.questionTypes.includes("程序阅读题"));
  assert.ok(csharpProfile.questionTypes.includes("程序填空题"));
  assert.ok(csharpProfile.questionTypes.includes("编程题"));

  // 非默认课程未配置的 Notion DB ID 不应串读默认课程的 fallback
  const csharpNotion = getCourseNotionConfig(csharp, {
    chapterDbId: "cs-basics-chapter-db",
    outlineDbId: "cs-basics-outline-db",
  });
  assert.equal(csharpNotion.chapterDbId, "csharp-chapter-db");
  assert.equal(csharpNotion.outlineDbId, "");

  // 默认课程空字段允许读取 fallback
  const csBasics = getCourseById(db, DEFAULT_COURSE_ID);
  const csNotion = getCourseNotionConfig(csBasics, {
    chapterDbId: "fallback-chap",
    outlineDbId: "fallback-outline",
  });
  assert.equal(csNotion.chapterDbId, "cs-basics-chapter-db");
  assert.equal(csNotion.outlineDbId, "fallback-outline");

  // 权限隔离检查：老学生自动拥有课程 1，但不拥有 C# 课程；老师拥有全部课程
  const teacher = db.prepare(`SELECT * FROM users WHERE id = 1`).get();
  const student = db.prepare(`SELECT * FROM users WHERE id = 2`).get();
  const pending = db.prepare(`SELECT * FROM users WHERE id = 3`).get();

  assert.equal(hasCourseAccess(db, DEFAULT_COURSE_ID, teacher), true);
  assert.equal(hasCourseAccess(db, csharp.id, teacher), true);
  assert.equal(hasCourseAccess(db, DEFAULT_COURSE_ID, student), true);
  assert.equal(hasCourseAccess(db, csharp.id, student), false);
  assert.equal(hasCourseAccess(db, DEFAULT_COURSE_ID, pending), false);

  assert.deepEqual(db.prepare(`PRAGMA foreign_key_check`).all(), []);
});
