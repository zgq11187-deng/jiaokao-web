# 教考智联工作台 · ARCHITECTURE

## 1. 架构定位

教考智联工作台第一版采用本地优先的 Web 工作台架构：React + Vite 前端、Express 后端、SQLite 本地数据库、Notion 作为课程资料与教学页同步目标，Qwen 负责图片/文档到 Markdown 的原始页生成，Codex Agent 负责 A/B/C 教学内容生成流程，DeepSeek Agent 先接入 A 自动填充考点作为国产大模型改造入口。

这个项目不是纯静态课程网站，也不是营销落地页。它需要文件上传、AI 调用、Notion 写入、SQLite 持久化、登录授权、练习记录和导出能力，因此保留现有 `apps/web` + `apps/server` + `packages/shared` monorepo 结构。

## 2. 技术栈

### Frontend

- Framework：React 18
- Build tool：Vite 5
- Language：第一版继续兼容现有 JavaScript/JSX，后续新增模块优先 TypeScript
- Styling：Tailwind CSS
- UI：shadcn/ui + Radix UI
- Icons：lucide-react
- Markdown diagram rendering：mermaid，用于老师端、学生端和公开试用页的教学页预览

理由：当前项目已经使用 React + Vite，并且界面属于工作台型应用。Vite 足够轻，适合本地开发和内网部署；shadcn/ui + Radix UI 与 DESIGN.md 中的表单、弹窗、Tabs、Toast、Dropdown、表格、授权审核列表和流程状态卡匹配。

### Backend

- Runtime：Node.js
- Framework：Express
- Module format：ESM
- Database：SQLite
- File upload：本地 `uploads/`
- Export：Markdown / HTML / PPT / 章节题库
- External APIs：Notion API、Qwen OpenAI-compatible API、Codex CLI

理由：后端需要持有密钥、写数据库、处理上传文件、调用 Qwen、调用 Codex CLI、写回 Notion，这些都不应放在前端。Express 继续作为所有业务 API 的边界。

## 3. Monorepo 结构

```text
project/
├── apps/
│   ├── web/                 # React + Vite 前端
│   │   ├── src/
│   │   │   ├── main.jsx
│   │   │   ├── styles.css
│   │   │   ├── components/  # 后续新增：通用 UI 与业务组件
│   │   │   ├── pages/       # 后续新增：页面级组件
│   │   │   └── lib/         # 后续新增：API client、工具函数
│   │   └── package.json
│   └── server/              # Express 后端
│       ├── src/
│       │   ├── index.js     # API 路由入口
│       │   ├── config.js    # 环境变量与运行目录
│       │   ├── db.js        # SQLite schema 与查询封装
│       │   ├── notion.js    # Notion API 边界
│       │   ├── qwen.js      # Qwen 调用边界
│       │   ├── codex.js     # Codex CLI 调用边界
│       │   ├── prompts.js   # A/B/C prompt
│       │   ├── markdown.js  # Markdown/Notion blocks 转换
│       │   └── exports.js   # 导出 Markdown/HTML/PPT
│       └── package.json
├── packages/
│   └── shared/
│       └── schemas/         # Codex Agent JSON schema
├── data/                    # SQLite 数据库与日志
├── uploads/                 # 上传文件
├── BRIEF.md
├── DESIGN.md
├── ARCHITECTURE.md
└── iterations/
    └── v1-launch/
        └── PRD.md
```

## 4. 数据策略

第一版继续使用 SQLite。SQLite 适合单教师、一个班级、本地/内网试用和快速迭代，能支撑章节、原始页、考点、真题、教学页、日志和练习记录。

现有核心表：

