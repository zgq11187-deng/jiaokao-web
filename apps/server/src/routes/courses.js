import {
  DEFAULT_COURSE_ID,
  DEFAULT_CS_BASICS_PROFILE,
  PRESET_CSHARP_COURSE,
  PRESET_CSHARP_PROFILE,
  getCourseById,
  getCourseBySlug,
  parseCourseProfile,
} from "../courses.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;

function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeNullableProfile(profile, fallbackProfile) {
  if (profile === undefined) return fallbackProfile;
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new Error("课程配置 profile 必须是对象");
  }
  return { ...fallbackProfile, ...profile };
}

export function serializePublicCourse(course) {
  if (!course) return null;
  return {
    id: Number(course.id),
    slug: course.slug,
    name: course.name,
    subtitle: course.subtitle || "",
    description: course.description || "",
    profile: parseCourseProfile(course),
    isActive: Number(course.is_active) === 1,
    sortOrder: Number(course.sort_order || 0),
  };
}

export function serializeTeacherCourse(course, stats = {}) {
  if (!course) return null;
  return {
    ...serializePublicCourse(course),
    notionChapterDbId: course.notion_chapter_db_id || "",
    notionOriginalPageDbId: course.notion_original_page_db_id || "",
    notionRawMaterialsDbId: course.notion_raw_materials_db_id || "",
    notionExamQuestionsDbId: course.notion_exam_questions_db_id || "",
    notionOutlineDbId: course.notion_outline_db_id || "",
    chapterCount: Number(stats.chapterCount ?? course.chapter_count ?? 0),
    studentCount: Number(stats.studentCount ?? course.student_count ?? 0),
    createdAt: course.created_at,
    updatedAt: course.updated_at,
  };
}

function getCourseWithStats(db, courseId) {
  return db
    .prepare(
      `SELECT courses.*,
              (SELECT COUNT(*) FROM chapters
               WHERE chapters.course_id = courses.id
                 AND COALESCE(chapters.notion_archived, 0) = 0) AS chapter_count,
              (SELECT COUNT(*) FROM course_student_access csa
               JOIN users u ON u.id = csa.student_id
               WHERE csa.course_id = courses.id
                 AND u.role = 'student'
                 AND u.authorization_status = 'approved') AS student_count
       FROM courses
       WHERE courses.id = ?`,
    )
    .get(Number(courseId));
}

