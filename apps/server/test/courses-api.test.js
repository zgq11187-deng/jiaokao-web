import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import {
  PRESET_CSHARP_COURSE,
  PRESET_CSHARP_PROFILE,
} from "../src/courses.js";
import {
  fillOutlinePrompt,
  importExamPrompt,
  importExamSelectionPrompt,
  teachingPagePrompt,
} from "../src/prompts.js";
import { htmlPage } from "../src/markdown.js";
import { buildPptx, buildQuestionBankHtml } from "../src/exports.js";

test("Prompt 与导出模块按课程动态渲染，C# 课程不残留计算机应用基础硬编码", async () => {
  const csharpCourse = {
    id: 2,
    slug: PRESET_CSHARP_COURSE.slug,
    name: PRESET_CSHARP_COURSE.name,
    subtitle: PRESET_CSHARP_COURSE.subtitle,
  };
  const ctx = {
    course: csharpCourse,
    courseProfile: PRESET_CSHARP_PROFILE,
    chapter: { id: 10, title: "第3章 面向对象与继承多态" },
  };

  for (const fn of [
    fillOutlinePrompt,
    importExamPrompt,
    importExamSelectionPrompt,
    teachingPagePrompt,
  ]) {
    const output = fn(ctx);
    assert.ok(output.includes("《C#程序设计》"), `${fn.name} 应包含 C# 课程名`);
    assert.ok(
      !output.includes("计算机应用基础"),
      `${fn.name} 不应残留计算机应用基础硬编码`,
    );
  }

  assert.ok(importExamPrompt(ctx).includes("编程题"));
  assert.ok(teachingPagePrompt(ctx).includes("最小可运行 C# 代码示例"));

  const siteHtml = htmlPage("第3章 面向对象", "### 学习目标\n\n理解继承与多态", {
    course: csharpCourse,
    courseProfile: PRESET_CSHARP_PROFILE,
  });
  assert.ok(siteHtml.includes("C#程序设计"));
  assert.ok(!siteHtml.includes("计算机应用基础"));

  const bankHtml = buildQuestionBankHtml(
    "第3章 面向对象",
    [
      {
        id: 1,
        type: "单选题",
        stem: "C# 中声明接口的关键字是？",
        options: "A. class\nB. interface",
        answer: "B",
        analysis: "C# 使用 interface 声明接口。",
      },
    ],
    { course: csharpCourse, courseProfile: PRESET_CSHARP_PROFILE },
  );
  assert.ok(bankHtml.includes("C#程序设计"));
  assert.ok(!bankHtml.includes("计算机应用基础"));

  const pptxBuffer = await buildPptx(
    "第3章 面向对象",
    "### 学习目标\n\n- 掌握类与对象",
    { course: csharpCourse, courseProfile: PRESET_CSHARP_PROFILE },
  );
  assert.ok(Buffer.isBuffer(pptxBuffer) && pptxBuffer.byteLength > 1000);
});

