import React from "react";
import { BookOpen, Settings2 } from "lucide-react";

export default function CourseSwitcher({
  courses = [],
  selectedCourseId,
  onSelectCourse,
  isTeacher = false,
  onOpenManager,
  disabled = false,
}) {
  const currentCourse =
    courses.find((course) => Number(course.id) === Number(selectedCourseId)) ||
    courses[0] ||
    null;

  if (!courses.length) {
    return (
      <section className="course-switcher">
        <div className="course-switcher-head">
          <span>当前课程</span>
        </div>
        <p className="muted course-switcher-empty">
          {isTeacher ? "暂无课程，请先创建课程。" : "当前账号暂未分配课程，请联系老师授权。"}
        </p>
      </section>
    );
  }

  const canSwitch = isTeacher || courses.length > 1;

  return (
    <section className="course-switcher" aria-label="课程切换">
      <div className="course-switcher-head">
        <label htmlFor="sidebar-course-select">
          <BookOpen size={14} /> 当前课程
        </label>
        {isTeacher && onOpenManager ? (
          <button
            type="button"
            className="course-manage-trigger"
            onClick={onOpenManager}
            disabled={disabled}
          >
            <Settings2 size={13} /> 管理课程
          </button>
        ) : null}
      </div>

      {canSwitch ? (
        <select
          id="sidebar-course-select"
          className="course-select"
          aria-label="切换课程"
          value={currentCourse ? String(currentCourse.id) : ""}
          onChange={(event) => onSelectCourse(Number(event.target.value))}
          disabled={disabled}
        >
          {courses.map((course) => (
            <option key={course.id} value={String(course.id)}>
              {course.name}
              {course.isActive === false ? "（已停用）" : ""}
            </option>
          ))}
        </select>
      ) : (
        <div className="course-static-badge">
          <strong>{currentCourse?.name}</strong>
        </div>
      )}

      {currentCourse ? (
        <p className="course-switcher-meta">
          {isTeacher
            ? `${currentCourse.chapterCount ?? 0} 章 · ${currentCourse.studentCount ?? 0} 名学生`
            : currentCourse.subtitle || "已授权课程"}
        </p>
      ) : null}
    </section>
  );
}
