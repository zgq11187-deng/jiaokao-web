export const DEFAULT_COURSE_ID = 1;
export const DEFAULT_COURSE_SLUG = "cs-basics";
export const COURSES_STUDENT_BACKFILL_MIGRATION_KEY = "v5_courses_student_backfill";

export const DEFAULT_CS_BASICS_PROFILE = {
  subject: "计算机应用基础",
  examTrack: "专升本",
  codeHighlightLanguage: "",
  questionTypes: ["单选题", "多选题", "判断题", "简答题", "操作题"],
  objectiveQuestionTypes: ["单选题", "多选题", "判断题"],
  tagKeywords: [
    "图片",
    "文字环绕",
    "形状",
    "艺术字",
    "文本框",
    "公式",
    "SmartArt",
    "图表",
    "对象组合",
    "叠放次序",
    "Word 2016",
  ],
  examSelectionFocus: [
    "指令与工作过程",
    "硬件",
    "存储器",
    "软件系统",
  ],
  examSelectionExclusions: [
    "计算机发展史、第一台计算机、应用领域归计算机概述",
    "进制转换、ASCII、位/字节换算归数据表示",
    "Windows、Office、网络、安全类题归对应后续章节",
  ],
  teachingRequirements: [
    "重要概念按六段式展开：定义、通俗解释/类比、原理/公式/关键数据、典型实例/参数表、常见考法、易错点/记忆口诀",
  ],
  exportBrandTitle: "教考智联 · 专升本《计算机应用基础》",
  exportFooter: "由计算机应用基础 · 教与学工作台生成",
};

export const PRESET_CSHARP_PROFILE = {
  subject: "C#程序设计",
  examTrack: "计算机核心课",
  codeHighlightLanguage: "csharp",
  questionTypes: [
    "单选题",
    "多选题",
    "判断题",
    "程序阅读题",
    "程序填空题",
    "简答题",
    "编程题",
  ],
  objectiveQuestionTypes: ["单选题", "多选题", "判断题"],
  tagKeywords: [
    "数据类型",
    "值类型",
    "引用类型",
    "数组",
    "流程控制",
    "方法",
    "类与对象",
    "封装",
    "继承",
    "多态",
    "接口",
    "委托",
    "事件",
    "泛型",
    "集合",
    "LINQ",
    "异常处理",
    "文件IO",
    "C#",
  ],
  examSelectionFocus: [
    "语法规则与类型系统",
    "程序执行追踪与输出结果",
    "面向对象封装继承多态",
    "集合泛型与异常处理实战",
  ],
  examSelectionExclusions: [
    "排除非 C#/.NET 生态的无关办公软件操作题",
    "排除与当前章节语法知识点无关的跨章综合大题",
  ],
  teachingRequirements: [
    "每个核心语法点必须附最小可运行 C# 代码示例（```csharp）及对应控制台输出",
    "标注常见编译错误与运行时异常（如 NullReferenceException、IndexOutOfRangeException）",
    "涉及对象关系或内存模型时使用 Mermaid 类图/流程图辅助呈现",
  ],
  exportBrandTitle: "教考智联 · 《C#程序设计》",
  exportFooter: "由教考智联 · 《C#程序设计》教与学工作台生成",
};

export const DEFAULT_CS_BASICS_COURSE = {
  id: DEFAULT_COURSE_ID,
  slug: DEFAULT_COURSE_SLUG,
  name: "《计算机应用基础》",
  subtitle: "专升本《计算机应用基础》AIGC工作台",
  description: "覆盖计算机基础、Windows、Office、网络与信息安全等核心章节的教与学工作台。",
  profile: DEFAULT_CS_BASICS_PROFILE,
  isActive: 1,
  sortOrder: 1,
};

export const PRESET_CSHARP_COURSE = {
  slug: "csharp",
  name: "《C#程序设计》",
  subtitle: "《C#程序设计》AIGC 教学与编程练习工作台",
  description: "覆盖 C# 语法基础、面向对象、集合与 LINQ、异常处理与编程实战。",
  profile: PRESET_CSHARP_PROFILE,
  isActive: 1,
  sortOrder: 2,
};