async function startMultiCourseServer() {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "jiaokao-multi-course-http-"),
  );
  const env = {
    ...process.env,
    APP_DB_PATH: path.join(directory, "app.db"),
    UPLOAD_DIR: path.join(directory, "uploads"),
    NOTION_TOKEN: "",
    QWEN_API_KEY: "",
    CHAPTER_DATABASE_ID: "env-cs-chapter-db",
    OUTLINE_DATABASE_ID: "env-cs-outline-db",
  };
  const prevEnv = {
    APP_DB_PATH: process.env.APP_DB_PATH,
    UPLOAD_DIR: process.env.UPLOAD_DIR,
    NOTION_TOKEN: process.env.NOTION_TOKEN,
    QWEN_API_KEY: process.env.QWEN_API_KEY,
    CHAPTER_DATABASE_ID: process.env.CHAPTER_DATABASE_ID,
    OUTLINE_DATABASE_ID: process.env.OUTLINE_DATABASE_ID,
  };
  Object.assign(process.env, env);

  const { db } = await import("../src/db.js");
  const { hashPassword } = await import("../src/auth.js");

  const users = [
    [1, "测试老师", "13600000001", "teacher", "approved"],
    [2, "计算机基础学生", "13600000002", "student", "approved"],
  ];
  for (const [id, name, phone, role, status] of users) {
    db.prepare(
      `INSERT INTO users (id, name, phone, password_hash, role, authorization_status)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, name, phone, hashPassword("pass1234"), role, status);
    db.prepare(
      `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    ).run(
      id,
      createHash("sha256").update(`mc-token-${id}`).digest("hex"),
      new Date(Date.now() + 3600_000).toISOString(),
    );
  }
  db.prepare(
    `INSERT OR IGNORE INTO course_student_access (course_id, student_id) VALUES (1, 2)`,
  ).run();

  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));

  const server = spawn(
    process.execPath,
    [fileURLToPath(new URL("../src/index.js", import.meta.url))],
    {
      env: { ...env, PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  server.stdout.on("data", (chunk) => {
    output += chunk;
  });
  server.stderr.on("data", (chunk) => {
    output += chunk;
  });

  const origin = `http://127.0.0.1:${port}`;
  async function close() {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
    db.close();
    fs.rmSync(directory, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  try {
    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      try {
        ready = (await fetch(`${origin}/health`)).ok;
      } catch {}
      if (ready) break;
      if (server.exitCode !== null) throw new Error(output);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!ready) throw new Error(`Test server did not start: ${output}`);
    return { db, origin, close };
  } catch (error) {
    await close();
    throw error;
  }
}

test("真实 HTTP 多课程集成：课程管理、双层权限隔离、跨课防串题与动态导出", async (t) => {
  const fixture = await startMultiCourseServer();
  t.after(fixture.close);

  const { db, origin } = fixture;
  const req = async (userId, pathname, { method = "GET", body } = {}) => {
    const headers = {};
    if (userId) headers.Cookie = `jiaokao_session=mc-token-${userId}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`${origin}${pathname}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: response.status, json, text };
  };

  // 1. 公开课程接口不暴露 Notion DB ID
  const pubRes = await req(null, "/api/public/courses");
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.json.courses.length, 1);
  assert.equal(pubRes.json.courses[0].slug, "cs-basics");
  assert.equal("notionChapterDbId" in pubRes.json.courses[0], false);

  // 2. 老师使用 csharp 预设一键建课，并通过 PATCH 更新副标题
  const createCourseRes = await req(1, "/api/teacher/courses", {
    method: "POST",
    body: { preset: "csharp" },
  });
  assert.equal(createCourseRes.status, 201);
  const csharpCourse = createCourseRes.json.course;
  assert.equal(csharpCourse.slug, "csharp");
  assert.equal(csharpCourse.name, "《C#程序设计》");
  assert.ok(csharpCourse.profile.questionTypes.includes("编程题"));
  assert.equal(csharpCourse.notionChapterDbId, "");

  const patchRes = await req(1, `/api/teacher/courses/${csharpCourse.id}`, {
    method: "PATCH",
    body: { subtitle: "2026 C# 程序设计实训工作台" },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.json.course.subtitle, "2026 C# 程序设计实训工作台");

  // 3. 老师在课程 1 和课程 2 分别建章、设为全员可见、写入教学页与题目
  const ch1Res = await req(1, "/api/chapters", {
    method: "POST",
    body: { courseId: 1, title: "计算机概述第1节" },
  });
  assert.equal(ch1Res.status, 200);
  const ch1Id = ch1Res.json.chapter.id;
  assert.equal(ch1Res.json.chapter.course_id, 1);

  const ch2Res = await req(1, "/api/chapters", {
    method: "POST",
    body: { courseId: csharpCourse.id, title: "C# 数据类型与变量" },
  });
  assert.equal(ch2Res.status, 200);
  const ch2Id = ch2Res.json.chapter.id;
  assert.equal(ch2Res.json.chapter.course_id, csharpCourse.id);

  assert.equal(
    (await req(1, `/api/teacher/chapters/${ch1Id}/show-to-students`, { method: "POST" })).status,
    200,
  );
  assert.equal(
    (await req(1, `/api/teacher/chapters/${ch2Id}/show-to-students`, { method: "POST" })).status,
    200,
  );

  db.prepare(
    `INSERT INTO teaching_pages (chapter_id, markdown, summary) VALUES (?, ?, ?)`,
  ).run(ch2Id, "### C# 数据类型\n\n```csharp\nint x = 10;\nConsole.WriteLine(x);\n```", "C# 数据类型");
  db.prepare(
    `INSERT INTO exam_questions (chapter_id, stem, type, options, answer, analysis, source)
     VALUES (?, ?, '单选题', 'A. 1\nB. 2', 'A', '解析', '测试')`,
  ).run(ch1Id, "计算机基础测试题",);
  db.prepare(
    `INSERT INTO exam_questions (chapter_id, stem, type, options, answer, analysis, source)
     VALUES (?, ?, '单选题', 'A. int\nB. string', 'A', '值类型解析', '测试')`,
  ).run(ch2Id, "C# 值类型测试题");

  // 4. 仅拥有课程 1 的学生无法看到或访问课程 2 的 student_visible=1 章节
  const studentCoursesBefore = await req(2, "/api/courses");
  assert.equal(studentCoursesBefore.status, 200);
  assert.deepEqual(
    studentCoursesBefore.json.courses.map((c) => c.slug),
    ["cs-basics"],
  );
  assert.equal("notionChapterDbId" in studentCoursesBefore.json.courses[0], false);

  const studentChaptersAll = await req(2, "/api/chapters");
  assert.equal(studentChaptersAll.status, 200);
  assert.deepEqual(
    studentChaptersAll.json.chapters.map((c) => c.id),
    [ch1Id],
  );

  assert.equal(
    (await req(2, `/api/chapters?courseId=${csharpCourse.id}`)).status,
    403,
  );
  assert.equal((await req(2, `/api/chapters/${ch2Id}`)).status, 403);
  assert.equal(
    (await req(2, `/api/mock-exam/questions?courseId=${csharpCourse.id}`)).status,
    403,
  );

  // 5. 老师给学生授予课程 2 权限后，可访问课程 2 章节、模考与动态课程导出
  const grantRes = await req(
    1,
    `/api/teacher/courses/${csharpCourse.id}/student-access/2/grant`,
    { method: "POST" },
  );
  assert.equal(grantRes.status, 200);
  assert.equal(grantRes.json.hasAccess, true);

  const studentCoursesAfter = await req(2, "/api/courses");
  assert.equal(studentCoursesAfter.json.courses.length, 2);

  const c2ChaptersRes = await req(2, `/api/chapters?courseId=${csharpCourse.id}`);
  assert.equal(c2ChaptersRes.status, 200);
  assert.deepEqual(
    c2ChaptersRes.json.chapters.map((c) => c.id),
    [ch2Id],
  );

  const c2DetailRes = await req(2, `/api/chapters/${ch2Id}`);
  assert.equal(c2DetailRes.status, 200);
  assert.equal(c2DetailRes.json.course.slug, "csharp");

  const c2MockRes = await req(
    2,
    `/api/mock-exam/questions?courseId=${csharpCourse.id}`,
  );
  assert.equal(c2MockRes.status, 200);
  assert.equal(c2MockRes.json.questions.length, 1);
  assert.equal(c2MockRes.json.questions[0].stem, "C# 值类型测试题");

  const c2HtmlRes = await req(2, `/api/chapters/${ch2Id}/export/site`);
  assert.equal(c2HtmlRes.status, 200);
  assert.ok(c2HtmlRes.text.includes("C#程序设计"));
  assert.ok(!c2HtmlRes.text.includes("计算机应用基础"));

  const c2BankRes = await req(2, `/api/chapters/${ch2Id}/export/question-bank`);
  assert.equal(c2BankRes.status, 200);
  assert.ok(c2BankRes.text.includes("C#程序设计"));
  assert.ok(!c2BankRes.text.includes("计算机应用基础"));

  // 6. 老师撤销课程 2 权限后立刻恢复 403
  const revokeRes = await req(
    1,
    `/api/teacher/courses/${csharpCourse.id}/student-access/2/revoke`,
    { method: "POST" },
  );
  assert.equal(revokeRes.status, 200);
  assert.equal(revokeRes.json.hasAccess, false);
  assert.equal((await req(2, `/api/chapters/${ch2Id}`)).status, 403);

  // 7. 老师预录入新学生（不传 courseIds）默认自动授予课程 1
  const newStudentRes = await req(1, "/api/teacher/students", {
    method: "POST",
    body: {
      name: "默认课新生",
      phone: "13600000099",
      password: "Password123",
      classNote: "2026 专升本",
    },
  });
  assert.equal(newStudentRes.status, 200);
  const newStudentId = newStudentRes.json.user.id;
  const course1Access = db
    .prepare(
      `SELECT 1 AS ok FROM course_student_access WHERE course_id = 1 AND student_id = ?`,
    )
    .get(newStudentId);
  assert.ok(course1Access?.ok);
});
