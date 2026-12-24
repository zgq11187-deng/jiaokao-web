import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCourseQuery,
  resolveInitialCourseId,
} from "../../web/src/course-selection.js";

const sampleCourses = [
  { id: 1, slug: "cs-basics", name: "《计算机应用基础》", isActive: true },
  { id: 2, slug: "csharp", name: "《C#程序设计》", isActive: true },
  { id: 3, slug: "draft-course", name: "《草稿课》", isActive: false },
];

test("resolveInitialCourseId 遵循 URL slug/id > localStorage > 首个启用课程优先级", () => {
  assert.equal(
    resolveInitialCourseId({
      courses: sampleCourses,
      search: "?course=csharp",
      storedCourseId: 1,
    }),
    2,
  );
  assert.equal(
    resolveInitialCourseId({
      courses: sampleCourses,
      search: "?courseId=2",
      storedCourseId: 1,
    }),
    2,
  );
  assert.equal(
    resolveInitialCourseId({
      courses: sampleCourses,
      search: "?course=unknown",
      storedCourseId: "2",
    }),
    2,
  );
  assert.equal(
    resolveInitialCourseId({
      courses: sampleCourses,
      search: "",
      storedCourseId: 999,
    }),
    1,
  );
  assert.equal(
    resolveInitialCourseId({
      courses: [sampleCourses[2], sampleCourses[1]],
      search: "",
      storedCourseId: null,
    }),
    2,
  );
  assert.equal(resolveInitialCourseId({ courses: [] }), null);
});

test("buildCourseQuery 按参数组合生成干净查询串", () => {
  assert.equal(buildCourseQuery({}), "");
  assert.equal(buildCourseQuery({ courseId: 2 }), "?courseId=2");
  assert.equal(
    buildCourseQuery({ courseId: 2, chapterId: 15, limit: 12 }),
    "?courseId=2&chapterId=15&limit=12",
  );
});
