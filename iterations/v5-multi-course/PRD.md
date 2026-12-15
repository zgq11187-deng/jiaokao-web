# v5 · 多课程底座与《C#程序设计》课程改造 PRD

## 1. 背景与目标

教考智联工作台原有实现为单课程模型，课程名称、Notion 五库 ID、AI 提示词、题型枚举和页面文案均写死为《计算机应用基础》。为支持新增《C#程序设计》课程并具备长期扩展更多计算机核心课程的能力，本迭代将平台升级为**单系统、多课程可配置**架构，复用现有服务器、域名、账号体系与工作台布局，同时补齐编程类课程所需的语法高亮、题型与 AI 提示词能力。

## 2. 分阶段范围

### Phase 1：多课程数据库底座迁移（当前阶段）

- 新增独立模块 `apps/server/src/courses.js`，管理课程 schema 迁移、默认课程配置（《计算机应用基础》）与《C#程序设计》学科配置预设。
- SQLite 新增三张表：
  - `courses`：课程基本信息、每门课独立的 Notion 5 库 ID、`prompt_profile_json` 学科配置。
  - `course_student_access`：课程级学生授权映射（`PRIMARY KEY (course_id, student_id)`）。
  - `schema_migrations`：一次性回填标记，确保 PM2 重启与重复迁移严格幂等，不会覆写老师后续撤销的选课权限。
- 为 `chapters` 表无损增加 `course_id INTEGER NOT NULL DEFAULT 1 REFERENCES courses(id)` 及索引 `idx_chapters_course_id`。下级业务表继续通过 `chapter_id` 归属课程，不冗余增加 `course_id`。
- 首次迁移时自动确保 `id = 1, slug = 'cs-basics'` 默认课程存在，并将存量 `approved` 学生自动回填至课程 1；不自动创建空章节的《C#程序设计》记录，避免线上老库升级时对学生暴露空课程。
- 使用线上生产库备份副本（`~/backups/jiaokao-prod/app-backup.db` 拷贝至临时目录，绝不修改原文件）执行端到端无损迁移验证。

### Phase 2：后端多课程 API 与去硬编码（后续）

- 课程 CRUD 与选课授权 API；按 `courseId` 隔离章节查询、Notion 同步、题库与模考。
- Notion 5 库 ID 改为按当前课程读取，`.env` 仅作课程 1 初始化默认值。
- `prompts.js`、`qwen.js`、`mock-analysis.js`、`exports.js`、`markdown.js` 解除硬编码，改读 `course.name` 与 `prompt_profile_json`。

### Phase 3：前端多课程体验（后续）

- 侧边栏课程切换器、教师端课程管理面板、公开主页多课程展示。

### Phase 4：《C#程序设计》学科专项适配（后续）

- 前端按需接入 `highlight.js`（`csharp` 语法高亮）。
- 前后端扩展 `程序阅读题`、`程序填空题`、`编程题` 题型（含导入解析、白名单、排序、等宽代码输入，不复用吞答案的 `操作题` 规则）。
- 启用 C# 专属 `prompt_profile_json` 及 AI 代码题批改能力。

## 3. Phase 1 验收标准

1. 新建空库与老库升级均可通过 `migrateCourses(db)` 完成迁移，重复执行严格幂等。
2. 撤销学生课程 1 权限后再次运行 `migrateCourses(db)`，权限不会被重新插回。
3. 在线上备份库副本上运行验证脚本：
   - 原有 12 张业务表行数零变化；
   - 全部 83 条 `chapters` 归属 `course_id = 1`，`(student_visible, notion_archived)` 分布保持不变；
   - `course_student_access` 精确回填 22 条（全部存量 `approved` 学生，不含老师和 `pending` 学生）；
   - `PRAGMA integrity_check` 为 `ok`，`PRAGMA foreign_key_check` 为 0 行；
   - 原备份文件未被修改。
4. `npm run check` 与 `node --test apps/server/test/*.test.js` 全量通过。
