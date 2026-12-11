import type {
  AuthorizationRow,
  Course,
  CourseDetailModule,
  Exam,
  GradingSubmission,
  PracticeWorkbookDetail,
  ProjectSummary,
  QuestionBankMeta,
  QuestionCategoryNode,
  Question,
  QuestionPackage,
  QuestionPackageGrant,
  StudentInvitation,
  TeacherStudent,
  TrainingEvent,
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
  SafeHtml,
  useAuth,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Blocks,
  BookOpen,
  Braces,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Heart,
  ListChecks,
  LoaderCircle,
  Play,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';

const subjects = [
  '全部',
  'Scratch',
  'Python',
  'C++',
  'AI',
  '计算思维',
  '科技素养',
  '积木',
  'EV3',
  'Arduino',
  'Micro:bit',
  'Spike',
  '玛塔',
  '其他',
];
const competitions = [
  '全部',
  '等级考试',
  'STEMA考试',
  '蓝桥杯大赛青少组',
  '信息学奥赛',
];
const courseTypes = [
  { label: '全部', value: '全部' },
  { label: '系统教学', value: 'SYSTEM_LESSON' },
  { label: '考试真题', value: 'EXAM_PAPER' },
];

function PageTitle({
  action,
  children,
  description,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">教师工作台</div>
        <h1>{children}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function StatCard({
  color,
  icon: Icon,
  label,
  value,
}: {
  color: 'blue' | 'mint' | 'sun' | 'coral';
  icon: typeof BookOpen;
  label: string;
  value: number | string;
}) {
  return (
    <article className={`stat-card stat-${color}`}>
      <span className="stat-icon">
        <Icon size={21} />
      </span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function LoadingCard() {
  return (
    <div className="loading-card">
      <LoaderCircle className="spin" size={20} />
      正在准备内容…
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
        pendingGrading: number;
        questions: number;
        students: number;
      }>('/teacher/dashboard'),
    queryKey: ['teacher-dashboard'],
  });
  return (
    <>

      <div className="stats-grid">
        <StatCard color="blue" icon={BookOpen} label="课件资源" value={data?.courses ?? 0} />
        <StatCard color="mint" icon={ListChecks} label="题目储备" value={data?.questions ?? 0} />
        <StatCard color="sun" icon={CheckCircle2} label="评测考试" value={data?.exams ?? 0} />
        <StatCard color="coral" icon={Users} label="学生 / 班级" value={`${data?.students ?? 0} / ${data?.classes ?? 0}`} />
      </div>
      <div className="dashboard-columns">
        <section className="surface-card action-panel">
          <div className="section-title">
            <div>
              <span className="eyebrow">接下来做什么</span>
              <h2>课堂准备清单</h2>
            </div>
          </div>
          <Link className="task-row" to="/grading">
            <span className="task-icon coral"><CheckCircle2 size={18} /></span>
            <span><strong>人工判题</strong><small>查看学生 Scratch 与编程题作品</small></span>
            <b>{data?.pendingGrading ?? 0}</b>
          </Link>
          <Link className="task-row" to="/authorizations">
            <span className="task-icon mint"><ShieldCheck size={18} /></span>
            <span><strong>授权管理</strong><small>按科目开放课件与题库</small></span>
            <ExternalLink size={16} />
          </Link>
          <Link className="task-row" to="/training/activities">
            <span className="task-icon sun"><GraduationCap size={18} /></span>
            <span><strong>教研活动</strong><small>本周有新的教师成长活动</small></span>
            <ExternalLink size={16} />
          </Link>
        </section>
        <section className="surface-card quick-panel">
          <div className="section-title">
            <div>
              <span className="eyebrow">快捷入口</span>
              <h2>常用教学工具</h2>
            </div>
          </div>
          <div className="quick-grid">
            {[
              ['题库组卷', ListChecks, '/question-bank/packages'],
              ['学生管理', Users, '/students'],
              ['作品中心', FolderKanban, '/projects'],
              ['编程环境', Play, '/editors'],
            ].map(([label, Icon, to]) => (
              <Link className="quick-link" key={String(label)} to={String(to)}>
                <Icon size={20} />
                <span>{String(label)}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

function ResourceFilters({
  params,
  setParams,
}: {
  params: URLSearchParams;
  setParams: (value: URLSearchParams) => void;
}) {
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (!value || value === '全部') next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setParams(next);
  }

  return (
    <div className="resource-filter-shell">
      <div className="resource-quick-tabs">
        {[
          ['全部资源', {}],
          ['平台精选', { visibility: 'platform' }],
          ['已授权', { favorite: 'authorized' }],
          ['收藏', { favorite: 'true' }],
        ].map(([label, values]) => {
          const active =
            JSON.stringify(Object.fromEntries(params.entries()).favorite) ===
              JSON.stringify((values as Record<string, string>).favorite) &&
            (params.get('visibility') ?? '') ===
              ((values as Record<string, string>).visibility ?? '');
          return (
            <button
              className={active ? 'is-active' : ''}
              key={String(label)}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.delete('favorite');
                next.delete('visibility');
                Object.entries(values as Record<string, string>).forEach(([key, value]) =>
                  next.set(key, value),
                );
                setParams(next);
              }}
              type="button"
            >
              {String(label)}
            </button>
          );
        })}
      </div>
      <div className="filter-toolbar">
        <label className="search-box">
          <Search size={17} />
          <input
            onChange={(event) => update('keyword', event.target.value)}
            placeholder="搜索课件标题或内容"
            value={params.get('keyword') ?? ''}
          />
        </label>
        <select onChange={(event) => update('type', event.target.value)} value={params.get('type') ?? '全部'}>
          {courseTypes.map((item) => <option key={item.value} value={item.value}>类型：{item.label}</option>)}
        </select>
        <select onChange={(event) => update('subject', event.target.value)} value={params.get('subject') ?? '全部'}>
          {subjects.map((item) => <option key={item}>{item === '全部' ? '科目：全部' : item}</option>)}
        </select>
        <select onChange={(event) => update('competition', event.target.value)} value={params.get('competition') ?? '全部'}>
          {competitions.map((item) => <option key={item}>{item === '全部' ? '考试/比赛：全部' : item}</option>)}
        </select>
        <button className="text-button" onClick={() => setParams(new URLSearchParams())} type="button">
          重置
        </button>
      </div>
      <div className="active-filter-chips">
        {[...params.entries()]
          .filter(([key]) => ['keyword', 'type', 'subject', 'competition', 'favorite', 'visibility'].includes(key))
          .map(([key, value]) => (
            <button key={key} onClick={() => update(key, '')} type="button">
              {key === 'keyword' ? `搜索：${value}` : value} <span>×</span>
            </button>
          ))}
      </div>
    </div>
  );
}

function ResourceCard({ course }: { course: ResourceWithFavorite }) {
  const queryClient = useQueryClient();
  const favorite = useMutation({
    mutationFn: () => patch(`/teacher/resources/${course.id}/favorite`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teacher-resources'] }),
  });
  return (
    <article className={`course-card subject-${course.subject.toLowerCase().replace(/[^a-z]/g, '') || 'other'}`}>
      <div className="course-cover">
        <span>{course.subject}</span>
        <b>{course.courseType === 'EXAM_PAPER' ? '真题挑战' : '系统课程'}</b>
        <i>{course.level}</i>
      </div>
      <div className="course-card-body">
        <div className="course-meta">
          <span>{course.courseType === 'EXAM_PAPER' ? '考试真题' : '系统教学'}</span>
          {course.examCategory && <span>{course.examCategory}</span>}
        </div>
        <h2><Link to={`/resources/${course.id}`}>{course.title}</Link></h2>
        <p>{course.description}</p>
        <div className="course-footer">
          <span><FileText size={14} /> {course.lessonCount} 个课时</span>
          <button
            aria-label={course.favorite ? '取消收藏' : '收藏'}
            className={course.favorite ? 'favorite active' : 'favorite'}
            onClick={() => favorite.mutate()}
            type="button"
          >
            <Heart fill={course.favorite ? 'currentColor' : 'none'} size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}

type ResourceWithFavorite = Course & { favorite?: boolean };

function ResourcesPage({ scope }: { scope: 'all' | 'mine' }) {
  const [params, setParams] = useSearchParams();
  const query = new URLSearchParams(params);
  query.set('scope', scope);
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<{ items: ResourceWithFavorite[]; total: number }>(
        `/teacher/resources?${query.toString()}`,
      ),
    queryKey: ['teacher-resources', scope, params.toString()],
  });
  return (
    <>
      <PageTitle
        action={
          scope === 'mine' ? (
            <Link className="primary-button" to="/resources/new">
              <Plus size={17} /> 新建课件
            </Link>
          ) : undefined
        }
        description={scope === 'all' ? '按类型、科目和考试比赛快速找到课堂所需内容。' : '你创建的课件与收藏内容。'}
      >
        {scope === 'all' ? '全部课件' : '我的课件'}
      </PageTitle>
      <ResourceFilters params={params} setParams={setParams} />
      {isLoading ? (
        <LoadingCard />
      ) : (
        <>
          <div className="result-summary">共找到 <strong>{data?.total ?? 0}</strong> 个课件</div>
          <div className="course-grid">
            {(data?.items ?? []).map((course) => <ResourceCard course={course} key={course.id} />)}
          </div>
          {(data?.items ?? []).length === 0 && (
            <div className="empty-state"><Search size={32} /><h3>没有找到匹配课件</h3><p>试试更换筛选条件。</p></div>
          )}
        </>
      )}
    </>
  );
}

function ResourceDetailPage() {
  const { id } = useParams();
  const { data } = useQuery({
    queryFn: () =>
      api<{
        courseType: string;
        description: string;
        examCategory: string;
        level: string;
        modules: CourseDetailModule[];
        subject: string;
        tags: string[];
        title: string;
      }>(`/teacher/resources/${id}`),
    queryKey: ['teacher-resource', id],
  });
  if (!data) return <LoadingCard />;
  return (
    <>
      <Link className="back-link" to="/resources/all"><ArrowLeft size={16} /> 返回全部课件</Link>
      <section className="resource-detail-hero">
        <div>
          <span className="subject-chip">{data.subject}</span>
          <span className="subject-chip soft">{data.level}</span>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <div className="resource-tags">{data.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
        </div>
        <div className="resource-detail-mark"><BookOpen size={46} /></div>
      </section>
      <div className="module-list">
        {data.modules.map((module, moduleIndex) => (
          <section className="surface-card" key={module.id}>
            <div className="module-heading"><span>{moduleIndex + 1}</span><h2>{module.title}</h2></div>
            {module.lessons.map((lesson, lessonIndex) => (
              <details className="lesson-row" key={lesson.id}>
                <summary>
                  <span>{lessonIndex + 1}</span>
                  <strong>{lesson.title}</strong>
                  <small>{lesson.resourceType === 'RICH_TEXT' ? '图文课时' : lesson.resourceType}</small>
                </summary>
                <SafeHtml className="prose-demo lesson-content" html={lesson.content} />
                {lesson.resourceUrl && <a href={lesson.resourceUrl} rel="noreferrer" target="_blank">打开资源 <ExternalLink size={14} /></a>}
              </details>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function CreateResourcePage() {
  const navigate = useLocation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    courseType: 'SYSTEM_LESSON',
    description: '',
    examCategory: '',
    level: '基础',
    subject: 'Python',
    title: '',
  });
  const create = useMutation({
    mutationFn: () => post('/teacher/courses', { ...form, visibility: 'ORG' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['teacher-resources'] });
      history.back();
    },
  });
  return (
    <>
      <button className="back-link" onClick={() => history.back()} type="button"><ArrowLeft size={16} /> 返回</button>
      <PageTitle description="填写基本信息后即可继续添加课时。">新建课件</PageTitle>
      <form className="surface-card form-card" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <label><span>课件名称</span><input onChange={(event) => setForm({ ...form, title: event.target.value })} value={form.title} /></label>
        <div className="form-grid">
          <label><span>类型</span><select onChange={(event) => setForm({ ...form, courseType: event.target.value })} value={form.courseType}><option value="SYSTEM_LESSON">系统教学</option><option value="EXAM_PAPER">考试真题</option></select></label>
          <label><span>科目</span><select onChange={(event) => setForm({ ...form, subject: event.target.value })} value={form.subject}>{subjects.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>级别</span><input onChange={(event) => setForm({ ...form, level: event.target.value })} value={form.level} /></label>
          <label><span>考试/比赛</span><select onChange={(event) => setForm({ ...form, examCategory: event.target.value })} value={form.examCategory}><option value="">不适用</option>{competitions.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
        <label><span>课程简介</span><textarea onChange={(event) => setForm({ ...form, description: event.target.value })} rows={4} value={form.description} /></label>
        <button className="primary-button" disabled={!form.title.trim() || create.isPending} type="submit"><Plus size={17} /> 创建课件</button>
      </form>
    </>
  );
}

function flattenCategories(
  rows: QuestionCategoryNode[],
): QuestionCategoryNode[] {
  return rows.flatMap((row) => [row, ...flattenCategories(row.children ?? [])]);
}

function questionTypeLabel(type: string) {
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

function statusLabel(status?: string) {
  return status === 'PUBLISHED'
    ? '已发布'
    : status === 'ARCHIVED'
      ? '已归档'
      : '草稿';
}

type BankFilters = {
  categoryIds: string[];
  examCategory: string;
  keyword: string;
  levels: string[];
  subject: string;
  year: string;
};

const emptyBankFilters: BankFilters = {
  categoryIds: [],
  examCategory: '全部',
  keyword: '',
  levels: [],
  subject: '全部',
  year: '全部',
};

function BankFilterPanel({
  filters,
  meta,
  onChange,
  onSearch,
}: {
  filters: BankFilters;
  meta?: QuestionBankMeta;
  onChange: (next: BankFilters) => void;
  onSearch: () => void;
}) {
  const categories = flattenCategories(meta?.categories ?? []);
  function toggleList(key: 'categoryIds' | 'levels', value: string) {
    const values = filters[key];
    onChange({
      ...filters,
      [key]: values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value],
    });
  }
  return (
    <section className="surface-card bank-filter-panel">
      <div className="bank-search-row">
        <label className="bank-search">
          <Search size={17} />
          <input
            onChange={(event) =>
              onChange({ ...filters, keyword: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSearch();
            }}
            placeholder="搜索练习包名称或简介"
            value={filters.keyword}
          />
        </label>
        <button className="primary-button" onClick={onSearch} type="button">
          <Search size={16} /> 搜索
        </button>
        <button
          className="text-button"
          onClick={() => {
            onChange(emptyBankFilters);
            onSearch();
          }}
          type="button"
        >
          清除所有筛选条件
        </button>
      </div>
      <div className="bank-filter-row">
        <strong>科目</strong>
        <div className="bank-filter-options">
          {['全部', ...(meta?.subjects ?? [])].map((value) => (
            <button
              className={filters.subject === value ? 'is-active' : ''}
              key={value}
              onClick={() => onChange({ ...filters, subject: value })}
              type="button"
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="bank-filter-row">
        <strong>考试/比赛</strong>
        <div className="bank-filter-options">
          {['全部', ...(meta?.examCategories ?? [])].map((value) => (
            <button
              className={filters.examCategory === value ? 'is-active' : ''}
              key={value}
              onClick={() => onChange({ ...filters, examCategory: value })}
              type="button"
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="bank-filter-row">
        <strong>级别</strong>
        <div className="bank-filter-options">
          <button
            className={!filters.levels.length ? 'is-active' : ''}
            onClick={() => onChange({ ...filters, levels: [] })}
            type="button"
          >
            全部
          </button>
          {(meta?.levels ?? []).map((value) => (
            <button
              className={filters.levels.includes(value) ? 'is-active' : ''}
              key={value}
              onClick={() => toggleList('levels', value)}
              type="button"
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="bank-filter-row">
        <strong>年份</strong>
        <div className="bank-filter-options">
          {['全部', ...(meta?.years ?? []).map(String)].map((value) => (
            <button
              className={filters.year === value ? 'is-active' : ''}
              key={value}
              onClick={() => onChange({ ...filters, year: value })}
              type="button"
            >
              {value === '全部' ? value : `${value}年`}
            </button>
          ))}
        </div>
      </div>
      <div className="bank-filter-row">
        <strong>知识分类</strong>
        <div className="bank-filter-options">
          <button
            className={!filters.categoryIds.length ? 'is-active' : ''}
            onClick={() => onChange({ ...filters, categoryIds: [] })}
            type="button"
          >
            全部
          </button>
          {categories.map((category) => (
            <button
              className={
                filters.categoryIds.includes(category.id) ? 'is-active' : ''
              }
              key={category.id}
              onClick={() => toggleList('categoryIds', category.id)}
              title={category.path}
              type="button"
            >
              {category.path}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function PackageEditorDialog({
  item,
  meta,
  onClose,
  onSaved,
}: {
  item?: QuestionPackage;
  meta?: QuestionBankMeta;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    categoryIds: item?.categories.map((category) => category.id) ?? [],
    coverUrl: item?.coverUrl ?? '',
    description: item?.description ?? '',
    examCategory: item?.examCategory ?? '',
    levels: item?.levels.join('、') ?? '',
    subject: item?.subject ?? '',
    title: item?.title ?? '',
    year: item?.year ?? new Date().getFullYear(),
  });
  const categories = flattenCategories(meta?.categories ?? []);
  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...form,
        coverUrl: form.coverUrl || null,
        levels: form.levels
          .split(/[、,，]/)
          .map((value) => value.trim())
          .filter(Boolean),
      };
      return item
        ? patch<QuestionPackage>(
            `/teacher/question-bank/packages/${item.id}`,
            body,
          )
        : post<QuestionPackage>('/teacher/question-bank/packages', body);
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <div className="bank-modal-backdrop">
      <section className="surface-card bank-modal">
        <div className="section-title">
          <div>
            <span className="eyebrow">{item ? '编辑练习包' : '新建练习包'}</span>
            <h2>{item ? item.title : '建立新的题库层级'}</h2>
          </div>
          <button className="text-button" onClick={onClose} type="button">
            关闭
          </button>
        </div>
        <form
          className="form-card bank-form"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <label>
            <span>练习包名称</span>
            <input
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              required
              value={form.title}
            />
          </label>
          <label>
            <span>简介</span>
            <textarea
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              rows={3}
              value={form.description}
            />
          </label>
          <div className="form-grid">
            <label>
              <span>科目</span>
              <input
                list="bank-subjects"
                onChange={(event) =>
                  setForm({ ...form, subject: event.target.value })
                }
                required
                value={form.subject}
              />
              <datalist id="bank-subjects">
                {meta?.subjects.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
            <label>
              <span>考试/比赛</span>
              <input
                list="bank-competitions"
                onChange={(event) =>
                  setForm({ ...form, examCategory: event.target.value })
                }
                required
                value={form.examCategory}
              />
              <datalist id="bank-competitions">
                {meta?.examCategories.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
            <label>
              <span>年份</span>
              <input
                max={2100}
                min={2000}
                onChange={(event) =>
                  setForm({ ...form, year: Number(event.target.value) })
                }
                required
                type="number"
                value={form.year}
              />
            </label>
            <label>
              <span>封面地址（可选）</span>
              <input
                onChange={(event) =>
                  setForm({ ...form, coverUrl: event.target.value })
                }
                placeholder="/api/v1/files/..."
                value={form.coverUrl}
              />
            </label>
          </div>
          <label>
            <span>级别（用顿号或逗号分隔）</span>
            <input
              onChange={(event) =>
                setForm({ ...form, levels: event.target.value })
              }
              placeholder="初级、中级、高级"
              required
              value={form.levels}
            />
          </label>
          <div>
            <span className="form-label">知识分类（可多选）</span>
            <div className="chip-select-grid">
              {categories.map((category) => (
                <button
                  className={
                    form.categoryIds.includes(category.id) ? 'is-active' : ''
                  }
                  key={category.id}
                  onClick={() =>
                    setForm({
                      ...form,
                      categoryIds: form.categoryIds.includes(category.id)
                        ? form.categoryIds.filter(
                            (id) => id !== category.id,
                          )
                        : [...form.categoryIds, category.id],
                    })
                  }
                  type="button"
                >
                  {category.path}
                </button>
              ))}
            </div>
          </div>
          {save.error && (
            <p className="form-error">
              {save.error instanceof Error ? save.error.message : '保存失败'}
            </p>
          )}
          <button
            className="primary-button"
            disabled={save.isPending}
            type="submit"
          >
            {save.isPending ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
            保存练习包
          </button>
        </form>
      </section>
    </div>
  );
}

function QuestionEditorDialog({
  item,
  onClose,
  onSaved,
}: {
  item?: Question;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    answer: Array.isArray(item?.answer)
      ? item.answer.join(',')
      : String(item?.answer ?? ''),
    content: item?.content ?? '',
    difficulty: item?.difficulty ?? 'EASY',
    editorKind: item?.editorKind ?? '',
    explanation: item?.explanation ?? '',
    knowledgePoint: item?.knowledgePoint ?? '',
    options: item?.options.join('\n') ?? '',
    points: item?.points ?? 10,
    status: item?.status ?? 'PUBLISHED',
    title: item?.title ?? '',
    type: item?.type ?? 'SINGLE',
  });
  const save = useMutation({
    mutationFn: () => {
      const answer =
        form.type === 'MULTIPLE'
          ? form.answer
              .split(',')
              .map((value) => value.trim())
              .filter(Boolean)
          : form.type === 'JUDGE'
            ? ['true', '正确', '对'].includes(form.answer.trim())
            : form.type === 'PROGRAMMING'
              ? null
              : form.answer;
      const body = {
        ...form,
        answer,
        options: form.options
          .split('\n')
          .map((value) => value.trim())
          .filter(Boolean),
      };
      return item
        ? patch<Question>(`/teacher/question-bank/questions/${item.id}`, body)
        : post<Question>('/teacher/question-bank/questions', body);
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <div className="bank-modal-backdrop">
      <section className="surface-card bank-modal bank-question-modal">
        <div className="section-title">
          <div>
            <span className="eyebrow">
              {item ? '编辑题目' : '加入共享题目库'}
            </span>
            <h2>{item ? item.title : '新建题目'}</h2>
          </div>
          <button className="text-button" onClick={onClose} type="button">
            关闭
          </button>
        </div>
        <form
          className="form-card bank-form"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="form-grid">
            <label>
              <span>题型</span>
              <select
                onChange={(event) =>
                  setForm({
                    ...form,
                    type: event.target.value as Question['type'],
                  })
                }
                value={form.type}
              >
                <option value="SINGLE">单选题</option>
                <option value="MULTIPLE">多选题</option>
                <option value="JUDGE">判断题</option>
                <option value="FILL">填空题</option>
                <option value="PROGRAMMING">编程题</option>
              </select>
            </label>
            <label>
              <span>知识点</span>
              <input
                onChange={(event) =>
                  setForm({ ...form, knowledgePoint: event.target.value })
                }
                value={form.knowledgePoint}
              />
            </label>
            <label>
              <span>难度</span>
              <select
                onChange={(event) =>
                  setForm({ ...form, difficulty: event.target.value })
                }
                value={form.difficulty}
              >
                <option value="EASY">简单</option>
                <option value="MEDIUM">中等</option>
                <option value="HARD">困难</option>
              </select>
            </label>
            <label>
              <span>分值</span>
              <input
                min={1}
                onChange={(event) =>
                  setForm({ ...form, points: Number(event.target.value) })
                }
                type="number"
                value={form.points}
              />
            </label>
          </div>
          <label>
            <span>标题</span>
            <input
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              required
              value={form.title}
            />
          </label>
          <label>
            <span>题干</span>
            <textarea
              onChange={(event) =>
                setForm({ ...form, content: event.target.value })
              }
              required
              rows={4}
              value={form.content}
            />
          </label>
          {['SINGLE', 'MULTIPLE', 'JUDGE'].includes(form.type) && (
            <label>
              <span>选项（每行一个）</span>
              <textarea
                onChange={(event) =>
                  setForm({ ...form, options: event.target.value })
                }
                rows={4}
                value={form.options}
              />
            </label>
          )}
          {form.type !== 'PROGRAMMING' && (
            <label>
              <span>
                {form.type === 'MULTIPLE'
                  ? '答案（用逗号分隔）'
                  : form.type === 'JUDGE'
                    ? '答案（填写正确或错误）'
                    : '答案'}
              </span>
              <input
                onChange={(event) =>
                  setForm({ ...form, answer: event.target.value })
                }
                required
                value={form.answer}
              />
            </label>
          )}
          {form.type === 'PROGRAMMING' && (
            <label>
              <span>编程环境</span>
              <select
                onChange={(event) =>
                  setForm({
                    ...form,
                    editorKind: event.target.value as NonNullable<
                      Question['editorKind']
                    >,
                  })
                }
                required
                value={form.editorKind}
              >
                <option value="">请选择</option>
                <option value="scratch">Scratch</option>
                <option value="python">Python</option>
                <option value="cpp">C++</option>
              </select>
            </label>
          )}
          <label>
            <span>答案解析</span>
            <textarea
              onChange={(event) =>
                setForm({ ...form, explanation: event.target.value })
              }
              rows={3}
              value={form.explanation}
            />
          </label>
          {save.error && (
            <p className="form-error">
              {save.error instanceof Error ? save.error.message : '保存失败'}
            </p>
          )}
          <button
            className="primary-button"
            disabled={save.isPending}
            type="submit"
          >
            <CheckCircle2 size={17} /> 保存题目
          </button>
        </form>
      </section>
    </div>
  );
}

function QuestionBankPackagesPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<BankFilters>(emptyBankFilters);
  const [page, setPage] = useState(1);
  const [searchVersion, setSearchVersion] = useState(0);
  const [editor, setEditor] = useState<
    QuestionPackage | 'new' | undefined
  >();
  const { data: meta } = useQuery({
    queryFn: () => api<QuestionBankMeta>('/teacher/question-bank/meta'),
    queryKey: ['question-bank-meta'],
  });
  const params = new URLSearchParams({
    ...(filters.categoryIds.length
      ? { categoryIds: filters.categoryIds.join(',') }
      : {}),
    ...(filters.examCategory !== '全部'
      ? { examCategory: filters.examCategory }
      : {}),
    ...(filters.keyword ? { keyword: filters.keyword } : {}),
    ...(filters.levels.length ? { levels: filters.levels.join(',') } : {}),
    ...(filters.subject !== '全部' ? { subject: filters.subject } : {}),
    ...(filters.year !== '全部' ? { year: filters.year } : {}),
    page: String(page),
    pageSize: '20',
  });
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<{ items: QuestionPackage[]; total: number }>(
        `/teacher/question-bank/packages?${params.toString()}`,
      ),
    queryKey: ['question-packages', searchVersion, page],
  });
  return (
    <>
      <PageTitle
        action={
          <button
            className="primary-button"
            onClick={() => setEditor('new')}
            type="button"
          >
            <Plus size={17} /> 新建练习包
          </button>
        }
        description="练习包统一维护科目、级别、年份、考试类型和知识分类，开箱组练习册。"
      >
        我的题库
      </PageTitle>
      <div className="segmented-tabs">
        <Link className="is-active" to="/question-bank/packages">
          练习包
        </Link>
        <Link to="/question-bank/questions">全部题目</Link>
        <Link to="/authorizations">授权管理</Link>
      </div>
      <BankFilterPanel
        filters={filters}
        meta={meta}
        onChange={setFilters}
        onSearch={() => {
          setPage(1);
          setSearchVersion((value) => value + 1);
        }}
      />
      <div className="bank-result-heading">
        <strong>练习包数量：{data?.total ?? 0} 个</strong>
        <span>按最近更新排序</span>
      </div>
      {isLoading ? (
        <div className="empty-state compact">
          <LoaderCircle className="spin" size={28} />
          <h3>正在载入练习包</h3>
        </div>
      ) : (
        <div className="bank-package-grid">
          {(data?.items ?? []).map((item, index) => (
            <article className="bank-package-card" key={item.id}>
              <Link
                className={`bank-package-cover cover-${index % 4}`}
                to={`/question-bank/packages/${item.id}`}
              >
                {item.coverUrl ? (
                  <img alt={item.title} src={item.coverUrl} />
                ) : (
                  <div>
                    <span>{item.subject}</span>
                    <strong>{item.title.slice(0, 2)}</strong>
                    <small>{item.year}</small>
                  </div>
                )}
                <em>{statusLabel(item.status)}</em>
              </Link>
              <div className="bank-package-body">
                <p>{item.description || '系统化练习包'}</p>
                <Link to={`/question-bank/packages/${item.id}`}>
                  <h2>{item.title}</h2>
                </Link>
                <p className="bank-package-summary">
                  {item.workbookCount} 本练习册 · {item.questionCount} 道题
                </p>
                <div className="bank-package-tags">
                  <span>{item.subject}</span>
                  <span>{item.examCategory}</span>
                  <span>{item.year}年</span>
                  {item.levels.slice(0, 3).map((level) => (
                    <span key={level}>{level}</span>
                  ))}
                </div>
                {!!item.categories.length && (
                  <div className="bank-category-line">
                    {item.categories.map((category) => (
                      <span key={category.id}>{category.name}</span>
                    ))}
                  </div>
                )}
                <div className="bank-card-actions">
                  {item.canEdit && (
                    <button
                      className="text-button"
                      onClick={() => setEditor(item)}
                      type="button"
                    >
                      编辑
                    </button>
                  )}
                  <Link to={`/question-bank/packages/${item.id}`}>查看详情</Link>
                </div>
              </div>
            </article>
          ))}
          {!isLoading && !data?.items.length && (
            <div className="empty-state compact bank-empty-wide">
              <ListChecks size={32} />
              <h3>没有匹配的练习包</h3>
              <p>调整筛选条件，或创建一个新的练习包。</p>
            </div>
          )}
        </div>
      )}
      {(data?.total ?? 0) > 20 && (
        <div className="bank-pagination">
          <button
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            type="button"
          >
            上一页
          </button>
          <span>
            {page} / {Math.ceil((data?.total ?? 0) / 20)}
          </span>
          <button
            disabled={page >= Math.ceil((data?.total ?? 0) / 20)}
            onClick={() => setPage((value) => value + 1)}
            type="button"
          >
            下一页
          </button>
        </div>
      )}
      {editor && (
        <PackageEditorDialog
          item={editor === 'new' ? undefined : editor}
          meta={meta}
          onClose={() => setEditor(undefined)}
          onSaved={() =>
            void queryClient.invalidateQueries({
              queryKey: ['question-packages'],
            })
          }
        />
      )}
    </>
  );
}

function QuestionPackageDetailPage() {
  const { packageId = '' } = useParams();
  const queryClient = useQueryClient();
  const [creatingWorkbook, setCreatingWorkbook] = useState(false);
  const [workbookTitle, setWorkbookTitle] = useState('');
  const [grantForm, setGrantForm] = useState({
    allowExplanation: true,
    expiresAt: '',
    targetIds: [] as string[],
    targetType: 'STUDENT' as 'CLASS' | 'STUDENT',
  });
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<QuestionPackage>(
        `/teacher/question-bank/packages/${packageId}`,
      ),
    queryKey: ['question-package', packageId],
  });
  const { data: students = [] } = useQuery({
    queryFn: () => api<TeacherStudent[]>('/teacher/students'),
    queryKey: ['teacher-students'],
  });
  const { data: classes = [] } = useQuery({
    queryFn: () =>
      api<Array<{ id: string; name: string }>>('/teacher/classes'),
    queryKey: ['teacher-classes'],
  });
  const { data: grants = [] } = useQuery({
    queryFn: () =>
      api<QuestionPackageGrant[]>('/teacher/question-bank/grants'),
    queryKey: ['question-package-grants'],
  });
  const createWorkbook = useMutation({
    mutationFn: () =>
      post(`/teacher/question-bank/packages/${packageId}/workbooks`, {
        title: workbookTitle,
      }),
    onSuccess: async () => {
      setWorkbookTitle('');
      setCreatingWorkbook(false);
      await queryClient.invalidateQueries({
        queryKey: ['question-package', packageId],
      });
    },
  });
  const updateWorkbook = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: 'DRAFT' | 'PUBLISHED';
    }) => patch(`/teacher/question-bank/workbooks/${id}`, { status }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ['question-package', packageId],
      }),
  });
  const grant = useMutation({
    mutationFn: () =>
      post('/teacher/question-bank/grants', {
        allowExplanation: grantForm.allowExplanation,
        expiresAt: grantForm.expiresAt || null,
        packageId,
        targetIds: grantForm.targetIds,
        targetType: grantForm.targetType,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ['question-package-grants'],
      }),
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      del(`/teacher/question-bank/grants/${id}`),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ['question-package-grants'],
      }),
  });
  if (isLoading || !data) {
    return (
      <div className="empty-state">
        <LoaderCircle className="spin" size={30} />
        <h3>正在载入练习包</h3>
      </div>
    );
  }
  const packageGrants = grants.filter((item) => item.packageId === packageId);
  const targetOptions =
    grantForm.targetType === 'STUDENT'
      ? students.map((student) => ({
          id: student.id,
          name: `${student.name} · ${student.phone}`,
        }))
      : classes;
  return (
    <>
      <Link className="back-link" to="/question-bank/packages">
        <ArrowLeft size={16} /> 返回练习包
      </Link>
      <section className="surface-card bank-package-hero">
        <div className={`bank-package-cover large cover-${data.subject.length % 4}`}>
          <div>
            <span>{data.subject}</span>
            <strong>{data.title.slice(0, 2)}</strong>
            <small>{data.year}</small>
          </div>
          <em>{statusLabel(data.status)}</em>
        </div>
        <div className="bank-package-hero-copy">
          <span className="eyebrow">题库练习包</span>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <div className="bank-package-tags">
            <span>{data.subject}</span>
            <span>{data.examCategory}</span>
            <span>{data.year}年</span>
            {data.levels.map((level) => (
              <span key={level}>{level}</span>
            ))}
          </div>
          <div className="bank-category-line">
            {data.categories.map((category) => (
              <span key={category.id}>{category.path}</span>
            ))}
          </div>
        </div>
        <div className="bank-hero-stats">
          <strong>{data.workbooks.length}</strong>
          <span>练习册</span>
          <strong>{data.questionCount}</strong>
          <span>题目</span>
        </div>
      </section>
      <div className="bank-detail-columns">
        <section className="surface-card">
          <div className="section-title">
            <div>
              <span className="eyebrow">练习册</span>
              <h2>题目的上一层组织</h2>
            </div>
            {data.canEdit && (
              <button
                className="primary-button"
                onClick={() => setCreatingWorkbook(true)}
                type="button"
              >
                <Plus size={16} /> 新建练习册
              </button>
            )}
          </div>
          {creatingWorkbook && (
            <form
              className="inline-create-form"
              onSubmit={(event) => {
                event.preventDefault();
                createWorkbook.mutate();
              }}
            >
              <input
                onChange={(event) => setWorkbookTitle(event.target.value)}
                placeholder="输入练习册名称"
                required
                value={workbookTitle}
              />
              <button
                className="primary-button"
                disabled={createWorkbook.isPending}
                type="submit"
              >
                创建
              </button>
              <button
                className="text-button"
                onClick={() => setCreatingWorkbook(false)}
                type="button"
              >
                取消
              </button>
            </form>
          )}
          <div className="workbook-card-list">
            {data.workbooks.map((workbook, index) => (
              <article className="workbook-card" key={workbook.id}>
                <span className="workbook-index">{index + 1}</span>
                <div>
                  <div className="workbook-title-line">
                    <Link
                      to={`/question-bank/workbooks/${workbook.id}`}
                    >
                      {workbook.title}
                    </Link>
                    <em className={`status ${workbook.status.toLowerCase()}`}>
                      {statusLabel(workbook.status)}
                    </em>
                  </div>
                  <p>{workbook.description || '按顺序完成本册全部题目'}</p>
                  <small>{workbook.questionCount} 道题</small>
                </div>
                <div className="workbook-actions">
                  <Link
                    className="secondary-button"
                    to={`/question-bank/workbooks/${workbook.id}`}
                  >
                    编辑
                  </Link>
                  {data.canEdit && (
                    <button
                      className="text-button"
                      onClick={() =>
                        updateWorkbook.mutate({
                          id: workbook.id,
                          status:
                            workbook.status === 'PUBLISHED'
                              ? 'DRAFT'
                              : 'PUBLISHED',
                        })
                      }
                      type="button"
                    >
                      {workbook.status === 'PUBLISHED' ? '撤回发布' : '发布'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
        <aside className="surface-card bank-grant-panel">
          <div className="section-title">
            <div>
              <span className="eyebrow">访问授权</span>
              <h2>按练习包开放</h2>
            </div>
            <ShieldCheck size={24} />
          </div>
          <div className="segmented-tabs compact">
            <button
              className={grantForm.targetType === 'STUDENT' ? 'is-active' : ''}
              onClick={() =>
                setGrantForm({
                  ...grantForm,
                  targetIds: [],
                  targetType: 'STUDENT',
                })
              }
              type="button"
            >
              学生
            </button>
            <button
              className={grantForm.targetType === 'CLASS' ? 'is-active' : ''}
              onClick={() =>
                setGrantForm({
                  ...grantForm,
                  targetIds: [],
                  targetType: 'CLASS',
                })
              }
              type="button"
            >
              班级
            </button>
          </div>
          <div className="bank-target-list">
            {targetOptions.map((target) => (
              <label key={target.id}>
                <input
                  checked={grantForm.targetIds.includes(target.id)}
                  onChange={() =>
                    setGrantForm({
                      ...grantForm,
                      targetIds: grantForm.targetIds.includes(target.id)
                        ? grantForm.targetIds.filter(
                            (id) => id !== target.id,
                          )
                        : [...grantForm.targetIds, target.id],
                    })
                  }
                  type="checkbox"
                />
                <span>{target.name}</span>
              </label>
            ))}
          </div>
          <label className="switch-row">
            <input
              checked={grantForm.allowExplanation}
              onChange={(event) =>
                setGrantForm({
                  ...grantForm,
                  allowExplanation: event.target.checked,
                })
              }
              type="checkbox"
            />
            <span>
              <strong>开放答案解析</strong>
              <small>关闭后只显示答题对错。</small>
            </span>
          </label>
          <label className="bank-date-field">
            <span>有效期（可选）</span>
            <input
              onChange={(event) =>
                setGrantForm({
                  ...grantForm,
                  expiresAt: event.target.value,
                })
              }
              type="date"
              value={grantForm.expiresAt}
            />
          </label>
          <button
            className="primary-button full"
            disabled={!grantForm.targetIds.length || grant.isPending}
            onClick={() => grant.mutate()}
            type="button"
          >
            <ShieldCheck size={16} /> 保存授权
          </button>
          <div className="bank-grant-list">
            {packageGrants.map((item) => (
              <div key={item.id}>
                <span>
                  <strong>{item.targetName || item.targetId}</strong>
                  <small>
                    {item.targetType === 'STUDENT' ? '学生' : '班级'} ·{' '}
                    {statusLabel(item.status)}
                  </small>
                </span>
                <button
                  className="text-button danger-text"
                  onClick={() => revoke.mutate(item.id)}
                  type="button"
                >
                  撤销
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}

function WorkbookQuestionPicker({
  workbook,
  onClose,
  onSaved,
}: {
  workbook: PracticeWorkbookDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data: questionPage } = useQuery({
    queryFn: () =>
      api<{ items: Question[] }>(
        '/teacher/question-bank/questions?pageSize=60',
      ),
    queryKey: ['teacher-bank-questions'],
  });
  const [selectedIds, setSelectedIds] = useState(
    workbook.items.map((item) => item.id),
  );
  const save = useMutation({
    mutationFn: () =>
      put(`/teacher/question-bank/workbooks/${workbook.id}/questions`, {
        questionIds: selectedIds,
      }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  const questionMap = new Map(
    (questionPage?.items ?? []).map((item) => [item.id, item]),
  );
  function move(index: number, direction: -1 | 1) {
    const next = [...selectedIds];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSelectedIds(next);
  }
  return (
    <div className="bank-modal-backdrop">
      <section className="surface-card bank-modal bank-question-picker">
        <div className="section-title">
          <div>
            <span className="eyebrow">练习册题目</span>
            <h2>{workbook.title}</h2>
          </div>
          <button className="text-button" onClick={onClose} type="button">
            关闭
          </button>
        </div>
        <div className="question-picker-columns">
          <div>
            <h3>共享题目库</h3>
            {(questionPage?.items ?? []).map((question) => (
              <label
                className={`question-choice ${
                  selectedIds.includes(question.id) ? 'is-checked' : ''
                }`}
                key={question.id}
              >
                <input
                  checked={selectedIds.includes(question.id)}
                  onChange={() =>
                    setSelectedIds(
                      selectedIds.includes(question.id)
                        ? selectedIds.filter((id) => id !== question.id)
                        : [...selectedIds, question.id],
                    )
                  }
                  type="checkbox"
                />
                <span>
                  <strong>{question.title}</strong>
                  <small>
                    {questionTypeLabel(question.type)} ·{' '}
                    {question.knowledgePoint || '通用知识点'}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <div>
            <h3>本册顺序</h3>
            {selectedIds.map((id, index) => {
              const question = questionMap.get(id);
              return (
                <div className="selected-question-row" key={id}>
                  <span>{index + 1}</span>
                  <strong>{question?.title ?? '题目'}</strong>
                  <button
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    type="button"
                  >
                    ↑
                  </button>
                  <button
                    disabled={index === selectedIds.length - 1}
                    onClick={() => move(index, 1)}
                    type="button"
                  >
                    ↓
                  </button>
                  <button
                    className="danger-text"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.filter((item) => item !== id),
                      )
                    }
                    type="button"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        {save.error && (
          <p className="form-error">
            {save.error instanceof Error ? save.error.message : '保存失败'}
          </p>
        )}
        <button
          className="primary-button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          type="button"
        >
          <CheckCircle2 size={16} /> 保存题目与顺序
        </button>
      </section>
    </div>
  );
}

function QuestionWorkbookPage() {
  const { workbookId = '' } = useParams();
  const queryClient = useQueryClient();
  const [picking, setPicking] = useState(false);
  const [questionEditor, setQuestionEditor] = useState<
    Question | 'new' | undefined
  >();
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<PracticeWorkbookDetail>(
        `/teacher/question-bank/workbooks/${workbookId}`,
      ),
    queryKey: ['question-workbook', workbookId],
  });
  const update = useMutation({
    mutationFn: (body: { description?: string; status?: string; title?: string }) =>
      patch(`/teacher/question-bank/workbooks/${workbookId}`, body),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ['question-workbook', workbookId],
      }),
  });
  if (isLoading || !data) {
    return (
      <div className="empty-state">
        <LoaderCircle className="spin" size={30} />
        <h3>正在载入练习册</h3>
      </div>
    );
  }
  return (
    <>
      <Link
        className="back-link"
        to={`/question-bank/packages/${data.packageId}`}
      >
        <ArrowLeft size={16} /> 返回 {data.packageTitle}
      </Link>
      <section className="surface-card workbook-hero">
        <div>
          <span className="eyebrow">题库练习册</span>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <div className="bank-package-tags">
            <span>{data.subject}</span>
            <span>{data.examCategory}</span>
            <span>{data.year}年</span>
            {data.levels?.map((level) => (
              <span key={level}>{level}</span>
            ))}
          </div>
        </div>
        {data.canEdit && (
          <div className="workbook-hero-actions">
            <button
              className="primary-button"
              onClick={() => setPicking(true)}
              type="button"
            >
              <ListChecks size={16} /> 管理题目
            </button>
            <button
              className="secondary-button"
              onClick={() =>
                update.mutate({
                  status:
                    data.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
                })
              }
              type="button"
            >
              {data.status === 'PUBLISHED' ? '撤回发布' : '发布练习册'}
            </button>
          </div>
        )}
      </section>
      <section className="surface-card bank-table-card">
        <div className="section-title">
          <div>
            <span className="eyebrow">题目列表</span>
            <h2>题目数量：{data.items.length} 道</h2>
          </div>
          {data.canEdit && (
            <button
              className="secondary-button"
              onClick={() => setQuestionEditor('new')}
              type="button"
            >
              <Plus size={16} /> 新建题目
            </button>
          )}
        </div>
        <div className="bank-question-table-wrap">
          <table className="bank-question-table">
            <thead>
              <tr>
                <th>题号</th>
                <th>状态</th>
                <th>题型</th>
                <th>标题</th>
                <th>知识点</th>
                <th>难度</th>
                <th>通过率</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((question, index) => (
                <tr key={question.id}>
                  <td>{index + 1}</td>
                  <td>
                    <em
                      className={`status ${(question.status ?? 'DRAFT').toLowerCase()}`}
                    >
                      {statusLabel(question.status)}
                    </em>
                  </td>
                  <td>{questionTypeLabel(question.type)}</td>
                  <td>
                    <strong>{question.title}</strong>
                  </td>
                  <td>{question.knowledgePoint || '—'}</td>
                  <td>{question.difficulty}</td>
                  <td>
                    {question.passRate === null ||
                    question.passRate === undefined
                      ? '暂无'
                      : `${question.passRate}%`}
                  </td>
                  <td>
                    {question.canEdit && (
                      <button
                        className="text-button"
                        onClick={() => setQuestionEditor(question)}
                        type="button"
                      >
                        编辑
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {picking && (
        <WorkbookQuestionPicker
          onClose={() => setPicking(false)}
          onSaved={() =>
            queryClient.invalidateQueries({
              queryKey: ['question-workbook', workbookId],
            })
          }
          workbook={data}
        />
      )}
      {questionEditor && (
        <QuestionEditorDialog
          item={
            questionEditor === 'new' ? undefined : questionEditor
          }
          onClose={() => setQuestionEditor(undefined)}
          onSaved={() =>
            queryClient.invalidateQueries({
              queryKey: ['question-workbook', workbookId],
            })
          }
        />
      )}
    </>
  );
}

function AllQuestionsPage() {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [searchVersion, setSearchVersion] = useState(0);
  const [editor, setEditor] = useState<Question | 'new' | undefined>();
  const { data } = useQuery({
    queryFn: () =>
      api<{ items: Question[]; total: number }>(
        `/teacher/question-bank/questions?pageSize=60&keyword=${encodeURIComponent(keyword)}`,
      ),
    queryKey: ['teacher-bank-questions', searchVersion],
  });
  return (
    <>
      <PageTitle
        action={
          <button
            className="primary-button"
            onClick={() => setEditor('new')}
            type="button"
          >
            <Plus size={17} /> 新建题目
          </button>
        }
        description="题目可以被多本练习册复用，科目、年份和级别由练习包统一决定。"
      >
        全部题目
      </PageTitle>
      <div className="segmented-tabs">
        <Link to="/question-bank/packages">练习包</Link>
        <Link className="is-active" to="/question-bank/questions">
          全部题目
        </Link>
        <Link to="/authorizations">授权管理</Link>
      </div>
      <form
        className="filter-toolbar bank-question-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setSearchVersion((value) => value + 1);
        }}
      >
        <input
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜索题目标题、题干或知识点"
          value={keyword}
        />
        <button className="primary-button" type="submit">
          <Search size={16} /> 搜索
        </button>
        <span>共 {data?.total ?? 0} 道题</span>
      </form>
      <div className="question-card-grid">
        {(data?.items ?? []).map((question, index) => (
          <article className="question-card" key={question.id}>
            <div className="question-number">
              {String(index + 1).padStart(2, '0')}
            </div>
            <div>
              <span className="subject-chip">
                {questionTypeLabel(question.type)}
              </span>
              <span className="subject-chip soft">
                {question.knowledgePoint || '通用'}
              </span>
              <h2>{question.title}</h2>
              <p>{question.content}</p>
              <small>
                难度 {question.difficulty} · {question.points ?? 10} 分 ·{' '}
                {question.packageUsage?.length ?? 0} 个练习包使用
              </small>
              {question.canEdit && (
                <div className="bank-card-actions">
                  <button
                    className="text-button"
                    onClick={() => setEditor(question)}
                    type="button"
                  >
                    编辑题目
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      {editor && (
        <QuestionEditorDialog
          item={editor === 'new' ? undefined : editor}
          onClose={() => setEditor(undefined)}
          onSaved={() =>
            queryClient.invalidateQueries({
              queryKey: ['teacher-bank-questions'],
            })
          }
        />
      )}
    </>
  );
}

function AuthorizationPage() {
  const queryClient = useQueryClient();
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [selectedPackage, setSelectedPackage] = useState('');
  const [targetType, setTargetType] = useState<'CLASS' | 'STUDENT'>('STUDENT');
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [allowExplanation, setAllowExplanation] = useState(true);
  const { data: rows = [] } = useQuery({
    queryFn: () => api<AuthorizationRow[]>('/teacher/authorizations'),
    queryKey: ['authorizations'],
  });
  const { data: packages } = useQuery({
    queryFn: () =>
      api<{ items: QuestionPackage[] }>(
        '/teacher/question-bank/packages?status=PUBLISHED&pageSize=60',
      ),
    queryKey: ['authorization-packages'],
  });
  const { data: classes = [] } = useQuery({
    queryFn: () =>
      api<Array<{ id: string; name: string }>>('/teacher/classes'),
    queryKey: ['teacher-classes'],
  });
  const { data: resources } = useQuery({
    queryFn: () => api<{ items: Course[] }>('/teacher/resources?pageSize=60'),
    queryKey: ['teacher-resources', 'auth'],
  });
  const grant = useMutation({
    mutationFn: () =>
      post('/teacher/authorizations', {
        courseIds: selectedCourses,
        studentIds: selectedStudents,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['authorizations'] }),
  });
  const grantPackage = useMutation({
    mutationFn: () =>
      post('/teacher/question-bank/grants', {
        allowExplanation,
        packageId: selectedPackage,
        targetIds: selectedTargets,
        targetType,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['authorizations'] }),
  });
  const packageTargets =
    targetType === 'STUDENT'
      ? rows.map((student) => ({
          id: student.id,
          name: `${student.name} · ${student.phone}`,
        }))
      : classes.map((item) => ({ id: item.id, name: item.name }));
  return (
    <>
      <PageTitle description="按练习包开放题库，按学生或班级精确授权；课件授权保持独立。">
        <ShieldCheck size={26} /> 授权管理
      </PageTitle>
      <div className="authorization-grid">
        <section className="surface-card">
          <div className="section-title">
            <div>
              <span className="eyebrow">当前权限</span>
              <h2>学生与练习包</h2>
            </div>
          </div>
          {rows.map((student) => (
            <label
              className={`select-row ${
                selectedStudents.includes(student.id) ? 'is-checked' : ''
              }`}
              key={student.id}
            >
              <input
                checked={selectedStudents.includes(student.id)}
                onChange={() =>
                  setSelectedStudents((value) =>
                    value.includes(student.id)
                      ? value.filter((id) => id !== student.id)
                      : [...value, student.id],
                  )
                }
                type="checkbox"
              />
              <span className="mini-avatar">{student.name.slice(0, 1)}</span>
              <span>
                <strong>{student.name}</strong>
                <small>
                  {student.phone} · {student.status}
                </small>
              </span>
              <em>
                {student.questionPackages
                  .slice(0, 2)
                  .map((item) => item.title)
                  .join('、') ||
                  (student.questionPackageCount
                    ? `${student.questionPackageCount} 个练习包`
                    : '暂无题库授权')}
              </em>
            </label>
          ))}
        </section>
        <section className="surface-card auth-config">
          <div className="section-title">
            <div>
              <span className="eyebrow">练习包授权</span>
              <h2>选择学生或班级</h2>
            </div>
          </div>
          <label className="bank-date-field">
            <span>已发布练习包</span>
            <select
              onChange={(event) => setSelectedPackage(event.target.value)}
              value={selectedPackage}
            >
              <option value="">请选择练习包</option>
              {(packages?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {item.subject}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented-tabs compact">
            <button
              className={targetType === 'STUDENT' ? 'is-active' : ''}
              onClick={() => {
                setTargetType('STUDENT');
                setSelectedTargets([]);
              }}
              type="button"
            >
              学生
            </button>
            <button
              className={targetType === 'CLASS' ? 'is-active' : ''}
              onClick={() => {
                setTargetType('CLASS');
                setSelectedTargets([]);
              }}
              type="button"
            >
              班级
            </button>
          </div>
          <div className="bank-target-list">
            {packageTargets.map((target) => (
              <label key={target.id}>
                <input
                  checked={selectedTargets.includes(target.id)}
                  onChange={() =>
                    setSelectedTargets((value) =>
                      value.includes(target.id)
                        ? value.filter((id) => id !== target.id)
                        : [...value, target.id],
                    )
                  }
                  type="checkbox"
                />
                <span>{target.name}</span>
              </label>
            ))}
          </div>
          <label className="switch-row">
            <input
              checked={allowExplanation}
              onChange={(event) => setAllowExplanation(event.target.checked)}
              type="checkbox"
            />
            <span>
              <strong>允许学生查看答案解析</strong>
              <small>关闭后答题只返回对错。</small>
            </span>
          </label>
          <button
            className="primary-button full"
            disabled={
              !selectedPackage ||
              !selectedTargets.length ||
              grantPackage.isPending
            }
            onClick={() => grantPackage.mutate()}
            type="button"
          >
            <ShieldCheck size={17} /> 保存练习包授权
          </button>
          <div className="auth-divider" />
          <div className="section-title">
            <div>
              <span className="eyebrow">课件授权</span>
              <h2>独立选择学生与课件</h2>
            </div>
          </div>
          <div className="course-check-list">
            {(resources?.items ?? []).slice(0, 8).map((course) => (
              <label key={course.id}><input checked={selectedCourses.includes(course.id)} onChange={() => setSelectedCourses((value) => value.includes(course.id) ? value.filter((id) => id !== course.id) : [...value, course.id])} type="checkbox" /><span>{course.title}</span><small>{course.subject}</small></label>
            ))}
          </div>
          <button
            className="secondary-button full"
            disabled={
              !selectedStudents.length ||
              !selectedCourses.length ||
              grant.isPending
            }
            onClick={() => grant.mutate()}
            type="button"
          >
            保存课件授权
          </button>
        </section>
      </div>
    </>
  );
}

function GradingPage() {
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const { data = [] } = useQuery({
    queryFn: () => api<GradingSubmission[]>('/teacher/grading'),
    queryKey: ['teacher-grading'],
  });
  const grade = useMutation({
    mutationFn: ({ id, score }: { id: string; score: number }) => patch(`/teacher/grading/${id}`, { comment: comments[id] ?? '', score }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teacher-grading'] }),
  });
  async function runProject(project: ProjectSummary) {
    const session = await post<{ launchUrl: string }>('/editor-sessions', { action: 'run', kind: project.kind, projectId: project.id });
    window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
  }
  return (
    <>
      <PageTitle description="查看学生提交内容、给分点并直接完成评分。"><CheckCircle2 size={26} /> 人工判题</PageTitle>
      <div className="grading-list">
        {data.map((item) => (
          <article className="surface-card grading-card" key={item.id}>
            <div className="grading-head">
              <div><strong>{item.studentName}</strong><small>{item.questionTitle} · {new Date(item.createdAt).toLocaleString()}</small></div>
              <span className={`status ${item.status === 'GRADED' ? 'published' : 'pending'}`}>{item.status === 'GRADED' ? '已完成' : '待判题'}</span>
            </div>
            <div className="grading-content">
              <div>
                <h3>作答内容</h3>
                <pre>{JSON.stringify(item.content, null, 2)}</pre>
                <div className="rubric-list">
                  {item.rubrics.map((rubric) => <span key={rubric.id}><Check size={13} /> {rubric.label} · {rubric.points} 分</span>)}
                </div>
              </div>
              <aside>
                {item.project && <button className="secondary-button" onClick={() => void runProject(item.project as ProjectSummary)} type="button"><Play size={15} /> 运行学生作品</button>}
                <label><span>得分 / {item.maxScore}</span><input max={item.maxScore} min={0} onChange={(event) => setScores({ ...scores, [item.id]: Number(event.target.value) })} type="number" value={scores[item.id] ?? item.manualScore ?? 0} /></label>
                <label><span>评语</span><textarea onChange={(event) => setComments({ ...comments, [item.id]: event.target.value })} rows={3} value={comments[item.id] ?? item.manualComment} /></label>
                <button className="primary-button full" onClick={() => grade.mutate({ id: item.id, score: scores[item.id] ?? item.manualScore ?? 0 })} type="button">提交评分</button>
              </aside>
            </div>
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
  const [selected, setSelected] = useState<string[]>([]);
  const { data: exams = [] } = useQuery({ queryFn: () => api<Exam[]>('/teacher/exams'), queryKey: ['teacher-exams'] });
  const { data: questionPage } = useQuery({
    queryFn: () =>
      api<{ items: Question[] }>(
        '/teacher/question-bank/questions?pageSize=60&status=PUBLISHED',
      ),
    queryKey: ['teacher-bank-questions', 'exam-builder'],
  });
  const questions = questionPage?.items ?? [];
  const create = useMutation({
    mutationFn: () => post('/teacher/exams', { allowAnswerRelease: mode === 'MOCK', attempts: mode === 'MOCK' ? 99 : 1, durationMinutes: 45, mode, questionIds: selected, title }),
    onSuccess: async () => { setTitle(''); setSelected([]); await queryClient.invalidateQueries({ queryKey: ['teacher-exams'] }); },
  });
  const publish = useMutation({
    mutationFn: (id: string) => patch(`/teacher/exams/${id}/publish`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teacher-exams'] }),
  });
  return (
    <>
      <PageTitle description="从题库组卷，支持模拟考与正式考试。"><CheckCircle2 size={26} /> 评测考试</PageTitle>
      <section className="surface-card exam-builder">
        <input onChange={(event) => setTitle(event.target.value)} placeholder="考试名称" value={title} />
        <select onChange={(event) => setMode(event.target.value)} value={mode}><option value="TIMED">正式考试</option><option value="MOCK">模拟考试</option></select>
        <div className="question-pick-grid">{questions.slice(0, 8).map((question) => <label key={question.id}><input checked={selected.includes(question.id)} onChange={() => setSelected((value) => value.includes(question.id) ? value.filter((id) => id !== question.id) : [...value, question.id])} type="checkbox" />{question.title}</label>)}</div>
        <button className="primary-button" disabled={!title.trim() || !selected.length} onClick={() => create.mutate()} type="button"><Plus size={17} /> 创建试卷</button>
      </section>
      <div className="exam-grid">
        {exams.map((exam) => (
          <article className="surface-card exam-card" key={exam.id}>
            <span className={`status ${exam.published ? 'published' : 'draft'}`}>{exam.published ? '已发布' : '草稿'}</span>
            <h2>{exam.title}</h2>
            <p>{exam.mode === 'MOCK' ? '模拟挑战 · 可多次练习' : '正式考试 · 限时完成'}</p>
            <div className="exam-meta"><span><Clock3 size={15} /> {exam.durationMinutes} 分钟</span><span>{exam.questionCount} 题</span></div>
            {!exam.published && <button className="secondary-button full" onClick={() => publish.mutate(exam.id)} type="button">发布考试</button>}
          </article>
        ))}
      </div>
    </>
  );
}

function StudentsPage() {
  const queryClient = useQueryClient();
  const [className, setClassName] = useState('');
  const { data: students = [] } = useQuery({ queryFn: () => api<TeacherStudent[]>('/teacher/students'), queryKey: ['teacher-students'] });
  const { data: classes = [] } = useQuery({ queryFn: () => api<Array<{ id: string; inviteCode: string; name: string; studentCount: number }>>('/teacher/classes'), queryKey: ['teacher-classes'] });
  const createClass = useMutation({
    mutationFn: () => post('/teacher/classes', { name: className }),
    onSuccess: async () => { setClassName(''); await queryClient.invalidateQueries({ queryKey: ['teacher-classes'] }); },
  });
  return (
    <>
      <PageTitle action={<Link className="primary-button" to="/students/register"><UserPlus size={17} /> 注册学生</Link>} description="查看班级和学生，确认邀请与学习状态。"><Users size={26} /> 我的学生</PageTitle>
      <div className="student-summary-strip">
        <div><strong>{students.length}</strong><span>学生总数</span></div>
        <div><strong>{classes.length}</strong><span>活跃班级</span></div>
        <div><strong>{students.filter((item) => item.classes.length > 0).length}</strong><span>已加入班级</span></div>
      </div>
      <div className="class-row">
        {classes.map((group) => <article className="class-card" key={group.id}><span className="class-icon"><Users size={20} /></span><strong>{group.name}</strong><small>{group.studentCount} 名学生 · 邀请码 {group.inviteCode}</small></article>)}
        <div className="new-class"><input onChange={(event) => setClassName(event.target.value)} placeholder="新班级名称" value={className} /><button onClick={() => createClass.mutate()} type="button"><Plus size={16} /> 创建</button></div>
      </div>
      <section className="surface-card student-table">
        <div className="section-title"><div><span className="eyebrow">学生列表</span><h2>班级中的学习者</h2></div><Link className="secondary-button" to="/students/invite">邀请学生</Link></div>
        <table>
          <thead><tr><th>学生</th><th>手机号</th><th>班级</th><th>加入时间</th><th>状态</th></tr></thead>
          <tbody>{students.map((student) => <tr key={student.id}><td><div className="student-name-cell"><span className="mini-avatar">{student.name.slice(0, 1)}</span><strong>{student.name}</strong></div></td><td>{student.phone}</td><td>{student.classes.map((item) => item.name).join('、') || '未分班'}</td><td>{new Date(student.joinedAt).toLocaleDateString()}</td><td><span className="status published">{student.status === 'ACTIVE' ? '正常' : '停用'}</span></td></tr>)}</tbody>
        </table>
      </section>
    </>
  );
}

function InviteStudentsPage() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [days, setDays] = useState(7);
  const { data: classes = [] } = useQuery({ queryFn: () => api<Array<{ id: string; name: string }>>('/teacher/classes'), queryKey: ['teacher-classes'] });
  const { data: invitations = [] } = useQuery({ queryFn: () => api<StudentInvitation[]>('/teacher/invitations'), queryKey: ['teacher-invitations'] });
  const create = useMutation({
    mutationFn: () => post<StudentInvitation>('/teacher/invitations', { classId, expiresInDays: days, maxUses: 50 }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teacher-invitations'] }),
  });
  return (
    <>
      <PageTitle description="生成邀请链接，学生登录后可加入班级。"><UserPlus size={26} /> 邀请学生</PageTitle>
      <section className="surface-card invite-builder">
        <label><span>加入班级</span><select onChange={(event) => setClassId(event.target.value)} value={classId}><option value="">请选择班级</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label><span>有效天数</span><input min={1} max={30} onChange={(event) => setDays(Number(event.target.value))} type="number" value={days} /></label>
        <button className="primary-button" disabled={!classId} onClick={() => create.mutate()} type="button"><Plus size={17} /> 生成邀请</button>
      </section>
      <div className="invite-grid">
        {invitations.map((item) => (
          <article className="surface-card invite-card" key={item.id}>
            <span className={`status ${item.status === 'ACTIVE' ? 'published' : 'draft'}`}>{item.status === 'ACTIVE' ? '可邀请' : '已失效'}</span>
            <h2>{item.className}</h2>
            <div className="invite-code">{item.code}</div>
            <p>已使用 {item.usedCount} / {item.maxUses} · 截止 {new Date(item.expiresAt).toLocaleDateString()}</p>
          </article>
        ))}
      </div>
    </>
  );
}

function RegisterStudentPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ classId: '', name: '', phone: '' });
  const [message, setMessage] = useState('');
  const { data: classes = [] } = useQuery({ queryFn: () => api<Array<{ id: string; name: string }>>('/teacher/classes'), queryKey: ['teacher-classes'] });
  const register = useMutation({
    mutationFn: () => post<{ name: string }>('/teacher/students/register', form),
    onSuccess: async (result) => {
      setMessage(`${result.name} 已加入学生列表`);
      setForm({ classId: '', name: '', phone: '' });
      await queryClient.invalidateQueries({ queryKey: ['teacher-students'] });
    },
  });
  return (
    <>
      <PageTitle description="教师可以预先为学生创建账号并加入班级。"><UserPlus size={26} /> 注册学生</PageTitle>
      <form className="surface-card form-card narrow" onSubmit={(event) => { event.preventDefault(); register.mutate(); }}>
        <label><span>学生姓名</span><input onChange={(event) => setForm({ ...form, name: event.target.value })} value={form.name} /></label>
        <label><span>手机号</span><input onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="用于登录演示账号" value={form.phone} /></label>
        <label><span>加入班级</span><select onChange={(event) => setForm({ ...form, classId: event.target.value })} value={form.classId}><option value="">暂不分班</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {message && <div className="success-note">{message}</div>}
        <button className="primary-button full" disabled={!form.name.trim() || !/^1[3-9]\d{9}$/.test(form.phone)} type="submit"><UserPlus size={17} /> 注册学生</button>
      </form>
    </>
  );
}

function TrainingPage({ mine }: { mine: boolean }) {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryFn: () => api<TrainingEvent[]>('/teacher/training'), queryKey: ['teacher-training'] });
  const events = mine ? data.filter((item) => item.enrolled) : data.filter((item) => item.kind === 'RESEARCH_ACTIVITY');
  const enroll = useMutation({
    mutationFn: ({ id, enrolled }: { id: string; enrolled: boolean }) => enrolled ? del(`/teacher/training/${id}/enroll`) : post(`/teacher/training/${id}/enroll`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teacher-training'] }),
  });
  return (
    <>
      <PageTitle description={mine ? '查看已报名活动与学习进度。' : '参与教研活动，把好方法带回课堂。'}><GraduationCap size={26} /> {mine ? '我的培训' : '教研活动'}</PageTitle>
      <div className="training-grid">
        {events.map((event) => (
          <article className="surface-card training-card" key={event.id}>
            <span className={`event-kind ${event.kind.toLowerCase()}`}>{event.kind === 'RESEARCH_ACTIVITY' ? '教研活动' : '师资培训'}</span>
            <h2>{event.title}</h2>
            <p>{event.summary}</p>
            <div className="training-meta"><span>{new Date(event.startAt).toLocaleDateString()}</span><span>{event.speaker}</span></div>
            {event.enrolled && <div className="progress-track"><span style={{ width: `${event.progress}%` }} /></div>}
            <div className="training-actions">
              <button className={event.enrolled ? 'secondary-button' : 'primary-button'} onClick={() => enroll.mutate({ id: event.id, enrolled: event.enrolled })} type="button">{event.enrolled ? '取消报名' : '立即报名'}</button>
              {event.materials[0] && <a href={event.materials[0].url} rel="noreferrer" target="_blank">查看资料 <ExternalLink size={14} /></a>}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function ProjectsPage() {
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<'own' | 'submitted'>('own');
  const [kind, setKind] = useState('');
  const { data = [] } = useQuery({
    queryFn: () => api<ProjectSummary[]>(`/projects?scope=${scope === 'submitted' ? 'submitted' : 'own'}${kind ? `&kind=${kind}` : ''}`),
    queryKey: ['projects', scope, kind],
  });
  async function launch(project: ProjectSummary, action: 'edit' | 'run') {
    const session = await post<{ launchUrl: string }>('/editor-sessions', { action, kind: project.kind, projectId: project.id });
    window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
  }
  async function remove(project: ProjectSummary) {
    if (!window.confirm(`删除作品“${project.name}”？`)) return;
    await del(`/projects/${project.id}`);
    await queryClient.invalidateQueries({ queryKey: ['projects'] });
  }
  return (
    <>
      <PageTitle
        action={<ProjectEnvironmentActions />}
        description="打开、继续编辑或运行你的 Scratch、Python、C++ 作品。"
      >
        <FolderKanban size={26} /> 作品管理
      </PageTitle>
      <div className="project-toolbar">
        <div className="segmented-tabs compact"><button className={scope === 'own' ? 'is-active' : ''} onClick={() => setScope('own')} type="button">我的作品</button><button className={scope === 'submitted' ? 'is-active' : ''} onClick={() => setScope('submitted')} type="button">学生提交</button></div>
        <select onChange={(event) => setKind(event.target.value)} value={kind}><option value="">全部类型</option><option value="scratch">Scratch</option><option value="python">Python</option><option value="cpp">C++</option></select>
      </div>
      <div className="project-grid">
        {data.map((project) => (
          <article className={`project-card project-${project.kind}`} key={project.id}>
            <div className="project-art"><span>{project.kind === 'scratch' ? '积木' : project.kind === 'python' ? 'PY' : 'C++'}</span></div>
            <div className="project-body"><small>{project.ownerName ? `学生：${project.ownerName}` : project.kind.toUpperCase()} · 修订 {project.revision}</small><h2>{project.name}</h2><p>{new Date(project.updatedAt).toLocaleString()}</p></div>
            <div className="project-actions">
              <button
                aria-label="运行作品"
                onClick={() => void launch(project, 'run')}
                title="运行作品"
                type="button"
              >
                <Play size={20} />
              </button>
              {project.canEdit !== false && (
                <button
                  aria-label="继续编辑"
                  onClick={() => void launch(project, 'edit')}
                  title="继续编辑"
                  type="button"
                >
                  <Pencil size={19} />
                </button>
              )}
              {project.canDelete !== false && (
                <button
                  aria-label="删除作品"
                  className="danger-icon"
                  onClick={() => void remove(project)}
                  title="删除作品"
                  type="button"
                >
                  <Trash2 size={19} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function ProjectEnvironmentActions() {
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const editors = [
    { icon: Blocks, kind: 'scratch', label: 'Scratch' },
    { icon: Braces, kind: 'python', label: 'Python' },
    { icon: Code2, kind: 'cpp', label: 'C++' },
  ];

  async function launch(kind: string) {
    setLoading(kind);
    setError('');
    try {
      const session = await post<{ launchUrl: string }>('/editor-sessions', {
        kind,
      });
      window.open(session.launchUrl, '_blank', 'noopener,noreferrer');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '编辑器启动失败');
    } finally {
      setLoading('');
    }
  }

  return (
    <div className="project-environment-actions" title={error || undefined}>
      {editors.map((editor) => (
        <button
          aria-label={`进入 ${editor.label} 编程环境`}
          className={`project-environment-button is-${editor.kind}`}
          disabled={Boolean(loading)}
          key={editor.kind}
          onClick={() => void launch(editor.kind)}
          title={`进入 ${editor.label} 编程环境`}
          type="button"
        >
          {loading === editor.kind ? (
            <LoaderCircle className="spin" size={17} />
          ) : (
            <editor.icon size={17} />
          )}
          <span>{editor.label}</span>
        </button>
      ))}
    </div>
  );
}

function EditorsPage() {
  return (
    <div className="editor-page-wrap">
      <EditorLauncher portal="teacher" />
      <Link className="secondary-button editor-project-link" to="/projects"><FolderKanban size={16} /> 管理我的作品</Link>
    </div>
  );
}

function ProtectedApp() {
  const { isReady, user } = useAuth();
  const location = useLocation();
  if (!isReady) return <div className="portal-loading">正在进入教师工作台…</div>;
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />;
  return (
    <AppShell portal="teacher">
      <Routes>
        <Route element={<Dashboard />} path="/home" />
        <Route element={<ResourcesPage scope="all" />} path="/resources/all" />
        <Route element={<ResourcesPage scope="mine" />} path="/resources/mine" />
        <Route element={<CreateResourcePage />} path="/resources/new" />
        <Route element={<ResourceDetailPage />} path="/resources/:id" />
        <Route
          element={<QuestionBankPackagesPage />}
          path="/question-bank/packages"
        />
        <Route
          element={<QuestionPackageDetailPage />}
          path="/question-bank/packages/:packageId"
        />
        <Route
          element={<QuestionWorkbookPage />}
          path="/question-bank/workbooks/:workbookId"
        />
        <Route
          element={<AllQuestionsPage />}
          path="/question-bank/questions"
        />
        <Route
          element={<Navigate replace to="/question-bank/packages" />}
          path="/question-bank"
        />
        <Route
          element={<Navigate replace to="/question-bank/packages" />}
          path="/question-bank/lists"
        />
        <Route element={<AuthorizationPage />} path="/authorizations" />
        <Route element={<GradingPage />} path="/grading" />
        <Route element={<ExamsPage />} path="/exams" />
        <Route element={<StudentsPage />} path="/students" />
        <Route element={<InviteStudentsPage />} path="/students/invite" />
        <Route element={<RegisterStudentPage />} path="/students/register" />
        <Route element={<TrainingPage mine={false} />} path="/training/activities" />
        <Route element={<TrainingPage mine />} path="/training/mine" />
        <Route element={<ProjectsPage />} path="/projects" />
        <Route element={<EditorsPage />} path="/editors" />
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