- v5 `courses`：课程配置表，记录课程 `slug`、名称、副标题、简介、该课程专属的 5 个 Notion 数据库 ID（章节库、原始页库、原始资料库、真题库、大纲库）、学科 `prompt_profile_json`、启停与排序状态。存量默认课程固定为 `id = 1`（`slug = 'cs-basics'`，《计算机应用基础》）。
- v5 `course_student_access`：课程级学生授权表（PK = `course_id + student_id`），用于隔离不同课程的学生可见范围，防止只修读某门课的学生看到其他课程的 `student_visible = 1` 公开章节。
- v5 `schema_migrations`：一次性数据迁移执行标记表，确保老库升级后回填逻辑幂等，重启服务不会覆写老师后续手动调整的授权状态。
- `chapters`：章节，包含 `course_id`（外键指向 `courses(id)`，默认 `1`）、`notion_archived` 与 `student_visible` 两个独立状态。下级业务表（`raw_pages`、`outline_analyses`、`exam_questions`、`teaching_pages`、`chapter_images`、`chapter_student_access`、`question_attempts`）均通过 `chapter_id` 归属课程，不冗余存 `course_id`。`notion_archived` 记录 Notion 来源生命周期，空 `notion_page_id` 记录也会按规范化标题参与同步对账；`student_visible` 只控制是否对当前课程内已授权学生开放。
- `chapter_student_access`：章节到学生的指定授权关系（PK = chapter_id + student_id），用于在未对所有学生开放时按学生粒度授权
- `raw_pages`：Qwen 生成的 Markdown 原始页
- `outline_analyses`：A 自动填充考点结果
- `exam_questions`：B 真题入库结果和 Notion 教学页导入题，包含 `is_archived` 用于老师隐藏题目；隐藏题不进入学生练习、模拟考试和导出题库，但保留历史答题记录
- `teaching_pages`：C 教学页结果
- v4 `chapter_images`：教学页图片版本索引（章节、Notion 块、源修改时间、SHA-256、MIME、大小、私有缓存文件）。图片放在数据库同目录的 `chapter-images/`，不通过静态目录公开。备份时与 SQLite 一起保存。阶段一仅教学页，习题图片在阶段二。
- `generation_logs`：生成流程日志

第一版新增认证与学习相关表：

- `users`：用户账号，包含老师和学生
- `student_applications`：学生注册申请与审核状态
- `sessions`：登录会话或令牌
- `practice_attempts`：练习记录
- `wrong_questions`：错题记录
- `assignments`：老师布置的练习
- `assignment_submissions`：学生完成情况

后续如果出现多班级、多老师、长期公网访问或并发增长，再迁移到 PostgreSQL / Supabase / Neon。

## 5. 认证与授权

第一版使用简单账号密码登录，不接入微信、短信验证码或第三方 OAuth。登录授权只做最小闭环：账号密码登录、学生注册申请、老师通过/拒绝、未授权拦截、退出登录。

用户角色：

- `teacher`：老师/管理员，可审核学生、管理章节、题库、练习、教学页生成和导出
- `student`：学生，仅在授权后访问课程、练习、模考和教学页

授权规则：

- 学生可以自行注册，提交姓名和手机号，等待老师审核
- 老师也可以提前录入学生账号
- 老师根据姓名 + 手机号通过或拒绝申请
- 未授权用户只能访问登录/注册/申请状态页
- 未授权用户不能访问课程章节、题库、模拟考试、教学页和下载资源

第一版明确不做：

- 不做短信验证码
- 不做微信登录
- 不做找回密码自动流程
- 不做多班级
- 不做复杂角色权限
- 不做学校组织架构

安全要求：

- 密码必须哈希存储，不能明文保存
- Session token 使用 httpOnly cookie 或服务端可撤销 token
- 所有受保护 API 必须校验登录状态和授权状态
- 老师端 API 必须校验 `teacher` 角色
- 用户修改或被重置密码后，服务端删除该用户所有现有 session，要求重新登录

## 6. API 边界

前端只调用后端 API，不直接调用 Notion、Qwen 或 Codex CLI。

主要 API 分组：

