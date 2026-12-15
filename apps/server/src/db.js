import { DatabaseSync } from "node:sqlite";
import { config, ensureRuntimeDirs } from "./config.js";
import { migrateChapterImages } from "./chapter-images.js";
import { migrateCourses } from "./courses.js";

ensureRuntimeDirs();

export const db = new DatabaseSync(config.dbPath);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS chapters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  chapter_no TEXT,
  section_no TEXT,
  notion_page_id TEXT UNIQUE,
  notion_url TEXT,
  status TEXT DEFAULT '待生成',
  student_visible INTEGER NOT NULL DEFAULT 0 CHECK(student_visible IN (0, 1)),
  notion_archived INTEGER NOT NULL DEFAULT 0 CHECK(notion_archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS raw_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  markdown TEXT NOT NULL,
  source_name TEXT,
  source_type TEXT,
  notion_page_id TEXT,
  notion_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS outline_analyses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  new_outline_points TEXT,
  old_outline_points TEXT,
  change_type TEXT,
  change_description TEXT,
  key_points TEXT,
  hard_points TEXT,
  warnings_json TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  stem TEXT NOT NULL,
  type TEXT NOT NULL,
  options TEXT,
  answer TEXT,
  analysis TEXT,
  difficulty TEXT,
  source TEXT,
  year TEXT,
  knowledge_tags_json TEXT DEFAULT '[]',
  notion_page_id TEXT,
  notion_url TEXT,
  question_source_kind TEXT NOT NULL DEFAULT 'real_exam' CHECK(question_source_kind IN ('real_exam', 'mock_exam', 'manual')),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_id, stem, source)
);

CREATE TABLE IF NOT EXISTS teaching_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  markdown TEXT NOT NULL,
  source_sections_json TEXT DEFAULT '[]',
  added_sections_json TEXT DEFAULT '[]',
  warnings_json TEXT DEFAULT '[]',
  summary TEXT,
  notion_page_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS generation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER REFERENCES chapters(id) ON DELETE SET NULL,
  step TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT,
  payload_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS question_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES exam_questions(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('practice', 'mock')),
  selected_answer TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK(is_correct IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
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

CREATE TABLE IF NOT EXISTS student_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  class_note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending', 'approved', 'rejected')),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chapter_student_access (
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chapter_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_chapter_student_access_student
  ON chapter_student_access(student_id);
`);

migrateExamQuestionUniqueConstraint();
migrateChapterStudentVisible();
migrateChapterNotionArchived();
migrateExamQuestionArchived();
migrateExamQuestionSourceKind();
migrateChapterImages(db);
migrateCourses(db, { notionDefaults: config.notion });

function migrateChapterStudentVisible() {
  const columns = db.prepare(`PRAGMA table_info(chapters)`).all();
  if (columns.some((column) => column.name === "student_visible")) return;
  db.exec(`ALTER TABLE chapters ADD COLUMN student_visible INTEGER NOT NULL DEFAULT 0`);
}

function migrateChapterNotionArchived() {
  const columns = db.prepare(`PRAGMA table_info(chapters)`).all();
  if (columns.some((column) => column.name === "notion_archived")) return;
  db.exec(
    `ALTER TABLE chapters ADD COLUMN notion_archived INTEGER NOT NULL DEFAULT 0`,
  );
}

function migrateExamQuestionUniqueConstraint() {
  const table = db.prepare(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'exam_questions'`,
  ).get();
  if (!table?.sql?.includes("UNIQUE(chapter_id, source)")) return;
  db.exec(`
    PRAGMA foreign_keys = OFF;
    CREATE TABLE IF NOT EXISTS exam_questions_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      stem TEXT NOT NULL,
      type TEXT NOT NULL,
      options TEXT,
      answer TEXT,
      analysis TEXT,
      difficulty TEXT,
      source TEXT,
      year TEXT,
      knowledge_tags_json TEXT DEFAULT '[]',
      notion_page_id TEXT,
      notion_url TEXT,
      question_source_kind TEXT NOT NULL DEFAULT 'real_exam' CHECK(question_source_kind IN ('real_exam', 'mock_exam', 'manual')),
      is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(chapter_id, stem, source)
    );
    INSERT OR IGNORE INTO exam_questions_new
      (id, chapter_id, stem, type, options, answer, analysis, difficulty, source, year, knowledge_tags_json, notion_page_id, notion_url, question_source_kind, created_at)
    SELECT id, chapter_id, stem, type, options, answer, analysis, difficulty, source, year, knowledge_tags_json, notion_page_id, notion_url,
      CASE
        WHEN source LIKE '%模拟题%' OR year = '模拟' THEN 'mock_exam'
        WHEN source LIKE '%手动题%' OR source LIKE '%自编题%' OR year = '自编' THEN 'manual'
        ELSE 'real_exam'
      END,
      created_at
    FROM exam_questions;
    DROP TABLE exam_questions;
    ALTER TABLE exam_questions_new RENAME TO exam_questions;
    PRAGMA foreign_keys = ON;
  `);
}

function migrateExamQuestionArchived() {
  const columns = db.prepare(`PRAGMA table_info(exam_questions)`).all();
  if (columns.some((column) => column.name === "is_archived")) return;
  db.exec(`ALTER TABLE exam_questions ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0`);
}

function migrateExamQuestionSourceKind() {
  const columns = db.prepare(`PRAGMA table_info(exam_questions)`).all();
  if (!columns.some((column) => column.name === "question_source_kind")) {
    db.exec(`ALTER TABLE exam_questions ADD COLUMN question_source_kind TEXT NOT NULL DEFAULT 'real_exam' CHECK(question_source_kind IN ('real_exam', 'mock_exam', 'manual'))`);
  }
  db.exec(`
    UPDATE exam_questions
    SET question_source_kind = CASE
      WHEN source LIKE '%模拟题%' OR year = '模拟' THEN 'mock_exam'
      WHEN source LIKE '%手动题%' OR source LIKE '%自编题%' OR year = '自编' THEN 'manual'
      ELSE 'real_exam'
    END
    WHERE question_source_kind IS NULL
       OR question_source_kind = ''
       OR (
         question_source_kind = 'real_exam'
         AND (source LIKE '%模拟题%' OR year = '模拟')
       )
       OR (
         question_source_kind = 'real_exam'
         AND (source LIKE '%手动题%' OR source LIKE '%自编题%' OR year = '自编')
       )
  `);
}

export function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

export function get(sql, params = []) {
  return db.prepare(sql).get(...params);
}

export function run(sql, params = []) {
  return db.prepare(sql).run(...params);
}

export function logStep(chapterId, step, status, message, payload = null) {
  run(
    `INSERT INTO generation_logs (chapter_id, step, status, message, payload_json)
     VALUES (?, ?, ?, ?, ?)`,
    [
      chapterId || null,
      step,
      status,
      message || "",
      payload ? JSON.stringify(payload) : null,
    ],
  );
}
