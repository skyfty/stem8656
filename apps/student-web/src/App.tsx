import type {
  Course,
  CourseDetailModule,
  Exam,
  PracticeAttempt,
  PracticeAttemptDetail,
  PracticeWorkbookDetail,
  ProjectSummary,
  QuestionBankMeta,
  QuestionCategoryNode,
  QuestionPackage,
  Question,
} from '@stem86/platform-shared';

import {
  api,
  AppShell,
  AuthProvider,
  del,
  EditorLauncher,
  LoginPage,
  patch,
  post,
  put,
  RobotBuddy,
  SafeHtml,
  useAuth,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  ExternalLink,
  Flame,
  FolderKanban,
  GraduationCap,
  Heart,
  Lightbulb,
  LockKeyhole,
  Pencil,
  Play,
  Rocket,
  Search,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { ProjectPreviewDialog } from './ProjectPreview';

type StudentCourse = Course & { progress: number };

type AttemptPayload = {
  answers: Record<string, unknown>;
  expiresAt?: null | string;
  id: string;
  questions: Question[];
};

function PageTitle({
  children,
  description,
}: {
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="student-page-title">
      <span className="student-eyebrow">我的学习星球</span>
      <h1>{children}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}

function LoadingPlanet() {
  return <div className="student-loading"><Rocket className="float-rocket" size={26} /> 正在点亮学习星球…</div>;
}

function CourseCard({ course }: { course: StudentCourse }) {
  return (
    <Link className="student-course-card" to={`/courses/${course.id}`}>
      <div className="student-course-cover">
        <span>{course.subject}</span>
        <div className="course-planet">{course.subject === 'Python' ? 'Py' : course.subject === 'C++' ? 'C++' : '✦'}</div>
      </div>
      <div className="student-course-body">
        <div className="student-card-tags"><span>{course.level}</span><span>{course.lessonCount} 课时</span></div>
        <h2>{course.title}</h2>
        <p>{course.description}</p>
        <div className="student-progress">
          <div><span style={{ width: `${course.progress ?? 0}%` }} /></div>
          <small>{course.progress ?? 0}%</small>
        </div>
      </div>
    </Link>
  );
}

function HomePage() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryFn: () =>
      api<{
        attempts: Array<{ examId: string; id: string; score: null | number; status: string }>;
        courses: number;
        exams: number;
        organizationName: string;
        projects: number;
      }>('/student/dashboard'),
    queryKey: ['student-dashboard'],
  });
  const { data: courses = [] } = useQuery({
    queryFn: () => api<StudentCourse[]>('/student/courses'),
    queryKey: ['student-courses'],
  });
  const { data: profile } = useQuery({
    queryFn: () => api<{ streakDays: number; completedLessons: number }>('/student/profile'),
    queryKey: ['student-profile'],
  });
  const progress = Math.min(
    100,
    Math.round(((profile?.completedLessons ?? 2) / Math.max(1, data?.courses ?? 5)) * 100),
  );
  return (
    <>
      <span className="sparkle-field" />
      <section className="student-hero">
        <div className="student-hero-copy">
          <span className="welcome-chip"><Sparkles size={14} /> 今天也要发现新大陆</span>
          <h1>嗨，{user?.name ?? '小探险家'}！<br /><em>准备好继续出发了吗？</em></h1>
          <p>每一次动手，都会让你的学习星球亮起一颗新星星。</p>
          <div className="student-hero-actions">
            <Link className="student-primary" to="/courses"><Compass size={18} /> 继续探索</Link>
            <Link className="student-secondary" to="/question-bank"><Brain size={18} /> 去挑战</Link>
          </div>
        </div>
        <div className="student-hero-visual">
          <RobotBuddy />
          <div className="speech-bubble">今天想学点什么？</div>
          <span className="floating-star star-a">✦</span>
          <span className="floating-star star-b">★</span>
        </div>
      </section>

      <div className="student-overview">
        <div className="progress-orbit-card">
          <div className="progress-ring" style={{ '--progress': `${progress * 3.6}deg` } as React.CSSProperties}>
            <span>{progress}%</span>
          </div>
          <div><small>本周探索进度</small><strong>{profile?.completedLessons ?? 2} 个课时完成</strong><p>再完成一个任务，就点亮新徽章！</p></div>
        </div>
        <div className="streak-card"><Flame size={28} /><div><strong>{profile?.streakDays ?? 3} 天</strong><span>连续学习</span></div></div>
        <div className="star-card"><Star fill="currentColor" size={28} /><div><strong>{data?.projects ?? 0}</strong><span>我的作品</span></div></div>
      </div>

      <section className="planet-section">
        <div className="student-section-heading">
          <div><span>继续探索</span><h2>这些课程在等你</h2></div>
          <Link to="/courses">全部课程 <ArrowRight size={15} /></Link>
        </div>
        <div className="student-course-grid">
          {courses.slice(0, 3).map((course) => <CourseCard course={course} key={course.id} />)}
        </div>
      </section>

    </>
  );
}