- `GET /api/public/courses`：公开返回已启用课程列表（脱敏，不含 Notion DB ID）
- `GET /api/courses`：登录用户读取课程列表；老师返回全部课程及统计、Notion 5 库 ID 与解析后 `profile`，学生只返回已启用且已授权给自己的脱敏课程
- `POST /api/teacher/courses`：老师新建课程，支持 `preset: "csharp"` 一键应用《C#程序设计》学科配置，允许 Notion 5 库 ID 留空稍后补填
- `PATCH /api/teacher/courses/:id`：老师更新课程名称、简介、Notion 5 库 ID、`prompt_profile_json`、启停与排序状态
- `GET /api/teacher/courses/:id/student-access`、`POST /api/teacher/courses/:id/student-access/:studentId/grant|revoke`：老师按课程粒度管理已审批学生的选课授权
- `POST /api/chapters`：老师新建章节，支持传入 `courseId`（默认 `1`）；按当前课程配置的 Notion 章节库创建来源页面，若该课程未配置 Notion 库或 Notion 暂时不可用仍保存为 `notion_page_id` 为空的本地章节并返回 warning，后续可通过标题同步重新绑定。
- `GET /api/chapters`：章节列表，支持可选 `?courseId=` 过滤；老师可取得全部本地章节，老师端默认隐藏 `notion_archived = 1` 且可主动显示；学生须同时具备课程授权（课程启用且在 `course_student_access` 中）与章节可见性（未归档且 `student_visible = 1` 或在 `chapter_student_access` 中有授权）。
- `GET /api/chapters/:id`：章节详情，同时返回所属课程脱敏摘要与 `courseProfile`。
- `POST /api/teacher/sync-chapters-from-notion`：老师手动同步指定课程（`courseId`，默认 `1`）的 Notion 章节列表到 SQLite；对账、按标题绑定和失效归档严格限定在 `WHERE course_id = ?` 范围内，不影响其他课程章节。完整分页后排除回收站和已归档页面，并对账本地 Notion 来源章节及空 `notion_page_id` 的本地记录。空 ID 记录按规范化标题唯一匹配有效页面，匹配成功时补写来源元数据，匹配不到时设为 `notion_archived = 1`、关闭 `student_visible`；同名页面跳过绑定并返回歧义统计。失效页面保留指定学生授权和全部历史数据；恢复页面只清除归档状态并更新元数据，不自动重新开放给学生。接口返回新增、更新、归档、恢复、保留、标题绑定、跳过同名标题和跳过无效页面统计。部署前需确认空 ID 本地章节均应纳入 Notion 管理。
- `POST /api/teacher/chapters/:id/sync-teaching-page-from-notion`：老师手动同步当前章节 Notion 页面正文到本地教学页缓存；v4 返回兼容 action 加 imageStats/warnings，缓存图片失败保留文字并警告。
- `GET /api/chapters/:chapterId/images/:imageId`：登录及章节权限校验后读取本地图片版本，校验章节归属、私有路径；private/no-store/nosniff，不是任意 URL 代理。图片下载只允许公网 HTTPS，DNS 固定与逐跳复验、字节类型限制、单图 20 MiB/20 秒、全局并发最多 2、同步图片预算 90 秒。不改变 Agent 默认读取及导出行为。
- `POST /api/teacher/chapters/:id/show-to-students`：老师将章节开放给所有学生
- `POST /api/teacher/chapters/:id/hide-from-students`：老师关闭对所有学生的开放（不影响指定学生授权）
- `GET /api/teacher/chapters/:id/student-access`：老师查看当前章节的指定学生授权列表，只列已批准学生
- `POST /api/teacher/chapters/:id/student-access/:studentId/grant`：老师给指定学生单独开放当前章节
- `POST /api/teacher/chapters/:id/student-access/:studentId/revoke`：老师取消指定学生对当前章节的访问权限
- `POST /api/chapters/:id/raw-pages/from-file`：上传文件并用 Qwen 生成原始页
- `POST /api/chapters/:id/fill-outline`：Codex Agent A 自动填充考点
- `POST /api/chapters/:id/deepseek-fill-outline`：DeepSeek Agent A 自动填充考点，复用 Codex A 的上下文、prompt、schema、Notion 写回和 SQLite 日志落点
- `POST /api/chapters/:id/import-exam-questions`：Codex Agent B 真题入库；候选题来源包括 Notion 真题库、章节关联真题、真题原始资料和本地 SQLite 已沉淀题库
- `POST /api/chapters/:id/deepseek-import-exam-questions`：DeepSeek Agent B 真题入库，只让模型读取精简候选并返回最多 20 个候选题 `candidateId` 和摘要，后端再从 Notion / SQLite 候选题复制原题入库，避免长题干造成非法 JSON；DeepSeek B 不按当前章节重复题跳过，选中题目会插入为本轮选题结果；若 DeepSeek 偶发返回空内容或数量不足，后端按已排序候选题兜底补齐并写入 warning
- `POST /api/chapters/:id/import-teaching-questions`：从当前章节教学页中只导入题库范围内题目：优先使用显式 `历年真题演练开始` 到 `历年真题演练结束`、`模拟题开始` 到 `模拟题结束` 双边界；兼容旧版 Notion 常见的 `历年真题 · 本节相关`、`模拟题` 等章节标题作为隐式起点，并在下一同级标题处结束。优先读取当前 Notion 页正文，旧的本地教学页只作回退；范围外内容一律不解析、不导入；边界标记兼容 Markdown 标题、emoji、加粗、空格和 Unicode 全角变体；范围内支持 `12. | 单选·易 题干`、`1. （2017·单选）题干`、独立 A/B/C/D 选项、答案折叠块及原有题型前缀，也支持 `2019 年真题·第 15 题` 这类年份题号独立行和 `第（1）（2）问` 操作题多小问格式；解析时去掉题卡元信息并保留难度，年份或补充信息写入 `year`
- `POST /api/chapters/:id/cleanup-duplicate-questions`：老师清理当前章节 Notion AI 导入重复题
- `POST /api/teacher/chapters/:id/questions`：老师手动新增当前章节题目
- `PATCH /api/teacher/questions/:id`：老师编辑当前章节题目
- `POST /api/teacher/questions/:id/archive`：老师隐藏题目，不物理删除历史答题记录
- `POST /api/teacher/questions/:id/restore`：老师恢复已隐藏题目
- `POST /api/chapters/:id/generate-teaching-page`：Codex Agent C 生成教学页
- `POST /api/mock-exam/submit`：提交模拟考试；服务端读取当前章节的新大纲考点、重点、难点和逐题作答结果，使用 `MOCK_ANALYSIS_PROVIDER` 指定的分析引擎生成成绩总结和练习建议。当前引擎为 Codex Luna（OpenAI 模型 ID `gpt-5.6-luna`），DeepSeek 预留同一接口。分数和考点统计由后端校验计算，模型失败时返回规则分析兜底，不持久化分析结果。
- `POST /api/chapters/:id/deepseek-generate-teaching-page`：DeepSeek Agent C 生成教学页，默认使用 `DEEPSEEK_TEACHING_MODEL=deepseek-chat` 避免推理模型把输出耗在 `reasoning_content` 上，同时使用更大的 `DEEPSEEK_TEACHING_MAX_TOKENS` 输出上限，生成后仍是待人工检查的草稿
- `POST /api/chapters/:id/generate-all`：串联执行 A/B/C
- `POST /api/notion-agent/scan-triggers`：老师手动扫描 Notion 复选框触发项，并执行 A/B/C
- `GET /api/chapters/:id/export/:kind`：导出 Markdown、HTML、PPT、题库
- `POST /api/auth/register`：学生注册申请
- `POST /api/auth/login`：登录
- `POST /api/auth/logout`：退出
- `POST /api/auth/change-password`：当前登录用户修改自己的密码，需校验旧密码
- `GET /api/auth/me`：当前用户
- `GET /api/teacher/applications`：老师查看申请
- `POST /api/teacher/applications/:id/approve`：通过申请
- `POST /api/teacher/applications/:id/reject`：拒绝申请
- `POST /api/teacher/students`：老师预录入学生账号
- `POST /api/teacher/students/:id/reset-password`：老师重置学生密码，并清除该学生现有 session
- `GET /api/teacher/teachers`：老师查看老师账号列表
- `POST /api/teacher/teachers`：老师添加其他老师，新老师拥有同等教师权限
- `POST /api/teacher/teachers/:id/reset-password`：老师重置其他老师密码，并清除被重置老师现有 session；不提供删除老师账号

