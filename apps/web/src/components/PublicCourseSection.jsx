import React, { useEffect, useState } from "react";
import { BookOpen, UserCheck } from "lucide-react";

export default function PublicCourseSection({ navigateTo, user }) {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/public/courses")
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.courses)) {
          setCourses(data.courses);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && !courses.length) return null;
  if (!courses.length) return null;

  const isApprovedStudent =
    user?.role === "student" && user?.authorizationStatus === "approved";

  return (
    <section className="public-section" id="courses">
      <div className="public-section-title">
        <span>多课程教考底座</span>
        <h2>当前开设课程</h2>
      </div>
      <div className="public-courses-grid">
        {courses.map((course) => {
          const questionTypes = Array.isArray(course.profile?.questionTypes)
            ? course.profile.questionTypes
            : [];
          const studentTarget = isApprovedStudent
            ? `/student?course=${encodeURIComponent(course.slug)}`
            : `/login?role=student&course=${encodeURIComponent(course.slug)}`;

          return (
            <article key={course.id} className="public-course-card">
              <div className="public-course-head">
                <span className="pill">{course.profile?.examTrack || "计算机核心课"}</span>
                <code>{course.slug}</code>
              </div>
              <h3>{course.name}</h3>
              <p className="public-course-desc">
                {course.description || course.subtitle || "系统章节讲义、题库训练与 AI 助学工作台。"}
              </p>
              {questionTypes.length ? (
                <div className="public-course-tags" aria-label="支持题型">
                  {questionTypes.slice(0, 6).map((type) => (
                    <span key={type} className="course-type-tag">
                      {type}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="public-course-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => navigateTo(`/trial?courseId=${course.id}`)}
                >
                  <BookOpen size={15} /> 试用该课
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(studentTarget)}
                >
                  <UserCheck size={15} /> 进入学习
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