function CoursesPage() {
  const [subject, setSubject] = useState('全部');
  const { data = [] } = useQuery({
    queryFn: () => api<StudentCourse[]>('/student/courses'),
    queryKey: ['student-courses'],
  });
  const filtered = subject === '全部' ? data : data.filter((course) => course.subject === subject);
  return (
    <>
      <div className="student-filter-pills">
        {['全部', 'Scratch', 'Python', 'C++', '计算思维'].map((item) => (
          <button className={subject === item ? 'is-active' : ''} key={item} onClick={() => setSubject(item)} type="button">{item}</button>
        ))}
      </div>
      <div className="student-course-grid">
        {filtered.map((course) => <CourseCard course={course} key={course.id} />)}
      </div>
      {!filtered.length && <div className="student-empty"><BookOpen size={32} /><h3>这个星球还没有课程</h3><p>换一个科目看看吧。</p></div>}
    </>
  );
}

function CourseDetailPage() {
  const { courseId } = useParams();
  const queryClient = useQueryClient();
  const [completed, setCompleted] = useState<string[]>([]);
  const { data: courses = [] } = useQuery({
    queryFn: () => api<StudentCourse[]>('/student/courses'),
    queryKey: ['student-courses'],
  });
  const { data: modules = [] } = useQuery({
    enabled: Boolean(courseId),
    queryFn: () => api<CourseDetailModule[]>(`/student/courses/${courseId}`),
    queryKey: ['student-course', courseId],
  });
  const course = courses.find((item) => item.id === courseId);
  const complete = useMutation({
    mutationFn: (lessonId: string) => put('/student/progress', { courseId, lessonId, percent: 100 }),
    onSuccess: async (_, lessonId) => {
      setCompleted((value) => [...new Set([...value, lessonId])]);
      await queryClient.invalidateQueries({ queryKey: ['student-courses'] });
    },
  });
  return (
    <>
      <Link className="student-back" to="/courses"><ArrowLeft size={16} /> 返回课程</Link>
      <section className="course-detail-banner">
        <div>
          <span className="student-card-tags"><span>{course?.subject ?? '探索'}</span><span>{course?.level ?? '基础'}</span></span>
          <h1>{course?.title ?? '正在探索课程'}</h1>
          <p>{course?.description}</p>
        </div>
        <div className="course-detail-orbit"><BookOpen size={38} /><span>✦</span></div>
      </section>
      <div className="lesson-path">
        {modules.map((module, moduleIndex) => (
          <section className="lesson-planet" key={module.id}>
            <div className="lesson-planet-heading"><span>{moduleIndex + 1}</span><div><small>探索章节</small><h2>{module.title}</h2></div></div>
            {module.lessons.map((lesson, lessonIndex) => (
              <article className="lesson-node" key={lesson.id}>
                <div className="lesson-dot">{completed.includes(lesson.id) ? <Check size={16} /> : lessonIndex + 1}</div>
                <div className="lesson-node-content">
                  <h3>{lesson.title}</h3>
                  <SafeHtml className="lesson-content" html={lesson.content} />
                  {lesson.resourceUrl && <a href={lesson.resourceUrl} rel="noreferrer" target="_blank">打开学习资源 <ExternalLink size={14} /></a>}
                  <button disabled={completed.includes(lesson.id)} onClick={() => complete.mutate(lesson.id)} type="button">
                    {completed.includes(lesson.id) ? <><CheckCircle2 size={16} /> 已完成</> : <><Star size={16} /> 标记完成</>}
                  </button>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function flattenStudentCategories(
  rows: QuestionCategoryNode[],
): QuestionCategoryNode[] {
  return rows.flatMap((row) => [
    row,
    ...flattenStudentCategories(row.children ?? []),
  ]);
}

function studentQuestionType(type: string) {
  return (
    {
      FILL: '填空题',
      JUDGE: '判断题',
      MULTIPLE: '多选题',
      PROGRAMMING: '编程题',
      SINGLE: '单选题',
    }[type] ?? type
  );
}

function QuestionBankPage() {
  const [subject, setSubject] = useState('全部');
  const [examCategory, setExamCategory] = useState('全部');
  const [level, setLevel] = useState('全部');
  const [year, setYear] = useState('全部');
  const [categoryId, setCategoryId] = useState('全部');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const { data: meta } = useQuery({
    queryFn: () => api<QuestionBankMeta>('/student/question-bank/meta'),
    queryKey: ['student-question-bank-meta'],
  });
  const params = new URLSearchParams({
    ...(subject !== '全部' ? { subject } : {}),
    ...(examCategory !== '全部' ? { examCategory } : {}),
    ...(level !== '全部' ? { levels: level } : {}),
    ...(year !== '全部' ? { year } : {}),
    ...(categoryId !== '全部' ? { categoryIds: categoryId } : {}),
    ...(keyword ? { keyword } : {}),
    page: String(page),
    pageSize: '12',
  });
  const { data } = useQuery({
    queryFn: () =>
      api<{ items: QuestionPackage[]; total: number }>(
        `/student/question-bank/packages?${params.toString()}`,
      ),
    queryKey: ['student-question-packages', version, page],
  });
  const categories = flattenStudentCategories(meta?.categories ?? []);
  return (
    <>
      <section className="student-bank-filter">
        <div className="student-bank-search">
          <Search size={18} />
          <input
            onChange={(event) => setKeyword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setPage(1);
                setVersion((value) => value + 1);
              }
            }}
            placeholder="搜索练习包"
            value={keyword}
          />
          <button
            onClick={() => {
              setPage(1);
              setVersion((value) => value + 1);
            }}
            type="button"
          >
            搜索
          </button>
        </div>
        <div className="student-bank-selects">
          <select
            onChange={(event) => setSubject(event.target.value)}
            value={subject}
          >
            <option value="全部">全部科目</option>
            {meta?.subjects.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            onChange={(event) => setExamCategory(event.target.value)}
            value={examCategory}
          >
            <option value="全部">全部考试/比赛</option>
            {meta?.examCategories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            onChange={(event) => setLevel(event.target.value)}
            value={level}
          >
            <option value="全部">全部级别</option>
            {meta?.levels.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            onChange={(event) => setYear(event.target.value)}
            value={year}
          >
            <option value="全部">全部年份</option>
            {meta?.years.map((item) => (
              <option key={item} value={item}>
                {item}年
              </option>
            ))}
          </select>
          <select
            onChange={(event) => setCategoryId(event.target.value)}
            value={categoryId}
          >
            <option value="全部">全部知识分类</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.path}
              </option>
            ))}
          </select>
          <button
            className="student-bank-clear"
            onClick={() => {
              setSubject('全部');
              setExamCategory('全部');
              setLevel('全部');
              setYear('全部');
              setCategoryId('全部');
              setKeyword('');
              setPage(1);
              setVersion((value) => value + 1);
            }}
            type="button"
          >
            清除筛选
          </button>
        </div>
      </section>

      <div className="student-bank-grid">
        {(data?.items ?? []).map((item, index) => (
          <Link
            className="student-bank-package"
            key={item.id}
            to={`/question-bank/packages/${item.id}`}
          >
            <div className={`student-bank-cover tone-${index % 4}`}>
              {item.coverUrl ? (
                <img alt={item.title} src={item.coverUrl} />
              ) : (
                <>
                  <span>{item.subject}</span>
                  <strong>{item.title.slice(0, 2)}</strong>
                  <Sparkles size={28} />
                </>
              )}
            </div>
            <div className="student-bank-body">
              <div className="student-card-tags">
                <span>{item.subject}</span>
                <span>{item.year}年</span>
              </div>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
              <div className="student-bank-facts">
                <span>{item.workbookCount} 本练习册</span>
                <span>{item.questionCount} 道题</span>
              </div>
              <div className="student-bank-tags">
                <span>{item.examCategory}</span>
                {item.levels.map((value) => (
                  <span key={value}>{value}</span>
                ))}
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!data?.items.length && (
        <div className="student-empty">
          <Brain size={34} />
          <h3>还没有匹配的练习包</h3>
          <p>换一个筛选条件，或者等待老师开放新的挑战。</p>
        </div>
      )}
      {(data?.total ?? 0) > 12 && (
        <div className="bank-pagination student-bank-pagination">
          <button
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            type="button"
          >
            <ChevronLeft size={16} /> 上一页
          </button>
          <span>
            {page} / {Math.ceil((data?.total ?? 0) / 12)}
          </span>
          <button
            disabled={page >= Math.ceil((data?.total ?? 0) / 12)}
            onClick={() => setPage((value) => value + 1)}
            type="button"
          >
            下一页 <ChevronRight size={16} />
          </button>
        </div>
      )}
    </>
  );
}

function StudentPackageDetailPage() {
  const { packageId = '' } = useParams();
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<QuestionPackage>(
        `/student/question-bank/packages/${packageId}`,
      ),
    queryKey: ['student-question-package', packageId],
  });
  if (isLoading || !data) {
    return <LoadingPlanet />;
  }
  return (
    <>
      <Link className="student-back" to="/question-bank">
        <ArrowLeft size={16} /> 返回题库
      </Link>
      <section className="student-package-hero">
        <div className="student-package-orbit">
          <BookOpen size={38} />
          <span>{data.subject}</span>
        </div>
        <div>
          <span className="student-eyebrow">题库练习包</span>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <div className="student-card-tags">
            <span>{data.examCategory}</span>
            <span>{data.year}年</span>
            {data.levels.map((level) => (
              <span key={level}>{level}</span>
            ))}
          </div>
          <div className="student-bank-tags">
            {data.categories.map((category) => (
              <span key={category.id}>{category.path}</span>
            ))}
          </div>
        </div>
      </section>
      <div className="student-section-heading">
        <div>
          <span>练习册</span>
          <h2>选择一本开始探索</h2>
        </div>
      </div>
      <div className="student-workbook-grid">
        {data.workbooks.map((workbook, index) => (
          <Link
            className="student-workbook-card"
            key={workbook.id}
            to={`/question-bank/workbooks/${workbook.id}`}
          >
            <span className="student-workbook-index">{index + 1}</span>
            <div>
              <small>{workbook.questionCount} 道题</small>
              <h2>{workbook.title}</h2>
              <p>{workbook.description}</p>
            </div>
            <ArrowRight size={20} />
          </Link>
        ))}
      </div>
    </>
  );
}

function StudentWorkbookPage() {
  const { workbookId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<PracticeWorkbookDetail>(
        `/student/question-bank/workbooks/${workbookId}`,
      ),
    queryKey: ['student-workbook', workbookId],
  });
  const start = useMutation({
    mutationFn: (fresh: boolean) =>
      post<PracticeAttempt>(
        `/student/question-bank/workbooks/${workbookId}/attempts`,
        { fresh },
      ),
    onSuccess: async (attempt) => {
      await queryClient.invalidateQueries({
        queryKey: ['student-workbook', workbookId],
      });
      navigate(`/question-bank/attempts/${attempt.id}`);
    },
  });
  if (isLoading || !data) return <LoadingPlanet />;
  return (
    <>
      <Link className="student-back" to={`/question-bank/packages/${data.packageId}`}>
        <ArrowLeft size={16} /> 返回 {data.packageTitle}
      </Link>
      <section className="student-workbook-hero">
        <div>
          <span className="student-eyebrow">题库练习册</span>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <div className="student-card-tags">
            <span>{data.subject}</span>
            <span>{data.items.length} 道题</span>
            {data.levels?.map((level) => (
              <span key={level}>{level}</span>
            ))}
          </div>
        </div>
        <button
          className="student-primary"
          disabled={!data.items.length || start.isPending}
          onClick={() => start.mutate(false)}
          type="button"
        >
          <Play size={17} />
          {data.activeAttempt ? '继续练习' : '开始练习'}
        </button>
      </section>
      <section className="student-workbook-question-list">
        <div className="student-section-heading">
          <div>
            <span>本册题目</span>
            <h2>按顺序完成全部挑战</h2>
          </div>
        </div>
        {data.items.map((question, index) => (
          <article key={question.id}>
            <span>{index + 1}</span>
            <div>
              <small>
                {studentQuestionType(question.type)} · {question.knowledgePoint}
              </small>
              <strong>{question.title}</strong>
            </div>
            <em>{question.points ?? 10} 能量</em>
          </article>
        ))}
      </section>
      {!!data.history?.length && (
        <section className="student-practice-history">
          <h2>练习记录</h2>
          {data.history.map((item) => (
            <div key={item.id}>
              <span>{new Date(item.startedAt).toLocaleString()}</span>
              <strong>
                {item.status === 'COMPLETED'
                  ? `${item.score ?? 0} 分`
                  : '进行中'}
              </strong>
              <button
                onClick={() => navigate(`/question-bank/attempts/${item.id}`)}
                type="button"
              >
                查看
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function StudentPracticeWindow({ children }: { children: React.ReactNode }) {
  return (
    <div className="student-practice-overlay">
      <div className="student-practice-window">{children}</div>
    </div>
  );
}

function StudentPracticePage() {
  const { attemptId = '' } = useParams();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<
    Record<string, { correct: null | boolean; explanation: string }>
  >({});
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<PracticeAttemptDetail>(
        `/student/question-bank/attempts/${attemptId}`,
      ),
    queryKey: ['student-practice-attempt', attemptId],
  });
  const { data: workbook } = useQuery({
    enabled: Boolean(data?.workbookId),
    queryFn: () =>
      api<PracticeWorkbookDetail>(
        `/student/question-bank/workbooks/${data?.workbookId}`,
      ),
    queryKey: ['student-workbook', data?.workbookId],
  });
  useEffect(() => {
    if (!data || data.status === 'COMPLETED') return;
    const first = data.questions?.findIndex(
      (question) =>
        !data.answers.some((answerItem) => answerItem.questionId === question.id),
    );
    setIndex(first !== undefined && first >= 0 ? first : 0);
  }, [data?.id]);
  const submit = useMutation({
    mutationFn: ({
      questionId,
      value,
    }: {
      questionId: string;
      value: unknown;
    }) =>
      post<{
        attempt: PracticeAttempt;
        correct: boolean;
        explanation: string;
        explanationAvailable: boolean;
      }>(`/student/question-bank/attempts/${attemptId}/answers`, {
        answer: value,
        questionId,
      }),
    onSuccess: async (result, variables) => {
      setFeedback({
        ...feedback,
        [variables.questionId]: {
          correct: result.correct,
          explanation: result.explanation,
        },
      });
      setAnswer('');
      await queryClient.invalidateQueries({
        queryKey: ['student-practice-attempt', attemptId],
      });
      await queryClient.invalidateQueries({
        queryKey: ['student-workbook', data?.workbookId],
      });
    },
  });
  const submitProgramming = useMutation({
    mutationFn: (questionId: string) =>
      post(`/student/question-bank/attempts/${attemptId}/programming/${questionId}`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['student-practice-attempt', attemptId],
      });
    },
  });
  if (isLoading || !data) return <LoadingPlanet />;
  const questions = data.questions ?? [];
  const current = questions[index];
  const currentAnswer = current
    ? data.answers.find((item) => item.questionId === current.id)
    : undefined;
  const answeredCount = data.answers.length;
  if (data.status === 'COMPLETED') {
    return (
      <StudentPracticeWindow>
        <Link
          className="student-back"
          to={`/question-bank/workbooks/${data.workbookId}`}
        >
          <ArrowLeft size={16} /> 返回练习册
        </Link>
        <section className="student-practice-result">
          <div className="result-medal">
            <Trophy size={58} />
          </div>
          <span className="student-eyebrow">练习完成</span>
          <h1>{data.score ?? 0} 分</h1>
          <p>
            客观题答对 {data.objectiveCorrect ?? 0} /{' '}
            {data.objectiveCount ?? 0} 道
          </p>
          {data.answers.some((item) => item.correct === null) && (
            <div className="student-pending-grade">
              编程题作品已提交，等待老师完成人工判分。
            </div>
          )}
          <div className="student-practice-result-actions">
            <Link
              className="student-secondary"
              to={`/question-bank/workbooks/${data.workbookId}`}
            >
              返回练习册
            </Link>
            <Link
              className="student-primary"
              to={`/question-bank/workbooks/${data.workbookId}`}
            >
              再次练习
            </Link>
          </div>
        </section>
      </StudentPracticeWindow>
    );
  }
  if (!current) {
    return (
      <div className="student-empty">
        <Brain size={34} />
        <h3>本次练习没有可用题目</h3>
      </div>
    );
  }
  const selectedValues = answer
    ? answer.split('|').filter(Boolean)
    : [];
  const liveFeedback =
    feedback[current.id] ??
    (currentAnswer
      ? {
          correct: currentAnswer.correct,
          explanation: currentAnswer.explanation ?? '',
        }
      : undefined);
  return (
    <StudentPracticeWindow>
      <Link
        className="student-back"
        to={`/question-bank/workbooks/${data.workbookId}`}
      >
        <ArrowLeft size={16} /> 暂离练习
      </Link>
      <section className="student-practice-shell">
        <aside className="student-question-map">
          <span className="student-eyebrow">{workbook?.title}</span>
          <h2>
            {answeredCount} / {questions.length} 已完成
          </h2>
          <div className="student-progress">
            <div>
              <span
                style={{
                  width: `${(answeredCount / Math.max(1, questions.length)) * 100}%`,
                }}
              />
            </div>
          </div>
          <div className="student-question-buttons">
            {questions.map((question, questionIndex) => {
              const answered = data.answers.find(
                (item) => item.questionId === question.id,
              );
              return (
                <button
                  className={`${index === questionIndex ? 'is-active' : ''} ${
                    answered
                      ? answered.correct === false
                        ? 'is-wrong'
                        : 'is-done'
                      : ''
                  }`}
                  key={question.id}
                  onClick={() => {
                    setIndex(questionIndex);
                    setAnswer('');
                  }}
                  type="button"
                >
                  {questionIndex + 1}
                </button>
              );
            })}
          </div>
        </aside>
        <article className="student-practice-card">
          <div className="student-practice-question-head">
            <span>第 {index + 1} 题</span>
            <div>
              <b>{studentQuestionType(current.type)}</b>
              <small>
                {current.knowledgePoint || '综合能力'} · {current.points ?? 10}{' '}
                能量
              </small>
            </div>
          </div>
          <h1>{current.title}</h1>
          <SafeHtml className="student-practice-content" html={current.content} />
          {current.type === 'SINGLE' && (
            <div className="answer-options">
              {current.options.map((option, optionIndex) => {
                const value = String.fromCharCode(65 + optionIndex);
                return (
                  <label
                    className={answer === value ? 'is-selected' : ''}
                    key={option}
                  >
                    <input
                      checked={answer === value}
                      disabled={Boolean(currentAnswer)}
                      onChange={() => setAnswer(value)}
                      type="radio"
                    />
                    <span>
                      {value}. {option}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          {current.type === 'MULTIPLE' && (
            <div className="answer-options">
              {current.options.map((option, optionIndex) => {
                const value = String.fromCharCode(65 + optionIndex);
                return (
                  <label
                    className={selectedValues.includes(value) ? 'is-selected' : ''}
                    key={option}
                  >
                    <input
                      checked={selectedValues.includes(value)}
                      disabled={Boolean(currentAnswer)}
                      onChange={() =>
                        setAnswer(
                          selectedValues.includes(value)
                            ? selectedValues.filter((item) => item !== value).join('|')
                            : [...selectedValues, value].join('|'),
                        )
                      }
                      type="checkbox"
                    />
                    <span>
                      {value}. {option}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          {current.type === 'JUDGE' && (
            <div className="answer-options">
              {[
                ['true', '正确'],
                ['false', '错误'],
              ].map(([value, label]) => (
                <label
                  className={answer === value ? 'is-selected' : ''}
                  key={value}
                >
                  <input
                    checked={answer === value}
                    disabled={Boolean(currentAnswer)}
                    onChange={() => setAnswer(value)}
                    type="radio"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          )}
          {current.type === 'FILL' && (
            <textarea
              className="challenge-input"
              disabled={Boolean(currentAnswer)}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="在这里写下你的答案"
              rows={3}
              value={answer}
            />
          )}
          {current.type === 'PROGRAMMING' && (
            <div className="student-programming-panel">
              <Rocket size={34} />
              <h3>在代码编辑器中完成作品</h3>
              <p>
                使用 {current.editorKind?.toUpperCase()} 创作，保存后回到这里提交。
              </p>
              <button
                className="student-primary"
                onClick={async () => {
                  const session = await post<{ launchUrl: string }>(
                    '/editor-sessions',
                    {
                      kind: current.editorKind,
                      practiceAttemptId: attemptId,
                      practiceQuestionId: current.id,
                    },
                  );
                  window.open(
                    session.launchUrl,
                    '_blank',
                    'noopener,noreferrer',
                  );
                }}
                type="button"
              >
                <FolderKanban size={16} /> 打开编程环境
              </button>
              <button
                className="student-secondary"
                disabled={submitProgramming.isPending}
                onClick={() => submitProgramming.mutate(current.id)}
                type="button"
              >
                <CheckCircle2 size={16} /> 提交已完成作品
              </button>
            </div>
          )}
          {liveFeedback && current.type !== 'PROGRAMMING' && (
            <div
              className={`answer-feedback ${
                liveFeedback.correct ? 'correct' : 'wrong'
              }`}
            >
              <strong>
                {liveFeedback.correct
                  ? '答对了，收集一颗能量星！'
                  : '这次还差一点，继续探索吧。'}
              </strong>
              {data.allowExplanation && liveFeedback.explanation && (
                <p>{liveFeedback.explanation}</p>
              )}
            </div>
          )}
          {currentAnswer?.submissionId && (
            <div className="answer-feedback pending">
              <strong>作品已提交，等待老师判分。</strong>
            </div>
          )}
          <div className="student-practice-actions">
            <button
              className="student-secondary"
              disabled={index === 0}
              onClick={() => {
                setIndex(index - 1);
                setAnswer('');
              }}
              type="button"
            >
              <ChevronLeft size={16} /> 上一题
            </button>
            {current.type !== 'PROGRAMMING' && !currentAnswer && (
              <button
                className="student-primary"
                disabled={!answer || submit.isPending}
                onClick={() => {
                  const value =
                    current.type === 'MULTIPLE'
                      ? selectedValues
                      : current.type === 'JUDGE'
                        ? answer === 'true'
                        : answer;
                  submit.mutate({ questionId: current.id, value });
                }}
                type="button"
              >
                <Lightbulb size={16} /> 提交答案
              </button>
            )}
            <button
              className="student-secondary"
              disabled={index === questions.length - 1}
              onClick={() => {
                setIndex(index + 1);
                setAnswer('');
              }}
              type="button"
            >
              下一题 <ChevronRight size={16} />
            </button>
          </div>
        </article>
      </section>
    </StudentPracticeWindow>
  );
}

function ExamCards({ mock }: { mock: boolean }) {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryFn: () => api<Exam[]>(`/student/exams?mode=${mock ? 'MOCK' : 'TIMED'}`),
    queryKey: ['student-exams', mock ? 'mock' : 'timed'],
  });
  const start = useMutation({
    mutationFn: (id: string) => post<AttemptPayload>(`/student/exams/${id}/start`, {}),
    onSuccess: async (attempt) => {
      await queryClient.invalidateQueries({ queryKey: ['student-exams'] });
      location.assign(`/attempts/${attempt.id}`);
    },
  });
  return (
    <>
      {mock && <Link className="mock-banner" to="/mock-exams"><Sparkles size={22} /><div><strong>模拟挑战可以多次练习</strong><small>每次提交都会记录你的进步</small></div><Rocket size={28} /></Link>}
      <div className="exam-adventure-grid">
        {data.map((exam, index) => (
          <article className="student-exam-card" key={exam.id}>
            <div className={`exam-medal medal-${index % 3}`}><Trophy size={28} /></div>
            <span className="exam-type">{mock ? '模拟挑战' : '正式挑战'}</span>
            <h2>{exam.title}</h2>
            <p>{new Date(exam.closeAt ?? Date.now()).toLocaleDateString()} 前完成</p>
            <div className="exam-facts"><span><Clock3 size={14} /> {exam.durationMinutes} 分钟</span><span><Target size={14} /> {exam.questionCount} 题</span><span><RepeatIcon /> {exam.attempts} 次机会</span></div>
            <button className="student-primary full" disabled={start.isPending} onClick={() => start.mutate(exam.id)} type="button"><Play size={16} /> 开始挑战</button>
          </article>
        ))}
      </div>
      {!data.length && <div className="student-empty"><Trophy size={32} /><h3>暂时没有新的挑战</h3><p>先去课程和题库积攒能量吧。</p></div>}
    </>
  );
}

function RepeatIcon() {
  return <Sparkles size={14} />;
}

function AttemptPage() {
  const { attemptId } = useParams();
  const { data } = useQuery({
    enabled: Boolean(attemptId),
    queryFn: () => api<AttemptPayload>(`/student/attempts/${attemptId}`),
    queryKey: ['student-attempt', attemptId],
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const submit = useMutation({
    mutationFn: () => post(`/student/attempts/${attemptId}/submit`, {}),
    onSuccess: () => location.assign(`/attempts/${attemptId}/result`),
  });
  if (!data) return <LoadingPlanet />;
  return (
    <>
      <div className="attempt-header">
        <div><span className="student-eyebrow">正在挑战</span><h1>一步一步，完成今天的题目</h1></div>
        <span className="countdown-chip"><Clock3 size={16} /> 认真作答</span>
      </div>
      <div className="attempt-stack">
        {data.questions.map((question, index) => (
          <article className="attempt-question" key={question.id}>
            <div className="attempt-question-number">{index + 1}</div>
            <h2>{question.title}</h2>
            <p>{question.content}</p>
            {question.options?.length > 0 ? (
              <div className="answer-options">
                {question.options.map((option, optionIndex) => {
                  const value = question.type === 'MULTIPLE' ? option : String.fromCharCode(65 + optionIndex);
                  const current = answers[question.id] as string[] | string | undefined;
                  const selected = Array.isArray(current) ? current.includes(value) : current === value;
                  return <label className={selected ? 'is-selected' : ''} key={option}><input checked={selected} onChange={() => {
                    if (question.type === 'MULTIPLE') {
                      const values = Array.isArray(current) ? current : [];
                      setAnswers({ ...answers, [question.id]: selected ? values.filter((item) => item !== value) : [...values, value] });
                    } else setAnswers({ ...answers, [question.id]: value });
                  }} type={question.type === 'MULTIPLE' ? 'checkbox' : 'radio'} /><span>{option}</span></label>;
                })}
              </div>
            ) : (
              <textarea onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} rows={4} value={String(answers[question.id] ?? '')} />
            )}
          </article>
        ))}
      </div>
      <button className="student-primary submit-challenge" onClick={() => submit.mutate()} type="button">完成挑战 <CheckCircle2 size={18} /></button>
    </>
  );
}

function ResultPage() {
  const { attemptId } = useParams();
  const { data } = useQuery({
    enabled: Boolean(attemptId),
    queryFn: () => api<{ examTitle: string; questions?: Question[]; releaseAnswers: boolean; score: null | number }>(`/student/attempts/${attemptId}/result`),
    queryKey: ['student-result', attemptId],
  });
  if (!data) return <LoadingPlanet />;
  return (
    <>
      <section className="result-banner">
        <div className="result-medal"><Award size={42} /></div>
        <div><span className="student-eyebrow">挑战完成</span><h1>{data.examTitle}</h1><p>{data.releaseAnswers ? '看看每道题的知识点，再进步一点。' : '成绩已记录，稍后可以查看解析。'}</p></div>
        <div className="result-score"><strong>{data.score ?? '--'}</strong><span>分</span></div>
      </section>
      {data.questions?.map((question, index) => (
        <article className="result-question" key={question.id}>
          <span>{index + 1}</span><div><h2>{question.title}</h2><strong>正确答案：{String(question.answer)}</strong><p>{question.explanation}</p></div>
        </article>
      ))}
      <Link className="student-primary" to="/exams">返回考试页</Link>
    </>
  );
}

function ProjectsPage() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState('');
  const [previewProject, setPreviewProject] = useState<null | ProjectSummary>(
    null,
  );
  const { data = [] } = useQuery({
    queryFn: () => api<ProjectSummary[]>(`/projects${kind ? `?kind=${kind}` : ''}`),
    queryKey: ['student-projects', kind],
  });
  async function open(project: ProjectSummary, action: 'edit' | 'run') {
    if (action === 'run') {
      setPreviewProject(project);
      return;
    }
    const session = await post<{ launchUrl: string }>('/editor-sessions', { action, kind: project.kind, projectId: project.id });
    window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
  }
  async function remove(project: ProjectSummary) {
    if (!window.confirm(`要删除作品“${project.name}”吗？`)) return;
    await del(`/projects/${project.id}`);
    await queryClient.invalidateQueries({ queryKey: ['student-projects'] });
  }
  return (
    <>
      <PageTitle description="这些是你亲手创造的小世界。">我的作品</PageTitle>
      <div className="student-project-toolbar">
        <div className="student-filter-pills">
          {[['全部', ''], ['Scratch', 'scratch'], ['Python', 'python'], ['C++', 'cpp']].map(([label, value]) => <button className={kind === value ? 'is-active' : ''} key={label} onClick={() => setKind(value)} type="button">{label}</button>)}
        </div>
        <Link className="student-primary" to="/editors"><Rocket size={17} /> 新作品</Link>
      </div>
      <div className="student-project-grid">
        {data.map((project) => (
          <article className={`student-project-card project-${project.kind}`} key={project.id}>
            <div className="student-project-art"><span>{project.kind === 'scratch' ? '🧩' : project.kind === 'python' ? '🐍' : '⚡'}</span></div>
            <div><small>{project.kind.toUpperCase()} · 修订 {project.revision}</small><h2>{project.name}</h2><p>{new Date(project.updatedAt).toLocaleString()}</p></div>
            <div className="student-project-actions">
              <button
                aria-label="运行作品"
                onClick={() => void open(project, 'run')}
                title="运行作品"
                type="button"
              >
                <Play size={18} />
              </button>
              <button
                aria-label="继续编辑"
                onClick={() => void open(project, 'edit')}
                title="继续编辑"
                type="button"
              >
                <Pencil size={17} />
              </button>
              <button
                aria-label="删除作品"
                onClick={() => void remove(project)}
                title="删除作品"
                type="button"
              >
                <Trash2 size={17} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!data.length && <div className="student-empty"><FolderKanban size={32} /><h3>还没有自己的作品</h3><p>打开编程环境，开始创造吧。</p></div>}
      <ProjectPreviewDialog
        onClose={() => setPreviewProject(null)}
        project={previewProject}
      />
    </>
  );
}

function StudentEditorsPage() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const [previewProject, setPreviewProject] = useState<null | ProjectSummary>(
    null,
  );
  const pageSize = 6;
  const { data = [] } = useQuery({
    queryFn: () =>
      api<ProjectSummary[]>(`/projects${kind ? `?kind=${kind}` : ''}`),
    queryKey: ['student-projects', kind],
  });

  useEffect(() => {
    setPage(1);
  }, [kind]);

  const pageCount = Math.max(1, Math.ceil(data.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleProjects = data.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  async function open(project: ProjectSummary, action: 'edit' | 'run') {
    if (action === 'run') {
      setPreviewProject(project);
      return;
    }
    const session = await post<{ launchUrl: string }>('/editor-sessions', {
      action,
      kind: project.kind,
      projectId: project.id,
    });
    window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
  }

  async function remove(project: ProjectSummary) {
    if (!window.confirm(`要删除作品“${project.name}”吗？`)) return;
    await del(`/projects/${project.id}`);
    await queryClient.invalidateQueries({ queryKey: ['student-projects'] });
  }

  return (
    <div className="student-editors-page">
      <EditorLauncher portal="student" showProjectsLink={false} />
      <section className="inline-works-section">
        <div className="student-section-heading">
          <div>
            <span>MY CREATIONS</span>
            <h2>我的作品</h2>
          </div>
          <small className="works-count">共 {data.length} 个作品</small>
        </div>
        <div className="student-project-toolbar inline-project-toolbar">
          <div className="student-filter-pills">
            {[
              ['全部', ''],
              ['Scratch', 'scratch'],
              ['Python', 'python'],
              ['C++', 'cpp'],
            ].map(([label, value]) => (
              <button
                className={kind === value ? 'is-active' : ''}
                key={label}
                onClick={() => setKind(value)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="student-project-grid">
          {visibleProjects.map((project) => (
            <article
              className={`student-project-card project-${project.kind}`}
              key={project.id}
            >
              <div className="student-project-art">
                <span>
                  {project.kind === 'scratch'
                    ? '🧩'
                    : project.kind === 'python'
                      ? '🐍'
                      : '⚡'}
                </span>
              </div>
              <div>
                <small>
                  {project.kind.toUpperCase()} · 修订 {project.revision}
                </small>
                <h2>{project.name}</h2>
                <p>{new Date(project.updatedAt).toLocaleString()}</p>
              </div>
              <div className="student-project-actions">
                <button
                  aria-label="运行作品"
                  onClick={() => void open(project, 'run')}
                  title="运行作品"
                  type="button"
                >
                  <Play size={18} />
                </button>
                <button
                  aria-label="继续编辑"
                  onClick={() => void open(project, 'edit')}
                  title="继续编辑"
                  type="button"
                >
                  <Pencil size={17} />
                </button>
                <button
                  aria-label="删除作品"
                  onClick={() => void remove(project)}
                  title="删除作品"
                  type="button"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
        {!data.length && (
          <div className="student-empty">
            <FolderKanban size={32} />
            <h3>还没有自己的作品</h3>
            <p>选择上方任一编程环境，开始第一个创作。</p>
          </div>
        )}
        {data.length > 0 && (
          <nav aria-label="我的作品分页" className="works-pagination">
            <button
              disabled={currentPage === 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              type="button"
            >
              <ChevronLeft size={16} /> 上一页
            </button>
            <span>
              第 <strong>{currentPage}</strong> / {pageCount} 页
            </span>
            <button
              disabled={currentPage === pageCount}
              onClick={() =>
                setPage((value) => Math.min(pageCount, value + 1))
              }
              type="button"
            >
              下一页 <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </section>
      <ProjectPreviewDialog
        onClose={() => setPreviewProject(null)}
        project={previewProject}
      />
    </div>
  );
}

function ProfilePage() {
  const { logout, user } = useAuth();
  const { data } = useQuery({
    queryFn: () =>
      api<{
        classes: string[];
        completedLessons: number;
        organizationName: string;
        recentAttempts: Array<{ examTitle: string; id: string; score: null | number; status: string }>;
        streakDays: number;
        subjects: string[];
        user: { name: string; phone: string };
      }>('/student/profile'),
    queryKey: ['student-profile'],
  });
  return (
    <>
      <div className="profile-stats">
        <div><Flame size={22} /><strong>{data?.streakDays ?? 0} 天</strong><span>连续学习</span></div>
        <div><BookOpen size={22} /><strong>{data?.completedLessons ?? 0}</strong><span>完成课时</span></div>
        <div><Star size={22} /><strong>{data?.subjects.length ?? 0}</strong><span>授权科目</span></div>
      </div>
      <div className="profile-columns">
        <section className="profile-card">
          <h2>最近的挑战</h2>
          {(data?.recentAttempts ?? []).map((attempt) => <div className="profile-row" key={attempt.id}><span><Trophy size={17} /></span><div><strong>{attempt.examTitle}</strong><small>{attempt.status}</small></div><b>{attempt.score ?? '--'} 分</b></div>)}
          {!data?.recentAttempts.length && <p className="student-muted">还没有考试记录。</p>}
        </section>
        <section className="profile-card">
          <h2>我的学习权限</h2>
          <div className="subject-bubbles">{data?.subjects.map((subject) => <span key={subject}>{subject}</span>)}</div>
          <div className="profile-links"><Link to="/editors"><FolderKanban size={16} /> 编程与作品</Link><Link to="/mock-exams"><Compass size={16} /> 模拟挑战</Link></div>
          <button className="student-secondary full" onClick={logout} type="button">退出登录</button>
        </section>
      </div>
      <p className="phone-line">账号：{data?.user.phone ?? user?.phone}</p>
    </>
  );
}

function ProtectedApp() {
  const { isReady, user } = useAuth();
  const location = useLocation();
  if (!isReady) return <div className="student-loading">正在返回学习星球…</div>;
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />;
  return (
    <AppShell portal="student">
      <Routes>
        <Route element={<HomePage />} path="/home" />
        <Route element={<CoursesPage />} path="/courses" />
        <Route element={<CourseDetailPage />} path="/courses/:courseId" />
        <Route element={<QuestionBankPage />} path="/question-bank" />
        <Route
          element={<StudentPackageDetailPage />}
          path="/question-bank/packages/:packageId"
        />
        <Route
          element={<StudentWorkbookPage />}
          path="/question-bank/workbooks/:workbookId"
        />
        <Route
          element={<StudentPracticePage />}
          path="/question-bank/attempts/:attemptId"
        />
        <Route element={<ExamCards mock={false} />} path="/exams" />
        <Route element={<ExamCards mock />} path="/mock-exams" />
        <Route element={<AttemptPage />} path="/attempts/:attemptId" />
        <Route element={<ResultPage />} path="/attempts/:attemptId/result" />
        <Route element={<ProjectsPage />} path="/projects" />
        <Route element={<StudentEditorsPage />} path="/editors" />
        <Route element={<ProfilePage />} path="/profile" />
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
