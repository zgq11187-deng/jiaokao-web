import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  FileText,
  Layers,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import "./styles.css";
import ChapterImage from "./ChapterImage.jsx";
import { parseChapterImage } from "./chapter-image-markdown.js";
import CourseSwitcher from "./components/CourseSwitcher.jsx";
import CourseManagerPanel from "./components/CourseManagerPanel.jsx";
import PublicCourseSection from "./components/PublicCourseSection.jsx";
import {
  COURSE_STORAGE_KEY,
  buildCourseQuery,
  resolveInitialCourseId,
} from "./course-selection.js";
import featureMockExam from "./assets/trial-features/mock-exam.png";
import featurePractice from "./assets/trial-features/practice.png";
import featureResources from "./assets/trial-features/resources.png";
import featureTeacherAuthorization from "./assets/trial-features/teacher-authorization.svg";
import featureTeaching from "./assets/trial-features/teaching.png";
import featureWrongQuestions from "./assets/trial-features/wrong-questions.png";
import awardNationalSecond from "./assets/awards/national-second-prize-2026.jpg";
import awardProvincialFirst from "./assets/awards/provincial-first-prize-2026.jpg";

const API = "";
const CODEX_AGENT_VISIBLE_STORAGE_KEY = "jiaokao.codexAgentVisible";
let mermaidPromise = null;

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((module) => {
      const mermaid = module.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "default",
      });
      return mermaid;
    });
  }
  return mermaidPromise;
}

const emptyAuthForm = {
  name: "",
  phone: "",
  password: "",
  classNote: "",
};

