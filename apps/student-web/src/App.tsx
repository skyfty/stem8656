import type { Course, Exam, ExamAttempt, Question } from '@stem86/platform-shared';

import {
  api,
  AppShell,
  AuthProvider,
  EditorLauncher,
  LoginPage,
  post,
  put,
  SafeHtml,
  useAuth,
} from '@stem86/platform-shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Code2, FileQuestion, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';

function PageTitle({ children, description }: { children: React.ReactNode; description?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold">{children}</h1>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
  );
}

function DashboardPage() {
  const [inviteCode, setInviteCode] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const { data } = useQuery({
    queryFn: () =>
      api<{
        attempts: ExamAttempt[];
        courses: number;
        exams: number;
        organizationName: string;
        projects: number;
      }>('/student/dashboard'),
    queryKey: ['student-dashboard'],
  });
  async function joinClass() {
    try {
      const result = await post<{ className: string }>('/student/classes/join', {
        inviteCode,
      });
      setJoinMessage(`已加入 ${result.className}`);
      setInviteCode('');
    } catch (error) {
      setJoinMessage(error instanceof Error ? error.message : '加入班级失败');
    }
  }
  return (
    <>
      <div className="mb-8 rounded-2xl border border-blue-100 bg-blue-50 p-6 md:p-8">
        <div className="text-sm font-medium text-blue-700">{data?.organizationName}</div>
        <h1 className="mt-2 text-3xl font-semibold">继续你的编程学习</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          学习课程、完成题库练习并通过模拟考试检查掌握情况。
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white" to="/courses">
            查看课程
          </Link>
          <Link
            className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm text-blue-700"
            to="/editors"
          >
            进入编程环境
          </Link>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {([
          ['可学习课程', data?.courses ?? 0, BookOpen],
          ['考试任务', data?.exams ?? 0, FileQuestion],
          ['我的作品', data?.projects ?? 0, Code2],
        ] as Array<[string, number, LucideIcon]>).map(([label, value, Icon]) => (
          <div className="flex items-center justify-between rounded-xl border bg-white p-5" key={String(label)}>
            <div>
              <div className="text-sm text-slate-500">{String(label)}</div>
              <div className="mt-2 text-3xl font-semibold">{Number(value)}</div>
            </div>
            <div className="rounded-xl bg-slate-100 p-3 text-slate-600">
              <Icon size={22} />
            </div>
          </div>
        ))}
      </div>
      <section className="mt-6 rounded-xl border bg-white p-5">
        <h2 className="font-medium">加入班级</h2>
        <p className="mt-1 text-sm text-slate-500">输入教师提供的班级邀请码。</p>
        <div className="mt-3 flex max-w-xl gap-2">
          <input
            className="min-w-0 flex-1 rounded-lg border px-3 py-2"
            onChange={(event) => setInviteCode(event.target.value)}
            placeholder="例如 STEM86-DEMO"
            value={inviteCode}
          />
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={!inviteCode.trim()}
            onClick={joinClass}
            type="button"
          >
            加入
          </button>
        </div>
        {joinMessage && <div className="mt-2 text-sm text-blue-700">{joinMessage}</div>}
      </section>
      <section className="mt-6 rounded-xl border bg-white p-5">
        <h2 className="font-medium">最近考试</h2>
        <div className="mt-3 space-y-2">
          {(data?.attempts ?? []).length === 0 && <p className="text-sm text-slate-500">还没有考试记录。</p>}
          {data?.attempts.map((attempt) => (
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 text-sm" key={attempt.id}>
              <span>{attempt.status === 'SUBMITTED' ? '已提交' : '进行中'} · 得分 {attempt.score ?? '--'}</span>
              <Link className="text-blue-600" to={`/result/${attempt.id}`}>查看结果</Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function CoursesPage() {
  const { data = [] } = useQuery({
    queryFn: () => api<Array<Course & { progress: number }>>('/student/courses'),
    queryKey: ['student-courses'],
  });
  return (
    <>
      <PageTitle description="教师推荐和已加入的课程">我的课程</PageTitle>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.map((course) => (
          <Link className="rounded-xl border bg-white p-5 hover:border-blue-300" key={course.id} to={`/courses/${course.id}`}>
            <div className="text-xs font-medium text-blue-600">{course.subject}</div>
            <h2 className="mt-2 text-lg font-semibold">{course.title}</h2>
            <p className="mt-2 min-h-10 text-sm text-slate-500">{course.description}</p>
            <div className="mt-5 flex justify-between text-sm">
              <span>{course.lessonCount} 个课时</span>
              <span className="text-blue-600">{course.progress}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-blue-600" style={{ width: `${course.progress}%` }} />
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

function CourseDetailPage() {
  const { courseId } = useParams();
  const [completed, setCompleted] = useState<string[]>([]);
  const { data = [] } = useQuery({
    queryFn: () =>
      api<
        Array<{
          id: string;
          lessons: Array<{
            content: string;
            id: string;
            resourceType: string;
            resourceUrl?: null | string;
            title: string;
          }>;
          title: string;
        }>
      >(`/student/courses/${courseId}`),
    queryKey: ['student-course', courseId],
  });
  async function complete(lessonId: string) {
    await put('/student/progress', { courseId, lessonId, percent: 100 });
    setCompleted((value) => [...new Set([...value, lessonId])]);
  }
  return (
    <>
      <Link className="mb-4 inline-flex text-sm text-blue-600" to="/courses">← 返回课程</Link>
      <PageTitle>课程学习</PageTitle>
      <div className="space-y-5">
        {data.map((module) => (
          <section className="rounded-xl border bg-white" key={module.id}>
            <h2 className="border-b px-5 py-4 font-semibold">{module.title}</h2>
            <div className="divide-y">
              {module.lessons.map((lesson, index) => (
                <article className="p-5" key={lesson.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-medium">{index + 1}. {lesson.title}</h3>
                    <button
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                        completed.includes(lesson.id)
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'border'
                      }`}
                      onClick={() => complete(lesson.id)}
                      type="button"
                    >
                      <CheckCircle2 size={16} />
                      {completed.includes(lesson.id) ? '已完成' : '标记完成'}
                    </button>
                  </div>
                  <SafeHtml className="lesson-content mt-4 text-sm text-slate-700" html={lesson.content} />
                  {lesson.resourceUrl && ['PDF', 'PPT'].includes(lesson.resourceType) && (
                    <iframe
                      className="mt-4 h-96 w-full rounded-lg border"
                      src={lesson.resourceUrl}
                      title={lesson.title}
                    />
                  )}
                  {lesson.resourceUrl && lesson.resourceType === 'VIDEO' && (
                    <video className="mt-4 max-h-96 w-full rounded-lg bg-black" controls src={lesson.resourceUrl} />
                  )}
                  <Link className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600" to="/editors">
                    打开练习 <ArrowRight size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function QuestionBankPage() {
  const { data = [] } = useQuery({
    queryFn: () => api<Question[]>('/student/question-bank'),
    queryKey: ['student-questions'],
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [results, setResults] = useState<Record<string, { correct: boolean; explanation: string }>>({});
  async function check(id: string) {
    const result = await post<{ correct: boolean; explanation: string }>(
      `/student/question-bank/${id}/check`,
      { answer: answers[id] },
    );
    setResults((value) => ({ ...value, [id]: result }));
  }
  return (
    <>
      <PageTitle description="练习、即时判分和解析">题库练习</PageTitle>
      <div className="space-y-4">
        {data.map((question, index) => (
          <article className="rounded-xl border bg-white p-5" key={question.id}>
            <div className="flex gap-2 text-xs">
              <span className="rounded bg-blue-50 px-2 py-1 text-blue-700">{question.subject}</span>
              <span className="rounded bg-slate-100 px-2 py-1">{question.type}</span>
            </div>
            <h2 className="mt-3 font-medium">{index + 1}. {question.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{question.content}</p>
            <div className="mt-4">
              {(question.type === 'SINGLE' || question.type === 'MULTIPLE') &&
                question.options.map((option, optionIndex) => {
                  const value = String.fromCharCode(65 + optionIndex);
                  return (
                    <label className="mb-2 flex gap-2 rounded-lg border p-3 text-sm" key={option}>
                      <input
                        checked={
                          question.type === 'SINGLE'
                            ? answers[question.id] === value
                            : Array.isArray(answers[question.id]) &&
                              (answers[question.id] as string[]).includes(value)
                        }
                        onChange={(event) => {
                          if (question.type === 'SINGLE') {
                            setAnswers({ ...answers, [question.id]: value });
                          } else {
                            const list = new Set(
                              Array.isArray(answers[question.id])
                                ? (answers[question.id] as string[])
                                : [],
                            );
                            if (event.target.checked) list.add(value);
                            else list.delete(value);
                            setAnswers({ ...answers, [question.id]: [...list] });
                          }
                        }}
                        type={question.type === 'SINGLE' ? 'radio' : 'checkbox'}
                      />
                      {value}. {option}
                    </label>
                  );
                })}
              {question.type === 'JUDGE' && (
                <select
                  className="rounded border px-3 py-2"
                  onChange={(event) =>
                    setAnswers({ ...answers, [question.id]: event.target.value === 'true' })
                  }
                >
                  <option value="">请选择</option>
                  <option value="true">正确</option>
                  <option value="false">错误</option>
                </select>
              )}
              {(question.type === 'FILL' || question.type === 'PROGRAMMING') && (
                <textarea
                  className={`w-full rounded border p-3 ${
                    question.type === 'PROGRAMMING'
                      ? 'min-h-32 bg-slate-950 font-mono text-sm text-slate-100'
                      : 'min-h-14'
                  }`}
                  onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                />
              )}
            </div>
            {question.type !== 'PROGRAMMING' && (
              <button
                className="mt-3 rounded bg-blue-600 px-4 py-2 text-sm text-white"
                onClick={() => check(question.id)}
                type="button"
              >
                提交答案
              </button>
            )}
            {results[question.id] && (
              <div
                className={`mt-3 rounded p-3 text-sm ${
                  results[question.id].correct
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {results[question.id].correct ? '回答正确。' : '答案不正确。'}
                {results[question.id].explanation}
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function ExamsPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { data = [] } = useQuery({
    queryFn: () => api<Exam[]>('/student/exams'),
    queryKey: ['student-exams'],
  });
  const start = useMutation({
    mutationFn: (id: string) => post<ExamAttempt>(`/student/exams/${id}/start`, {}),
    onError: (reason) => setError(reason instanceof Error ? reason.message : '无法开始考试'),
    onSuccess: (attempt) => navigate(`/attempt/${attempt.id}`),
  });
  return (
    <>
      <PageTitle description="模拟与正式测验">考试</PageTitle>
      {error && <div className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((exam) => (
          <article className="rounded-xl border bg-white p-5" key={exam.id}>
            <div className="text-xs font-medium text-blue-600">
              {exam.mode === 'MOCK' ? '模拟考试' : '正式考试'}
            </div>
            <h2 className="mt-2 text-lg font-semibold">{exam.title}</h2>
            <p className="mt-3 flex items-center gap-1 text-sm text-slate-500">
              <Clock3 size={14} /> {exam.durationMinutes} 分钟 · {exam.questionCount} 道题
            </p>
            <button
              className="mt-5 flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm text-white"
              disabled={start.isPending}
              onClick={() => start.mutate(exam.id)}
              type="button"
            >
              <Play size={15} /> 开始答题
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

interface AttemptQuestion {
  content: string;
  id: string;
  options: string[];
  title: string;
  type: string;
}

interface AttemptPayload extends ExamAttempt {
  questions: AttemptQuestion[];
}

function AttemptPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { data } = useQuery({
    queryFn: () => api<AttemptPayload>(`/student/attempts/${attemptId}`),
    queryKey: ['student-attempt', attemptId],
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [now, setNow] = useState(Date.now());
  const submitted = useRef(false);
  useEffect(() => {
    if (data?.answers) setAnswers(data.answers);
  }, [data]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!data || data.status !== 'IN_PROGRESS') return;
    const timer = setTimeout(() => {
      void put(`/student/attempts/${data.id}/answers`, { answers }).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [answers, data]);
  const submit = useMutation({
    mutationFn: () => post(`/student/attempts/${attemptId}/submit`, {}),
    onSuccess: () => navigate(`/result/${attemptId}`),
  });
  const remaining = data?.expiresAt ? Math.max(0, new Date(data.expiresAt).getTime() - now) : 0;
  useEffect(() => {
    if (data?.status === 'IN_PROGRESS' && data.expiresAt && remaining <= 0 && !submitted.current) {
      submitted.current = true;
      submit.mutate();
    }
  }, [data?.expiresAt, data?.status, remaining]);
  if (!data) return <p className="text-sm text-slate-500">正在准备考试…</p>;
  return (
    <>
      <div className="sticky top-16 z-10 mb-5 flex items-center justify-between rounded-xl border bg-white p-4">
        <div>
          <div className="font-semibold">考试作答</div>
          <div className="text-xs text-slate-500">答案自动保存</div>
        </div>
        <div className="font-mono text-xl font-semibold text-blue-700">
          {String(Math.floor(remaining / 60000)).padStart(2, '0')}:
          {String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0')}
        </div>
      </div>
      <div className="space-y-4">
        {data.questions.map((question, index) => (
          <article className="rounded-xl border bg-white p-5" key={question.id}>
            <h2 className="font-semibold">{index + 1}. {question.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{question.content}</p>
            <div className="mt-4">
              {(question.type === 'SINGLE' || question.type === 'MULTIPLE') &&
                question.options.map((option, optionIndex) => {
                  const value = String.fromCharCode(65 + optionIndex);
                  return (
                    <label className="mb-2 flex gap-2 rounded border p-3 text-sm" key={option}>
                      <input
                        checked={
                          question.type === 'SINGLE'
                            ? answers[question.id] === value
                            : Array.isArray(answers[question.id]) &&
                              (answers[question.id] as string[]).includes(value)
                        }
                        onChange={(event) => {
                          if (question.type === 'SINGLE') {
                            setAnswers({ ...answers, [question.id]: value });
                          } else {
                            const list = new Set(
                              Array.isArray(answers[question.id])
                                ? (answers[question.id] as string[])
                                : [],
                            );
                            if (event.target.checked) list.add(value);
                            else list.delete(value);
                            setAnswers({ ...answers, [question.id]: [...list] });
                          }
                        }}
                        type={question.type === 'SINGLE' ? 'radio' : 'checkbox'}
                      />
                      {value}. {option}
                    </label>
                  );
                })}
              {question.type === 'JUDGE' && (
                <select
                  className="rounded border px-3 py-2"
                  onChange={(event) =>
                    setAnswers({ ...answers, [question.id]: event.target.value === 'true' })
                  }
                >
                  <option value="">请选择</option>
                  <option value="true">正确</option>
                  <option value="false">错误</option>
                </select>
              )}
              {(question.type === 'FILL' || question.type === 'PROGRAMMING') && (
                <textarea
                  className={`w-full rounded border p-3 ${
                    question.type === 'PROGRAMMING'
                      ? 'min-h-48 bg-slate-950 font-mono text-sm text-slate-100'
                      : 'min-h-14'
                  }`}
                  onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                  value={String(answers[question.id] ?? '')}
                />
              )}
            </div>
          </article>
        ))}
      </div>
      <button
        className="mt-5 rounded bg-blue-600 px-5 py-2.5 text-white"
        disabled={submit.isPending}
        onClick={() => submit.mutate()}
        type="button"
      >
        提交考试
      </button>
    </>
  );
}

function ResultPage() {
  const { attemptId } = useParams();
  const { data } = useQuery({
    queryFn: () =>
      api<
        ExamAttempt & {
          examTitle: string;
          questions?: Array<AttemptQuestion & { answer: unknown; explanation: string }>;
          releaseAnswers: boolean;
        }
      >(`/student/attempts/${attemptId}/result`),
    queryKey: ['student-result', attemptId],
  });
  return (
    <>
      <PageTitle>考试结果</PageTitle>
      <div className="rounded-xl border bg-white p-6">
        <div className="text-sm text-slate-500">{data?.examTitle}</div>
        <div className="mt-2 text-4xl font-semibold">{data?.score ?? '--'} 分</div>
        <p className="mt-3 text-sm text-slate-500">
          {data?.releaseAnswers ? '答案与解析已经发布。' : '教师尚未发布答案和解析。'}
        </p>
      </div>
      {data?.questions?.map((question, index) => (
        <div className="mt-4 rounded-xl border bg-white p-5" key={question.id}>
          <div className="font-medium">{index + 1}. {question.title}</div>
          <div className="mt-2 text-sm text-emerald-700">正确答案：{String(question.answer)}</div>
          <div className="mt-2 text-sm text-slate-500">{question.explanation}</div>
        </div>
      ))}
      <Link className="mt-5 inline-flex text-sm text-blue-600" to="/exams">返回考试列表</Link>
    </>
  );
}

function ProtectedApp() {
  const { isReady, user } = useAuth();
  const location = useLocation();
  if (!isReady) return <div className="p-10 text-center text-slate-500">正在恢复登录状态…</div>;
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />;
  return (
    <AppShell portal="student">
      <Routes>
        <Route element={<DashboardPage />} path="/home" />
        <Route element={<CoursesPage />} path="/courses" />
        <Route element={<CourseDetailPage />} path="/courses/:courseId" />
        <Route element={<QuestionBankPage />} path="/question-bank" />
        <Route element={<ExamsPage />} path="/exams" />
        <Route element={<AttemptPage />} path="/attempt/:attemptId" />
        <Route element={<ResultPage />} path="/result/:attemptId" />
        <Route element={<EditorLauncher portal="student" />} path="/editors" />
        <Route element={<Navigate replace to="/home" />} path="*" />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider portal="student">
      <Routes>
        <Route element={<LoginPage portal="student" />} path="/login" />
        <Route element={<ProtectedApp />} path="*" />
      </Routes>
    </AuthProvider>
  );
}
