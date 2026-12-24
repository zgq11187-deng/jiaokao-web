export const COURSE_STORAGE_KEY = "jiaokao.selectedCourseId";

export function resolveInitialCourseId({
  courses = [],
  search = "",
  storedCourseId = null,
} = {}) {
  const list = Array.isArray(courses) ? courses : [];
  if (!list.length) return null;

  const params = new URLSearchParams(search || "");
  const queryValue = String(
    params.get("course") || params.get("courseId") || "",
  )
    .trim()
    .toLowerCase();

  if (queryValue) {
    const byQuery = list.find(
      (course) =>
        String(course.id) === queryValue ||
        String(course.slug || "").toLowerCase() === queryValue,
    );
    if (byQuery) return Number(byQuery.id);
  }

  const stored = Number(storedCourseId || 0);
  if (stored > 0) {
    const byStored = list.find((course) => Number(course.id) === stored);
    if (byStored) return Number(byStored.id);
  }

  const firstActive = list.find((course) => course.isActive !== false);
  return Number((firstActive || list[0]).id);
}

export function buildCourseQuery({ courseId, chapterId, limit } = {}) {
  const params = new URLSearchParams();
  if (courseId) params.set("courseId", String(courseId));
  if (chapterId) params.set("chapterId", String(chapterId));
  if (limit) params.set("limit", String(limit));
  const query = params.toString();
  return query ? `?${query}` : "";
}