function App() {
  const [user, setUser] = useState(null);
  const [needsTeacherSetup, setNeedsTeacherSetup] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState(emptyAuthForm);
  const [authLoading, setAuthLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  const [courseManagerOpen, setCourseManagerOpen] = useState(false);
  const [courseAccess, setCourseAccess] = useState({ courseId: null, students: [] });
  const [chapters, setChapters] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [applications, setApplications] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [studentChapterListOpen, setStudentChapterListOpen] = useState(false);
  const [teacherChapterListOpen, setTeacherChapterListOpen] = useState(true);
  const [showArchivedChapters, setShowArchivedChapters] = useState(false);
  const [chapterSortMode, setChapterSortMode] = useState("number");
  const [chapterSearchIndex, setChapterSearchIndex] = useState("");
  const [editingChapterOrder, setEditingChapterOrder] = useState(null);
  const [title, setTitle] = useState("");
  const [chapterNo, setChapterNo] = useState("");
  const [sectionNo, setSectionNo] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [syncNotice, setSyncNotice] = useState("");
  const [chapterAccess, setChapterAccess] = useState({ chapterId: null, students: [] });
  const [chapterAccessFilter, setChapterAccessFilter] = useState("");
  const [routePath, setRoutePath] = useState(() => window.location.pathname || "/");
  const [routeSearch, setRouteSearch] = useState(() => window.location.search || "");

  const selected = useMemo(
    () => chapters.find((chapter) => chapter.id === selectedId) || null,
    [chapters, selectedId],
  );
  const currentCourse = useMemo(
    () =>
      courses.find((course) => Number(course.id) === Number(selectedCourseId)) ||
      courses[0] ||
      null,
    [courses, selectedCourseId],
  );
  const latestTeaching = detail?.teachingPages?.[0] || null;
  const isTeacher = user?.role === "teacher";
  const isAuthorized = isTeacher || user?.authorizationStatus === "approved";
  const visibleChapters = useMemo(
    () =>
      isTeacher && !showArchivedChapters
        ? chapters.filter((chapter) => Number(chapter.notion_archived) !== 1)
        : chapters,
    [chapters, isTeacher, showArchivedChapters],
  );
  const sortedChapters = useMemo(() => {
    const sorted = [...visibleChapters];

    switch (chapterSortMode) {
      case "number":
        return sorted.sort((a, b) => {
          const aChapter = parseInt(a.chapter_no || "0") || 0;
          const bChapter = parseInt(b.chapter_no || "0") || 0;
          if (aChapter !== bChapter) return aChapter - bChapter;
          const aSection = parseInt(a.section_no || "0") || 0;
          const bSection = parseInt(b.section_no || "0") || 0;
          return aSection - bSection;
        });
      case "name-asc":
        return sorted.sort((a, b) => a.title.localeCompare(b.title, "zh-CN"));
      case "name-desc":
        return sorted.sort((a, b) => b.title.localeCompare(a.title, "zh-CN"));
      case "time-asc":
        return sorted.sort((a, b) => a.id - b.id);
      case "time-desc":
        return sorted.sort((a, b) => b.id - a.id);
      default:
        return sorted;
    }
  }, [visibleChapters, chapterSortMode]);

  const filteredChapters = useMemo(() => {
    if (!chapterSearchIndex.trim()) return sortedChapters;
    const searchText = chapterSearchIndex.trim().toLowerCase();
    return sortedChapters.filter((chapter) => {
      const title = (chapter.title || "").toLowerCase();
      const chapterNo = chapter.chapter_no || "";
      const sectionNo = chapter.section_no || "";
      const chapterInfo = `第${chapterNo}章第${sectionNo}节`.toLowerCase();
      return title.includes(searchText) || chapterInfo.includes(searchText);
    });
  }, [sortedChapters, chapterSearchIndex]);
  const selectedListedChapter = filteredChapters.find(
    (chapter) => chapter.id === selectedId,
  );
  const workspaceTitle = isTeacher
    ? selected?.title || "请选择或新建章节"
    : studentPageTitle(routePath, selected);
  const authRole = new URLSearchParams(routeSearch).get("role") || "";

  useEffect(() => {
    loadMe();
  }, []);

  useEffect(() => {
    if (authRole === "teacher" && authMode === "register") {
      setAuthMode("login");
    }
  }, [authRole, authMode]);

  useEffect(() => {
    if (!user || routePath !== "/login") return;
    const targetCourse = new URLSearchParams(routeSearch).get("course");
    const targetQuery = targetCourse
      ? `?course=${encodeURIComponent(targetCourse)}`
      : "";
    if (user.role === "teacher") {
      navigateTo(`/teacher${targetQuery}`);
    } else if (user.authorizationStatus === "approved") {
      navigateTo(`/student${targetQuery}`);
    }
  }, [user?.id, user?.role, user?.authorizationStatus, routePath, routeSearch]);

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(window.location.pathname || "/");
      setRouteSearch(window.location.search || "");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (isAuthorized) {
      loadCourses();
    } else {
      setCourses([]);
      setSelectedCourseId(null);
      setCoursesLoaded(false);
    }
    if (isTeacher) {
      loadApplications();
      loadStudents();
      loadTeachers();
    }
  }, [user?.id, user?.authorizationStatus]);

  useEffect(() => {
    if (!isAuthorized || !coursesLoaded) return;
    if (!selectedCourseId) {
      setChapters([]);
      setSelectedId(null);
      setDetail(null);
      return;
    }
    try {
      localStorage.setItem(COURSE_STORAGE_KEY, String(selectedCourseId));
    } catch {}
    loadChapters(selectedCourseId);
  }, [isAuthorized, coursesLoaded, selectedCourseId]);

  useEffect(() => {
    if (!chapters.length || isTeacher) return;
    const routeChapterId = chapterIdFromPath(routePath);
    if (routeChapterId && chapters.some((chapter) => chapter.id === routeChapterId)) {
      setSelectedId(routeChapterId);
    } else if (!selectedId && chapters.length) {
      setSelectedId(chapters[0].id);
    }
  }, [chapters, routePath, isTeacher]);

  useEffect(() => {
    if (
      !isTeacher ||
      showArchivedChapters ||
      !selected ||
      Number(selected.notion_archived) !== 1
    ) {
      return;
    }
    const nextChapter = sortedChapters[0] || null;
    setSelectedId(nextChapter?.id || null);
    if (!nextChapter) setDetail(null);
  }, [isTeacher, showArchivedChapters, selected?.id, selected?.notion_archived, sortedChapters]);

  useEffect(() => {
    if (selectedId && isAuthorized) loadDetail(selectedId);
    if (selectedId && isTeacher) {
      loadChapterAccess(selectedId);
    } else {
      setChapterAccess({ chapterId: null, students: [] });
      setChapterAccessFilter("");
    }
  }, [selectedId, user?.authorizationStatus, isTeacher]);

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      if (response.status === 401) setUser(null);
      throw new Error(data.error || `请求失败: ${response.status}`);
    }
    return data;
  }

  async function loadMe() {
    setAuthLoading(true);
    try {
      const data = await request("/api/auth/me");
      setUser(data.user || null);
      setNeedsTeacherSetup(Boolean(data.needsTeacherSetup));
      if (data.needsTeacherSetup) setAuthMode("setup");
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    const path =
      authMode === "setup"
        ? "/api/auth/bootstrap-teacher"
        : authMode === "register"
          ? "/api/auth/register"
          : "/api/auth/login";
    await withBusy(authMode === "login" ? "登录" : "提交", async () => {
      const data = await request(path, {
        method: "POST",
        body: JSON.stringify(authForm),
      });
      setUser(data.user);
      setAuthForm(emptyAuthForm);
      setNeedsTeacherSetup(false);
      if (data.user?.role === "teacher") {
        navigateTo("/teacher");
      } else if (data.user?.authorizationStatus === "approved") {
        navigateTo("/student");
      }
    });
  }

  async function logout() {
    await withBusy("退出登录", async () => {
      await request("/api/auth/logout", { method: "POST" });
      setUser(null);
      setChapters([]);
      setSelectedId(null);
      setDetail(null);
      setApplications([]);
      setCourses([]);
      setSelectedCourseId(null);
      setCoursesLoaded(false);
      setCourseAccess({ courseId: null, students: [] });
      setStudents([]);
      setTeachers([]);
      await loadMe();
      navigateTo("/");
    });
  }

  async function loadCourses(preferredCourseId = null) {
    const data = await request("/api/courses");
    const list = data.courses || [];
    setCourses(list);
    let stored = null;
    try {
      stored = localStorage.getItem(COURSE_STORAGE_KEY);
    } catch {}
    const nextCourseId = resolveInitialCourseId({
      courses: list,
      search: window.location.search || routeSearch,
      storedCourseId: preferredCourseId || selectedCourseId || stored,
    });
    setSelectedCourseId(nextCourseId);
    setCoursesLoaded(true);
    return { courses: list, selectedCourseId: nextCourseId };
  }

  function handleSelectCourse(nextCourseId) {
    const parsed = Number(nextCourseId);
    if (!parsed || parsed === Number(selectedCourseId)) return;
    setError("");
    setSyncNotice("");
    setSelectedId(null);
    setDetail(null);
    setChapterAccess({ chapterId: null, students: [] });
    setChapterSearchIndex("");
    setSelectedCourseId(parsed);
    if (!isTeacher && routePath.startsWith("/chapters/")) {
      navigateTo("/student");
    }
  }

  function openCourseManagerPanel() {
    setCourseManagerOpen(true);
    window.requestAnimationFrame(() => {
      document
        .getElementById("course-manager-panel")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function createCsharpPresetCourse() {
    await withBusy("一键添加《C#程序设计》课程", async () => {
      const data = await request("/api/teacher/courses", {
        method: "POST",
        body: JSON.stringify({ preset: "csharp" }),
      });
      await loadCourses(data.course.id);
      setSyncNotice(`已创建并切换到 ${data.course.name}，可开始新建章节或配置 Notion 5 库 ID。`);
    });
  }

  async function createCustomCourse(payload) {
    await withBusy("新建课程", async () => {
      const data = await request("/api/teacher/courses", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      await loadCourses(data.course.id);
      setSyncNotice(`已创建并切换到 ${data.course.name}。`);
    });
  }

  async function updateCourseConfig(courseId, payload) {
    await withBusy("保存课程配置", async () => {
      const data = await request(`/api/teacher/courses/${courseId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await loadCourses(selectedCourseId);
      setSyncNotice(`已保存 ${data.course.name} 配置。`);
    });
  }

  async function loadCourseAccess(courseId) {
    if (!courseId) {
      setCourseAccess({ courseId: null, students: [] });
      return;
    }
    const data = await request(`/api/teacher/courses/${courseId}/student-access`);
    setCourseAccess({
      courseId,
      students: data.students || [],
    });
  }

  async function setCourseStudentAccess(courseId, studentId, grant) {
    await withBusy(grant ? "将学生加入课程" : "将学生移出课程", async () => {
      const action = grant ? "grant" : "revoke";
      await request(
        `/api/teacher/courses/${courseId}/student-access/${studentId}/${action}`,
        { method: "POST" },
      );
      await loadCourseAccess(courseId);
      await loadCourses(selectedCourseId);
    });
  }

  async function loadChapters(courseIdOverride = selectedCourseId) {
    setError("");
    setSyncNotice("");
    const query = buildCourseQuery({ courseId: courseIdOverride });
    const data = await request(`/api/chapters${query}`);
    const nextChapters = data.chapters || [];
    setChapters(nextChapters);
    if (data.syncWarning) {
      if (nextChapters.length) {
        setSyncNotice("Notion 章节库暂时连接失败，已显示上次同步到本地的章节。");
      } else {
        setError(data.syncWarning);
      }
    }
    const routeChapterId = chapterIdFromPath(routePath);
    if (routeChapterId && nextChapters.some((chapter) => chapter.id === routeChapterId)) {
      setSelectedId(routeChapterId);
    } else if (nextChapters.some((chapter) => chapter.id === selectedId)) {
      // Keep the current selection when it still exists after refresh.
    } else if (nextChapters.length) {
      setSelectedId(nextChapters[0].id);
      if (!isTeacher && routePath.startsWith("/chapters/")) {
        navigateTo(`/chapters/${nextChapters[0].id}`);
      }
    } else {
      setSelectedId(null);
      setDetail(null);
    }
  }

  async function syncChaptersFromNotion() {
    await withBusy("同步 Notion 章节列表", async () => {
      const data = await request("/api/teacher/sync-chapters-from-notion", {
        method: "POST",
        body: JSON.stringify({ courseId: selectedCourseId || 1 }),
      });
      setChapters(data.chapters || []);
      setShowArchivedChapters(false);
      await loadCourses(selectedCourseId);
      const result = data.syncResult;
      if (result) {
        setSyncNotice(
          `Notion 章节列表同步完成：新增 ${result.created || 0}，更新 ${result.updated || 0}，标题绑定 ${result.titleBound || 0}，归档 ${result.archived || 0}，恢复 ${result.restored || 0}，保留本地章节 ${result.kept || 0}，同名跳过 ${result.skippedTitleAmbiguous || 0}，跳过无效页面 ${result.skippedInvalid || 0}。归档章节的数据仍保留，可通过“显示已归档”查看。`,
        );
      }
    });
  }

  async function syncCurrentTeachingPageFromNotion() {
    if (!selectedId) {
      setError("请选择章节");
      return;
    }
    await withBusy("同步当前章节教学页", async () => {
      const data = await request(`/api/teacher/chapters/${selectedId}/sync-teaching-page-from-notion`, {
        method: "POST",
      });
      const labels = {
        teachingCreated: "已新增当前章节教学页",
        teachingUpdated: "已更新当前章节教学页",
        teachingSkipped: "当前 Notion 章节正文为空或过短，已跳过",
        teachingFailed: "当前章节教学页同步失败，请查看生成日志",
      };
      const stats = data.imageStats;
      setSyncNotice([
        labels[data.action] || "当前章节教学页同步完成。",
        stats ? `图片：发现 ${stats.found}，下载 ${stats.downloaded}，复用 ${stats.reused}，失败 ${stats.failed}。` : "",
        ...(data.warnings || []),
      ].filter(Boolean).join(" "));
      await loadDetail();
    });
  }

  async function cleanupDuplicateQuestions() {
    if (!selectedId) {
      setError("请选择章节");
      return;
    }
    await withBusy("清理当前章节重复题", async () => {
      const data = await request(`/api/chapters/${selectedId}/cleanup-duplicate-questions`, {
        method: "POST",
      });
      setSyncNotice(
        `当前章节重复题清理完成：处理 ${data.groups || 0} 组，修正题型 ${data.typeCorrected || 0}，合并 ${data.merged || 0}，删除 ${data.deleted || 0}，保留历史 ${data.retained || 0}。`,
      );
      await loadDetail();
    });
  }

  async function createTeacherQuestion(chapterId, payload) {
    await request(`/api/teacher/chapters/${chapterId}/questions`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadDetail(chapterId);
  }

  async function updateTeacherQuestion(questionId, payload) {
    await request(`/api/teacher/questions/${questionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    await loadDetail();
  }

  async function archiveTeacherQuestion(questionId) {
    await request(`/api/teacher/questions/${questionId}/archive`, { method: "POST" });
    await loadDetail();
  }

  async function restoreTeacherQuestion(questionId) {
    await request(`/api/teacher/questions/${questionId}/restore`, { method: "POST" });
    await loadDetail();
  }

  async function loadApplications() {
    if (!isTeacher) return;
    const data = await request("/api/teacher/applications");
    setApplications(data.applications || []);
  }

  async function loadStudents() {
    if (!isTeacher) return;
    const data = await request("/api/teacher/students");
    setStudents(data.students || []);
  }

  async function loadTeachers() {
    if (!isTeacher) return;
    const data = await request("/api/teacher/teachers");
    setTeachers(data.teachers || []);
  }

  async function reviewApplication(id, action) {
    await withBusy(action === "approve" ? "通过申请" : "拒绝申请", async () => {
      await request(`/api/teacher/applications/${id}/${action}`, {
        method: "POST",
        body:
          action === "approve" && selectedCourseId
            ? JSON.stringify({ courseIds: [selectedCourseId] })
            : undefined,
      });
      await loadApplications();
      await loadStudents();
      if (selectedCourseId) await loadCourses(selectedCourseId);
    });
  }

  async function createStudentAccount(studentForm) {
    await withBusy("添加学生账号", async () => {
      await request("/api/teacher/students", {
        method: "POST",
        body: JSON.stringify({
          ...studentForm,
          ...(selectedCourseId ? { courseIds: [selectedCourseId] } : {}),
        }),
      });
      await loadApplications();
      await loadStudents();
      if (selectedCourseId) await loadCourses(selectedCourseId);
    });
  }

  async function createTeacherAccount(teacherForm) {
    await withBusy("添加老师账号", async () => {
      await request("/api/teacher/teachers", {
        method: "POST",
        body: JSON.stringify(teacherForm),
      });
      await loadTeachers();
    });
  }

  async function changeOwnPassword(passwordForm) {
    await withBusy("修改密码", async () => {
      await request("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify(passwordForm),
      });
      window.alert("密码已修改，请使用新密码重新登录。");
      setUser(null);
      setChapters([]);
      setSelectedId(null);
      setDetail(null);
      setApplications([]);
      setStudents([]);
      setTeachers([]);
      setAuthMode("login");
      await loadMe();
    });
  }

  async function resetStudentPassword(id, password) {
    await withBusy("重置学生密码", async () => {
      await request(`/api/teacher/students/${id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      await loadStudents();
      setSyncNotice("学生密码已重置，该学生需要使用新密码重新登录。");
    });
  }

  async function resetTeacherPassword(id, password) {
    await withBusy("重置老师密码", async () => {
      await request(`/api/teacher/teachers/${id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      await loadTeachers();
      setSyncNotice("老师密码已重置，该老师需要使用新密码重新登录。");
    });
  }

  async function updateStudentAccess(id, action) {
    await withBusy(action === "authorize" ? "开放权限" : "收回权限", async () => {
      await request(`/api/teacher/students/${id}/${action}`, { method: "POST" });
      await loadStudents();
      await loadApplications();
    });
  }

  async function deleteStudent(id) {
    const confirmed = window.confirm("删除后该学生账号和学习/答题记录将被移除，确定删除吗？");
    if (!confirmed) return;
    await withBusy("删除学生", async () => {
      await request(`/api/teacher/students/${id}`, { method: "DELETE" });
      await loadStudents();
      await loadApplications();
    });
  }

  async function updateChapterVisibility(chapterId, visible) {
    await withBusy(visible ? "开放章节" : "隐藏章节", async () => {
      await request(
        `/api/teacher/chapters/${chapterId}/${visible ? "show-to-students" : "hide-from-students"}`,
        { method: "POST" },
      );
      await loadChapters();
      if (selectedId) await loadDetail(selectedId);
    });
  }

  async function loadChapterAccess(chapterId) {
    if (!chapterId) {
      setChapterAccess({ chapterId: null, students: [] });
      return;
    }
    try {
      const data = await request(`/api/teacher/chapters/${chapterId}/student-access`);
      setChapterAccess({ chapterId, students: data.students || [] });
    } catch (err) {
      setError(err.message);
      setChapterAccess({ chapterId, students: [] });
    }
  }

  async function setChapterStudentAccess(chapterId, studentId, hasAccess) {
    const action = hasAccess ? "grant" : "revoke";
    await withBusy(hasAccess ? "开放给学生" : "取消授权", async () => {
      await request(
        `/api/teacher/chapters/${chapterId}/student-access/${studentId}/${action}`,
        { method: "POST" },
      );
      await loadChapterAccess(chapterId);
      await loadChapters();
    });
  }

  async function updateChapterOrder(chapterId, chapterNo, sectionNo) {
    await withBusy("更新章节序号", async () => {
      await request(`/api/teacher/chapters/${chapterId}/order`, {
        method: "PATCH",
        body: JSON.stringify({ chapterNo, sectionNo }),
      });
      await loadChapters();
      setEditingChapterOrder(null);
    });
  }

  async function loadDetail(id = selectedId) {
    if (!id) return;
    const data = await request(`/api/chapters/${id}`);
    setDetail(data);
  }

  async function createChapter() {
    if (!title.trim()) {
      setError("请输入章节标题");
      return;
    }
    await withBusy("新建章节", async () => {
      const data = await request("/api/chapters", {
        method: "POST",
        body: JSON.stringify({
          courseId: selectedCourseId || 1,
          title,
          chapterNo,
          sectionNo,
        }),
      });
      setTitle("");
      setChapterNo("");
      setSectionNo("");
      await loadChapters(selectedCourseId);
      await loadCourses(selectedCourseId);
      setSelectedId(data.chapter.id);
      if (data.warning) setSyncNotice(data.warning);
    });
  }

  async function uploadRawPage() {
    if (!selectedId || !files.length) {
      setError("请选择章节并上传文件");
      return;
    }
    await withBusy("Qwen 生成原始页面", async () => {
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
      form.append("title", selected.title);
      await request(`/api/chapters/${selectedId}/raw-pages/from-file`, {
        method: "POST",
        body: form,
      });
      setFiles([]);
      await loadDetail();
    });
  }

  async function createLecturePage() {
    if (!selectedId || !selected) {
      setError("请选择章节");
      return;
    }
    await withBusy("创建 Notion 讲义页", async () => {
      await request("/api/raw-materials/create-lecture-page", {
        method: "POST",
        body: JSON.stringify({
          chapterId: selectedId,
          pageTitle: selected.title,
          chapterUrl: selected.notion_page_id || "",
        }),
      });
      await loadDetail();
    });
  }

  async function runStep(step, label) {
    if (!selectedId) return;
    await withBusy(label, async () => {
      const data = await request(`/api/chapters/${selectedId}/${step}`, { method: "POST" });
      if (step === "import-teaching-questions") {
        setSyncNotice(formatTeachingQuestionImportNotice(data));
      }
      await loadDetail();
      await loadChapters();
    });
  }

  async function submitQuestionAttempt(questionId, selectedAnswer, mode = "practice") {
    return request(`/api/questions/${questionId}/attempt`, {
      method: "POST",
      body: JSON.stringify({ selectedAnswer, mode }),
    });
  }

  async function loadWrongQuestions(chapterId = selectedId) {
    const query = buildCourseQuery({
      courseId: selectedCourseId,
      chapterId,
    });
    return request(`/api/student/wrong-questions${query}`);
  }

  async function loadMockQuestions(chapterId = selectedId) {
    const query = buildCourseQuery({
      courseId: selectedCourseId,
      chapterId,
      limit: 12,
    });
    return request(`/api/mock-exam/questions${query}`);
  }

  async function submitMockExam(answers) {
    return request("/api/mock-exam/submit", {
      method: "POST",
      body: JSON.stringify({ answers }),
    });
  }

  async function scanNotionTriggers() {
    await withBusy("扫描 Notion 触发项", async () => {
      await request("/api/notion-agent/scan-triggers", {
        method: "POST",
        body: JSON.stringify({ courseId: selectedCourseId || 1 }),
      });
      await loadChapters(selectedCourseId);
      if (selectedId) await loadDetail();
    });
  }

  async function withBusy(label, fn) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  function exportFile(kind) {
    if (!selectedId) return;
    window.location.href = `${API}/api/chapters/${selectedId}/export/${kind}`;
  }

  function navigateTo(path) {
    if (path === `${routePath}${routeSearch}`) return;
    window.history.pushState({}, "", path);
    setRoutePath(window.location.pathname || "/");
    setRouteSearch(window.location.search || "");
  }

  function selectChapter(chapterId, nextPath) {
    setSelectedId(chapterId);
    if (!isTeacher) {
      setStudentChapterListOpen(false);
      navigateTo(nextPath || `/chapters/${chapterId}`);
    }
  }

  if (authLoading) {
    return <FullPageMessage icon={<Loader2 className="spin" />} title="正在检查登录状态" />;
  }

  if (routePath === "/") {
    return <PublicHome navigateTo={navigateTo} user={user} />;
  }

  if (routePath === "/trial") {
    return (
      <PublicTrialPage
        navigateTo={navigateTo}
        user={user}
        routeSearch={routeSearch}
      />
    );
  }

  if (!user) {
    return (
      <AuthScreen
        mode={authMode}
        setMode={setAuthMode}
        form={authForm}
        setForm={setAuthForm}
        onSubmit={submitAuth}
        busy={busy}
        error={error}
        needsTeacherSetup={needsTeacherSetup}
        role={authRole}
        navigateTo={navigateTo}
      />
    );
  }

  if (user.role === "student" && user.authorizationStatus !== "approved") {
    return (
      <FullPageMessage
        icon={<ShieldCheck />}
        title={user.authorizationStatus === "rejected" ? "申请暂未通过" : "等待老师审核"}
        description={
          user.authorizationStatus === "rejected"
            ? "你的申请暂未通过，请联系老师确认信息。"
            : "你的访问申请已提交，请等待老师审核。审核通过后可查看课程章节。"
        }
        action={<button onClick={logout}><LogOut size={16} /> 退出登录</button>}
      />
    );
  }

  if (routePath === "/teacher" && user.role !== "teacher") {
    return (
      <FullPageMessage
        icon={<ShieldCheck />}
        title="需要老师权限"
        description="当前账号不是老师账号，请返回公开主页或退出后使用老师账号登录。"
        action={
          <div className="message-actions">
            <button onClick={() => navigateTo("/")}>返回公开主页</button>
            <button onClick={logout}><LogOut size={16} /> 退出登录</button>
          </div>
        }
      />
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <Database size={28} />
          <div>
            <strong>教考智联</strong>
            <span>{currentCourse?.subtitle || "计算机核心课程多课程 AIGC 工作台"}</span>
          </div>
        </div>

        <CourseSwitcher
          courses={courses}
          selectedCourseId={selectedCourseId}
          onSelectCourse={handleSelectCourse}
          isTeacher={isTeacher}
          onOpenManager={isTeacher ? openCourseManagerPanel : null}
          disabled={Boolean(busy)}
        />

        <section className="account-card">
          <div>
            <strong>{user.name}</strong>
            <span>{isTeacher ? "老师" : "已授权学生"}</span>
          </div>
          <button className="icon-btn" onClick={logout} title="退出登录">
            <LogOut size={16} />
          </button>
        </section>

        <button className="home-link-button" onClick={() => navigateTo("/")}>
          <BookOpen size={16} /> 返回公开主页
        </button>

        {!isTeacher ? (
          <StudentNavigation
            routePath={routePath}
            selectedId={selectedId}
            navigateTo={navigateTo}
          />
        ) : null}

        {isTeacher ? (
          <section className="new-chapter">
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="章节标题"
            />
            <div className="row">
              <input
                value={chapterNo}
                onChange={(event) => setChapterNo(event.target.value)}
                placeholder="章"
              />
              <input
                value={sectionNo}
                onChange={(event) => setSectionNo(event.target.value)}
                placeholder="节"
              />
            </div>
            <button onClick={createChapter} disabled={Boolean(busy)}>
              <Plus size={16} /> 新建章节
            </button>
          </section>
        ) : null}

        <div className="list-head">
          <span>章节</span>
          <div className="chapter-actions">
            {sortedChapters.length > 1 ? (
              <input
                type="text"
                value={chapterSearchIndex}
                onChange={(e) => setChapterSearchIndex(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setChapterSearchIndex("");
                  }
                }}
                placeholder="搜索章节标题或章节号"
                style={{
                  width: "160px",
                  minHeight: "36px",
                  padding: "0 8px",
                  fontSize: "13px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px"
                }}
              />
            ) : null}
            {sortedChapters.length > 1 ? (
              <select
                value={chapterSortMode}
                onChange={(e) => setChapterSortMode(e.target.value)}
                style={{ minHeight: "36px", padding: "0 8px", fontSize: "13px" }}
              >
                <option value="number">按章节号</option>
                <option value="name-asc">按名称升序</option>
                <option value="name-desc">按名称降序</option>
                <option value="time-asc">按时间升序</option>
                <option value="time-desc">按时间降序</option>
              </select>
            ) : null}
            {isTeacher && sortedChapters.length > 1 ? (
              <button
                onClick={() => setTeacherChapterListOpen((open) => !open)}
                title={teacherChapterListOpen ? "收起章节" : "展开章节"}
              >
                {teacherChapterListOpen ? "收起" : "切换"}
              </button>
            ) : null}
            {isTeacher ? (
              <button
                onClick={() => setShowArchivedChapters((visible) => !visible)}
                title={showArchivedChapters ? "隐藏已归档章节" : "显示已归档章节"}
              >
                {showArchivedChapters ? "隐藏已归档" : "显示已归档"}
              </button>
            ) : null}
            {!isTeacher && chapters.length > 1 ? (
              <button
                onClick={() => setStudentChapterListOpen((open) => !open)}
                title={studentChapterListOpen ? "收起章节" : "切换章节"}
              >
                {studentChapterListOpen ? "收起" : "切换"}
              </button>
            ) : null}
            {isTeacher ? (
              <button onClick={syncChaptersFromNotion} disabled={Boolean(busy)}>
                <RefreshCw size={15} /> 同步 Notion 章节列表
              </button>
            ) : (
              <button className="icon-btn" onClick={loadChapters} title="刷新章节">
                <RefreshCw size={15} />
              </button>
            )}
          </div>
        </div>
        <nav className="chapter-list">
          {(isTeacher
            ? teacherChapterListOpen
              ? filteredChapters
              : selectedListedChapter
                ? [selectedListedChapter]
                : filteredChapters.slice(0, 1)
            : studentChapterListOpen
              ? filteredChapters
              : selected
                ? [selected]
                : filteredChapters.slice(0, 1)
          ).map((chapter) => {
            const displayIndex = isTeacher
              ? sortedChapters.findIndex(ch => ch.id === chapter.id) + 1
              : 0;
            const isEditing = editingChapterOrder === chapter.id;
            return (
              <button
                key={chapter.id}
                className={chapter.id === selectedId ? "active" : ""}
                onClick={() => !isEditing && selectChapter(chapter.id)}
              >
                {isTeacher ? (
                  isEditing ? (
                    <div className="chapter-order-edit">
                      <input
                        type="text"
                        placeholder="章"
                        defaultValue={chapter.chapter_no || ""}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const chapterNo = e.target.value;
                            const sectionNo = e.target.nextSibling.value;
                            updateChapterOrder(chapter.id, chapterNo, sectionNo);
                          }
                          if (e.key === "Escape") {
                            setEditingChapterOrder(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <input
                        type="text"
                        placeholder="节"
                        defaultValue={chapter.section_no || ""}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const chapterNo = e.target.previousSibling.value;
                            const sectionNo = e.target.value;
                            updateChapterOrder(chapter.id, chapterNo, sectionNo);
                          }
                          if (e.key === "Escape") {
                            setEditingChapterOrder(null);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                  ) : (
                    <span
                      className="chapter-index"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingChapterOrder(chapter.id);
                      }}
                      title="点击编辑章节号"
                    >
                      {displayIndex}
                    </span>
                  )
                ) : null}
                <div>
                  <strong>{chapter.title}</strong>
                  <span>
                    {describeChapterStatus(chapter)}
                    {isTeacher ? ` · ${describeChapterVisibility(chapter)}` : ""}
                  </span>
                </div>
              </button>
            );
          })}
          {!filteredChapters.length ? (
            <p className="muted">
              {isTeacher && chapters.length && !showArchivedChapters
                ? "暂无未归档章节。可点击“显示已归档”查看历史数据。"
                : isTeacher
                  ? "暂无章节。"
                  : "暂无开放章节，请等待老师发布。"}
            </p>
          ) : null}
        </nav>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p>{currentCourse?.name || "教考智联多课程工作台"}</p>
            <h1>{workspaceTitle}</h1>
          </div>
          {busy ? (
            <div className="busy">
              <Loader2 size={18} className="spin" /> {busy}
            </div>
          ) : null}
        </header>

        {error ? <div className="error">{error}</div> : null}
        {syncNotice ? <div className="notice">{syncNotice}</div> : null}

        {isTeacher ? (
          <TeacherWorkspace
            courses={courses}
            currentCourse={currentCourse}
            selectedCourseId={selectedCourseId}
            courseManagerOpen={courseManagerOpen}
            setCourseManagerOpen={setCourseManagerOpen}
            onSelectCourse={handleSelectCourse}
            onCreateCsharpPreset={createCsharpPresetCourse}
            onCreateCourse={createCustomCourse}
            onUpdateCourse={updateCourseConfig}
            courseAccess={courseAccess}
            onLoadCourseAccess={loadCourseAccess}
            onToggleCourseStudent={setCourseStudentAccess}
            selected={selected}
            selectedId={selectedId}
            detail={detail}
            latestTeaching={latestTeaching}
            files={files}
            setFiles={setFiles}
            busy={busy}
            uploadRawPage={uploadRawPage}
            createLecturePage={createLecturePage}
            runStep={runStep}
            syncCurrentTeachingPageFromNotion={syncCurrentTeachingPageFromNotion}
            cleanupDuplicateQuestions={cleanupDuplicateQuestions}
            createTeacherQuestion={createTeacherQuestion}
            updateTeacherQuestion={updateTeacherQuestion}
            archiveTeacherQuestion={archiveTeacherQuestion}
            restoreTeacherQuestion={restoreTeacherQuestion}
            scanNotionTriggers={scanNotionTriggers}
            exportFile={exportFile}
            applications={applications}
            students={students}
            teachers={teachers}
            user={user}
            reviewApplication={reviewApplication}
            createStudentAccount={createStudentAccount}
            createTeacherAccount={createTeacherAccount}
            changeOwnPassword={changeOwnPassword}
            resetStudentPassword={resetStudentPassword}
            resetTeacherPassword={resetTeacherPassword}
            updateStudentAccess={updateStudentAccess}
            deleteStudent={deleteStudent}
            updateChapterVisibility={updateChapterVisibility}
            chapterAccess={chapterAccess}
            chapterAccessFilter={chapterAccessFilter}
            setChapterAccessFilter={setChapterAccessFilter}
            setChapterStudentAccess={setChapterStudentAccess}
          />
        ) : (
          <>
            <StudentChapterSwitcher
              chapters={chapters}
              selected={selected}
              routePath={routePath}
              selectChapter={selectChapter}
            />
            <StudentWorkspace
              selected={selected}
              detail={detail}
              latestTeaching={latestTeaching}
              busy={busy}
              submitQuestionAttempt={submitQuestionAttempt}
              loadWrongQuestions={loadWrongQuestions}
              loadMockQuestions={loadMockQuestions}
              submitMockExam={submitMockExam}
              exportFile={exportFile}
              chapters={chapters}
              routePath={routePath}
              navigateTo={navigateTo}
            />
          </>
        )}
      </section>
    </main>
  );
}

function describeChapterVisibility(chapter) {
  if (!chapter) return "";
  if (Number(chapter.student_visible) === 1) return "对所有学生开放";
  const count = Number(chapter.student_access_count || 0);
  if (count > 0) return `仅 ${count} 位指定学生可见`;
  return "对所有学生隐藏";
}

function describeChapterStatus(chapter) {
  if (Number(chapter?.notion_archived) === 1) return "Notion 已删除/已归档";
  return chapter?.status || "待生成";
}

function ChapterAccessPanel({ chapter, access, filter, onFilterChange, onToggleStudent, busy }) {
  if (!chapter) return null;
  const isCurrent = access?.chapterId === chapter.id;
  const students = isCurrent ? access.students : [];
  const grantedCount = students.filter((student) => student.has_access).length;
  const keyword = filter.trim().toLowerCase();
  const visibleStudents = keyword
    ? students.filter((student) => {
        const name = (student.name || "").toLowerCase();
        const phone = (student.phone || "").toLowerCase();
        const note = (student.class_note || "").toLowerCase();
        return name.includes(keyword) || phone.includes(keyword) || note.includes(keyword);
      })
    : students;

  return (
    <section className="chapter-access-panel">
      <header>
        <strong>指定学生开放</strong>
        <span>
          {chapter.student_visible
            ? "已对所有学生开放；下方授权可在关闭全员开放后继续生效"
            : `已授权 ${grantedCount} 位学生`}
        </span>
      </header>
      <input
        type="search"
        placeholder="按姓名 / 手机号 / 备注搜索"
        value={filter}
        onChange={(event) => onFilterChange(event.target.value)}
      />
      {!isCurrent ? (
        <p className="muted">正在加载学生列表……</p>
      ) : !students.length ? (
        <p className="muted">暂无已授权的学生账号。</p>
      ) : !visibleStudents.length ? (
        <p className="muted">没有匹配的学生。</p>
      ) : (
        <ul className="chapter-access-list">
          {visibleStudents.map((student) => (
            <li key={student.id}>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(student.has_access)}
                  disabled={Boolean(busy)}
                  onChange={(event) =>
                    onToggleStudent(chapter.id, student.id, event.target.checked)
                  }
                />
                <span>
                  <strong>{student.name}</strong>
                  <span className="muted">
                    {student.phone}
                    {student.class_note ? ` · ${student.class_note}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StudentChapterSwitcher({ chapters, selected, routePath, selectChapter }) {
  const [open, setOpen] = useState(false);
  const visibleChapters = open
    ? chapters
    : selected
      ? [selected]
      : chapters.slice(0, 1);

  function chooseChapter(chapterId) {
    setOpen(false);
    selectChapter(chapterId, routeForStudentTab(routeToStudentTab(routePath), chapterId));
  }

  return (
    <section className="mobile-chapter-switcher" aria-label="学生章节切换">
      <div className="mobile-chapter-switcher-head">
        <div>
          <span>当前章节</span>
          <strong>{selected?.title || "暂无开放章节"}</strong>
        </div>
        {chapters.length > 1 ? (
          <button onClick={() => setOpen((value) => !value)}>
            {open ? "收起章节" : "切换章节"}
          </button>
        ) : null}
      </div>
      <div className={`mobile-chapter-switcher-list ${open ? "expanded" : ""}`}>
        {visibleChapters.map((chapter) => (
          <button
            key={chapter.id}
            className={chapter.id === selected?.id ? "active" : ""}
            onClick={() => chooseChapter(chapter.id)}
          >
            <strong>{chapter.title}</strong>
            <span>{chapter.status || "待生成"}</span>
          </button>
        ))}
        {!chapters.length ? (
          <p className="muted">暂无开放章节，请等待老师发布。</p>
        ) : null}
      </div>
    </section>
  );
}

const publicWorkflowSteps = [
  ["资料上传", "教师上传课件、PDF、图片或 Markdown 原始资料。"],
  ["Qwen 结构化", "通义千问视觉模型将资料解析为可复用的原始页。"],
  ["A 考点", "Notion Agent 对齐新旧大纲，提取章节考点。"],
  ["B 真题", "按章节、题型和考点整理历年真题。"],
  ["C 教学页", "生成可讲授、可自学、可导出的章节教学页。"],
  ["人工审核", "教师确认后再发布给学生端。"],
];

const trialCourseFeatures = [
  {
    title: "章节教学页",
    description: "围绕学习目标、重点难点和课堂任务组织完整教学内容。",
    image: featureTeaching,
    alt: "章节教学页界面预览",
  },
  {
    title: "历年真题练习",
    description: "按章节呈现真题，作答后查看答案解析。",
    image: featurePractice,
    alt: "历年真题练习界面预览",
  },
  {
    title: "模拟考试",
    description: "从本章题库生成模拟练习，帮助检验掌握情况。",
    image: featureMockExam,
    alt: "模拟考试界面预览",
  },
  {
    title: "错题回看",
    description: "集中回看错题、答案和解析，便于针对性复习。",
    image: featureWrongQuestions,
    alt: "错题回看界面预览",
  },
  {
    title: "资料下载",
    description: "导出教学网页、演示 PPT、章节题库和 Markdown。",
    image: featureResources,
    alt: "资料下载界面预览",
  },
  {
    title: "老师授权开放",
    description: "教师审核学生申请，并按章节开放正式课程访问。",
    image: featureTeacherAuthorization,
    alt: "老师授权开放界面示意图",
  },
];

function PublicHome({ navigateTo, user }) {
  const [previewAward, setPreviewAward] = useState(null);
  const awardDialogRef = useRef(null);
  const awardCertificates = [
    {
      title: "2026 年中国大学生计算机设计大赛（高职高专）二等奖",
      meta: "国赛 · 2026 年 8 月 · 证书编号 2026-01962",
      image: awardNationalSecond,
      alt: "2026 年中国大学生计算机设计大赛（高职高专）二等奖获奖证书",
    },
    {
      title: "2026 年中国大学生计算机设计大赛（高职高专）联合省赛一等奖",
      meta: "联合省赛 · 2026 年 6 月 · 证书编号 2026-01962",
      image: awardProvincialFirst,
      alt: "2026 年中国大学生计算机设计大赛（高职高专）联合省赛一等奖获奖证书",
    },
  ];
  const highlights = [
    ["智能助教", "资料解析、考点提取、真题入库、教学页生成，减少重复整理资料的时间。", <Sparkles size={18} />],
    ["智能助学", "章节学习、刷题练习、模拟考试、错题本，帮助学生形成清晰备考路径。", <BookOpen size={18} />],
    ["可控发布", "教师审核、章节授权、学生粒度开放、生成日志留痕，避免 AI 内容直接发布。", <ShieldCheck size={18} />],
  ];
  const studentLoop = ["进入章节", "阅读教学页", "完成练习", "参加模拟考试", "回看错题"];
  const teacherLoop = ["同步或新建章节", "上传课件 / PDF / 图片", "一键执行 A/B/C", "审核教学页与题库", "管理学生申请和章节权限", "导出 Markdown / HTML / PPT / 题库"];
  const metrics = [
    ["多课程底座", "首期覆盖《计算机应用基础》《C#程序设计》等计算机核心课程，支持按课程配置 Notion 库与提示词"],
    ["369 道+", "累计沉淀历年真题与章节题库"],
    ["约 20 分钟", "一章资料整理从约 4 小时压缩到分钟级"],
    ["国赛二等奖 / 省赛一等奖", "2026 年中国大学生计算机设计大赛（高职高专）正式获奖"],
  ];

  useEffect(() => {
    const dialog = awardDialogRef.current;
    if (!dialog) return;
    if (previewAward && !dialog.open) dialog.showModal();
    if (!previewAward && dialog.open) dialog.close();
  }, [previewAward]);
  const teacherEntryPath = user?.role === "teacher" ? "/teacher" : "/login?role=teacher";
  const studentEntryPath =
    user?.role === "student" && user?.authorizationStatus === "approved"
      ? "/student"
      : "/login?role=student";

  return (
    <main className="public-page">
      <header className="public-nav">
        <button className="public-brand" onClick={() => navigateTo("/")}>
          <Database size={24} />
          <span>教考智联</span>
        </button>
        <nav aria-label="主页导航">
          <a href="#case">案例简介</a>
          <a href="#courses">开设课程</a>
          <a href="#workflow">AI 工作流</a>
          <a href="#loop">教学闭环</a>
          <a href="#impact">应用成效</a>
          <a href="#entry">体验入口</a>
        </nav>
        <div className="public-nav-actions">
          <button className="primary" onClick={() => navigateTo("/trial")}>无需登录试用</button>
          <button onClick={() => navigateTo(studentEntryPath)}>学生端登录</button>
          <button onClick={() => navigateTo(teacherEntryPath)}>老师端登录</button>
        </div>
      </header>

      <section className="public-hero" id="case">
        <div className="public-hero-copy">
          <h1>教考智联</h1>
          <h2>计算机核心课程多课程 AI 教与学工作台</h2>
          <p>
            把多门课程的原始资料、考试大纲、历年真题、章节教学页和学生练习连接成一条可审核、可发布、可追踪的教学闭环。
          </p>
          <div className="public-hero-actions" id="entry">
            <button className="primary" onClick={() => navigateTo("/trial")}>
              <BookOpen size={16} /> 无需登录试用教学页
            </button>
            <button onClick={() => navigateTo(studentEntryPath)}>
              <UserCheck size={16} /> 学生端登录 / 申请访问
            </button>
            <button onClick={() => navigateTo(teacherEntryPath)}>
              <KeyRound size={16} /> 老师端登录
            </button>
          </div>
        </div>
        <section className="public-workflow-preview" aria-label="AI 生成流程预览">
          <div className="preview-head">
            <span>AI 生成流程</span>
            <strong>资料上传到审核发布</strong>
          </div>
          <div className="preview-step-list">
            {publicWorkflowSteps.map(([title, text], index) => (
              <article key={title}>
                <span>{index + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="audit-note">所有 AI 输出进入待审核状态，由教师确认后再发布给学生。</p>
        </section>
      </section>

      <PublicCourseSection navigateTo={navigateTo} user={user} />

      <section className="public-section">
        <div className="public-section-title">
          <span>AI+教育案例亮点</span>
          <h2>服务老师备课，也服务学生备考</h2>
        </div>
        <div className="public-highlight-grid">
          {highlights.map(([title, text, icon]) => (
            <article key={title}>
              <div className="public-card-icon">{icon}</div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="public-section" id="workflow">
        <div className="public-section-title">
          <span>A/B/C 智能体工作流</span>
          <h2>从资料到教学页，流程清楚、状态可追踪</h2>
        </div>
        <div className="public-timeline">
          {publicWorkflowSteps.map(([title, text], index) => (
            <article key={title}>
              <span>{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="public-section split-section" id="loop">
        <article>
          <div className="public-section-title compact">
            <span>学生学习闭环</span>
            <h2>从章节学习到错题回看</h2>
          </div>
          <ol className="public-check-list">
            {studentLoop.map((item) => <li key={item}>{item}</li>)}
          </ol>
          <button className="primary" onClick={() => navigateTo("/trial")}>进入试用教学页</button>
        </article>
        <article>
          <div className="public-section-title compact">
            <span>老师备课闭环</span>
            <h2>从章节管理到资源导出</h2>
          </div>
          <ol className="public-check-list">
            {teacherLoop.map((item) => <li key={item}>{item}</li>)}
          </ol>
          <button onClick={() => navigateTo(teacherEntryPath)}>进入老师端</button>
        </article>
      </section>

      <section className="public-section" id="impact">
        <div className="public-section-title">
          <span>应用成效与实践基础</span>
          <h2>用事实说明案例基础</h2>
        </div>
        <div className="public-metric-grid">
          {metrics.map(([value, label]) => (
            <article key={value}>
              <strong>{value}</strong>
              <p>{label}</p>
            </article>
          ))}
        </div>
        <div className="public-awards-grid" aria-label="正式获奖证书">
          {awardCertificates.map((award) => (
            <figure key={award.title} className="public-award-card">
              <button
                type="button"
                className="public-award-trigger"
                onClick={() => setPreviewAward(award)}
                title="点击放大查看证书原图"
              >
                <img src={award.image} alt={award.alt} loading="lazy" />
              </button>
              <figcaption>
                <strong>{award.title}</strong>
                <span>{award.meta}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <dialog
          ref={awardDialogRef}
          className="chapter-image-dialog"
          onClose={() => setPreviewAward(null)}
          onClick={(event) => {
            if (event.target === awardDialogRef.current) setPreviewAward(null);
          }}
        >
          {previewAward ? (
            <>
              <div className="chapter-image-toolbar">
                <strong>{previewAward.title}</strong>
                <button type="button" onClick={() => setPreviewAward(null)}>
                  关闭
                </button>
              </div>
              <img src={previewAward.image} alt={previewAward.alt} />
            </>
          ) : null}
        </dialog>
      </section>

      <footer className="public-footer">
        <div>
          <strong>可信说明</strong>
          <p>
            本平台聚焦计算机类核心课程（首期覆盖《计算机应用基础》与《C#程序设计》）。正式课程内容需登录并按课程授权访问；公开试用页仅用于体验学习方式；AI 生成内容发布前需教师审核。
          </p>
        </div>
        <div className="public-footer-actions">
          <button className="primary" onClick={() => navigateTo("/trial")}>试用教学页</button>
          <button onClick={() => navigateTo(studentEntryPath)}>学生端</button>
          <button onClick={() => navigateTo(teacherEntryPath)}>老师端</button>
        </div>
      </footer>
    </main>
  );
}

function PublicTrialPage({ navigateTo, user, routeSearch = "" }) {
  const [trialData, setTrialData] = useState(null);
  const [trialLoading, setTrialLoading] = useState(true);
  const [trialError, setTrialError] = useState("");
  const [answers, setAnswers] = useState({});
  const [revealed, setRevealed] = useState({});
  const trialCourseId = new URLSearchParams(routeSearch || "").get("courseId") || "";
  const workspacePath = user?.role === "teacher" ? "/teacher" : "/student";
  const courseName = trialData?.course?.name || "《计算机应用基础》";
  const chapterTitle = trialData?.chapter?.title || "公开试用章节";
  const teachingMarkdown = trialData?.teachingPage?.markdown || "";
  const questions = trialData?.questions || [];

  useEffect(() => {
    let cancelled = false;

    async function loadTrialChapter() {
      setTrialLoading(true);
      setTrialError("");
      try {
        const query = trialCourseId ? `?courseId=${encodeURIComponent(trialCourseId)}` : "";
        const response = await fetch(`${API}/api/public/trial-chapter${query}`);
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok === false) {
          throw new Error(data.error || `公开试用课加载失败：${response.status}`);
        }
        if (!cancelled) setTrialData(data);
      } catch (error) {
        if (!cancelled) setTrialError(error.message);
      } finally {
        if (!cancelled) setTrialLoading(false);
      }
    }

    loadTrialChapter();
    return () => {
      cancelled = true;
    };
  }, [trialCourseId]);

  function updateTrialAnswer(question, key) {
    setAnswers((current) => ({
      ...current,
      [question.id]: toggleOptionAnswer(current[question.id], key, question.type),
    }));
    setRevealed((current) => ({ ...current, [question.id]: false }));
  }

  function revealTrialAnswer(question) {
    const hasSelectableOptions =
      (parseQuestionOptions(question.options).length > 0 || /判断/.test(question.type || "")) &&
      !/简答|操作/.test(question.type || "");
    if (hasSelectableOptions && !answers[question.id]) return;
    setRevealed((current) => ({ ...current, [question.id]: true }));
  }

  return (
    <main className="trial-page">
      <header className="trial-nav">
        <button className="public-brand" onClick={() => navigateTo("/")}>
          <Database size={24} />
          <span>教考智联</span>
        </button>
        <div>
          <button onClick={() => navigateTo("/")}>返回主页</button>
          {user ? (
            <button className="primary" onClick={() => navigateTo(workspacePath)}>进入我的工作台</button>
          ) : (
            <button className="primary" onClick={() => navigateTo("/login?role=student")}>申请学生访问</button>
          )}
        </div>
      </header>

      <section className="trial-layout">
        <aside className="trial-sidebar">
          <span>公开试用课 · {courseName}</span>
          <h1>{chapterTitle}</h1>
          <p>本页公开展示学生端真实章节的完整教学页和练习题。答题结果只保存在当前浏览器页面，不记录个人数据。</p>
          <button className="primary" onClick={() => navigateTo("/login?role=student")}>体验后申请正式课程</button>
        </aside>

        <article className="trial-content">
          {trialLoading ? (
            <section className="trial-status">
              <Loader2 size={22} className="spin" />
              <h2>正在加载公开试用课</h2>
              <p>正在读取第 1 章第 1 节的教学页和练习题。</p>
            </section>
          ) : null}

          {!trialLoading && trialError ? (
            <section className="trial-status error">
              <h2>公开试用课暂时无法打开</h2>
              <p>{trialError}</p>
              <button onClick={() => navigateTo("/")}>返回公开主页</button>
            </section>
          ) : null}

          {!trialLoading && !trialError ? (
            <section className="trial-lesson">
              <span className="public-eyebrow">完整教学页</span>
              <h2>{chapterTitle}</h2>
              {teachingMarkdown ? (
                <MarkdownPreview markdown={teachingMarkdown} />
              ) : (
                <div className="empty">试用章节暂未生成教学页。</div>
              )}
            </section>
          ) : null}

          {!trialLoading && !trialError ? (
            <section className="trial-question-list">
              <div className="section-title">
                <ClipboardList size={18} />
                <h2>章节练习</h2>
              </div>
              <p>这里的练习只用于公开体验，不写入错题本或练习记录。</p>
              {questions.length ? (
                <div className="trial-practice-list">
                  {questions.map((question, index) => (
                    <TrialQuestionCard
                      key={question.id}
                      question={question}
                      index={index}
                      selectedAnswer={answers[question.id] || ""}
                      revealed={Boolean(revealed[question.id])}
                      onSelect={(key) => updateTrialAnswer(question, key)}
                      onReveal={() => revealTrialAnswer(question)}
                    />
                  ))}
                </div>
              ) : (
                <div className="empty">该试用章节暂无可公开展示的练习题。</div>
              )}
            </section>
          ) : null}

          <section>
            <h3>正式课程会提供什么</h3>
            <div className="trial-feature-grid">
              {trialCourseFeatures.map((feature) => (
                <article className="trial-feature-card" key={feature.title}>
                  <img src={feature.image} alt={feature.alt} loading="lazy" />
                  <div>
                    <strong>{feature.title}</strong>
                    <p>{feature.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </article>
      </section>
    </main>
  );
}

function TrialQuestionCard({ question, index, selectedAnswer, revealed, onSelect, onReveal }) {
  const parsedOptions = parseQuestionOptions(question.options);
  const options = parsedOptions.length ? parsedOptions : /判断/.test(question.type || "") ? ["√ 正确", "× 错误"] : [];
  const isChoiceQuestion = options.length > 0 && !/简答|操作/.test(question.type || "");
  const isCorrect = trialAnswerCorrect(selectedAnswer, question.answer);

  return (
    <article className="trial-practice-card">
      <div className="trial-question-meta">
        <span>{index + 1}</span>
        <strong>{question.type || "练习题"}</strong>
        {question.year ? <em>{question.year}</em> : null}
      </div>
      <h3>{question.stem}</h3>
      {isChoiceQuestion ? (
        <div className="trial-options">
          {options.map((option) => {
            const key = optionKey(option);
            return (
              <button
                key={option}
                className={selectedAnswerIncludes(selectedAnswer, key) ? "active" : ""}
                onClick={() => onSelect(key)}
              >
                {option}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="trial-written-answer">
          <p>本题为主观题，公开试用页提供参考答案和解析，不记录作答。</p>
        </div>
      )}
      <div className="trial-question-actions">
        <button onClick={onReveal} disabled={isChoiceQuestion && !selectedAnswer}>
          查看答案解析
        </button>
      </div>
      {revealed ? (
        <div className={isChoiceQuestion && !isCorrect ? "trial-result wrong" : "trial-result correct"}>
          {isChoiceQuestion ? (isCorrect ? "回答正确。" : "当前选择不正确。") : "参考答案。"}
          <p>正确答案：{question.answer || "未填写"}</p>
          <p>解析：{question.analysis || "暂无解析"}</p>
        </div>
      ) : null}
    </article>
  );
}

function AuthScreen({
  mode,
  setMode,
  form,
  setForm,
  onSubmit,
  busy,
  error,
  needsTeacherSetup,
  role,
  navigateTo,
}) {
  const isSetup = mode === "setup";
  const isRegister = mode === "register";
  const isTeacherEntry = role === "teacher";
  const isStudentEntry = role === "student";
  const loginTitle = isTeacherEntry ? "老师端登录" : isStudentEntry ? "学生端登录" : "登录教考智联";
  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <div className="brand auth-brand">
          <Database size={30} />
          <div>
            <strong>教考智联</strong>
            <span>计算机核心课程多课程 AIGC 工作台</span>
          </div>
        </div>
        <h1>{isSetup ? "初始化老师账号" : isRegister ? "申请访问" : loginTitle}</h1>
        <p>
          {isSetup
            ? "当前还没有老师账号，请先创建一个老师账号。"
            : isRegister
              ? "请填写真实信息，老师审核通过后即可进入课程学习。"
              : isTeacherEntry
                ? "老师端用于章节管理、学生授权、AI 生成流程和资源导出。"
                : isStudentEntry
                  ? "学生端用于章节学习、练习、模拟考试和错题回看。"
                  : "该内容仅对已授权学生和老师开放。"}
        </p>
        {error ? <div className="error">{error}</div> : null}
        <form onSubmit={onSubmit} className="auth-form">
          {mode !== "login" ? (
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="姓名"
            />
          ) : null}
          <input
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            placeholder="手机号"
          />
          <input
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="密码（至少 6 位）"
            type="password"
          />
          {isRegister ? (
            <input
              value={form.classNote}
              onChange={(event) => setForm({ ...form, classNote: event.target.value })}
              placeholder="班级/身份说明，例如：2026 专升本班 / C# 课程班"
            />
          ) : null}
          <button className="primary" disabled={Boolean(busy)}>
            {busy ? <Loader2 size={16} className="spin" /> : <UserCheck size={16} />}
            {isSetup ? "创建老师账号" : isRegister ? "提交申请" : "登录"}
          </button>
        </form>
        {!needsTeacherSetup ? (
          <div className="auth-switch">
            <button onClick={() => navigateTo("/")}>返回公开主页</button>
            {mode === "login" && !isTeacherEntry ? (
              <button onClick={() => setMode("register")}>还没有账号？申请访问</button>
            ) : (
              !isTeacherEntry ? <button onClick={() => setMode("login")}>已有账号？去登录</button> : null
            )}
          </div>
        ) : null}
      </section>
    </main>
  );
}

function StudentNavigation({ routePath, selectedId, navigateTo }) {
  const items = [
    ["/student", "学习首页", <BookOpen size={16} />],
    ["/chapters", "课程章节", <ClipboardList size={16} />],
    ["/practice", "刷题练习", <FileText size={16} />],
    ["/mock-exam", "模拟考试", <Layers size={16} />],
    ["/resources", "资料下载", <Download size={16} />],
  ];
  return (
    <nav className="student-nav" aria-label="学生端导航">
      {items.map(([path, label, icon]) => {
        const active =
          path === "/chapters"
            ? routePath === "/chapters" || routePath.startsWith("/chapters/")
            : routePath === path;
        return (
          <button
            key={path}
            className={active ? "active" : ""}
            onClick={() => navigateTo(path)}
          >
            {icon}
            {label}
          </button>
        );
      })}
      <button
        className={routePath === "/wrong-questions" ? "active" : ""}
        onClick={() => navigateTo("/wrong-questions")}
      >
        <XCircle size={16} />
        错题回看
      </button>
      {selectedId ? (
        <button
          className={routePath === `/chapters/${selectedId}` ? "active" : ""}
          onClick={() => navigateTo(`/chapters/${selectedId}`)}
        >
          <Target size={16} />
          当前章节
        </button>
      ) : null}
    </nav>
  );
}

function TeacherWorkspace(props) {
  const {
    courses,
    currentCourse,
    selectedCourseId,
    courseManagerOpen,
    setCourseManagerOpen,
    onSelectCourse,
    onCreateCsharpPreset,
    onCreateCourse,
    onUpdateCourse,
    courseAccess,
    onLoadCourseAccess,
    onToggleCourseStudent,
    selected,
    detail,
    latestTeaching,
    files,
    setFiles,
    busy,
    uploadRawPage,
    createLecturePage,
    runStep,
    syncCurrentTeachingPageFromNotion,
    cleanupDuplicateQuestions,
    createTeacherQuestion,
    updateTeacherQuestion,
    archiveTeacherQuestion,
    restoreTeacherQuestion,
    scanNotionTriggers,
    exportFile,
    applications,
    students,
    teachers,
    user,
    reviewApplication,
    createStudentAccount,
    createTeacherAccount,
    changeOwnPassword,
    resetStudentPassword,
    resetTeacherPassword,
    updateStudentAccess,
    deleteStudent,
    updateChapterVisibility,
    chapterAccess,
    chapterAccessFilter,
    setChapterAccessFilter,
    setChapterStudentAccess,
  } = props;
  const notionArchived = Number(selected?.notion_archived) === 1;
  const notionActionDisabled = Boolean(busy) || notionArchived;
  const [studentForm, setStudentForm] = useState(emptyAuthForm);
  const [teacherForm, setTeacherForm] = useState(emptyAuthForm);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [questionManagerOpen, setQuestionManagerOpen] = useState(false);
  const [teacherListOpen, setTeacherListOpen] = useState(false);
  const [studentAuthOpen, setStudentAuthOpen] = useState(false);
  const [codexAgentVisible, setCodexAgentVisible] = useState(() => {
    try {
      return localStorage.getItem(CODEX_AGENT_VISIBLE_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CODEX_AGENT_VISIBLE_STORAGE_KEY, String(codexAgentVisible));
    } catch {
      // localStorage may be unavailable in privacy modes; visibility still works for this session.
    }
  }, [codexAgentVisible]);

  async function submitStudent(event) {
    event.preventDefault();
    await createStudentAccount(studentForm);
    setStudentForm(emptyAuthForm);
  }

  async function submitTeacher(event) {
    event.preventDefault();
    await createTeacherAccount(teacherForm);
    setTeacherForm(emptyAuthForm);
  }

  async function submitPasswordChange(event) {
    event.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      window.alert("两次输入的新密码不一致。");
      return;
    }
    await changeOwnPassword({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword,
    });
    setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" });
  }

  async function promptResetPassword(label, onConfirm) {
    const password = window.prompt(`请输入 ${label} 的新密码（至少 6 位）`);
    if (password === null) return;
    if (password.length < 6) {
      window.alert("密码至少需要 6 位。");
      return;
    }
    const confirmPassword = window.prompt("请再次输入新密码");
    if (confirmPassword === null) return;
    if (password !== confirmPassword) {
      window.alert("两次输入的新密码不一致。");
      return;
    }
    await onConfirm(password);
    window.alert(`${label} 的密码已重置，请通知该用户使用新密码重新登录。`);
  }

  const flowCards = [
    {
      key: "qwen",
      title: "Qwen 原始页面",
      icon: <Upload size={18} />,
      content: (
        <>
          <input
            type="file"
            multiple
            onChange={(event) => setFiles([...event.target.files])}
          />
          <p>{files.length ? `已选择 ${files.length} 个文件` : "支持图片、PDF、CSV、TXT、MD"}</p>
          <button onClick={uploadRawPage} disabled={notionActionDisabled}>
            <Sparkles size={16} /> 生成 Markdown 原始页
          </button>
          <button onClick={createLecturePage} disabled={notionActionDisabled}>
            <FileText size={16} /> 创建 Notion 讲义页
          </button>
          {!codexAgentVisible ? (
            <button className="subtle-button" onClick={() => setCodexAgentVisible(true)} disabled={Boolean(busy)}>
              显示
            </button>
          ) : null}
        </>
      ),
    },
  ];

  if (codexAgentVisible) {
    flowCards.push({
      key: "codex",
      title: "Agent A/B/C",
      icon: <Layers size={18} />,
      content: (
        <>
          <button className="subtle-button" onClick={() => setCodexAgentVisible(false)} disabled={Boolean(busy)}>
            隐藏
          </button>
          <button onClick={() => runStep("fill-outline", "A 自动填充考点")} disabled={notionActionDisabled}>
            A 自动填充考点
          </button>
          <button onClick={() => runStep("import-exam-questions", "B 真题自动入库")} disabled={notionActionDisabled}>
            B 真题自动入库
          </button>
          <button onClick={() => runStep("generate-teaching-page", "C 生成教学页")} disabled={notionActionDisabled}>
            C 生成教学页
          </button>
          <button className="primary" onClick={() => runStep("generate-all", "A/B/C 串联生成")} disabled={notionActionDisabled}>
            <Sparkles size={16} /> 一键执行 A/B/C
          </button>
        </>
      ),
    });
  }

  flowCards.push(
    {
      key: "deepseek",
      title: "DeepSeek Agent A/B/C",
      icon: <Layers size={18} />,
      content: (
        <>
          <button onClick={() => runStep("deepseek-fill-outline", "DeepSeek A 自动填充考点")} disabled={notionActionDisabled}>
            A 自动填充考点
          </button>
          <button onClick={() => runStep("deepseek-import-exam-questions", "DeepSeek B 真题自动入库")} disabled={notionActionDisabled}>
            B 真题自动入库
          </button>
          <button onClick={() => runStep("deepseek-generate-teaching-page", "DeepSeek C 生成教学页")} disabled={notionActionDisabled}>
            C 生成教学页
          </button>
          <button className="primary" onClick={() => runStep("deepseek-generate-all", "一键执行 DeepSeek A/B/C")} disabled={notionActionDisabled}>
            <Sparkles size={16} /> 一键执行 DeepSeek A/B/C
          </button>
        </>
      ),
    },
    {
      key: "questions",
      title: "章节题库与教学页管理",
      icon: <ClipboardList size={18} />,
      content: (
        <>
          <button onClick={syncCurrentTeachingPageFromNotion} disabled={notionActionDisabled}>
            <RefreshCw size={16} /> 同步当前章节教学页
          </button>
          <button
            onClick={async () => {
              await runStep("import-teaching-questions", "导入当前章节习题");
              setQuestionManagerOpen(true);
            }}
            disabled={Boolean(busy)}
          >
            <ClipboardList size={16} /> 导入当前章节习题
          </button>
          <button onClick={() => setQuestionManagerOpen((open) => !open)} disabled={!selected}>
            <ClipboardList size={16} /> {questionManagerOpen ? "收起章节习题" : "显示/编辑章节习题"}
          </button>
          <button onClick={cleanupDuplicateQuestions} disabled={Boolean(busy)}>
            <ClipboardList size={16} /> 清理当前章节重复题
          </button>
        </>
      ),
    },
    {
      key: "notion",
      title: "Notion 自动化",
      icon: <RefreshCw size={18} />,
      content: (
        <button onClick={scanNotionTriggers} disabled={Boolean(busy)}>
          <RefreshCw size={16} /> 扫描 Notion 触发项
        </button>
      ),
    },
    {
      key: "exports",
      title: "导出",
      icon: <Download size={18} />,
      content: (
        <>
          <button onClick={() => exportFile("ppt")}>导出演示 PPT</button>
          <button onClick={() => exportFile("site")}>导出教学网页</button>
          <button onClick={() => exportFile("question-bank")}>导出章节题库</button>
          <button onClick={() => exportFile("markdown")}>导出 Markdown</button>
        </>
      ),
    },
  );

  return (
    <>
      <section className="panel auth-review">
        <div className="panel-title">
          <KeyRound size={16} />
          <h3>修改我的密码</h3>
        </div>
        <form className="inline-form password-form" onSubmit={submitPasswordChange}>
          <input
            value={passwordForm.oldPassword}
            onChange={(event) =>
              setPasswordForm({ ...passwordForm, oldPassword: event.target.value })
            }
            placeholder="旧密码"
            type="password"
            autoComplete="current-password"
          />
          <input
            value={passwordForm.newPassword}
            onChange={(event) =>
              setPasswordForm({ ...passwordForm, newPassword: event.target.value })
            }
            placeholder="新密码（至少 6 位）"
            type="password"
            autoComplete="new-password"
          />
          <input
            value={passwordForm.confirmPassword}
            onChange={(event) =>
              setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })
            }
            placeholder="确认新密码"
            type="password"
            autoComplete="new-password"
          />
          <button disabled={Boolean(busy)}>
            <KeyRound size={16} /> 修改密码
          </button>
        </form>
      </section>

      <CourseManagerPanel
        courses={courses}
        selectedCourseId={selectedCourseId}
        open={courseManagerOpen}
        onToggleOpen={() => setCourseManagerOpen((open) => !open)}
        busy={busy}
        onSelectCourse={onSelectCourse}
        onCreateCsharpPreset={onCreateCsharpPreset}
        onCreateCourse={onCreateCourse}
        onUpdateCourse={onUpdateCourse}
        courseAccess={courseAccess}
        onLoadCourseAccess={onLoadCourseAccess}
        onToggleCourseStudent={onToggleCourseStudent}
      />

      <section className="panel auth-review">
        <div className="panel-title">
          <Users size={16} />
          <h3>老师账号</h3>
          <span>{teachers.length}</span>
          {teachers.length > 0 ? (
            <button onClick={() => setTeacherListOpen((open) => !open)}>
              {teacherListOpen ? "收起" : "切换"}
            </button>
          ) : null}
        </div>
        <form className="inline-form" onSubmit={submitTeacher}>
          <input
            value={teacherForm.name}
            onChange={(event) =>
              setTeacherForm({ ...teacherForm, name: event.target.value })
            }
            placeholder="老师姓名"
          />
          <input
            value={teacherForm.phone}
            onChange={(event) =>
              setTeacherForm({ ...teacherForm, phone: event.target.value })
            }
            placeholder="手机号"
          />
          <input
            value={teacherForm.password}
            onChange={(event) =>
              setTeacherForm({ ...teacherForm, password: event.target.value })
            }
            placeholder="初始密码"
            type="password"
          />
          <input
            value={teacherForm.classNote}
            onChange={(event) =>
              setTeacherForm({ ...teacherForm, classNote: event.target.value })
            }
            placeholder="备注，例如：任课老师"
          />
          <button disabled={Boolean(busy)}>
            <Plus size={16} /> 添加老师账号
          </button>
        </form>
        <div className="student-account-list">
          {teachers.length ? (
            (teacherListOpen ? teachers : teachers.slice(0, 1)).map((teacher) => (
              <article key={teacher.id}>
                <div>
                  <strong>{teacher.name}</strong>
                  <p>{teacher.phone} · {teacher.class_note || "未填写备注"}</p>
                  <p>权限：老师</p>
                </div>
                <div className="row">
                  {teacher.id === user?.id ? (
                    <span className="pill">当前账号</span>
                  ) : (
                    <button
                      onClick={() =>
                        promptResetPassword(`${teacher.name}（老师）`, (password) =>
                          resetTeacherPassword(teacher.id, password),
                        )
                      }
                      disabled={Boolean(busy)}
                    >
                      重置密码
                    </button>
                  )}
                </div>
              </article>
            ))
          ) : (
            <p className="muted">暂无老师账号。</p>
          )}
        </div>
      </section>

      <section className="panel auth-review">
        <div className="panel-title">
          <UserCheck size={16} />
          <h3>学生授权</h3>
          <span>{applications.filter((item) => item.status === "pending").length}</span>
          {(applications.length > 0 || students.length > 0) ? (
            <button onClick={() => setStudentAuthOpen((open) => !open)}>
              {studentAuthOpen ? "收起" : "切换"}
            </button>
          ) : null}
        </div>
        <form className="inline-form" onSubmit={submitStudent}>
          <input
            value={studentForm.name}
            onChange={(event) =>
              setStudentForm({ ...studentForm, name: event.target.value })
            }
            placeholder="学生姓名"
          />
          <input
            value={studentForm.phone}
            onChange={(event) =>
              setStudentForm({ ...studentForm, phone: event.target.value })
            }
            placeholder="手机号"
          />
          <input
            value={studentForm.password}
            onChange={(event) =>
              setStudentForm({ ...studentForm, password: event.target.value })
            }
            placeholder="初始密码"
            type="password"
          />
          <input
            value={studentForm.classNote}
            onChange={(event) =>
              setStudentForm({ ...studentForm, classNote: event.target.value })
            }
            placeholder="班级/身份说明"
          />
          <button disabled={Boolean(busy)}>
            <Plus size={16} /> 添加学生账号
          </button>
        </form>
        <p className="muted">
          提示：预录入或审批通过的学生将默认加入当前课程（{currentCourse?.name || "《计算机应用基础》"}），也可在上方“课程管理 → 选课学生”随时调整跨课权限。
        </p>
        <div className="application-list">
          {applications.length ? (
            (studentAuthOpen ? applications : applications.slice(0, 1)).map((item) => (
              <article key={item.id}>
                <strong>{item.name}</strong>
                <p>{item.phone} · {item.class_note}</p>
                <p>状态：{statusText(item.status)}</p>
                {item.status === "pending" ? (
                  <div className="row">
                    <button onClick={() => reviewApplication(item.id, "approve")}>
                      通过
                    </button>
                    <button onClick={() => reviewApplication(item.id, "reject")}>
                      拒绝
                    </button>
                  </div>
                ) : null}
              </article>
            ))
          ) : (
            <p className="muted">暂无学生申请。</p>
          )}
        </div>
        <div className="student-account-list">
          <div className="sub-panel-title">
            <h4>学生账号</h4>
            <span>{students.length}</span>
          </div>
          {students.length ? (
            (studentAuthOpen ? students : students.slice(0, 1)).map((student) => (
              <article key={student.id}>
                <div>
                  <strong>{student.name}</strong>
                  <p>{student.phone} · {student.class_note || "未填写班级/身份说明"}</p>
                  <p>权限：{statusText(student.authorization_status)}</p>
                </div>
                <div className="row">
                  {student.authorization_status !== "approved" ? (
                    <button
                      onClick={() => updateStudentAccess(student.id, "authorize")}
                      disabled={Boolean(busy)}
                    >
                      开放权限
                    </button>
                  ) : (
                    <button
                      onClick={() => updateStudentAccess(student.id, "revoke")}
                      disabled={Boolean(busy)}
                    >
                      收回权限
                    </button>
                  )}
                  <button
                    onClick={() =>
                      promptResetPassword(`${student.name}（学生）`, (password) =>
                        resetStudentPassword(student.id, password),
                      )
                    }
                    disabled={Boolean(busy)}
                  >
                    重置密码
                  </button>
                  <button
                    className="danger-button"
                    onClick={() => deleteStudent(student.id)}
                    disabled={Boolean(busy)}
                  >
                    删除用户
                  </button>
                </div>
              </article>
            ))
          ) : (
            <p className="muted">暂无学生账号。</p>
          )}
        </div>
      </section>

      {selected ? (
        <>
          {notionArchived ? (
            <section className="chapter-archive-notice">
              <strong>Notion 已删除/已归档</strong>
              <span>历史教学页和题库仍可查看；当前 Notion 页面已不存在，无法重新同步教学页或执行依赖 Notion 的操作。</span>
            </section>
          ) : null}
          <section className="chapter-publish-panel">
            <div>
              <strong>章节开放范围</strong>
              <span>{describeChapterVisibility(selected)}</span>
            </div>
            {selected.student_visible ? (
              <button onClick={() => updateChapterVisibility(selected.id, false)} disabled={Boolean(busy) || notionArchived}>
                对所有学生关闭
              </button>
            ) : (
              <button className="primary" onClick={() => updateChapterVisibility(selected.id, true)} disabled={Boolean(busy) || notionArchived}>
                开放给所有学生
              </button>
            )}
          </section>
          <ChapterAccessPanel
            chapter={selected}
            access={chapterAccess}
            filter={chapterAccessFilter}
            onFilterChange={setChapterAccessFilter}
            onToggleStudent={setChapterStudentAccess}
            busy={busy || notionArchived}
          />
          <section className="flow-grid">
            {flowCards.map((card, index) => (
              <FlowCard key={card.key} index={String(index + 1)} title={card.title} icon={card.icon}>
                {card.content}
              </FlowCard>
            ))}
          </section>

          {questionManagerOpen ? (
            <TeacherQuestionManager
              selected={selected}
              questions={detail?.questions || []}
              busy={busy}
              createTeacherQuestion={createTeacherQuestion}
              updateTeacherQuestion={updateTeacherQuestion}
              archiveTeacherQuestion={archiveTeacherQuestion}
              restoreTeacherQuestion={restoreTeacherQuestion}
            />
          ) : null}

          <ChapterPanels detail={detail} />
          <TeachingPreview latestTeaching={latestTeaching} />
        </>
      ) : (
        <div className="empty">左侧新建或选择一个章节。</div>
      )}
    </>
  );
}

const questionTypes = ["单选题", "多选题", "判断题", "简答题", "操作题"];
const difficultyOptions = ["易", "中", "难"];
const questionSourceOrder = ["real_exam", "mock_exam", "manual"];
const questionSourceLabels = {
  real_exam: "历年真题",
  mock_exam: "模拟题",
  manual: "补充练习",
};

function questionSourceKindLabel(kind) {
  return questionSourceLabels[kind] || questionSourceLabels.real_exam;
}

function inferClientQuestionSourceKind(question = {}) {
  if (question.question_source_kind && questionSourceLabels[question.question_source_kind]) {
    return question.question_source_kind;
  }
  const source = String(question.source || "");
  const year = String(question.year || "");
  if (source.includes("模拟题") || year === "模拟") return "mock_exam";
  if (source.includes("手动题") || source.includes("自编题") || year === "自编") return "manual";
  return "real_exam";
}

function buildQuestionGroups(questions = []) {
  const groups = questionSourceOrder.map((key) => ({
    key,
    label: questionSourceKindLabel(key),
    questions: [],
  }));
  const groupMap = new Map(groups.map((group) => [group.key, group]));

  questions.forEach((question) => {
    const kind = inferClientQuestionSourceKind(question);
    const group = groupMap.get(kind) || groupMap.get("real_exam");
    group.questions.push(question);
  });

  return groups
    .map((group) => {
      const typeGroups = questionTypes
        .map((type) => ({
          type,
          questions: group.questions.filter((question) => (question.type || "简答题") === type),
        }))
        .filter((item) => item.questions.length);
      return {
        ...group,
        count: group.questions.length,
        typeGroups,
      };
    })
    .filter((group) => group.count);
}

function formatTeachingQuestionImportNotice(data = {}) {
  const stats = data.byType || {};
  const order = ["single", "multiple", "judge", "short", "operation"];
  const sourceLabel =
    data.source === "notion-page"
      ? "当前 Notion 页面"
      : data.source === "local-teaching-page"
        ? "本地教学页回退"
        : "未确定来源";
  const details = order
    .map((key) => stats[key])
    .filter(Boolean)
    .map((item) => `${item.label} ${item.parsed || 0} 题 / 新增 ${item.imported || 0} / 更新 ${item.updated || 0}`)
    .join("；");
  const warningText = data.warnings?.length ? `；提示：${data.warnings.join("；")}` : "";
  const images = data.imageStats || {};
  const imageText = `；图片发现 ${images.found || 0}，下载 ${images.downloaded || 0}，复用 ${images.reused || 0}，失败 ${images.failed || 0}`;
  return `当前章节习题导入完成（读取来源：${sourceLabel}）：本次只导入显式“历年真题演练开始/结束”或“模拟题开始/结束”范围，以及兼容的题库章节标题范围内题目。解析 ${data.parsed || 0}，新增 ${data.imported || 0}，更新 ${data.updated || 0}，跳过 ${data.skipped || 0}${imageText}${details ? `。${details}` : ""}${warningText}`;
}

function emptyQuestionDraft(chapterTitle = "") {
  return {
    type: "单选题",
    stem: "",
    options: "A. \nB. \nC. \nD. ",
    answer: "",
    analysis: "",
    difficulty: "中",
    source: `老师手动题：${chapterTitle}`,
    year: "",
    knowledgeTags: "",
  };
}

function questionToDraft(question, chapterTitle = "") {
  return {
    type: question.type || "单选题",
    stem: question.stem || "",
    options: question.options || "A. \nB. \nC. \nD. ",
    answer: question.answer || "",
    analysis: question.analysis || "",
    difficulty: question.difficulty || "中",
    source: question.source || `老师手动题：${chapterTitle}`,
    year: question.year || "",
    knowledgeTags: parseKnowledgeTags(question.knowledge_tags_json).join("，"),
  };
}

function draftToQuestionPayload(draft) {
  return {
    type: draft.type,
    stem: draft.stem,
    options: draft.options,
    answer: draft.answer,
    analysis: draft.analysis,
    difficulty: draft.difficulty,
    source: draft.source,
    year: draft.year,
    knowledgeTags: splitTags(draft.knowledgeTags),
  };
}

function TeacherQuestionManager({
  selected,
  questions,
  busy,
  createTeacherQuestion,
  updateTeacherQuestion,
  archiveTeacherQuestion,
  restoreTeacherQuestion,
}) {
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(() => emptyQuestionDraft(selected?.title));
  const [newDraft, setNewDraft] = useState(() => emptyQuestionDraft(selected?.title));

  useEffect(() => {
    setEditingId(null);
    setDraft(emptyQuestionDraft(selected?.title));
    setNewDraft(emptyQuestionDraft(selected?.title));
  }, [selected?.id, selected?.title]);

  const activeQuestions = questions.filter((question) => !question.is_archived);
  const archivedQuestions = questions.filter((question) => question.is_archived);
  const visibleQuestions = showArchived ? questions : activeQuestions;
  const groupedQuestions = buildQuestionGroups(visibleQuestions);

  async function submitNewQuestion(event) {
    event.preventDefault();
    await createTeacherQuestion(selected.id, draftToQuestionPayload(newDraft));
    setNewDraft(emptyQuestionDraft(selected?.title));
  }

  async function saveQuestion(event, questionId) {
    event.preventDefault();
    await updateTeacherQuestion(questionId, draftToQuestionPayload(draft));
    setEditingId(null);
  }

  function startEditing(question) {
    setEditingId(question.id);
    setDraft(questionToDraft(question, selected?.title));
  }

  return (
    <section className="panel question-manager">
      <div className="panel-title">
        <ClipboardList size={16} />
        <h3>章节习题管理</h3>
        <span>{activeQuestions.length}</span>
      </div>
      <p className="muted">
        当前章节题目可在这里人工校对。隐藏题不会进入学生练习、模拟考试和导出题库。
      </p>

      <form className="question-edit-form compact" onSubmit={submitNewQuestion}>
        <div className="question-form-grid">
          <select
            value={newDraft.type}
            onChange={(event) => setNewDraft({ ...newDraft, type: event.target.value })}
          >
            {questionTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <select
            value={newDraft.difficulty}
            onChange={(event) => setNewDraft({ ...newDraft, difficulty: event.target.value })}
          >
            {difficultyOptions.map((difficulty) => (
              <option key={difficulty}>{difficulty}</option>
            ))}
          </select>
          <input
            value={newDraft.answer}
            onChange={(event) => setNewDraft({ ...newDraft, answer: event.target.value })}
            placeholder="答案，如 A / ABC / 对"
          />
          <input
            value={newDraft.year}
            onChange={(event) => setNewDraft({ ...newDraft, year: event.target.value })}
            placeholder="年份 / 模拟 / 自编"
          />
        </div>
        <textarea
          value={newDraft.stem}
          onChange={(event) => setNewDraft({ ...newDraft, stem: event.target.value })}
          placeholder="新增题干"
          required
        />
        {/单选题|多选题/.test(newDraft.type) ? (
          <textarea
            value={newDraft.options}
            onChange={(event) => setNewDraft({ ...newDraft, options: event.target.value })}
            placeholder="选项，一行一个：A. ..."
          />
        ) : null}
        <textarea
          value={newDraft.analysis}
          onChange={(event) => setNewDraft({ ...newDraft, analysis: event.target.value })}
          placeholder="解析"
        />
        <div className="question-form-grid">
          <input
            value={newDraft.source}
            onChange={(event) => setNewDraft({ ...newDraft, source: event.target.value })}
            placeholder="来源"
          />
          <input
            value={newDraft.knowledgeTags}
            onChange={(event) => setNewDraft({ ...newDraft, knowledgeTags: event.target.value })}
            placeholder="知识标签，用逗号分隔"
          />
          <button className="primary" disabled={Boolean(busy) || !newDraft.stem.trim()}>
            <Plus size={16} /> 新增题目
          </button>
        </div>
      </form>

      <div className="question-manager-toolbar">
        <strong>当前题目</strong>
        <button onClick={() => setShowArchived((value) => !value)} disabled={!archivedQuestions.length}>
          {showArchived ? "隐藏归档题" : `显示归档题 ${archivedQuestions.length}`}
        </button>
      </div>

      <div className="question-editor-list">
        {visibleQuestions.length ? (
          groupedQuestions.map((sourceGroup) => (
            <section key={sourceGroup.key} className="question-source-section">
              <div className="question-source-title">
                <h4>{sourceGroup.label}</h4>
                <span>{sourceGroup.count} 题</span>
              </div>
              {sourceGroup.typeGroups.map((typeGroup) => (
                <div key={`${sourceGroup.key}-${typeGroup.type}`} className="question-type-section">
                  <div className="question-type-title">
                    <strong>{typeGroup.type}</strong>
                    <span>{typeGroup.questions.length} 题</span>
                  </div>
                  {typeGroup.questions.map((question) => (
                    <article key={question.id} className={question.is_archived ? "question-editor archived" : "question-editor"}>
              {editingId === question.id ? (
                <form className="question-edit-form" onSubmit={(event) => saveQuestion(event, question.id)}>
                  <div className="question-form-grid">
                    <select
                      value={draft.type}
                      onChange={(event) => setDraft({ ...draft, type: event.target.value })}
                    >
                      {questionTypes.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                    <select
                      value={draft.difficulty}
                      onChange={(event) => setDraft({ ...draft, difficulty: event.target.value })}
                    >
                      {difficultyOptions.map((difficulty) => (
                        <option key={difficulty}>{difficulty}</option>
                      ))}
                    </select>
                    <input
                      value={draft.answer}
                      onChange={(event) => setDraft({ ...draft, answer: event.target.value })}
                      placeholder="答案"
                    />
                    <input
                      value={draft.year}
                      onChange={(event) => setDraft({ ...draft, year: event.target.value })}
                      placeholder="年份 / 模拟 / 自编"
                    />
                  </div>
                  <textarea
                    value={draft.stem}
                    onChange={(event) => setDraft({ ...draft, stem: event.target.value })}
                    required
                  />
                  {/单选题|多选题/.test(draft.type) ? (
                    <textarea
                      value={draft.options}
                      onChange={(event) => setDraft({ ...draft, options: event.target.value })}
                    />
                  ) : null}
                  <textarea
                    value={draft.analysis}
                    onChange={(event) => setDraft({ ...draft, analysis: event.target.value })}
                    placeholder="解析"
                  />
                  <div className="question-form-grid">
                    <input
                      value={draft.source}
                      onChange={(event) => setDraft({ ...draft, source: event.target.value })}
                      placeholder="来源"
                    />
                    <input
                      value={draft.knowledgeTags}
                      onChange={(event) => setDraft({ ...draft, knowledgeTags: event.target.value })}
                      placeholder="知识标签"
                    />
                    <button className="primary" disabled={Boolean(busy) || !draft.stem.trim()}>
                      保存修改
                    </button>
                    <button type="button" onClick={() => setEditingId(null)}>
                      取消
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="question-editor-head">
                    <div className="question-meta">
                      <span>{question.id}</span>
                      <strong>{question.type || "题目"}</strong>
                      <em>{questionSourceKindLabel(question.question_source_kind)}</em>
                      {question.is_archived ? <em>已隐藏</em> : null}
                      {question.answer ? <em>答案：{question.answer}</em> : <em>答案待补充</em>}
                      {question.source ? <em>{question.source}</em> : null}
                    </div>
                    <div className="question-editor-actions">
                      <button onClick={() => startEditing(question)} disabled={Boolean(busy)}>
                        编辑
                      </button>
                      {question.is_archived ? (
                        <button onClick={() => restoreTeacherQuestion(question.id)} disabled={Boolean(busy)}>
                          恢复
                        </button>
                      ) : (
                        <button className="danger-button" onClick={() => archiveTeacherQuestion(question.id)} disabled={Boolean(busy)}>
                          隐藏
                        </button>
                      )}
                    </div>
                  </div>
                  <QuestionContent text={question.stem} className="question-editor-stem" />
                  {question.options ? <div className="question-editor-options">{parseQuestionOptions(question.options).map((option, index) => <QuestionContent key={index} text={option} />)}</div> : null}
                  <div>解析：<QuestionContent text={question.analysis || "暂无解析"} /></div>
                </>
              )}
                    </article>
                  ))}
                </div>
              ))}
            </section>
          ))
        ) : (
          <div className="empty">当前章节还没有题目。可先导入当前章节习题，或手动新增。</div>
        )}
      </div>
    </section>
  );
}

function StudentWorkspace({
  selected,
  detail,
  latestTeaching,
  busy,
  submitQuestionAttempt,
  loadWrongQuestions,
  loadMockQuestions,
  submitMockExam,
  exportFile,
  chapters,
  routePath,
  navigateTo,
}) {
  const [tab, setTab] = useState(() => routeToStudentTab(routePath));
  const [answers, setAnswers] = useState({});
  const [practiceResults, setPracticeResults] = useState({});
  const [wrongQuestions, setWrongQuestions] = useState([]);
  const [mockQuestions, setMockQuestions] = useState([]);
  const [mockAnswers, setMockAnswers] = useState({});
  const [mockResult, setMockResult] = useState(null);
  const [studentBusy, setStudentBusy] = useState("");
  const [studentError, setStudentError] = useState("");

  const questions = detail?.questions || [];
  const groupedPracticeQuestions = buildQuestionGroups(questions);
  const outline = detail?.outlines?.[0] || null;
  const practiceQuestions = questions;

  useEffect(() => {
    setTab(routeToStudentTab(routePath));
  }, [routePath]);

  useEffect(() => {
    setAnswers({});
    setPracticeResults({});
    setWrongQuestions([]);
    setMockQuestions([]);
    setMockAnswers({});
    setMockResult(null);
    setStudentError("");
  }, [selected?.id]);

  async function withStudentBusy(label, fn) {
    setStudentBusy(label);
    setStudentError("");
    try {
      await fn();
    } catch (error) {
      setStudentError(error.message);
    } finally {
      setStudentBusy("");
    }
  }

  async function submitPractice(question) {
    const selectedAnswer = answers[question.id];
    await withStudentBusy("提交答案", async () => {
      const data = await submitQuestionAttempt(question.id, selectedAnswer, "practice");
      setPracticeResults((current) => ({ ...current, [question.id]: data.result }));
    });
  }

  async function refreshWrongQuestions() {
    await withStudentBusy("加载错题", async () => {
      const data = await loadWrongQuestions(selected.id);
      setWrongQuestions(data.wrongQuestions || []);
    });
  }

  async function startMockExam() {
    await withStudentBusy("生成模考试卷", async () => {
      const data = await loadMockQuestions(selected.id);
      setMockQuestions(data.questions || []);
      setMockAnswers({});
      setMockResult(null);
    });
  }

  async function finishMockExam() {
    await withStudentBusy("提交模拟考试", async () => {
      const data = await submitMockExam(
        mockQuestions.map((question) => ({
          questionId: question.id,
          selectedAnswer: mockAnswers[question.id] || "",
        })),
      );
      setMockResult(data.result);
      await refreshWrongQuestions();
    });
  }

  if (routePath === "/student" || routePath === "/chapters") {
    return (
      <StudentHome
        chapters={chapters}
        selected={selected}
        detail={detail}
        latestTeaching={latestTeaching}
        navigateTo={navigateTo}
      />
    );
  }

  if (!selected) return <div className="empty">请选择一个章节开始学习。</div>;
  return (
    <>
      <section className="student-overview">
        <article>
          <BookOpen size={18} />
          <strong>章节学习</strong>
          <span>{latestTeaching ? "已有教学页" : "待老师生成教学页"}</span>
        </article>
        <article>
          <ClipboardList size={18} />
          <strong>{questions.length}</strong>
          <span>本章题目</span>
        </article>
        <article>
          <Target size={18} />
          <strong>{wrongQuestions.length}</strong>
          <span>已加载错题</span>
        </article>
      </section>

      <section className="student-tabs" aria-label="学生学习功能">
        {[
          ["learn", "章节学习"],
          ["practice", "章节练习"],
          ["wrong", "错题回看"],
          ["mock", "模拟考试"],
          ["resources", "资料导出"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={tab === value ? "active" : ""}
            onClick={() => {
              navigateTo(routeForStudentTab(value, selected.id));
              if (value === "wrong" && !wrongQuestions.length) refreshWrongQuestions();
            }}
          >
            {label}
          </button>
        ))}
      </section>

      {studentError ? <div className="error">{studentError}</div> : null}
      {studentBusy ? (
        <div className="busy">
          <Loader2 size={18} className="spin" /> {studentBusy}
        </div>
      ) : null}

      {tab === "learn" ? (
        <section className="student-grid">
          <StudentInfoPanel title="学习目标" icon={<BookOpen size={18} />}>
            {outline?.new_outline_points ? (
              <pre>{outline.new_outline_points}</pre>
            ) : (
              <p className="muted">老师完成 A 自动填充考点后，这里会显示本章学习目标。</p>
            )}
          </StudentInfoPanel>
          <StudentInfoPanel title="重点与难点" icon={<Target size={18} />}>
            {outline ? (
              <>
                <h4>重点</h4>
                <pre>{outline.key_points || "暂无"}</pre>
                <h4>难点</h4>
                <pre>{outline.hard_points || "暂无"}</pre>
              </>
            ) : (
              <p className="muted">暂无考点分析。</p>
            )}
          </StudentInfoPanel>
          <StudentInfoPanel title="本章任务" icon={<CheckCircle2 size={18} />}>
            <ul className="clean-list">
              <li>先通读章节教学页，标记不熟悉概念。</li>
              <li>完成本章练习，提交后查看答案解析。</li>
              <li>回看错题，再用模拟考试检验掌握情况。</li>
            </ul>
          </StudentInfoPanel>
        </section>
      ) : null}

      {tab === "practice" ? (
        <section className="student-section">
          <div className="section-title">
            <FileText size={18} />
            <h2>章节练习</h2>
            <span className="pill">{practiceQuestions.length} 题</span>
          </div>
          {practiceQuestions.length ? (
            groupedPracticeQuestions.map((sourceGroup) => (
              <section key={sourceGroup.key} className="student-question-source-section">
                <div className="question-source-title">
                  <h3>{sourceGroup.label}</h3>
                  <span>{sourceGroup.count} 题</span>
                </div>
                {sourceGroup.typeGroups.map((typeGroup) => (
                  <div key={`${sourceGroup.key}-${typeGroup.type}`} className="student-question-type-section">
                    <div className="question-type-title">
                      <strong>{typeGroup.type}</strong>
                      <span>{typeGroup.questions.length} 题</span>
                    </div>
                    {typeGroup.questions.map((question, index) => (
                      <QuestionCard
                        key={question.id}
                        question={question}
                        index={index + 1}
                        value={answers[question.id] || ""}
                        onChange={(value) =>
                          setAnswers((current) => ({ ...current, [question.id]: value }))
                        }
                        result={practiceResults[question.id]}
                        onSubmit={() => submitPractice(question)}
                        disabled={Boolean(busy || studentBusy)}
                      />
                    ))}
                  </div>
                ))}
              </section>
            ))
          ) : (
            <div className="empty">本章还没有题目。老师完成 B 真题自动入库后即可练习。</div>
          )}
        </section>
      ) : null}

      {tab === "wrong" ? (
        <section className="student-section">
          <div className="section-title">
            <XCircle size={18} />
            <h2>错题回看</h2>
            <button onClick={refreshWrongQuestions} disabled={Boolean(studentBusy)}>
              <RefreshCw size={15} /> 刷新错题
            </button>
          </div>
          {wrongQuestions.length ? (
            wrongQuestions.map((question, index) => (
              <WrongQuestionCard key={question.id} question={question} index={index + 1} />
            ))
          ) : (
            <div className="empty">暂无错题。完成章节练习或模拟考试后，答错的题会出现在这里。</div>
          )}
        </section>
      ) : null}

      {tab === "mock" ? (
        <section className="student-section">
          <div className="section-title">
            <Layers size={18} />
            <h2>模拟考试</h2>
            <button onClick={startMockExam} disabled={Boolean(studentBusy || !questions.length)}>
              <Sparkles size={15} /> 生成本章模考
            </button>
          </div>
          {mockQuestions.length ? (
            <>
              {mockQuestions.map((question, index) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  index={index + 1}
                  value={mockAnswers[question.id] || ""}
                  onChange={(value) =>
                    setMockAnswers((current) => ({ ...current, [question.id]: value }))
                  }
                  result={mockResult?.questions?.find((item) => item.questionId === question.id)}
                  disabled={Boolean(mockResult)}
                  compactSubmit
                />
              ))}
              {!mockResult ? (
                <button className="primary" onClick={finishMockExam} disabled={Boolean(studentBusy)}>
                  <CheckCircle2 size={16} /> 提交模拟考试
                </button>
              ) : (
                <MockResult result={mockResult} />
              )}
            </>
          ) : (
            <div className="empty">点击“生成本章模考”后，系统会从本章题库抽取一组题。</div>
          )}
        </section>
      ) : null}

      {tab === "resources" ? (
        <section className="student-section">
          <div className="section-title">
            <Download size={18} />
            <h2>资料导出</h2>
          </div>
          <div className="resource-actions">
            <button onClick={() => exportFile("site")}>导出教学网页</button>
            <button onClick={() => exportFile("ppt")}>导出演示 PPT</button>
            <button onClick={() => exportFile("question-bank")}>导出章节题库</button>
            <button onClick={() => exportFile("markdown")}>导出 Markdown</button>
          </div>
          <ChapterPanels detail={detail} />
        </section>
      ) : null}

      {tab === "learn" ? <TeachingPreview latestTeaching={latestTeaching} /> : null}
    </>
  );
}

function StudentHome({ chapters, selected, detail, latestTeaching, navigateTo }) {
  const currentQuestions = detail?.questions?.length || 0;
  const [chapterListOpen, setChapterListOpen] = useState(false);
  const visibleChapters = chapterListOpen
    ? chapters
    : selected
      ? [selected]
      : chapters.slice(0, 1);

  function openChapter(chapterId) {
    setChapterListOpen(false);
    navigateTo(`/chapters/${chapterId}`);
  }

  return (
    <>
      <section className="student-home">
        <div className="section-title">
          <BookOpen size={18} />
          <h2>学习首页</h2>
        </div>
        <div className="learning-path">
          {[
            ["01", "预习章节", "先看学习目标和重点难点"],
            ["02", "完成练习", "按章节刷题并查看解析"],
            ["03", "回看错题", "集中处理易错概念"],
            ["04", "模拟考试", "检查本章掌握情况"],
          ].map(([step, title, text]) => (
            <article key={step}>
              <span>{step}</span>
              <strong>{title}</strong>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="quick-actions">
          <button onClick={() => navigateTo(selected ? `/chapters/${selected.id}` : "/chapters")}>
            <BookOpen size={16} /> 进入当前章节
          </button>
          <button onClick={() => navigateTo("/practice")}>
            <FileText size={16} /> 开始刷题
          </button>
          <button onClick={() => navigateTo("/wrong-questions")}>
            <XCircle size={16} /> 回看错题
          </button>
          <button onClick={() => navigateTo("/mock-exam")}>
            <Layers size={16} /> 模拟考试
          </button>
        </div>
      </section>

      <section className="student-section">
        <div className="section-title">
          <ClipboardList size={18} />
          <h2>课程章节</h2>
          <span className="pill">{chapters.length} 个章节</span>
          {chapters.length > 1 ? (
            <button onClick={() => setChapterListOpen((open) => !open)}>
              {chapterListOpen ? "收起章节" : "切换章节"}
            </button>
          ) : null}
        </div>
        <div className={`chapter-card-grid ${chapterListOpen ? "" : "compact"}`}>
          {visibleChapters.map((chapter) => (
            <article key={chapter.id} className={chapter.id === selected?.id ? "active" : ""}>
              <strong>{chapter.title}</strong>
              <p>{chapter.status || "待生成"}</p>
              <div className="chapter-card-meta">
                {chapter.id === selected?.id ? <span>{currentQuestions} 题</span> : null}
                {chapter.id === selected?.id && latestTeaching ? <span>已有教学页</span> : null}
              </div>
              <button onClick={() => openChapter(chapter.id)}>
                进入学习
              </button>
            </article>
          ))}
          {!chapters.length ? <div className="empty">暂无开放章节，请等待老师发布。</div> : null}
        </div>
      </section>
    </>
  );
}

function StudentInfoPanel({ title, icon, children }) {
  return (
    <section className="panel student-info">
      <div className="panel-title">
        {icon}
        <h3>{title}</h3>
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function QuestionCard({
  question,
  index,
  value,
  onChange,
  result,
  onSubmit,
  disabled,
  compactSubmit,
}) {
  const options = parseQuestionOptions(question.options);
  const isTrueFalseQuestion = /判断/.test(question.type || "");
  const isTextAnswer = !isTrueFalseQuestion && (!options.length || /简答|操作/.test(question.type || ""));
  return (
    <article className="question-card">
      <div className="question-meta">
        <span>{String(index).padStart(2, "0")}</span>
        <strong>{question.type || "题目"}</strong>
        <em>{questionSourceKindLabel(inferClientQuestionSourceKind(question))}</em>
        {question.year ? <em>{question.year}</em> : null}
        {question.source ? <em>{question.source}</em> : null}
      </div>
      <QuestionContent text={question.stem} className="question-stem" />
      {isTrueFalseQuestion ? (
        <div className="true-false-grid">
          {[
            ["对", "✅ 正确"],
            ["错", "❌ 错误"],
          ].map(([answer, label]) => (
            <button
              key={answer}
              className={value === answer ? "selected" : ""}
              onClick={() => onChange(answer)}
              disabled={disabled}
            >
              {label}
            </button>
          ))}
        </div>
      ) : isTextAnswer ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="填写你的答案"
          disabled={disabled}
        />
      ) : (
        <div className="option-grid">
          {options.map((option) => {
            const key = optionKey(option);
            const selected = selectedAnswerIncludes(value, key);
            return (
              <div key={`${key}-${option}`} className="question-option">
                <button
                  className={selected ? "selected" : ""}
                  onClick={() => onChange(toggleOptionAnswer(value, key, question.type))}
                  disabled={disabled}
                >
                  {stripQuestionImageLines(option) || `${key}. 查看配图`}
                </button>
                <QuestionContent text={imageLinesOnly(option)} />
              </div>
            );
          })}
        </div>
      )}
      {!compactSubmit && !result ? (
        <button onClick={onSubmit} disabled={disabled || !String(value || "").trim()}>
          提交答案
        </button>
      ) : null}
      {result ? <AnswerResult result={result} /> : null}
    </article>
  );
}

function AnswerResult({ result }) {
  const isCorrect = Boolean(result.isCorrect);
  return (
    <div className={`answer-result ${isCorrect ? "correct" : "wrong"}`}>
      <strong>
        {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
        {isCorrect ? "回答正确" : "需要回看"}
      </strong>
      <p>你的答案：{result.selectedAnswer || "未记录"}</p>
      <p>正确答案：{isMissingAnswer(result.correctAnswer) ? "本题答案待老师补充" : result.correctAnswer}</p>
      <div>解析：<QuestionContent text={result.analysis || "暂无解析"} /></div>
    </div>
  );
}

function isMissingAnswer(answer) {
  const value = String(answer || "").trim();
  return !value || value === "未填写" || value === "暂无";
}

function WrongQuestionCard({ question, index }) {
  return (
    <article className="question-card wrong-card">
      <div className="question-meta">
        <span>{String(index).padStart(2, "0")}</span>
        <strong>{question.type}</strong>
        <em>{question.chapter_title}</em>
        <em>错 {question.wrong_count} 次</em>
      </div>
      <QuestionContent text={question.stem} className="question-stem" />
      {question.options ? <div className="wrong-question-options">{parseQuestionOptions(question.options).map((option, optionIndex) => <QuestionContent key={optionIndex} text={option} />)}</div> : null}
      <p>你的答案：{question.last_selected_answer || "未记录"}</p>
      <p>正确答案：{question.answer || "未填写"}</p>
      <details className="md-details">
        <summary>查看解析</summary>
        <QuestionContent text={question.analysis || "暂无解析"} />
      </details>
    </article>
  );
}

function MockResult({ result }) {
  const analysis = result.analysis;
  return (
    <section className="mock-result">
      <div>
        <strong>{result.score}</strong>
        <span>分</span>
      </div>
      <p>
        共 {result.total} 题，答对 {result.correct} 题，答错 {result.wrong} 题。
      </p>
      {result.weakChapters?.length ? (
        <p>
          薄弱章节：
          {result.weakChapters.map((chapter) => `${chapter.title}（${chapter.wrongCount} 题）`).join("、")}
        </p>
      ) : (
        <p>本次没有明显薄弱章节。</p>
      )}
      {analysis ? <MockAnalysis analysis={analysis} /> : null}
    </section>
  );
}

function MockAnalysis({ analysis }) {
  const summary = analysis.summary || {};
  const pointStats = analysis.pointStats || analysis.weakKnowledgeTags || [];
  const weaknesses = analysis.weakPoints?.length
    ? analysis.weakPoints.map((item) => `${item.name}（正确率 ${item.accuracy}%）`)
    : pointStats.filter((item) => item.accuracy < 85 && item.wrong > 0).map((item) => `${item.name}（正确率 ${item.accuracy}%）`);
  const suggestions = analysis.aiSuggestions?.length ? analysis.aiSuggestions : analysis.suggestions || [];
  const nextPractice = analysis.nextPractice || [];
  const providerName = analysis.provider === "codex-luna" ? "Codex Luna" : analysis.provider === "deepseek" ? "DeepSeek" : "基础统计";
  const basis = analysis.basis || {};
  return (
    <div className="mock-analysis">
      <div className="mock-analysis-heading">
        <strong>本次成绩分析</strong>
        <span>{providerName}</span>
      </div>
      <p className="mock-analysis-basis">
        分析依据：{basis.newOutline ? "新大纲考点" : "题目标签"}、{basis.keyPoints ? "重点" : "题目表现"}、{basis.hardPoints ? "难点" : "作答结果"}及本次作答结果
      </p>
      <p className="mock-analysis-summary">
        {analysis.aiSummary || `${summary.level || "学习诊断"}：${summary.message || "建议结合错题继续练习。"}`}
      </p>
      {weaknesses.length ? (
        <p><strong>薄弱考点：</strong>{weaknesses.join("、")}</p>
      ) : null}
      {suggestions.length ? (
        <ul>
          {suggestions.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
        </ul>
      ) : null}
      {nextPractice.length ? (
        <details className="mock-analysis-details">
          <summary>查看下一步练习</summary>
          <ul>
            {nextPractice.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
          </ul>
        </details>
      ) : null}
      {pointStats.length ? (
        <details className="mock-analysis-details">
          <summary>查看考点掌握明细</summary>
          <div className="mock-stat-grid">
            {pointStats.map((item) => (
              <span key={`point-${item.name}`}>{item.name}：{item.correct}/{item.total}（{item.accuracy}%，{item.status || "需要复盘"}）</span>
            ))}
          </div>
        </details>
      ) : null}
      {analysis.pointMapping?.length ? (
        <details className="mock-analysis-details">
          <summary>查看错题对应考点</summary>
          <div className="mock-stat-grid">
            {analysis.pointMapping
              .filter((item) => item.points?.length)
              .map((item) => (
                <span key={`mapping-${item.questionId}`}>第 {item.questionId} 题：{item.points.join("、")}</span>
              ))}
          </div>
        </details>
      ) : null}
      {analysis.fallbackReason ? <p className="mock-analysis-fallback">{analysis.fallbackReason}</p> : null}
    </div>
  );
}

function ChapterPanels({ detail }) {
  return (
    <section className="inspector">
      <Panel title="原始页面" count={detail?.rawPages?.length || 0}>
        {detail?.rawPages?.map((page) => (
          <article key={page.id}>
            <strong>{page.title}</strong>
            <p>{page.source_name}</p>
            <p>{page.source_type === "notion-placeholder" ? "Notion 讲义占位页" : "Qwen Markdown 原始页"}</p>
            {page.notion_url ? (
              <a href={page.notion_url} target="_blank" rel="noreferrer">
                打开 Notion 原始页面
              </a>
            ) : null}
          </article>
        ))}
      </Panel>

      <Panel title="考点分析" count={detail?.outlines?.length || 0}>
        {detail?.outlines?.[0] ? <pre>{detail.outlines[0].key_points}</pre> : null}
      </Panel>

      <Panel title="真题" count={detail?.questions?.length || 0}>
        {detail?.questions?.slice(0, 8).map((question) => (
          <article key={question.id}>
            <strong>{question.type}</strong>
            <QuestionContent text={question.stem} />
          </article>
        ))}
      </Panel>
    </section>
  );
}

function TeachingPreview({ latestTeaching }) {
  return (
    <section className="preview">
      <div className="section-title">
        <BookOpen size={18} />
        <h2>章节教学页预览</h2>
      </div>
      {latestTeaching ? (
        <MarkdownPreview markdown={latestTeaching.markdown} allowImages />
      ) : (
        <div className="empty">
          还没有教学页。AI 生成内容需要人工检查后再发布或导出。
        </div>
      )}
    </section>
  );
}

function MarkdownPreview({ markdown, allowImages = false }) {
  return <div className="markdown-preview">{renderMarkdownBlocks(markdown, allowImages)}</div>;
}

function renderMarkdownBlocks(markdown, allowImages = false) {
  const lines = String(markdown || "").split(/\r?\n/);
  const blocks = [];
  let paragraph = [];

  function flushParagraph(key) {
    const text = paragraph.join("\n").trim();
    paragraph = [];
    if (text) {
      blocks.push(<p key={key}>{renderInline(text)}</p>);
    }
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trimEnd();
    const chapterImage = allowImages ? parseChapterImage(line) : null;
    if (chapterImage) {
      flushParagraph(`p-${index}`);
      blocks.push(<ChapterImage key={`${index}-${chapterImage.src}`} {...chapterImage} />);
      continue;
    }
    if (!line.trim()) {
      flushParagraph(`p-${index}`);
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      flushParagraph(`p-${index}`);
      blocks.push(<hr key={`hr-${index}`} className="slide-break" />);
      continue;
    }
    if (/^```/.test(line.trim())) {
      flushParagraph(`p-${index}`);
      const parsed = collectCodeBlock(lines, index);
      if (parsed.lang === "mermaid") {
        blocks.push(<MermaidDiagram key={`mermaid-${index}`} chart={parsed.body.join("\n")} />);
      } else {
        blocks.push(
          <pre key={`code-${index}`}>
            <code>{parsed.body.join("\n")}</code>
          </pre>,
        );
      }
      index = parsed.endIndex;
      continue;
    }
    if (isMarkdownTableStart(lines, index)) {
      flushParagraph(`p-${index}`);
      const parsed = collectMarkdownTable(lines, index);
      blocks.push(
        <div key={`table-${index}`} className="table-wrap">
          <table>
            <thead>
              <tr>{parsed.header.map((cell, cellIndex) => <th key={`h-${cellIndex}`}>{renderInline(cell)}</th>)}</tr>
            </thead>
            <tbody>
              {parsed.rows.map((row, rowIndex) => (
                <tr key={`r-${rowIndex}`}>
                  {parsed.header.map((_cell, cellIndex) => (
                    <td key={`c-${cellIndex}`}>{renderInline(row[cellIndex] || "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      index = parsed.endIndex;
      continue;
    }
    if (/^<details>\s*$/i.test(line.trim())) {
      flushParagraph(`p-${index}`);
      const parsed = collectDetails(lines, index);
      blocks.push(
        <details key={`details-${index}`} className="md-details">
          <summary>{parsed.summary}</summary>
          <div>{renderMarkdownBlocks(parsed.body.join("\n"), allowImages)}</div>
        </details>,
      );
      index = parsed.endIndex;
      continue;
    }
    if (/^<columns>\s*$/i.test(line.trim())) {
      flushParagraph(`p-${index}`);
      const parsed = collectColumns(lines, index);
      blocks.push(
        <div key={`columns-${index}`} className="md-columns">
          {(parsed.columns.length ? parsed.columns : [[]]).map((column, columnIndex) => (
            <div key={`column-${columnIndex}`} className="md-column">
              {renderMarkdownBlocks(column.join("\n"), allowImages)}
            </div>
          ))}
        </div>,
      );
      index = parsed.endIndex;
      continue;
    }
    if (/^<callout\b/i.test(line.trim())) {
      flushParagraph(`p-${index}`);
      const parsed = collectCallout(lines, index);
      blocks.push(
        <aside key={`callout-${index}`} className={`md-callout ${toToneClass(parsed.color)}`}>
          <span>{parsed.icon}</span>
          <div>{renderMarkdownBlocks(parsed.body.join("\n"), allowImages)}</div>
        </aside>,
      );
      index = parsed.endIndex;
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph(`p-${index}`);
      const level = heading[1].length;
      const content = renderInline(heading[2]);
      const HeadingTag = `h${Math.min(level, 6)}`;
      blocks.push(<HeadingTag key={`h-${index}`}>{content}</HeadingTag>);
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <ul key={`ul-${index}`}>
          <li>{renderInline(bullet[1])}</li>
        </ul>,
      );
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph("p-final");
  return blocks;
}

function MermaidDiagram({ chart }) {
  const idRef = useRef(`mermaid-${Math.random().toString(36).slice(2)}`);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const normalizedChart = String(chart || "").trim();

  useEffect(() => {
    let cancelled = false;
    setSvg("");
    setError("");

    if (!normalizedChart) {
      setError("导图内容为空");
      return () => {
        cancelled = true;
      };
    }

    loadMermaid()
      .then((mermaid) => mermaid.render(`${idRef.current}-${Date.now()}`, normalizedChart))
      .then(({ svg: renderedSvg }) => {
        if (!cancelled) setSvg(renderedSvg);
      })
      .catch((renderError) => {
        if (!cancelled) setError(renderError?.message || "Mermaid 语法错误");
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedChart]);

  if (svg) {
    return (
      <div className="md-mermaid-diagram">
        <div className="md-mermaid-svg" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="md-mermaid-diagram error">
        <strong>导图渲染失败，请检查 Mermaid 语法。</strong>
        <p>{error}</p>
        <pre>
          <code>{normalizedChart}</code>
        </pre>
      </div>
    );
  }

  return <div className="md-mermaid-diagram loading">正在渲染导图...</div>;
}

function isMarkdownTableStart(lines, index) {
  const header = lines[index]?.trim();
  const divider = lines[index + 1]?.trim();
  return isMarkdownTableRow(header) && isMarkdownTableDivider(divider);
}

function isMarkdownTableRow(line) {
  const text = String(line || "").trim();
  return text.includes("|") && splitMarkdownTableRow(text).length > 1;
}

function isMarkdownTableDivider(line) {
  const cells = splitMarkdownTableRow(line);
  return Boolean(
    cells.length > 1 &&
      cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, ""))),
  );
}

function splitMarkdownTableRow(line) {
  let text = String(line || "").trim();
  if (!text.includes("|")) return [];
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|")) text = text.slice(0, -1);
  return text.split("|").map((cell) => cell.trim());
}

function collectMarkdownTable(lines, startIndex) {
  const header = splitMarkdownTableRow(lines[startIndex]);
  const rows = [];
  let endIndex = startIndex + 1;
  for (let index = startIndex + 2; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!isMarkdownTableRow(line) || isMarkdownTableDivider(line)) break;
    rows.push(splitMarkdownTableRow(line));
    endIndex = index;
  }
  return { header, rows, endIndex };
}

function collectCodeBlock(lines, startIndex) {
  const opening = lines[startIndex].trim();
  const lang = opening.replace(/^```/, "").trim().toLowerCase();
  const body = [];
  let endIndex = startIndex;
  for (let index = startIndex + 1; index < lines.length; index++) {
    const line = lines[index];
    if (/^```\s*$/.test(line.trim())) {
      endIndex = index;
      break;
    }
    body.push(line);
    endIndex = index;
  }
  return { lang, body, endIndex };
}

function collectColumns(lines, startIndex) {
  const columns = [];
  let current = null;
  let endIndex = startIndex;
  for (let index = startIndex + 1; index < lines.length; index++) {
    const line = lines[index].trimEnd();
    if (/^<\/columns>\s*$/i.test(line.trim())) {
      if (current) columns.push(current);
      endIndex = index;
      break;
    }
    if (/^<column>\s*$/i.test(line.trim())) {
      if (current) columns.push(current);
      current = [];
      endIndex = index;
      continue;
    }
    if (/^<\/column>\s*$/i.test(line.trim())) {
      if (current) columns.push(current);
      current = null;
      endIndex = index;
      continue;
    }
    if (current) current.push(line);
    endIndex = index;
  }
  if (current) columns.push(current);
  return { columns, endIndex };
}

function collectDetails(lines, startIndex) {
  let summary = "答案与解析";
  const body = [];
  let endIndex = startIndex;
  for (let index = startIndex + 1; index < lines.length; index++) {
    const line = lines[index].trimEnd();
    const summaryMatch = /^<summary>(.*?)<\/summary>\s*$/i.exec(line.trim());
    if (summaryMatch) {
      summary = summaryMatch[1] || summary;
      continue;
    }
    if (/^<\/details>\s*$/i.test(line.trim())) {
      endIndex = index;
      break;
    }
    body.push(line);
    endIndex = index;
  }
  return { summary, body, endIndex };
}

function collectCallout(lines, startIndex) {
  const opening = lines[startIndex].trim();
  const icon = /icon="([^"]+)"/i.exec(opening)?.[1] || "💡";
  const color = /color="([^"]+)"/i.exec(opening)?.[1] || "default";
  const openingRemainder = opening.replace(/^<callout\b[^>]*>/i, "").trim();
  const oneLine = /<\/callout>\s*$/i.test(openingRemainder);
  const body = openingRemainder
    ? [openingRemainder.replace(/<\/callout>\s*$/i, "").trim()].filter(Boolean)
    : [];
  let endIndex = startIndex;
  if (!oneLine) {
    for (let index = startIndex + 1; index < lines.length; index++) {
      const line = lines[index].trimEnd();
      if (/<\/callout>\s*$/i.test(line.trim())) {
        const beforeClose = line.replace(/<\/callout>\s*$/i, "").trim();
        if (beforeClose) body.push(beforeClose);
        endIndex = index;
        break;
      }
      body.push(line);
      endIndex = index;
    }
  }
  return { icon, color, body, endIndex };
}

function renderInline(text) {
  const nodes = [];
  const pattern =
    /<mark\s+color="([^"]+)">([\s\S]*?)<\/mark>|<span\s+color="([^"]+)">([\s\S]*?)<\/span>|\*\*([^*]+)\*\*/gi;
  let lastIndex = 0;
  let key = 0;
  const value = String(text || "");
  for (const match of String(text || "").matchAll(pattern)) {
    if (match.index > lastIndex) {
      nodes.push(...renderMathInline(value.slice(lastIndex, match.index), `txt-${key++}`));
    }
    if (match[1] || match[3]) {
      nodes.push(
        <mark key={`mark-${key++}`} className={toToneClass(match[1] || match[3])}>
          {renderMathInline(match[2] || match[4], `mark-${key}`)}
        </mark>,
      );
    } else {
      nodes.push(<strong key={`strong-${key++}`}>{renderMathInline(match[5], `strong-${key}`)}</strong>);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < value.length) {
    nodes.push(...renderMathInline(value.slice(lastIndex), `txt-${key++}`));
  }
  return nodes;
}

function renderMathInline(text, keyPrefix = "math") {
  const value = String(text || "");
  const nodes = [];
  const exponent = String.raw`\{(?:[+\-−]?\d+|[A-Za-z])\}|[+\-−]?\d+|[A-Za-z]`;
  const subscript = String.raw`\{[+\-−]?\d+\}|[+\-−]?\d`;
  const pattern = new RegExp(String.raw`\\times|\^(${exponent})|_(${subscript})`, "g");
  let lastIndex = 0;
  let key = 0;

  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    const marker = match[0][0];
    if ((marker === "^" || marker === "_") && !/[A-Za-z0-9)]/.test(value[index - 1] || "")) {
      continue;
    }
    if (index > lastIndex) nodes.push(value.slice(lastIndex, index));
    if (match[0] === "\\times") {
      nodes.push("×");
    } else if (marker === "^") {
      nodes.push(
        <sup key={`${keyPrefix}-sup-${key++}`} className="md-sup">
          {stripMathBraces(match[1])}
        </sup>,
      );
    } else {
      nodes.push(
        <sub key={`${keyPrefix}-sub-${key++}`} className="md-sub">
          {stripMathBraces(match[2])}
        </sub>,
      );
    }
    lastIndex = index + match[0].length;
  }
  if (lastIndex < value.length) nodes.push(value.slice(lastIndex));
  return nodes;
}

function stripMathBraces(value) {
  return String(value || "")
    .replace(/^\{/, "")
    .replace(/\}$/, "")
    .replace(/−/g, "-");
}

function parseQuestionOptions(options) {
  const value = String(options || "").trim();
  if (!value) return [];
  const lineItems = value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
  if (lineItems.length > 1) {
    const grouped = [];
    for (const line of lineItems) {
      if (/^[A-H][.．、]\s*/i.test(line)) grouped.push(line);
      else if (grouped.length) grouped[grouped.length - 1] += `\n${line}`;
    }
    return grouped.length ? grouped : lineItems;
  }
  const matches = [...value.matchAll(/(?:^|\s)([A-H][\.．、]\s*[\s\S]*?)(?=\s+[A-H][\.．、]\s*|$)/gi)]
    .map((match) => match[1].trim())
    .filter(Boolean);
  return matches.length > 1 ? matches : [value];
}

function stripQuestionImageLines(value) {
  return String(value || "").split(/\r?\n/).filter((line) => !parseChapterImage(line)).join("\n").trim();
}

function imageLinesOnly(value) {
  return String(value || "").split(/\r?\n/).filter((line) => parseChapterImage(line)).join("\n");
}

function QuestionContent({ text, className = "" }) {
  return <div className={`question-content ${className}`}>
    {String(text || "").split(/\r?\n/).filter(Boolean).map((line, index) => {
      const image = parseChapterImage(line);
      return image ? <ChapterImage key={`${index}-${image.src}`} {...image} /> : <p key={index}>{line}</p>;
    })}
  </div>;
}

function parseKnowledgeTags(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed.map((item) => String(item || "").trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function splitTags(value) {
  return String(value || "")
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function optionKey(option) {
  return /^[A-H]/i.exec(String(option || "").trim())?.[0]?.toUpperCase() || String(option || "").trim();
}

function selectedAnswerIncludes(answer, key) {
  return String(answer || "").toUpperCase().includes(String(key || "").toUpperCase());
}

function toggleOptionAnswer(currentAnswer, key, questionType) {
  const current = String(currentAnswer || "").toUpperCase();
  const normalizedKey = String(key || "").toUpperCase();
  if (!/多选/.test(questionType || "")) return normalizedKey;
  const values = new Set(current.match(/[A-H]/g) || []);
  if (values.has(normalizedKey)) values.delete(normalizedKey);
  else values.add(normalizedKey);
  return [...values].sort().join("");
}

function trialAnswerCorrect(selectedAnswer, correctAnswer) {
  const normalize = (answer) => {
    const raw = String(answer || "").trim();
    if (!raw) return "";
    const lower = raw.toLowerCase();
    if (/^(√|对|正确|true|t|yes|y)$/i.test(lower) || /^(√|对|正确)(?:\s|。|，|,|\.|（|\()/i.test(raw)) return "TRUE";
    if (/^(×|x|错|错误|false|f|no|n)$/i.test(lower) || /^(×|x|错|错误)(?:\s|。|，|,|\.|（|\()/i.test(raw)) return "FALSE";
    const letters = raw.toUpperCase().match(/[A-H]/g);
    if (letters?.length) return [...new Set(letters)].sort().join("");
    return raw.replace(/\s+/g, "").toUpperCase();
  };
  const expected = normalize(correctAnswer);
  return Boolean(expected && normalize(selectedAnswer) === expected);
}

function toToneClass(value) {
  const normalized = String(value || "default")
    .trim()
    .replace(/_bg$/i, "_background")
    .replace(/_/g, "-");
  return `tone-${normalized}`;
}

function FlowCard({ index, title, icon, children }) {
  return (
    <section className="flow-card">
      <div className="card-title">
        <span>{index}</span>
        {icon}
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Panel({ title, count, children }) {
  return (
    <section className="panel">
      <div className="panel-title">
        <FileText size={16} />
        <h3>{title}</h3>
        <span>{count}</span>
      </div>
      <div className="panel-body">{children || <p className="muted">暂无</p>}</div>
    </section>
  );
}

function FullPageMessage({ icon, title, description, action }) {
  return (
    <main className="auth-shell">
      <section className="auth-panel message-panel">
        <div className="message-icon">{icon}</div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
        {action}
      </section>
    </main>
  );
}

function statusText(status) {
  if (status === "approved") return "已通过";
  if (status === "rejected") return "已拒绝";
  return "待审核";
}

function chapterIdFromPath(pathname) {
  const match = /^\/chapters\/(\d+)/.exec(String(pathname || ""));
  return match ? Number(match[1]) : 0;
}

function routeToStudentTab(pathname) {
  const path = String(pathname || "/");
  if (path === "/practice") return "practice";
  if (path === "/wrong-questions") return "wrong";
  if (path === "/mock-exam") return "mock";
  if (path === "/resources") return "resources";
  return "learn";
}

function routeForStudentTab(tab, selectedId) {
  if (tab === "practice") return "/practice";
  if (tab === "wrong") return "/wrong-questions";
  if (tab === "mock") return "/mock-exam";
  if (tab === "resources") return "/resources";
  return selectedId ? `/chapters/${selectedId}` : "/chapters";
}

function studentPageTitle(pathname, selected) {
  const path = String(pathname || "/");
  if (path === "/student") return "学习首页";
  if (path === "/chapters") return "课程章节";
  if (path === "/practice") return "章节练习";
  if (path === "/wrong-questions") return "错题回看";
  if (path === "/mock-exam") return "模拟考试";
  if (path === "/resources") return "资料下载";
  return selected?.title || "章节学习";
}

createRoot(document.getElementById("root")).render(<App />);