## 7. Notion / Qwen / Codex Agent 流程

章节教学页生成链路：

1. 老师点击章节侧边栏刷新时，后端从 Notion 章节库同步手动创建和网页创建的章节元数据到 SQLite
2. 老师在章节详情页上传图片、PDF、CSV、TXT 或 MD
3. 后端调用 Qwen，将资料转换为 Markdown 原始页
4. 后端把 Markdown 原始页写入 Notion 原始页面库，并关联当前章节
5. 后端保存原始页到 SQLite `raw_pages`
6. Codex Agent A 基于新旧大纲、章节和原始页生成考点；DeepSeek Agent A 使用同一上下文、prompt 和 JSON schema，可作为国产模型入口生成同类考点结果
7. 后端把 A 结果写入 SQLite，并同步 Notion 章节属性
8. Codex Agent B 从 Notion 真题库、本地 SQLite 已沉淀题库、章节关联真题和真题原始资料中筛选章节相关真题并入库，并保留原有重复题跳过策略；DeepSeek Agent B 只输出候选题 `candidateId`，后端按 ID 复制原题并执行 Notion 关联和 SQLite 入库，作为参赛国产模型选题链路允许重复插入以保留本轮选题结果；DeepSeek B 返回空内容或数量不足时，后端使用排序后的已有候选题兜底补齐，不编造新题
9. 后端写入 SQLite `exam_questions`，并关联 Notion 真题页
10. Codex Agent C 或 DeepSeek Agent C 生成章节教学页 Markdown；DeepSeek C 使用更大的 token 输出上限以降低教学页截断风险
11. 后端先把教学页追加/写回 Notion 章节库，再保存到 SQLite `teaching_pages`
12. 前端从后端读取最新教学页，用于网页展示和导出