function normalizeId(value) {
  return String(value || "").trim();
}

function tableExists(db, tableName) {
  const row = db
    .prepare(
      `SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?`,
    )
    .get(tableName);
  return Boolean(row);
}

function hasMigration(db, key) {
  const row = db
    .prepare(`SELECT 1 AS found FROM schema_migrations WHERE key = ?`)
    .get(key);
  return Boolean(row);
}

export function migrateCourses(db, options = {}) {
  const notionDefaults = options.notionDefaults || {};
  const notion = {
    chapterDbId: normalizeId(notionDefaults.chapterDbId),
    originalPageDbId: normalizeId(notionDefaults.originalPageDbId),
    rawMaterialsDbId: normalizeId(notionDefaults.rawMaterialsDbId),
    examQuestionsDbId: normalizeId(notionDefaults.examQuestionsDbId),
    outlineDbId: normalizeId(notionDefaults.outlineDbId),
  };

  db.exec("SAVEPOINT migrate_courses");
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        key TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        notion_chapter_db_id TEXT NOT NULL DEFAULT '',
        notion_original_page_db_id TEXT NOT NULL DEFAULT '',
        notion_raw_materials_db_id TEXT NOT NULL DEFAULT '',
        notion_exam_questions_db_id TEXT NOT NULL DEFAULT '',
        notion_outline_db_id TEXT NOT NULL DEFAULT '',
        prompt_profile_json TEXT NOT NULL DEFAULT '{}',
        is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS course_student_access (
        course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (course_id, student_id)
      );

      CREATE INDEX IF NOT EXISTS idx_course_student_access_student
        ON course_student_access(student_id);
    `);

    const existingDefault = db
      .prepare(`SELECT * FROM courses WHERE id = ?`)
      .get(DEFAULT_COURSE_ID);

    if (!existingDefault) {
      db.prepare(
        `INSERT INTO courses (
          id,
          slug,
          name,
          subtitle,
          description,
          notion_chapter_db_id,
          notion_original_page_db_id,
          notion_raw_materials_db_id,
          notion_exam_questions_db_id,
          notion_outline_db_id,
          prompt_profile_json,
          is_active,
          sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        DEFAULT_CS_BASICS_COURSE.id,
        DEFAULT_CS_BASICS_COURSE.slug,
        DEFAULT_CS_BASICS_COURSE.name,
        DEFAULT_CS_BASICS_COURSE.subtitle,
        DEFAULT_CS_BASICS_COURSE.description,
        notion.chapterDbId,
        notion.originalPageDbId,
        notion.rawMaterialsDbId,
        notion.examQuestionsDbId,
        notion.outlineDbId,
        JSON.stringify(DEFAULT_CS_BASICS_COURSE.profile),
        DEFAULT_CS_BASICS_COURSE.isActive,
        DEFAULT_CS_BASICS_COURSE.sortOrder,
      );
    } else if (
      notion.chapterDbId ||
      notion.originalPageDbId ||
      notion.rawMaterialsDbId ||
      notion.examQuestionsDbId ||
      notion.outlineDbId
    ) {
      // Only fill empty Notion DB IDs on the default course; never overwrite configured values.
      db.prepare(
        `UPDATE courses
         SET notion_chapter_db_id = COALESCE(NULLIF(notion_chapter_db_id, ''), ?),
             notion_original_page_db_id = COALESCE(NULLIF(notion_original_page_db_id, ''), ?),
             notion_raw_materials_db_id = COALESCE(NULLIF(notion_raw_materials_db_id, ''), ?),
             notion_exam_questions_db_id = COALESCE(NULLIF(notion_exam_questions_db_id, ''), ?),
             notion_outline_db_id = COALESCE(NULLIF(notion_outline_db_id, ''), ?)
         WHERE id = ?`,
      ).run(
        notion.chapterDbId,
        notion.originalPageDbId,
        notion.rawMaterialsDbId,
        notion.examQuestionsDbId,
        notion.outlineDbId,
        DEFAULT_COURSE_ID,
      );
    }

    if (tableExists(db, "chapters")) {
      const chapterColumns = db.prepare(`PRAGMA table_info(chapters)`).all();
      if (!chapterColumns.some((column) => column.name === "course_id")) {
        // SQLite forbids ALTER TABLE ADD COLUMN with both REFERENCES and non-NULL DEFAULT
        // when foreign_keys=ON on non-empty tables; enforce referential integrity via triggers below.
        db.exec(
          `ALTER TABLE chapters ADD COLUMN course_id INTEGER NOT NULL DEFAULT 1`,
        );
      }
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_chapters_course_id ON chapters(course_id);

        CREATE TRIGGER IF NOT EXISTS trg_chapters_course_id_insert
        BEFORE INSERT ON chapters
        WHEN NEW.course_id IS NULL
          OR NOT EXISTS (SELECT 1 FROM courses WHERE id = NEW.course_id)
        BEGIN
          SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: chapters.course_id');
        END;

        CREATE TRIGGER IF NOT EXISTS trg_chapters_course_id_update
        BEFORE UPDATE OF course_id ON chapters
        WHEN NEW.course_id IS NULL
          OR NOT EXISTS (SELECT 1 FROM courses WHERE id = NEW.course_id)
        BEGIN
          SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: chapters.course_id');
        END;

        CREATE TRIGGER IF NOT EXISTS trg_courses_prevent_delete_with_chapters
        BEFORE DELETE ON courses
        WHEN EXISTS (SELECT 1 FROM chapters WHERE course_id = OLD.id)
        BEGIN
          SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: course still has chapters');
        END;
      `);
    }

    if (
      tableExists(db, "users") &&
      !hasMigration(db, COURSES_STUDENT_BACKFILL_MIGRATION_KEY)
    ) {
      db.prepare(
        `INSERT OR IGNORE INTO course_student_access (course_id, student_id)
         SELECT ?, id
         FROM users
         WHERE role = 'student' AND authorization_status = 'approved'`,
      ).run(DEFAULT_COURSE_ID);
      db.prepare(`INSERT INTO schema_migrations (key) VALUES (?)`).run(
        COURSES_STUDENT_BACKFILL_MIGRATION_KEY,
      );
    }

    db.exec("RELEASE SAVEPOINT migrate_courses");
  } catch (error) {
    db.exec("ROLLBACK TO SAVEPOINT migrate_courses");
    db.exec("RELEASE SAVEPOINT migrate_courses");
    throw error;
  }
}

export function ensurePresetCsharpCourse(db, options = {}) {
  const existing = getCourseBySlug(db, PRESET_CSHARP_COURSE.slug);
  if (existing) return existing;

  const notionDefaults = options.notionDefaults || {};
  const isActive =
    options.isActive === undefined
      ? PRESET_CSHARP_COURSE.isActive
      : Number(Boolean(options.isActive));

  const result = db
    .prepare(
      `INSERT INTO courses (
        slug,
        name,
        subtitle,
        description,
        notion_chapter_db_id,
        notion_original_page_db_id,
        notion_raw_materials_db_id,
        notion_exam_questions_db_id,
        notion_outline_db_id,
        prompt_profile_json,
        is_active,
        sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      PRESET_CSHARP_COURSE.slug,
      PRESET_CSHARP_COURSE.name,
      PRESET_CSHARP_COURSE.subtitle,
      PRESET_CSHARP_COURSE.description,
      normalizeId(notionDefaults.chapterDbId),
      normalizeId(notionDefaults.originalPageDbId),
      normalizeId(notionDefaults.rawMaterialsDbId),
      normalizeId(notionDefaults.examQuestionsDbId),
      normalizeId(notionDefaults.outlineDbId),
      JSON.stringify(PRESET_CSHARP_COURSE.profile),
      isActive,
      PRESET_CSHARP_COURSE.sortOrder,
    );

  return getCourseById(db, Number(result.lastInsertRowid));
}

