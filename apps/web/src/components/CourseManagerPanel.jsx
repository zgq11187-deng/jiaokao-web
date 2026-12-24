import React, { useMemo, useState } from "react";
import { BookOpen, Plus, Save, Settings2, Sparkles, Users } from "lucide-react";

const EMPTY_CREATE_FORM = {
  name: "",
  slug: "",
  subtitle: "",
  description: "",
  notionChapterDbId: "",
  notionOriginalPageDbId: "",
  notionRawMaterialsDbId: "",
  notionExamQuestionsDbId: "",
  notionOutlineDbId: "",
};

function toEditDraft(course) {
  return {
    name: course?.name || "",
    subtitle: course?.subtitle || "",
    description: course?.description || "",
    notionChapterDbId: course?.notionChapterDbId || "",
    notionOriginalPageDbId: course?.notionOriginalPageDbId || "",
    notionRawMaterialsDbId: course?.notionRawMaterialsDbId || "",
    notionExamQuestionsDbId: course?.notionExamQuestionsDbId || "",
    notionOutlineDbId: course?.notionOutlineDbId || "",
    isActive: course?.isActive !== false,
    sortOrder: String(course?.sortOrder ?? 0),
  };
}

export default function CourseManagerPanel({
  courses = [],
  selectedCourseId,
  open,
  onToggleOpen,
  busy,
  onSelectCourse,
  onCreateCsharpPreset,
  onCreateCourse,
  onUpdateCourse,
  courseAccess,
  onLoadCourseAccess,
  onToggleCourseStudent,
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [accessCourseId, setAccessCourseId] = useState(null);
  const [studentFilter, setStudentFilter] = useState("");
  const [localError, setLocalError] = useState("");

  const hasCsharp = courses.some((course) => course.slug === "csharp");

  const filteredAccessStudents = useMemo(() => {
    const list =
      Number(courseAccess?.courseId) === Number(accessCourseId)
        ? courseAccess.students || []
        : [];
    const keyword = studentFilter.trim().toLowerCase();
    if (!keyword) return list;
    return list.filter((student) =>
      [student.name, student.phone, student.class_note]
        .join(" ")
        .toLowerCase()
        .includes(keyword),
    );
  }, [courseAccess, accessCourseId, studentFilter]);

  async function handleCreateCustom(event) {
    event.preventDefault();
    setLocalError("");
    if (!createForm.name.trim() || !createForm.slug.trim()) {
      setLocalError("请填写课程名称和英文标识（slug，如 python-basics）。");
      return;
    }
    try {
      await onCreateCourse({
        name: createForm.name.trim(),
        slug: createForm.slug.trim().toLowerCase(),
        subtitle: createForm.subtitle.trim(),
        description: createForm.description.trim(),
        notionChapterDbId: createForm.notionChapterDbId.trim(),
        notionOriginalPageDbId: createForm.notionOriginalPageDbId.trim(),
        notionRawMaterialsDbId: createForm.notionRawMaterialsDbId.trim(),
        notionExamQuestionsDbId: createForm.notionExamQuestionsDbId.trim(),
        notionOutlineDbId: createForm.notionOutlineDbId.trim(),
      });
      setCreateForm(EMPTY_CREATE_FORM);
      setCreateOpen(false);
    } catch (error) {
      setLocalError(error.message);
    }
  }

  function startEdit(course) {
    setLocalError("");
    if (editingCourseId === course.id) {
      setEditingCourseId(null);
      setEditDraft(null);
      return;
    }
    setEditingCourseId(course.id);
    setEditDraft(toEditDraft(course));
  }

  async function submitEdit(event, courseId) {
    event.preventDefault();
    if (!editDraft) return;
    setLocalError("");
    try {
      await onUpdateCourse(courseId, {
        name: editDraft.name.trim(),
        subtitle: editDraft.subtitle.trim(),
        description: editDraft.description.trim(),
        notionChapterDbId: editDraft.notionChapterDbId.trim(),
        notionOriginalPageDbId: editDraft.notionOriginalPageDbId.trim(),
        notionRawMaterialsDbId: editDraft.notionRawMaterialsDbId.trim(),
        notionExamQuestionsDbId: editDraft.notionExamQuestionsDbId.trim(),
        notionOutlineDbId: editDraft.notionOutlineDbId.trim(),
        isActive: editDraft.isActive,
        sortOrder: Number(editDraft.sortOrder || 0),
      });
      setEditingCourseId(null);
      setEditDraft(null);
    } catch (error) {
      setLocalError(error.message);
    }
  }

  async function toggleAccessPanel(courseId) {
    setLocalError("");
    if (accessCourseId === courseId) {
      setAccessCourseId(null);
      setStudentFilter("");
      return;
    }
    setAccessCourseId(courseId);
    setStudentFilter("");
    await onLoadCourseAccess(courseId);
  }

  return (
    <section className="panel course-manager" id="course-manager-panel">
      <div className="panel-title">
        <BookOpen size={16} />
        <h3>课程管理</h3>
        <span>{courses.length}</span>
        <button type="button" onClick={onToggleOpen}>
          {open ? "收起" : "管理课程"}
        </button>
      </div>

      {!open ? (
        <p className="muted">
          当前共配置 {courses.length} 门课程。展开后可一键添加《C#程序设计》、配置各课程独立 Notion 数据库 ID 及管理课程级学生选课权限。
        </p>
      ) : (
        <div className="course-manager-body">
          <div className="course-manager-toolbar">
            {!hasCsharp ? (
              <button
                type="button"
                className="primary"
                onClick={onCreateCsharpPreset}
                disabled={Boolean(busy)}
              >
                <Sparkles size={15} /> 一键添加《C#程序设计》
              </button>
            ) : (
              <span className="pill">已内置《C#程序设计》预设课程</span>
            )}
            <button
              type="button"
              onClick={() => {
                setCreateOpen((prev) => !prev);
                setLocalError("");
              }}
              disabled={Boolean(busy)}
            >
              <Plus size={15} /> {createOpen ? "取消新建" : "新建自定义课程"}
            </button>
          </div>

          {localError ? <div className="error">{localError}</div> : null}

          {createOpen ? (
            <form className="course-form" onSubmit={handleCreateCustom}>
              <div className="course-form-grid">
                <label>
                  <span>课程名称 *</span>
                  <input
                    value={createForm.name}
                    onChange={(event) =>
                      setCreateForm({ ...createForm, name: event.target.value })
                    }
                    placeholder="例如：《数据结构与算法》"
                  />
                </label>
                <label>
                  <span>英文标识 slug *</span>
                  <input
                    value={createForm.slug}
                    onChange={(event) =>
                      setCreateForm({ ...createForm, slug: event.target.value })
                    }
                    placeholder="例如：data-structures"
                  />
                </label>
                <label>
                  <span>工作台副标题</span>
                  <input
                    value={createForm.subtitle}
                    onChange={(event) =>
                      setCreateForm({ ...createForm, subtitle: event.target.value })
                    }
                    placeholder="显示在侧边栏与公开页"
                  />
                </label>
                <label>
                  <span>课程简介</span>
                  <input
                    value={createForm.description}
                    onChange={(event) =>
                      setCreateForm({ ...createForm, description: event.target.value })
                    }
                    placeholder="一句话说明覆盖的核心章节"
                  />
                </label>
              </div>
              <p className="muted">Notion 5 库 ID 可全部留空，建好 Notion 库后随时点“编辑配置”补填。</p>
              <div className="course-notion-grid">
                <input
                  value={createForm.notionChapterDbId}
                  onChange={(event) =>
                    setCreateForm({ ...createForm, notionChapterDbId: event.target.value })
                  }
                  placeholder="章节库 ID（可选）"
                />
                <input
                  value={createForm.notionOriginalPageDbId}
                  onChange={(event) =>
                    setCreateForm({ ...createForm, notionOriginalPageDbId: event.target.value })
                  }
                  placeholder="原始页库 ID（可选）"
                />
                <input
                  value={createForm.notionRawMaterialsDbId}
                  onChange={(event) =>
                    setCreateForm({ ...createForm, notionRawMaterialsDbId: event.target.value })
                  }
                  placeholder="原始资料库 ID（可选）"
                />
                <input
                  value={createForm.notionExamQuestionsDbId}
                  onChange={(event) =>
                    setCreateForm({ ...createForm, notionExamQuestionsDbId: event.target.value })
                  }
                  placeholder="真题库 ID（可选）"
                />
                <input
                  value={createForm.notionOutlineDbId}
                  onChange={(event) =>
                    setCreateForm({ ...createForm, notionOutlineDbId: event.target.value })
                  }
                  placeholder="大纲库 ID（可选）"
                />
              </div>
              <button type="submit" className="primary" disabled={Boolean(busy)}>
                <Plus size={15} /> 创建课程
              </button>
            </form>
          ) : null}

          <div className="course-list">
            {courses.map((course) => {
              const isCurrent = Number(course.id) === Number(selectedCourseId);
              const isEditing = editingCourseId === course.id;
              const isManagingAccess = accessCourseId === course.id;
              const notionConfiguredCount = [
                course.notionChapterDbId,
                course.notionOriginalPageDbId,
                course.notionRawMaterialsDbId,
                course.notionExamQuestionsDbId,
                course.notionOutlineDbId,
              ].filter(Boolean).length;

              return (
                <article
                  key={course.id}
                  className={`course-card ${isCurrent ? "is-current" : ""}`}
                >
                  <div className="course-card-head">
                    <div>
                      <div className="course-card-title-row">
                        <strong>{course.name}</strong>
                        <code className="course-slug">{course.slug}</code>
                        <span className="pill">
                          {course.isActive ? "已启用" : "已停用"}
                        </span>
                        {isCurrent ? <span className="pill pill-active">当前选中</span> : null}
                      </div>
                      <p className="muted">
                        {course.subtitle || "未填写副标题"} · {course.chapterCount ?? 0} 章 · 已选课 {course.studentCount ?? 0} 人 · Notion 已配 {notionConfiguredCount}/5 库
                      </p>
                    </div>
                    <div className="course-card-actions">
                      {!isCurrent ? (
                        <button
                          type="button"
                          onClick={() => onSelectCourse(course.id)}
                          disabled={Boolean(busy)}
                        >
                          切到此课
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => startEdit(course)}
                        disabled={Boolean(busy)}
                      >
                        <Settings2 size={14} /> {isEditing ? "收起编辑" : "编辑配置"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAccessPanel(course.id)}
                        disabled={Boolean(busy)}
                      >
                        <Users size={14} /> {isManagingAccess ? "收起选课" : "选课学生"}
                      </button>
                    </div>
                  </div>

                  {isEditing && editDraft ? (
                    <form
                      className="course-form course-edit-form"
                      onSubmit={(event) => submitEdit(event, course.id)}
                    >
                      <div className="course-form-grid">
                        <label>
                          <span>课程名称</span>
                          <input
                            value={editDraft.name}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, name: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          <span>排序权重</span>
                          <input
                            type="number"
                            value={editDraft.sortOrder}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, sortOrder: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          <span>工作台副标题</span>
                          <input
                            value={editDraft.subtitle}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, subtitle: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          <span>课程简介</span>
                          <input
                            value={editDraft.description}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, description: event.target.value })
                            }
                          />
                        </label>
                      </div>

                      <div className="course-notion-grid">
                        <label>
                          <span>Notion 章节库 ID</span>
                          <input
                            value={editDraft.notionChapterDbId}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                notionChapterDbId: event.target.value,
                              })
                            }
                            placeholder="留空则不同步 Notion 章节库"
                          />
                        </label>
                        <label>
                          <span>Notion 原始页库 ID</span>
                          <input
                            value={editDraft.notionOriginalPageDbId}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                notionOriginalPageDbId: event.target.value,
                              })
                            }
                            placeholder="可选"
                          />
                        </label>
                        <label>
                          <span>Notion 原始资料库 ID</span>
                          <input
                            value={editDraft.notionRawMaterialsDbId}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                notionRawMaterialsDbId: event.target.value,
                              })
                            }
                            placeholder="可选"
                          />
                        </label>
                        <label>
                          <span>Notion 真题库 ID</span>
                          <input
                            value={editDraft.notionExamQuestionsDbId}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                notionExamQuestionsDbId: event.target.value,
                              })
                            }
                            placeholder="可选"
                          />
                        </label>
                        <label>
                          <span>Notion 大纲库 ID</span>
                          <input
                            value={editDraft.notionOutlineDbId}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                notionOutlineDbId: event.target.value,
                              })
                            }
                            placeholder="可选"
                          />
                        </label>
                      </div>

                      <div className="course-edit-footer">
                        <label className="course-checkbox">
                          <input
                            type="checkbox"
                            checked={editDraft.isActive}
                            disabled={Number(course.id) === 1}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, isActive: event.target.checked })
                            }
                          />
                          <span>
                            {Number(course.id) === 1
                              ? "启用中（默认主课程不可停用）"
                              : "启用课程（停用后学生端与公开主页不显示）"}
                          </span>
                        </label>
                        <button type="submit" className="primary" disabled={Boolean(busy)}>
                          <Save size={15} /> 保存课程配置
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {isManagingAccess ? (
                    <div className="course-access-box">
                      <div className="course-access-head">
                        <strong>《{course.name.replace(/[《》]/g, "")}》选课学生权限</strong>
                        <input
                          type="text"
                          value={studentFilter}
                          onChange={(event) => setStudentFilter(event.target.value)}
                          placeholder="按姓名、手机号或班级筛选已审批学生"
                        />
                      </div>
                      {filteredAccessStudents.length ? (
                        <div className="course-access-list">
                          {filteredAccessStudents.map((student) => {
                            const hasAccess = Number(student.has_access) === 1;
                            return (
                              <div key={student.id} className="course-access-row">
                                <div>
                                  <strong>{student.name}</strong>
                                  <span>
                                    {student.phone} · {student.class_note || "未填写班级"} ·{" "}
                                    {hasAccess ? "已加入本课程" : "未加入本课程"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className={hasAccess ? "" : "primary"}
                                  onClick={() =>
                                    onToggleCourseStudent(course.id, student.id, !hasAccess)
                                  }
                                  disabled={Boolean(busy)}
                                >
                                  {hasAccess ? "移出课程" : "加入课程"}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="muted">暂无匹配的已审批学生账号。</p>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