export function registerCourseRoutes(
  app,
  { db, requireAuthorized, requireTeacher },
) {
  app.get("/api/public/courses", (_req, res) => {
    try {
      const courses = db
        .prepare(
          `SELECT * FROM courses
           WHERE is_active = 1
           ORDER BY sort_order ASC, id ASC`,
        )
        .all()
        .map(serializePublicCourse);
      res.json({ ok: true, courses });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/courses", requireAuthorized, (req, res) => {
    try {
      if (req.user.role === "teacher") {
        const onlyActive = req.query.includeInactive === "0";
        const whereClause = onlyActive ? "WHERE courses.is_active = 1" : "";
        const rows = db
          .prepare(
            `SELECT courses.*,
                    (SELECT COUNT(*) FROM chapters
                     WHERE chapters.course_id = courses.id
                       AND COALESCE(chapters.notion_archived, 0) = 0) AS chapter_count,
                    (SELECT COUNT(*) FROM course_student_access csa
                     JOIN users u ON u.id = csa.student_id
                     WHERE csa.course_id = courses.id
                       AND u.role = 'student'
                       AND u.authorization_status = 'approved') AS student_count
             FROM courses
             ${whereClause}
             ORDER BY courses.sort_order ASC, courses.id ASC`,
          )
          .all();
        return res.json({
          ok: true,
          courses: rows.map((row) => serializeTeacherCourse(row)),
        });
      }

      const rows = db
        .prepare(
          `SELECT courses.*
           FROM courses
           JOIN course_student_access csa
             ON csa.course_id = courses.id AND csa.student_id = ?
           WHERE courses.is_active = 1
           ORDER BY courses.sort_order ASC, courses.id ASC`,
        )
        .all(req.user.id);
      return res.json({
        ok: true,
        courses: rows.map(serializePublicCourse),
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/teacher/courses", requireTeacher, (req, res) => {
    try {
      const body = req.body || {};
      const isCsharpPreset = body.preset === "csharp";
      const basePreset = isCsharpPreset ? PRESET_CSHARP_COURSE : null;

      const slug = normalizeText(body.slug || basePreset?.slug).toLowerCase();
      if (!SLUG_RE.test(slug)) {
        return res.status(400).json({
          error: "课程标识 slug 须由 2-49 位小写字母、数字或连字符组成",
        });
      }

      if (getCourseBySlug(db, slug)) {
        return res.status(409).json({ error: `课程标识 ${slug} 已存在` });
      }

      const name = normalizeText(body.name || basePreset?.name);
      if (!name) {
        return res.status(400).json({ error: "课程名称不能为空" });
      }

      const subtitle =
        body.subtitle !== undefined
          ? normalizeText(body.subtitle)
          : basePreset?.subtitle || `${name} AIGC 教与学工作台`;
      const description =
        body.description !== undefined
          ? normalizeText(body.description)
          : basePreset?.description || "";
      const fallbackProfile = isCsharpPreset
        ? PRESET_CSHARP_PROFILE
        : {
            ...DEFAULT_CS_BASICS_PROFILE,
            subject: name.replace(/[《》]/g, ""),
            exportBrandTitle: `教考智联 · ${name}`,
            exportFooter: `由教考智联 · ${name}工作台生成`,
          };
      const profile = normalizeNullableProfile(body.profile, fallbackProfile);
      const isActive =
        body.isActive === undefined ? 1 : Number(Boolean(body.isActive));
      const maxSort =
        db.prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM courses`).get()
          ?.m || 0;
      const sortOrder =
        body.sortOrder === undefined || body.sortOrder === null
          ? Number(basePreset?.sortOrder || maxSort + 1)
          : Number(body.sortOrder);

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
          slug,
          name,
          subtitle,
          description,
          normalizeText(body.notionChapterDbId),
          normalizeText(body.notionOriginalPageDbId),
          normalizeText(body.notionRawMaterialsDbId),
          normalizeText(body.notionExamQuestionsDbId),
          normalizeText(body.notionOutlineDbId),
          JSON.stringify(profile),
          isActive,
          Number.isFinite(sortOrder) ? sortOrder : maxSort + 1,
        );

      const created = getCourseWithStats(db, Number(result.lastInsertRowid));
      return res.status(201).json({
        ok: true,
        course: serializeTeacherCourse(created),
      });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/teacher/courses/:id", requireTeacher, (req, res) => {
    try {
      const courseId = Number(req.params.id);
      const existing = getCourseById(db, courseId);
      if (!existing) {
        return res.status(404).json({ error: "课程不存在" });
      }

      const body = req.body || {};
      const nextName =
        body.name !== undefined ? normalizeText(body.name) : existing.name;
      if (!nextName) {
        return res.status(400).json({ error: "课程名称不能为空" });
      }

      const nextSubtitle =
        body.subtitle !== undefined
          ? normalizeText(body.subtitle)
          : existing.subtitle;
      const nextDescription =
        body.description !== undefined
          ? normalizeText(body.description)
          : existing.description;
      const nextNotionChapterDbId =
        body.notionChapterDbId !== undefined
          ? normalizeText(body.notionChapterDbId)
          : existing.notion_chapter_db_id;
      const nextNotionOriginalPageDbId =
        body.notionOriginalPageDbId !== undefined
          ? normalizeText(body.notionOriginalPageDbId)
          : existing.notion_original_page_db_id;
      const nextNotionRawMaterialsDbId =
        body.notionRawMaterialsDbId !== undefined
          ? normalizeText(body.notionRawMaterialsDbId)
          : existing.notion_raw_materials_db_id;
      const nextNotionExamQuestionsDbId =
        body.notionExamQuestionsDbId !== undefined
          ? normalizeText(body.notionExamQuestionsDbId)
          : existing.notion_exam_questions_db_id;
      const nextNotionOutlineDbId =
        body.notionOutlineDbId !== undefined
          ? normalizeText(body.notionOutlineDbId)
          : existing.notion_outline_db_id;

      const currentProfile = parseCourseProfile(existing);
      const nextProfile = normalizeNullableProfile(body.profile, currentProfile);
      const nextIsActive =
        body.isActive !== undefined
          ? Number(Boolean(body.isActive))
          : Number(existing.is_active);
      if (courseId === DEFAULT_COURSE_ID && nextIsActive === 0) {
        return res.status(400).json({ error: "默认主课程不支持停用" });
      }
      const nextSortOrder =
        body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Number(body.sortOrder)
          : Number(existing.sort_order || 0);

      db.prepare(
        `UPDATE courses
         SET name = ?,
             subtitle = ?,
             description = ?,
             notion_chapter_db_id = ?,
             notion_original_page_db_id = ?,
             notion_raw_materials_db_id = ?,
             notion_exam_questions_db_id = ?,
             notion_outline_db_id = ?,
             prompt_profile_json = ?,
             is_active = ?,
             sort_order = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
      ).run(
        nextName,
        nextSubtitle,
        nextDescription,
        nextNotionChapterDbId,
        nextNotionOriginalPageDbId,
        nextNotionRawMaterialsDbId,
        nextNotionExamQuestionsDbId,
        nextNotionOutlineDbId,
        JSON.stringify(nextProfile),
        nextIsActive,
        nextSortOrder,
        courseId,
      );

      const updated = getCourseWithStats(db, courseId);
      return res.json({
        ok: true,
        course: serializeTeacherCourse(updated),
      });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  app.get(
    "/api/teacher/courses/:id/student-access",
    requireTeacher,
    (req, res) => {
      try {
        const course = getCourseById(db, req.params.id);
        if (!course) {
          return res.status(404).json({ error: "课程不存在" });
        }
        const students = db
          .prepare(
            `SELECT users.id,
                    users.name,
                    users.phone,
                    users.class_note,
                    users.authorization_status,
                    CASE WHEN csa.student_id IS NOT NULL THEN 1 ELSE 0 END AS has_access,
                    csa.created_at AS granted_at
             FROM users
             LEFT JOIN course_student_access csa
               ON csa.course_id = ? AND csa.student_id = users.id
             WHERE users.role = 'student' AND users.authorization_status = 'approved'
             ORDER BY has_access DESC, users.created_at DESC, users.id DESC`,
          )
          .all(course.id);
        return res.json({
          ok: true,
          course: serializeTeacherCourse(getCourseWithStats(db, course.id)),
          students,
        });
      } catch (error) {
        return res.status(500).json({ error: error.message });
      }
    },
  );

  app.post(
    "/api/teacher/courses/:id/student-access/:studentId/grant",
    requireTeacher,
    (req, res) => updateCourseStudentAccess(db, req, res, "grant"),
  );

  app.post(
    "/api/teacher/courses/:id/student-access/:studentId/revoke",
    requireTeacher,
    (req, res) => updateCourseStudentAccess(db, req, res, "revoke"),
  );
}

function updateCourseStudentAccess(db, req, res, action) {
  try {
    const course = getCourseById(db, req.params.id);
    if (!course) {
      return res.status(404).json({ error: "课程不存在" });
    }
    const student = db
      .prepare(`SELECT * FROM users WHERE id = ? AND role = 'student'`)
      .get(Number(req.params.studentId));
    if (!student) {
      return res.status(404).json({ error: "学生账号不存在" });
    }
    if (action === "grant") {
      if (student.authorization_status !== "approved") {
        return res
          .status(400)
          .json({ error: "该学生账号尚未获得授权，无法加入课程" });
      }
      db.prepare(
        `INSERT OR IGNORE INTO course_student_access (course_id, student_id, granted_by)
         VALUES (?, ?, ?)`,
      ).run(course.id, student.id, req.user.id);
    } else {
      db.prepare(
        `DELETE FROM course_student_access
         WHERE course_id = ? AND student_id = ?`,
      ).run(course.id, student.id);
    }
    const accessCount =
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM course_student_access WHERE course_id = ?`,
        )
        .get(course.id)?.count || 0;
    return res.json({
      ok: true,
      courseId: course.id,
      studentId: student.id,
      hasAccess: action === "grant",
      accessCount,
    });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
}
