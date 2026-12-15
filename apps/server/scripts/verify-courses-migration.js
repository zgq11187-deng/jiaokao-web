import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  COURSES_STUDENT_BACKFILL_MIGRATION_KEY,
  DEFAULT_COURSE_ID,
  DEFAULT_COURSE_SLUG,
  migrateCourses,
  parseCourseProfile,
} from "../src/courses.js";

function parseArgs(argv) {
  const args = {
    source: path.join(os.homedir(), "backups/jiaokao-prod/app-backup.db"),
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--source" && argv[i + 1]) {
      args.source = argv[i + 1];
      i += 1;
    }
  }
  if (args.source.startsWith("~/")) {
    args.source = path.join(os.homedir(), args.source.slice(2));
  }
  return args;
}

function sha256File(filePath) {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function snapshotDatabase(db) {
  const tables = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name`,
    )
    .all()
    .map((row) => row.name);

  const counts = {};
  for (const name of tables) {
    counts[name] = db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get().n;
  }

  const chaptersBreakdown = db
    .prepare(
      `SELECT student_visible, notion_archived, COUNT(*) AS n
       FROM chapters
       GROUP BY student_visible, notion_archived
       ORDER BY student_visible, notion_archived`,
    )
    .all();

  const usersBreakdown = db
    .prepare(
      `SELECT role, authorization_status, COUNT(*) AS n
       FROM users
       GROUP BY role, authorization_status
       ORDER BY role, authorization_status`,
    )
    .all();

  return { tables, counts, chaptersBreakdown, usersBreakdown };
}

function main() {
  const { source } = parseArgs(process.argv.slice(2));
  const resolvedSource = path.resolve(source);

  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`备份数据库文件不存在：${resolvedSource}`);
  }

  const sourceHashBefore = sha256File(resolvedSource);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "jiaokao-courses-verify-"));
  const copyPath = path.join(tempDir, "app-copy.db");

  let db;
  try {
    fs.copyFileSync(resolvedSource, copyPath);
    db = new DatabaseSync(copyPath);
    db.exec("PRAGMA foreign_keys = ON");

    const before = snapshotDatabase(db);
    const approvedStudentCount = db
      .prepare(
        `SELECT COUNT(*) AS n FROM users
         WHERE role = 'student' AND authorization_status = 'approved'`,
      )
      .get().n;

    // 1. 首次迁移
    migrateCourses(db);
    // 2. 二次迁移（模拟 PM2 重启）
    migrateCourses(db);

    const after = snapshotDatabase(db);

    // 验证原有所有业务表行数零变化
    for (const tableName of before.tables) {
      assert.equal(
        after.counts[tableName],
        before.counts[tableName],
        `表 ${tableName} 迁移前后行数不一致`,
      );
    }

    // 验证 chapters 分布不变且 100% 归属 course_id = 1
    assert.deepEqual(after.chaptersBreakdown, before.chaptersBreakdown);
    const invalidCourseChapters = db
      .prepare(
        `SELECT COUNT(*) AS n FROM chapters
         WHERE course_id IS NULL OR course_id != ?`,
      )
      .get(DEFAULT_COURSE_ID).n;
    assert.equal(invalidCourseChapters, 0, "存在未归属课程 1 的章节");

    // 验证默认课程记录及 profile JSON
    const defaultCourse = db
      .prepare(`SELECT * FROM courses WHERE id = ?`)
      .get(DEFAULT_COURSE_ID);
    assert.ok(defaultCourse, "默认课程 id=1 不存在");
    assert.equal(defaultCourse.slug, DEFAULT_COURSE_SLUG);
    const parsedProfile = parseCourseProfile(defaultCourse);
    assert.equal(parsedProfile.subject, "计算机应用基础");

    // 验证 course_student_access 精确回填 approved 学生
    const enrolledTotal = after.counts.course_student_access;
    assert.equal(
      enrolledTotal,
      approvedStudentCount,
      `course_student_access 行数 (${enrolledTotal}) 不等于 approved 学生数 (${approvedStudentCount})`,
    );
    const nonApprovedEnrolled = db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM course_student_access csa
         JOIN users u ON u.id = csa.student_id
         WHERE u.role != 'student' OR u.authorization_status != 'approved'`,
      )
      .get().n;
    assert.equal(nonApprovedEnrolled, 0, "非 approved 学生被误写入 course_student_access");

    // 验证 schema_migrations 标记存在
    const migrationRow = db
      .prepare(`SELECT key FROM schema_migrations WHERE key = ?`)
      .get(COURSES_STUDENT_BACKFILL_MIGRATION_KEY);
    assert.equal(migrationRow?.key, COURSES_STUDENT_BACKFILL_MIGRATION_KEY);

    // 验证撤销 1 名学生课程 1 权限后，再次运行 migrateCourses 不会被重新插回
    const sampleStudent = db
      .prepare(
        `SELECT student_id FROM course_student_access
         WHERE course_id = ? ORDER BY student_id LIMIT 1`,
      )
      .get(DEFAULT_COURSE_ID);
    if (sampleStudent) {
      db.prepare(
        `DELETE FROM course_student_access WHERE course_id = ? AND student_id = ?`,
      ).run(DEFAULT_COURSE_ID, sampleStudent.student_id);
      migrateCourses(db);
      const countAfterRevoke = db
        .prepare(`SELECT COUNT(*) AS n FROM course_student_access`)
        .get().n;
      assert.equal(
        countAfterRevoke,
        approvedStudentCount - 1,
        "撤销课程权限后重启迁移误恢复了权限",
      );
      // 恢复该条记录后检查整体完整性
      db.prepare(
        `INSERT INTO course_student_access (course_id, student_id) VALUES (?, ?)`,
      ).run(DEFAULT_COURSE_ID, sampleStudent.student_id);
    }

    // 验证 SQLite 完整性与外键一致性
    const integrity = db.prepare(`PRAGMA integrity_check`).get();
    assert.equal(integrity.integrity_check, "ok", "PRAGMA integrity_check 失败");
    const fkViolations = db.prepare(`PRAGMA foreign_key_check`).all();
    assert.deepEqual(fkViolations, [], "PRAGMA foreign_key_check 存在外键冲突");

    db.close();
    db = null;

    // 验证原备份文件未被修改
    const sourceHashAfter = sha256File(resolvedSource);
    assert.equal(sourceHashAfter, sourceHashBefore, "原备份文件 SHA-256 发生变化");

    console.log("✅ 生产备份库副本迁移验证全部通过！");
    console.log(`源文件（只读未改动）: ${resolvedSource}`);
    console.log(`源文件 SHA-256: ${sourceHashAfter}`);
    console.log("\n原有业务表行数核对（迁移前 -> 迁移后）：");
    for (const tableName of before.tables) {
      console.log(`  - ${tableName}: ${before.counts[tableName]} -> ${after.counts[tableName]}`);
    }
    console.log("\n新增表与迁移结果：");
    console.log(`  - courses: ${after.counts.courses} 行 (id=1, slug=${defaultCourse.slug}, name=${defaultCourse.name})`);
    console.log(`  - course_student_access: ${enrolledTotal} 行 (approved 学生=${approvedStudentCount})`);
    console.log(`  - schema_migrations: ${after.counts.schema_migrations} 行 (${COURSES_STUDENT_BACKFILL_MIGRATION_KEY})`);
    console.log(`  - chapters(course_id=1): ${after.counts.chapters}/${after.counts.chapters}`);
    console.log("  - PRAGMA integrity_check: ok");
    console.log("  - PRAGMA foreign_key_check: 0 violations");
    console.log("  - 撤权防重启回填校验: PASS");
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main();
