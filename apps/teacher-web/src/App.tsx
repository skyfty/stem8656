import type { Course, Exam, Question } from '@stem86/platform-shared';

import {
  api,
  AppShell,
  AuthProvider,
  EditorLauncher,
  LoginPage,
  patch,
  post,
  useAuth,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, ClipboardCheck, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';

function PageTitle({ children, description }: { children: React.ReactNode; description?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold">{children}</h1>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm text-slate-500">{label}</div>
          <div className="mt-2 text-3xl font-semibold">{value}</div>
        </div>
        <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

function Dashboard() {
  const { data } = useQuery({
    queryFn: () =>
      api<{
        classes: number;
        courses: number;
        exams: number;
        organizationName: string;
        questions: number;
        students: number;
      }>('/teacher/dashboard'),
    queryKey: ['teacher-dashboard'],
  });
  return (
    <>
      <PageTitle description={data?.organizationName}>教师工作台</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BookOpen} label="课程" value={data?.courses ?? 0} />
        <StatCard icon={CheckCircle2} label="题库" value={data?.questions ?? 0} />
        <StatCard icon={ClipboardCheck} label="考试" value={data?.exams ?? 0} />
        <StatCard
          icon={Users}
          label="班级 / 学员"
          value={`${data?.classes ?? 0} / ${data?.students ?? 0}`}
        />
      </div>
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium">备课流程</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            创建课程后组织课时内容，再使用题库组卷并布置给班级。教师端和学员端共用编程环境。
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium">待办提示</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Scratch 作品进入人工评分；Python/C++ 在使用 Judge0 时可自动执行隐藏用例。
          </p>
        </div>
      </section>
    </>
  );
}

function CoursesPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Python');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState('RICH_TEXT');
  const [lessonUrl, setLessonUrl] = useState('');
  const { data = [], isLoading } = useQuery({
    queryFn: () => api<Course[]>('/teacher/courses'),
    queryKey: ['teacher-courses'],
  });
  const create = useMutation({
    mutationFn: () => post('/teacher/courses', { description, subject, title }),
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-courses'] });
    },
  });
  const publish = useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) =>
      patch(`/teacher/courses/${id}/publish`, { published }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['teacher-courses'] }),
  });
  const addLesson = useMutation({
    mutationFn: () =>
      post(`/teacher/courses/${courseId}/lessons`, {
        content: `<h2>${lessonTitle}</h2><p>资源类型：${lessonType}</p>`,
        resourceType: lessonType,
        resourceUrl: lessonUrl || undefined,
        title: lessonTitle,
      }),
    onSuccess: async () => {
      setLessonTitle('');
      setLessonUrl('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-courses'] });
    },
  });
  return (
    <>
      <PageTitle description="课程、章节和课时资源">课程资源</PageTitle>
      <section className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_auto]">
        <input
          className="rounded-lg border border-slate-300 px-3 py-2"
          onChange={(event) => setTitle(event.target.value)}
          placeholder="课程名称"
          value={title}
        />
        <select
          className="rounded-lg border border-slate-300 px-3 py-2"
          onChange={(event) => setSubject(event.target.value)}
          value={subject}
        >
          <option>Python</option>
          <option>Scratch</option>
          <option>C++</option>
          <option>计算思维</option>
        </select>
        <button
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={!title.trim() || create.isPending}
          onClick={() => create.mutate()}
          type="button"
        >
          <Plus size={17} />
          创建课程
        </button>
        <textarea
          className="rounded-lg border border-slate-300 px-3 py-2 md:col-span-3"
          onChange={(event) => setDescription(event.target.value)}
          placeholder="课程简介"
          rows={2}
          value={description}
        />
      </section>
      <section className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <h2 className="font-medium">添加课时资源</h2>
          <p className="mt-1 text-xs text-slate-500">
            支持富文本、PDF、PPT/PPTX、视频和外部链接。
          </p>
        </div>
        <select
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setCourseId(event.target.value)}
          value={courseId}
        >
          <option value="">请选择课程</option>
          {data.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
        <input
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setLessonTitle(event.target.value)}
          placeholder="课时标题"
          value={lessonTitle}
        />
        <select
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setLessonType(event.target.value)}
          value={lessonType}
        >
          <option value="RICH_TEXT">富文本</option>
          <option value="PDF">PDF</option>
          <option value="PPT">PPT / PPTX</option>
          <option value="VIDEO">视频</option>
          <option value="LINK">外部链接</option>
        </select>
        <input
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setLessonUrl(event.target.value)}
          placeholder="资源链接（富文本可留空）"
          value={lessonUrl}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50 md:col-span-2"
          disabled={!courseId || !lessonTitle.trim() || addLesson.isPending}
          onClick={() => addLesson.mutate()}
          type="button"
        >
          添加课时
        </button>
      </section>
      {isLoading ? (
        <p className="text-sm text-slate-500">正在加载课程…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((course) => (
            <article className="rounded-xl border border-slate-200 bg-white p-5" key={course.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-blue-600">{course.subject}</div>
                  <h2 className="mt-1 font-semibold">{course.title}</h2>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">
                  {course.published ? '已发布' : '草稿'}
                </span>
              </div>
              <p className="mt-3 min-h-10 text-sm text-slate-500">
                {course.description || '暂无课程简介'}
              </p>
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-slate-500">{course.lessonCount} 个课时</span>
                <button
                  className="text-blue-600"
                  onClick={() => publish.mutate({ id: course.id, published: !course.published })}
                  type="button"
                >
                  {course.published ? '转为草稿' : '发布课程'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function QuestionBankPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    answer: '',
    content: '',
    explanation: '',
    options: '',
    subject: 'Python',
    title: '',
    type: 'SINGLE',
  });
  const { data = [] } = useQuery({
    queryFn: () => api<Question[]>('/teacher/question-bank'),
    queryKey: ['teacher-questions'],
  });
  const create = useMutation({
    mutationFn: () =>
      post('/teacher/question-bank', {
        ...form,
        answer: form.type === 'JUDGE' ? form.answer === 'true' : form.answer,
        content: form.content || form.title,
        options: form.options.split('\n').filter(Boolean),
      }),
    onSuccess: async () => {
      setForm({ ...form, answer: '', content: '', explanation: '', options: '', title: '' });
      await queryClient.invalidateQueries({ queryKey: ['teacher-questions'] });
    },
  });
  return (
    <>
      <PageTitle description="客观题、填空题和编程题">题库</PageTitle>
      <section className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
        <input
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          placeholder="题目标题"
          value={form.title}
        />
        <div className="grid grid-cols-2 gap-3">
          <select
            className="rounded-lg border px-3 py-2"
            onChange={(event) => setForm({ ...form, type: event.target.value })}
            value={form.type}
          >
            <option value="SINGLE">单选题</option>
            <option value="MULTIPLE">多选题</option>
            <option value="JUDGE">判断题</option>
            <option value="FILL">填空题</option>
            <option value="PROGRAMMING">编程题</option>
          </select>
          <select
            className="rounded-lg border px-3 py-2"
            onChange={(event) => setForm({ ...form, subject: event.target.value })}
            value={form.subject}
          >
            <option>Python</option>
            <option>C++</option>
            <option>Scratch</option>
            <option>计算思维</option>
          </select>
        </div>
        <textarea
          className="rounded-lg border px-3 py-2 md:col-span-2"
          onChange={(event) => setForm({ ...form, content: event.target.value })}
          placeholder="题干"
          rows={2}
          value={form.content}
        />
        <textarea
          className="rounded-lg border px-3 py-2"
          onChange={(event) => setForm({ ...form, options: event.target.value })}
          placeholder="选项，每行一个"
          rows={3}
          value={form.options}
        />
        <div className="space-y-3">
          <input
            className="w-full rounded-lg border px-3 py-2"
            onChange={(event) => setForm({ ...form, answer: event.target.value })}
            placeholder={form.type === 'JUDGE' ? 'true 或 false' : '参考答案'}
            value={form.answer}
          />
          <textarea
            className="w-full rounded-lg border px-3 py-2"
            onChange={(event) => setForm({ ...form, explanation: event.target.value })}
            placeholder="答案解析"
            rows={3}
            value={form.explanation}
          />
        </div>
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white md:col-span-2"
          disabled={!form.title.trim() || create.isPending}
          onClick={() => create.mutate()}
          type="button"
        >
          添加题目
        </button>
      </section>
      <div className="space-y-3">
        {data.map((question) => (
          <article className="rounded-xl border border-slate-200 bg-white p-4" key={question.id}>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded bg-blue-50 px-2 py-1 text-blue-700">{question.subject}</span>
              <span className="rounded bg-slate-100 px-2 py-1">{question.type}</span>
            </div>
            <h2 className="mt-2 font-medium">{question.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{question.content}</p>
          </article>
        ))}
      </div>
    </>
  );
}

function ExamsPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('TIMED');
  const [duration, setDuration] = useState(45);
  const [selected, setSelected] = useState<string[]>([]);
  const { data: exams = [] } = useQuery({
    queryFn: () => api<Exam[]>('/teacher/exams'),
    queryKey: ['teacher-exams'],
  });
  const { data: questions = [] } = useQuery({
    queryFn: () => api<Question[]>('/teacher/question-bank'),
    queryKey: ['teacher-questions'],
  });
  const create = useMutation({
    mutationFn: () =>
      post('/teacher/exams', {
        allowAnswerRelease: mode === 'MOCK',
        attempts: mode === 'MOCK' ? 99 : 1,
        durationMinutes: duration,
        kind: mode === 'MOCK' ? 'LEVEL' : 'CUSTOM',
        mode,
        questionIds: selected,
        title,
      }),
    onSuccess: async () => {
      setTitle('');
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: ['teacher-exams'] });
    },
  });
  const publish = useMutation({
    mutationFn: (id: string) => patch(`/teacher/exams/${id}/publish`, {}),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['teacher-exams'] }),
  });
  return (
    <>
      <PageTitle description="模拟考试和正式限时考试">评测考试</PageTitle>
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <input
            className="rounded-lg border px-3 py-2 md:col-span-2"
            onChange={(event) => setTitle(event.target.value)}
            placeholder="考试名称"
            value={title}
          />
          <select
            className="rounded-lg border px-3 py-2"
            onChange={(event) => setMode(event.target.value)}
            value={mode}
          >
            <option value="TIMED">正式考试</option>
            <option value="MOCK">模拟考试</option>
          </select>
          <input
            className="rounded-lg border px-3 py-2"
            min={5}
            onChange={(event) => setDuration(Number(event.target.value))}
            type="number"
            value={duration}
          />
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {questions.map((question) => (
            <label className="flex gap-2 rounded-lg border p-3 text-sm" key={question.id}>
              <input
                checked={selected.includes(question.id)}
                onChange={(event) =>
                  setSelected((items) =>
                    event.target.checked ? [...items, question.id] : items.filter((id) => id !== question.id),
                  )
                }
                type="checkbox"
              />
              <span>{question.title}</span>
            </label>
          ))}
        </div>
        <button
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          disabled={!title.trim() || selected.length === 0}
          onClick={() => create.mutate()}
          type="button"
        >
          创建试卷
        </button>
      </section>
      <div className="space-y-3">
        {exams.map((exam) => (
          <article
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4"
            key={exam.id}
          >
            <div>
              <div className="font-medium">{exam.title}</div>
              <div className="text-xs text-slate-500">
                {exam.mode === 'MOCK' ? '模拟' : '正式'} · {exam.questionCount} 题 ·{' '}
                {exam.durationMinutes} 分钟
              </div>
            </div>
            {exam.published ? (
              <span className="text-sm text-emerald-700">已发布</span>
            ) : (
              <button
                className="rounded border border-blue-200 px-3 py-2 text-sm text-blue-700"
                onClick={() => publish.mutate(exam.id)}
                type="button"
              >
                发布考试
              </button>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function ClassesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const { data = [] } = useQuery({
    queryFn: () =>
      api<Array<{ id: string; inviteCode: string; name: string; studentCount: number }>>(
        '/teacher/classes',
      ),
    queryKey: ['teacher-classes'],
  });
  const create = useMutation({
    mutationFn: () => post('/teacher/classes', { name }),
    onSuccess: async () => {
      setName('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-classes'] });
    },
  });
  return (
    <>
      <PageTitle description="通过邀请码加入班级">班级学生</PageTitle>
      <div className="mb-5 flex gap-2">
        <input
          className="max-w-sm flex-1 rounded-lg border px-3 py-2"
          onChange={(event) => setName(event.target.value)}
          placeholder="新班级名称"
          value={name}
        />
        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white"
          disabled={!name.trim()}
          onClick={() => create.mutate()}
          type="button"
        >
          创建班级
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {data.map((item) => (
          <article className="rounded-xl border bg-white p-5" key={item.id}>
            <div className="font-medium">{item.name}</div>
            <div className="mt-2 text-sm text-slate-500">学员数：{item.studentCount}</div>
            <div className="mt-3 rounded bg-slate-50 p-2 font-mono text-sm">
              邀请码：{item.inviteCode}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function GradingPage() {
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<string, number>>({});
  const { data = [] } = useQuery({
    queryFn: () =>
      api<
        Array<{
          createdAt: string;
          id: string;
          manualScore: null | number;
          status: string;
          studentName: string;
        }>
      >('/teacher/grading'),
    queryKey: ['teacher-grading'],
  });
  const grade = useMutation({
    mutationFn: ({ id, score }: { id: string; score: number }) =>
      patch(`/teacher/grading/${id}`, { comment: '', score }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['teacher-grading'] }),
  });
  return (
    <>
      <PageTitle description="Scratch 和主观题人工评分">阅卷中心</PageTitle>
      <div className="space-y-3">
        {data.length === 0 && (
          <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">
            当前没有待处理的编程题提交。
          </div>
        )}
        {data.map((item) => (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4" key={item.id}>
            <div>
              <div className="font-medium">{item.studentName}</div>
              <div className="text-xs text-slate-500">
                {item.status} · {new Date(item.createdAt).toLocaleString()}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                className="w-24 rounded-lg border px-3 py-2"
                defaultValue={item.manualScore ?? 0}
                min={0}
                onChange={(event) =>
                  setScores({ ...scores, [item.id]: Number(event.target.value) })
                }
                type="number"
              />
              <button
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white"
                onClick={() => grade.mutate({ id: item.id, score: scores[item.id] ?? 0 })}
                type="button"
              >
                评分
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ProtectedApp() {
  const { isReady, user } = useAuth();
  const location = useLocation();
  if (!isReady) return <div className="p-10 text-center text-slate-500">正在恢复登录状态…</div>;
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />;
  return (
    <AppShell portal="teacher">
      <Routes>
        <Route element={<Dashboard />} path="/home" />
        <Route element={<CoursesPage />} path="/courses" />
        <Route element={<QuestionBankPage />} path="/question-bank" />
        <Route element={<ExamsPage />} path="/exams" />
        <Route element={<ClassesPage />} path="/classes" />
        <Route element={<GradingPage />} path="/grading" />
        <Route element={<EditorLauncher portal="teacher" />} path="/editors" />
        <Route element={<Navigate replace to="/home" />} path="*" />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider portal="teacher">
      <Routes>
        <Route element={<LoginPage portal="teacher" />} path="/login" />
        <Route element={<ProtectedApp />} path="*" />
      </Routes>
    </AuthProvider>
  );
}