export function listCourses(db, { includeInactive = false } = {}) {
  if (includeInactive) {
    return db
      .prepare(`SELECT * FROM courses ORDER BY sort_order ASC, id ASC`)
      .all();
  }
  return db
    .prepare(
      `SELECT * FROM courses WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`,
    )
    .all();
}

export function getCourseById(db, courseId) {
  return db.prepare(`SELECT * FROM courses WHERE id = ?`).get(Number(courseId));
}

export function getCourseBySlug(db, slug) {
  return db
    .prepare(`SELECT * FROM courses WHERE slug = ?`)
    .get(String(slug || "").trim());
}

export function parseCourseProfile(course) {
  const fallback =
    course?.slug === PRESET_CSHARP_COURSE.slug
      ? PRESET_CSHARP_PROFILE
      : DEFAULT_CS_BASICS_PROFILE;
  if (!course?.prompt_profile_json) return { ...fallback };
  try {
    const parsed = JSON.parse(course.prompt_profile_json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...fallback };
    }
    return { ...fallback, ...parsed };
  } catch {
    return { ...fallback };
  }
}

export function getCourseNotionConfig(course, fallback = {}) {
  const isDefaultCourse = Number(course?.id) === DEFAULT_COURSE_ID;
  const resolveField = (courseValue, fallbackValue) => {
    const direct = normalizeId(courseValue);
    if (direct) return direct;
    return isDefaultCourse ? normalizeId(fallbackValue) : "";
  };
  return {
    chapterDbId: resolveField(course?.notion_chapter_db_id, fallback.chapterDbId),
    originalPageDbId: resolveField(
      course?.notion_original_page_db_id,
      fallback.originalPageDbId,
    ),
    rawMaterialsDbId: resolveField(
      course?.notion_raw_materials_db_id,
      fallback.rawMaterialsDbId,
    ),
    examQuestionsDbId: resolveField(
      course?.notion_exam_questions_db_id,
      fallback.examQuestionsDbId,
    ),
    outlineDbId: resolveField(course?.notion_outline_db_id, fallback.outlineDbId),
  };
}