既有 Notion Agent 内容同步链路：

- 老师先点击“同步 Notion 章节列表”，只更新本地章节列表，避免全量读取正文导致请求超时；Notion 失效章节只归档，不物理删除本地教学页、题库、答题记录或指定学生授权
- 老师选中当前章节后点击“同步当前章节教学页”，后端只读取该章节 Notion 页面正文并写入 `teaching_pages`
- 老师点击“导入当前章节习题”，后端优先读取当前 Notion 正文（读取失败或解析不到题目时回退本地教学页），只把显式双边界或兼容题库章节标题范围内内容写入 `exam_questions`：`历年真题演练开始` / `历年真题演练结束` 内，以及 `历年真题 · 本节相关` 等隐式题库章节内按历年真题类来源处理；`模拟题开始` / `模拟题结束` 或 `模拟题` 章节内按模拟题类来源处理；边界外的课堂提问、讲解示例、自编题和说明文字暂不进入网页题库；接口按题型返回解析、新增、更新、跳过统计及来源 warning
- 当前阶段 Notion 教学页导入题按边界区分历年真题和模拟题来源；操作题允许没有选项，答案保存为“按步骤评分”，参考步骤保存到解析
- 学生端只读取本地已开放且 `notion_archived = 0` 的章节、教学页和题库，不直接调用 Notion；即使曾被指定授权，也不能通过旧 URL 访问归档章节。老师可显示归档章节查看历史数据，但依赖 Notion 的操作会被阻止。

Logseq 版 Notion Agent 触发链路：

- 章节库 `自动填充考点 = true`：执行 A，完成后尽力清勾并评论汇报
- 原始资料库 `入库 = true` 且 `类型 = 原始课件`：执行 B，完成后尽力清勾并评论汇报
- 章节库 `生成课件 = true`：依次执行 A → B → C，完成后尽力清勾并评论汇报
- 网页按钮 A/B/C/一键执行与 Notion 扫描共用同一套后端 service，避免规则分叉
- Notion 评论、复选框清勾或可选字段写入失败时记录 warning，不阻断核心生成；前置校验失败、关键 Notion 页面不可读、C 无骨架来源时中止

重要约束：

- A/B 已完成，C 还不能实现原 Notion Agent 中的所有功能
- C 第一版要定义最小可用范围
- A/B/C 输出必须进入可检查状态，避免错误内容直接成为最终教学页
- 生成日志必须保留成功、失败、警告和上下文摘要

## 8. 环境变量

