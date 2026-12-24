# v5 多课程 + 《C#程序设计》改造交接文档（HANDOFF）

> 更新日期：2026-12-24  
> 当前仓库：`/Users/apple/Projects/jiaokao-web`（独立本地目录，已脱离 iCloud）  
> 当前开发分支：`feat/multi-course`（上游 `origin/feat/multi-course`，未合并 `main`，线上生产站点不受影响）

---

## 1. 当前总体进度（Phase 1 – Phase 3 已完成）

| 阶段 | 内容 | 状态 | 说明 |
|---|---|---|---|
| **Phase 1** | 多课程数据库底座迁移 + 生产备份副本验证 | **已完成** | `courses`、`course_student_access`、`schema_migrations`、`chapters.course_id` + 引用完整性触发器；已用生产库副本实测无损迁移（12 表零变动、83/83 章节归属课程 1、22 名已审批学生精确回填） |
| **Phase 2** | 后端多课程 API + Notion 5 库按课程隔离 + 去硬编码 | **已完成** | 独立路由 `apps/server/src/routes/courses.js`；双层鉴权（课程 + 章节）；`syncChaptersFromNotion` 与本地候选题严格按 `course_id` 隔离；6 个后端文件解除单课程硬编码 |
| **Phase 3** | 前端课程切换器 + 教师课程管理面板 + 公开主页升级 | **已完成** | 拆出 `course-selection.js`、`CourseSwitcher.jsx`、`CourseManagerPanel.jsx`、`PublicCourseSection.jsx`；全链路透传 `courseId`；公开主页接入 2026 国赛二等奖 & 省赛一等奖证书双图展示 |
| **Phase 4** | 《C#程序设计》学科专项适配 | **待开始（下一步）** | 见下方第 4 节 |

---

## 2. 关键文件与验证基线

### 本次迭代核心文件
- 规格文档：`BRIEF.md`、`ARCHITECTURE.md`、`iterations/v5-multi-course/PRD.md`
- 后端数据与路由：
  - `apps/server/src/courses.js`（迁移、默认《计算机应用基础》配置、`PRESET_CSHARP_PROFILE`、`buildCoursePresentation`、`getCourseNotionConfig`、`hasCourseAccess`）
  - `apps/server/src/routes/courses.js`（`/api/public/courses`、`/api/courses`、`/api/teacher/courses*`）
  - `apps/server/src/db.js`、`notion.js`、`prompts.js`、`qwen.js`、`mock-analysis.js`、`markdown.js`、`exports.js`、`index.js`
- 前端组件与联动：
  - `apps/web/src/course-selection.js`
  - `apps/web/src/components/CourseSwitcher.jsx`
  - `apps/web/src/components/CourseManagerPanel.jsx`
  - `apps/web/src/components/PublicCourseSection.jsx`
  - `apps/web/src/main.jsx`、`apps/web/src/styles.css`
  - `apps/web/src/assets/awards/national-second-prize-2026.jpg`、`provincial-first-prize-2026.jpg`
- 验证与演练脚本：
  - `apps/server/test/courses-migration.test.js`
  - `apps/server/test/courses-api.test.js`
  - `apps/server/test/course-selection.test.js`
  - `apps/server/scripts/verify-courses-migration.js`

### 自动化验证基线（全部已通过）
```bash
# 全量单元测试与真实 HTTP 集成测试（21 / 21 PASS）
node --test apps/server/test/*.test.js

# 前端生产构建 + 后端语法检查（PASS）
npm run check

# 生产备份库副本无损迁移演练（只读拷贝至 /tmp，绝不改原文件）
node apps/server/scripts/verify-courses-migration.js --source ~/backups/jiaokao-prod/app-backup.db

# 隔离 UI 预览服（纯临时库，零污染正式数据，默认端口 5189）
# 测试老师：13800000000 / test-image-only；测试学生：13800000001 / test-image-only
node apps/server/test/helpers/image-fixture.js --serve
```

---

## 3. 生产资产与安全红线

- **线上服务器**：`ubuntu@43.132.146.68`（路径 `/var/www/jiaokao`，PM2 进程 `jiaokao-server`，Nginx 监听 `jiaokaoai.cn`）。
- **本地冷备目录**：`/Users/apple/backups/jiaokao-prod/`（含 `app-backup.db`、`jiaokao-assets.tar.gz`、`.env`）。
- **红线 1**：严禁把生产 `.env` 直接放进本地仓库运行写操作（会误写线上课程 1 的 Notion 5 个库）。
- **红线 2**：线上 SQLite 开启了 WAL 模式，部署前备份务必使用 `VACUUM INTO`，不要直接 `cp data/app.db`。
- **红线 3**：提交代码务必显式 `git add <具体文件>`，不要 `git add .`（本地目录中可能存在未跟踪备份文件如 `12.15 备份/`）。

---

## 4. 下一步：Phase 4（《C#程序设计》学科专项适配）待办清单

1. **前端轻量代码高亮（选 `highlight.js`，别用 `shiki`）**：
   - 在 `apps/web` 按需引入 `highlight.js/lib/core` + `highlight.js/lib/languages/csharp`（及少量常用语言如 `plaintext`/`sql`），打包增量极小；
   - 接入 `apps/web/src/main.jsx` 中的代码块渲染器（`<pre><code>`），同时确保导出的单章 HTML（`markdown.js`）也能优雅展示代码块。
2. **前后端统一扩展 C# 编程类题型**：
   - 新增 3 种题型：`程序阅读题`、`程序填空题`、`编程题`；
   - **关键避坑点**：
     - 修改 `apps/server/src/index.js` 中的 `allowedTypes`、`QUESTION_TYPE_ORDER`、排序 `CASE WHEN` 及 Notion 教学页题库导入正则；
     - **严禁复用 `操作题` 的吞答案逻辑**（`type === "操作题" ? "按步骤评分" : detail.answer`），新题型必须完整保留标准答案 / 参考代码 / 预期输出；
     - 前端 `apps/web/src/main.jsx` 解除题型数组写死和 `!/简答|操作/` 正则，按课程 `profile.questionTypes` 与 `objectiveQuestionTypes` 动态判断；为编程题提供等宽字体 + 支持 Tab 缩进的代码作答框。
3. **AI 编程题批改（选做/进阶）**：
   - 复用 `apps/server/src/mock-analysis.js` 现有 DeepSeek / Codex 链路，为学生提交的 `编程题` / `程序填空题` 提供语法、逻辑与边界条件批改反馈（2 核 4G 服务器严禁直接 `exec("dotnet run")` 裸跑学生代码，也不建议本机装重型 Judge0 集群）。
4. **收尾与部署**：
   - 补齐 Phase 4 单元测试并全量跑通 `node --test` + `npm run check`；
   - 在浏览器端端到端验证 C# 教学页高亮、新题型录入/导入/练习/模考；
   - 用最新生产库副本复验迁移无误后再合并 `main` 上线。