export function hasCourseAccess(db, courseId, user) {
  if (!user) return false;
  if (user.role === "teacher") return true;
  if (user.authorization_status !== "approved") return false;
  const row = db
    .prepare(
      `SELECT 1 AS granted
       FROM course_student_access
       WHERE course_id = ? AND student_id = ?`,
    )
    .get(Number(courseId), Number(user.id));
  return Boolean(row);
}

export function buildCoursePresentation(course = null, profileOverride = null) {
  const effectiveCourse = course || DEFAULT_CS_BASICS_COURSE;
  const profile =
    profileOverride ||
    (course ? parseCourseProfile(course) : { ...DEFAULT_CS_BASICS_PROFILE });
  const name = String(effectiveCourse.name || DEFAULT_CS_BASICS_COURSE.name).trim();
  const subject = String(
    profile.subject || name.replace(/[《》]/g, "") || DEFAULT_CS_BASICS_PROFILE.subject,
  ).trim();
  const examTrack = String(profile.examTrack || "").trim();
  const fullLabel =
    examTrack && !name.includes(examTrack) && examTrack !== "计算机核心课"
      ? `${examTrack}${name}`
      : name;
  const exportBrandTitle = String(
    profile.exportBrandTitle || `教考智联 · ${fullLabel}`,
  ).trim();
  const exportFooter = String(
    profile.exportFooter || `由${subject} · 教与学工作台生成`,
  ).trim();
  return {
    name,
    subject,
    examTrack,
    fullLabel,
    eyebrow: subject,
    exportBrandTitle,
    exportFooter,
    profile,
  };
}