```env
PORT=37200
WEB_ORIGIN=http://127.0.0.1:5174
APP_DB_PATH=./data/app.db
UPLOAD_DIR=./uploads

NOTION_TOKEN=
CHAPTER_DATABASE_ID=
ORIGINAL_PAGE_DB_ID=
RAW_MATERIALS_DATABASE_ID=
EXAM_QUESTIONS_DATABASE_ID=
OUTLINE_DATABASE_ID=

QWEN_API_KEY=
QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
QWEN_VISION_MODEL=qwen3.8-flash
QWEN_TEXT_MODEL=qwen3.8-flash

# 模拟考试成绩分析（密钥只在服务端）
MOCK_ANALYSIS_PROVIDER=codex-luna
CODEX_LUNA_API_KEY=
CODEX_LUNA_BASE_URL=https://api.openai.com/v1
CODEX_LUNA_MODEL=gpt-5.6-luna
CODEX_LUNA_TIMEOUT_MS=12000
DEEPSEEK_ANALYSIS_API_KEY=
DEEPSEEK_ANALYSIS_BASE_URL=https://api.deepseek.com
DEEPSEEK_ANALYSIS_MODEL=deepseek-chat
DEEPSEEK_ANALYSIS_TIMEOUT_MS=12000

# Codex CLI；留空时自动探测 PATH，以及 macOS ChatGPT/Codex App 的内置 CLI
CODEX_BIN=
CODEX_MODEL=
CODEX_TIMEOUT_MS=600000

SESSION_SECRET=
```

`.env` 不进入 git。生产或公网部署时必须使用平台环境变量。

## 9. 部署策略

第一版优先本地/内网运行，适合你本人和一个班学生内测。

推荐启动方式：

```bash
npm install
npm run dev
```

本地端口：

- 前端：`http://127.0.0.1:5174`
- 后端：`http://127.0.0.1:37200`

如果后续需要公网访问，不推荐纯 Vercel 静态部署，因为后端需要运行 Codex CLI、写 SQLite、访问本地上传文件和同步 Notion。更合适的方案是：

- 小规模公网：云服务器 / VPS，Node 进程 + SQLite + 文件目录
- 托管平台：Render / Fly.io / Railway 这类可运行长时间 Node 服务的平台
- 数据增长后：迁移 PostgreSQL，再考虑更标准的云部署

## 10. 性能、可访问性与安全预算

性能目标：

- 首屏主要内容 LCP < 2.5s
- CLS < 0.1
- 常规 API 响应 < 500ms，AI 生成类接口允许长任务
- 大文件上传需要大小限制和错误提示
- AI 生成类操作必须有 loading、日志和失败状态

可访问性目标：

- 延续 DESIGN.md 的 WCAG AA 目标
- Lighthouse accessibility score >= 95
- 登录、注册、章节、练习、题目选项、弹窗、Tabs 可键盘操作
- 状态不能只靠颜色表达，必须有文字

安全目标：

- Notion/Qwen/Codex 密钥只在后端
- 密码哈希存储
- API 按角色鉴权
- 上传文件限制类型和大小
- CORS 只允许 `WEB_ORIGIN`
- 生成内容进入人工可检查流程
- 重要写操作记录日志

## 11. Design Token 接入

`DESIGN.md` 是设计 token 的来源。实现 Tailwind 时应把其中的颜色、字号、间距、圆角、阴影转成 Tailwind theme。

如果后续安装 Google design.md 工具，可使用：

```bash
npx @google/design.md export --format css-tailwind DESIGN.md > apps/web/src/theme.css
```

第一版也可以手动把 tokens 映射到 `tailwind.config` 或全局 CSS 变量，保持与 DESIGN.md 一致。

## 12. 主要风险

- 第一版加入登录授权后，范围比原有 Qwen/Codex/Notion 工作台更大。解决方式是把登录授权定义为最小闭环：账号密码登录、学生注册申请、老师通过/拒绝、未授权拦截、退出登录。第一版不做短信验证码、微信登录、找回密码自动流程、多班级、多角色细分、复杂权限配置和组织架构。这样可以满足“只给授权学生使用”的核心目标，同时避免认证系统失控。
- SQLite 适合单机和小规模内测，但不适合长期多人公网并发。
- Codex Agent C 尚未完全复刻 Notion Agent 能力，需要明确最小可用范围。
- Notion 数据库字段变化会影响同步链路。
- Qwen 原始页质量直接影响 A/B/C 输出质量。
- AI 输出需要审核、回滚和日志，否则教学内容容易不可控。
