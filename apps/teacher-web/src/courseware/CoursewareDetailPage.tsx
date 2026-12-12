import {
  api,
  type Course,
  type CourseResource,
  type CoursewareDetail,
  coursewareExamCategories,
  type CoursewareSection,
  coursewareSubjects,
  type CoursewareType,
  coursewareTypes,
  del,
  patch,
  post,
  put,
  type ResourceKind,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileText,
  Globe2,
  Heart,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { uploadMultipart } from './upload';

import './courseware.css';

/* eslint-disable no-alert */

interface DialogProps {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}

function Dialog({ children, onClose, title }: DialogProps) {
  return (
    <div className="courseware-dialog-backdrop" onMouseDown={onClose}>
      <section
        aria-modal="true"
        className="courseware-dialog"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header>
          <h2>{title}</h2>
          <button onClick={onClose} type="button">
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function moveItem<T extends { id: string }>(
  items: T[],
  index: number,
  direction: -1 | 1,
) {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) return null;
  const next = [...items];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next.map((item) => item.id);
}

function formatSize(size?: null | number) {
  if (!size) return '';
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.ceil(size / 1024)} KB`;
}

function courseVisibilityLabel(course: Course) {
  if (!course.visibleToStudent) return '学生不可见';
  if (course.authorizedStudentCount) {
    return `已授权 ${course.authorizedStudentCount} 人`;
  }
  return '公开可见';
}

function ResourcePreview({
  resource,
  onClose,
}: {
  onClose: () => void;
  resource: CourseResource;
}) {
  return (
    <Dialog onClose={onClose} title={resource.name}>
      <div className="resource-preview">
        {resource.source === 'LINK' && (
          <div className="external-preview">
            <Globe2 size={42} />
            <p>外部链接将在新窗口中打开。</p>
            <a
              className="primary-button"
              href={resource.url ?? '#'}
              rel="noreferrer"
              target="_blank"
            >
              打开外部资源
            </a>
          </div>
        )}
        {resource.source === 'UPLOAD' &&
          resource.mimeType?.startsWith('video/') && (
            <video controls src={resource.url ?? ''} />
          )}
        {resource.source === 'UPLOAD' &&
          resource.mimeType?.startsWith('audio/') && (
            <audio controls src={resource.url ?? ''} />
          )}
        {resource.source === 'UPLOAD' &&
          resource.mimeType?.startsWith('image/') && (
            <img alt={resource.name} src={resource.url ?? ''} />
          )}
        {resource.source === 'UPLOAD' &&
          resource.mimeType === 'application/pdf' && (
            <iframe src={resource.url ?? ''} title={resource.name} />
          )}
        {resource.source === 'UPLOAD' &&
          !resource.mimeType?.startsWith('video/') &&
          !resource.mimeType?.startsWith('audio/') &&
          !resource.mimeType?.startsWith('image/') &&
          resource.mimeType !== 'application/pdf' && (
            <div className="external-preview">
              <FileText size={44} />
              <p>Office 等文档请下载后查看。</p>
              <a
                className="primary-button"
                href={resource.url ?? '#'}
                rel="noreferrer"
                target="_blank"
              >
                下载 {formatSize(resource.size)}
              </a>
            </div>
          )}
      </div>
    </Dialog>
  );
}

function MetadataDialog({
  item,
  onClose,
  onSaved,
}: {
  item: CoursewareDetail;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<{
    courseType: CoursewareType;
    description: string;
    examCategory: string;
    level: string;
    subject: string;
    tags: string;
    title: string;
  }>({
    courseType: item.courseType,
    description: item.description,
    examCategory: item.examCategory,
    level: item.level,
    subject: item.subject,
    tags: item.tags.join('、'),
    title: item.title,
  });
  const save = useMutation({
    mutationFn: () =>
      patch(`/teacher/coursewares/${item.id}`, {
        ...form,
        tags: form.tags
          .split(/[、,，]/)
          .map((value) => value.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
  });
  return (
    <Dialog onClose={onClose} title="编辑课件信息">
      <form
        className="courseware-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <label>
          <span>课件名称</span>
          <input
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            required
            value={form.title}
          />
        </label>
        <div className="courseware-form-grid">
          <label>
            <span>类型</span>
            <select
              onChange={(event) =>
                setForm({
                  ...form,
                  courseType: event.target.value as CoursewareType,
                })
              }
              value={form.courseType}
            >
              {coursewareTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>科目</span>
            <select
              onChange={(event) =>
                setForm({ ...form, subject: event.target.value })
              }
              value={form.subject}
            >
              {coursewareSubjects.map((subject) => (
                <option key={subject}>{subject}</option>
              ))}
            </select>
          </label>
          <label>
            <span>考试/比赛</span>
            <select
              onChange={(event) =>
                setForm({ ...form, examCategory: event.target.value })
              }
              value={form.examCategory}
            >
              <option value="">不适用</option>
              {coursewareExamCategories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            <span>级别</span>
            <input
              onChange={(event) =>
                setForm({ ...form, level: event.target.value })
              }
              value={form.level}
            />
          </label>
        </div>
        <label>
          <span>标签</span>
          <input
            onChange={(event) => setForm({ ...form, tags: event.target.value })}
            value={form.tags}
          />
        </label>
        <label>
          <span>课件简介</span>
          <textarea
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            rows={5}
            value={form.description}
          />
        </label>
        <button
          className="primary-button"
          disabled={save.isPending}
          type="submit"
        >
          保存
        </button>
      </form>
    </Dialog>
  );
}

export function CoursewareDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'detail' | 'directory'>('detail');
  const [slideIndex, setSlideIndex] = useState(0);
  const [editingMetadata, setEditingMetadata] = useState(false);
  const [preview, setPreview] = useState<CourseResource | null>(null);
  const [editingResource, setEditingResource] = useState<CourseResource | null>(
    null,
  );
  const [sectionForm, setSectionForm] = useState<CoursewareSection | null>(
    null,
  );
  const [courseForm, setCourseForm] = useState<{
    course?: Course;
    sectionId: string;
  } | null>(null);
  const [linkCourse, setLinkCourse] = useState<Course | null>(null);
  const [grantCourse, setGrantCourse] = useState<Course | null>(null);
  const [uploadState, setUploadState] = useState<{
    label: string;
    percent: number;
  } | null>(null);
  const slideInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const resourceInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [uploadCourse, setUploadCourse] = useState<Course | null>(null);
  const [replaceResource, setReplaceResource] = useState<CourseResource | null>(
    null,
  );

  const detailQuery = useQuery({
    queryFn: () => api<CoursewareDetail>(`/teacher/coursewares/${id}`),
    queryKey: ['courseware', id],
  });
  const studentsQuery = useQuery({
    enabled: Boolean(grantCourse),
    queryFn: () =>
      api<Array<{ id: string; name: string; phone: string }>>(
        '/teacher/students',
      ),
    queryKey: ['teacher-students'],
  });
  const grantsQuery = useQuery({
    enabled: Boolean(grantCourse),
    queryFn: () =>
      api<{ studentIds: string[] }>(
        `/teacher/courses/${grantCourse?.id}/authorizations`,
      ),
    queryKey: ['course-grants', grantCourse?.id],
  });
  const item = detailQuery.data;
  const sections = item?.sections ?? [];
  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['courseware', id] }),
      queryClient.invalidateQueries({ queryKey: ['coursewares'] }),
    ]);
  }

  const favorite = useMutation({
    mutationFn: () =>
      put(`/teacher/coursewares/${id}/favorite`, {
        favorite: !item?.favorite,
      }),
    onSuccess: refresh,
  });
  const visibility = useMutation({
    mutationFn: (input: { published?: boolean; visibility?: string }) =>
      patch(`/teacher/coursewares/${id}/visibility`, input),
    onSuccess: refresh,
  });
  const deleteCourseware = useMutation({
    mutationFn: () => del(`/teacher/coursewares/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coursewares'] });
      navigate('/resources/mine');
    },
  });
  const sectionMutation = useMutation({
    mutationFn: ({
      section,
      title,
    }: {
      section?: CoursewareSection;
      title: string;
    }) =>
      section
        ? patch(`/teacher/sections/${section.id}`, { title })
        : post(`/teacher/coursewares/${id}/sections`, { title }),
    onSuccess: async () => {
      setSectionForm(null);
      await refresh();
    },
  });
  const deleteSection = useMutation({
    mutationFn: (section: CoursewareSection) =>
      del(`/teacher/sections/${section.id}`),
    onSuccess: refresh,
  });
  const orderSections = useMutation({
    mutationFn: (ids: string[]) =>
      put(`/teacher/coursewares/${id}/sections/order`, { ids }),
    onSuccess: refresh,
  });
  const courseMutation = useMutation({
    mutationFn: ({
      course,
      data,
      sectionId,
    }: {
      course?: Course;
      data: { description: string; title: string };
      sectionId: string;
    }) =>
      course
        ? patch(`/teacher/courses/${course.id}`, data)
        : post(`/teacher/sections/${sectionId}/courses`, data),
    onSuccess: async () => {
      setCourseForm(null);
      await refresh();
    },
  });
  const deleteCourse = useMutation({
    mutationFn: (course: Course) => del(`/teacher/courses/${course.id}`),
    onSuccess: refresh,
  });
  const orderCourses = useMutation({
    mutationFn: ({ ids, sectionId }: { ids: string[]; sectionId: string }) =>
      put(`/teacher/sections/${sectionId}/courses/order`, { ids }),
    onSuccess: refresh,
  });
  const orderResources = useMutation({
    mutationFn: ({ courseId, ids }: { courseId: string; ids: string[] }) =>
      put(`/teacher/courses/${courseId}/resources/order`, { ids }),
    onSuccess: refresh,
  });
  const orderSlides = useMutation({
    mutationFn: (ids: string[]) =>
      put(`/teacher/coursewares/${id}/slides/order`, { ids }),
    onSuccess: async () => {
      setSlideIndex(0);
      await refresh();
    },
  });
  const deleteResource = useMutation({
    mutationFn: (resource: CourseResource) =>
      del(`/teacher/resources/${resource.id}`),
    onSuccess: refresh,
  });
  const linkMutation = useMutation({
    mutationFn: ({
      course,
      form,
    }: {
      course: Course;
      form: { kind: string; title: string; url: string };
    }) => post(`/teacher/courses/${course.id}/resources/link`, form),
    onSuccess: async () => {
      setLinkCourse(null);
      await refresh();
    },
  });
  const resourceMutation = useMutation({
    mutationFn: ({
      form,
      resource,
    }: {
      form: { kind: string; title: string; url?: string };
      resource: CourseResource;
    }) => patch(`/teacher/resources/${resource.id}`, form),
    onSuccess: async () => {
      setEditingResource(null);
      await refresh();
    },
  });
  const grantMutation = useMutation({
    mutationFn: ({
      courseId,
      studentIds,
    }: {
      courseId: string;
      studentIds: string[];
    }) => put(`/teacher/courses/${courseId}/authorizations`, { studentIds }),
    onSuccess: async () => {
      setGrantCourse(null);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['course-grants'] });
    },
  });

  async function upload(
    label: string,
    file: File,
    path: string,
    onDone?: () => Promise<void>,
  ) {
    setUploadState({ label, percent: 0 });
    try {
      await uploadMultipart(path, file, (percent) =>
        setUploadState({ label, percent }),
      );
      await onDone?.();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '上传失败，请重试');
    } finally {
      setUploadState(null);
    }
  }

  if (detailQuery.isLoading) {
    return <div className="courseware-loading">正在加载课件目录…</div>;
  }
  if (!item) {
    return (
      <div className="courseware-empty">
        <h2>课件不存在或没有访问权限</h2>
        <Link to="/resources/all">返回全部课件</Link>
      </div>
    );
  }
  const currentSlide = item.slides?.[slideIndex];
  return (
    <div className="courseware-page courseware-detail-page">
      <button className="back-link" onClick={() => navigate(-1)} type="button">
        <ArrowLeft size={16} /> 返回课件列表
      </button>
      <section className="courseware-hero">
        <div className="courseware-hero-cover">
          {item.coverUrl ? (
            <img alt="" src={item.coverUrl} />
          ) : (
            <BookOpen size={46} />
          )}
          {item.canEdit && (
            <>
              <button
                className="cover-upload-button"
                onClick={() => coverInput.current?.click()}
                type="button"
              >
                <Upload size={14} /> 更换封面
              </button>
              <input
                accept="image/jpeg,image/png,image/gif,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    void upload(
                      '上传封面',
                      file,
                      `/teacher/coursewares/${id}/cover`,
                      refresh,
                    );
                  }
                  event.target.value = '';
                }}
                ref={coverInput}
                type="file"
              />
            </>
          )}
        </div>
        <div className="courseware-hero-copy">
          <div className="courseware-meta">
            <span>{item.subject}</span>
            <span>{item.level}</span>
            {item.examCategory && <span>{item.examCategory}</span>}
            <span>{item.published ? '已发布' : '草稿'}</span>
            {item.visibility === 'PLATFORM' && <span>全平台公开</span>}
          </div>
          <h1>{item.title}</h1>
          <p>{item.description || '暂未填写课件简介。'}</p>
          <div className="courseware-tags">
            {item.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </div>
        <div className="courseware-hero-actions">
          <button
            className={
              item.favorite ? 'soft-button is-favorite' : 'soft-button'
            }
            onClick={() => favorite.mutate()}
            type="button"
          >
            <Heart fill={item.favorite ? 'currentColor' : 'none'} size={16} />
            {item.favorite ? '已收藏' : '收藏'}
          </button>
        </div>
      </section>

      {item.canEdit && (
        <section className="courseware-management-bar">
          <button onClick={() => setEditingMetadata(true)} type="button">
            <Edit3 size={16} /> 编辑信息
          </button>
          <button
            onClick={() =>
              visibility.mutate({
                published: !item.published,
                visibility: item.visibility,
              })
            }
            type="button"
          >
            <Eye size={16} /> {item.published ? '转为草稿' : '发布'}
          </button>
          <button
            onClick={() =>
              visibility.mutate({
                published: true,
                visibility: item.visibility === 'PLATFORM' ? 'ORG' : 'PLATFORM',
              })
            }
            type="button"
          >
            <Globe2 size={16} />
            {item.visibility === 'PLATFORM' ? '取消全平台公开' : '全平台公开'}
          </button>
          <button
            className="danger-text"
            onClick={() => {
              if (window.confirm('确定删除这个课件吗？')) {
                deleteCourseware.mutate();
              }
            }}
            type="button"
          >
            <Trash2 size={16} /> 删除课件
          </button>
        </section>
      )}

      {uploadState && (
        <div className="courseware-upload-progress">
          <span>{uploadState.label}</span>
          <div>
            <i style={{ width: `${uploadState.percent}%` }} />
          </div>
          <b>{uploadState.percent}%</b>
        </div>
      )}

      <div className="courseware-tabs detail-tabs">
        <button
          className={tab === 'detail' ? 'is-active' : ''}
          onClick={() => setTab('detail')}
          type="button"
        >
          课件详情
        </button>
        <button
          className={tab === 'directory' ? 'is-active' : ''}
          onClick={() => setTab('directory')}
          type="button"
        >
          课件目录
        </button>
      </div>

      {tab === 'detail' && (
        <section className="courseware-intro-panel">
          {currentSlide ? (
            <div className="courseware-slideshow">
              <img alt={currentSlide.altText} src={currentSlide.url} />
              <button
                aria-label="上一张"
                disabled={slideIndex === 0}
                onClick={() => setSlideIndex((value) => value - 1)}
                type="button"
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="下一张"
                disabled={slideIndex >= (item.slides?.length ?? 1) - 1}
                onClick={() => setSlideIndex((value) => value + 1)}
                type="button"
              >
                <ChevronRight />
              </button>
              <span>
                {slideIndex + 1} / {item.slides?.length}
              </span>
            </div>
          ) : (
            <div className="courseware-slideshow-placeholder">
              <Globe2 size={44} />
              <h2>课程亮点幻灯片</h2>
              <p>上传最多 10 张图片，用视觉方式介绍课程内容。</p>
            </div>
          )}
          <div className="intro-copy">
            <span className="eyebrow">COURSE OVERVIEW</span>
            <h2>{item.title}</h2>
            <p>{item.description || '这份课件还没有详细介绍。'}</p>
            <div className="intro-stats">
              <span>
                <strong>{item.courseCount}</strong> 门课程
              </span>
              <span>
                <strong>{item.resourceCount}</strong> 个资源
              </span>
              <span>
                <strong>{item.favoriteCount ?? 0}</strong> 人收藏
              </span>
            </div>
          </div>
          {item.canEdit && (
            <div className="slide-editor">
              <div>
                <h3>介绍幻灯片</h3>
                <p>{item.slides?.length ?? 0} / 10 张</p>
              </div>
              <button
                disabled={(item.slides?.length ?? 0) >= 10}
                onClick={() => slideInput.current?.click()}
                type="button"
              >
                <Plus size={16} /> 上传图片
              </button>
              <input
                accept="image/jpeg,image/png,image/gif,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    void upload(
                      '上传介绍图片',
                      file,
                      `/teacher/coursewares/${id}/slides`,
                      refresh,
                    );
                  }
                  event.target.value = '';
                }}
                ref={slideInput}
                type="file"
              />
              <div className="slide-thumbnails">
                {item.slides?.map((slide, index) => (
                  <div key={slide.id}>
                    <img alt={slide.altText} src={slide.url} />
                    <button
                      aria-label="上移介绍图片"
                      className="slide-move-left"
                      disabled={index === 0}
                      onClick={() => {
                        const ids = item.slides
                          ? moveItem(item.slides, index, -1)
                          : null;
                        if (ids) orderSlides.mutate(ids);
                      }}
                      type="button"
                    >
                      ←
                    </button>
                    <button
                      aria-label="删除图片"
                      onClick={async () => {
                        if (!window.confirm('删除这张介绍图片？')) return;
                        await del(`/teacher/slides/${slide.id}`);
                        setSlideIndex(0);
                        await refresh();
                      }}
                      type="button"
                    >
                      ×
                    </button>
                    <small>{index + 1}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'directory' && (
        <section className="courseware-directory">
          <div className="directory-toolbar">
            <div>
              <span className="eyebrow">COURSE DIRECTORY</span>
              <h2>课程目录</h2>
            </div>
            {item.canEdit && (
              <button
                className="primary-button"
                onClick={() =>
                  setSectionForm({ id: '', order: 0, courses: [], title: '' })
                }
                type="button"
              >
                <Plus size={16} /> 新增阶段
              </button>
            )}
          </div>
          {sections.map((section, sectionIndex) => (
            <article className="directory-section" key={section.id}>
              <header>
                <div>
                  <span>{String(sectionIndex + 1).padStart(2, '0')}</span>
                  <h3>{section.title}</h3>
                </div>
                {item.canEdit && (
                  <div className="row-actions">
                    <button
                      aria-label="上移阶段"
                      data-tooltip="上移阶段"
                      disabled={sectionIndex === 0}
                      onClick={() => {
                        const ids = moveItem(sections, sectionIndex, -1);
                        if (ids) orderSections.mutate(ids);
                      }}
                      type="button"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      aria-label="下移阶段"
                      data-tooltip="下移阶段"
                      disabled={sectionIndex === sections.length - 1}
                      onClick={() => {
                        const ids = moveItem(sections, sectionIndex, 1);
                        if (ids) orderSections.mutate(ids);
                      }}
                      type="button"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      aria-label="编辑阶段"
                      data-tooltip="编辑阶段"
                      onClick={() => setSectionForm(section)}
                      type="button"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      aria-label="删除阶段"
                      data-tooltip="删除阶段"
                      onClick={() => {
                        if (window.confirm('确定删除这个阶段？')) {
                          deleteSection.mutate(section);
                        }
                      }}
                      type="button"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </header>
              {section.courses.map((course, courseIndex) => (
                <div className="directory-course" key={course.id}>
                  <div className="course-row-heading">
                    <span>{courseIndex + 1}</span>
                    <div>
                      <h4>{course.title}</h4>
                      <small>
                        {course.resources.length} 个资源 ·{' '}
                        {courseVisibilityLabel(course)}
                      </small>
                    </div>
                    {item.canEdit && (
                      <div className="course-row-actions">
                        {moveItem(section.courses, courseIndex, -1) && (
                          <button
                            aria-label="上移课程"
                            data-tooltip="上移课程"
                            onClick={() => {
                              const ids = moveItem(
                                section.courses,
                                courseIndex,
                                -1,
                              );
                              if (ids)
                                orderCourses.mutate({
                                  ids,
                                  sectionId: section.id,
                                });
                            }}
                            type="button"
                          >
                            <ArrowUp size={14} />
                          </button>
                        )}
                        {moveItem(section.courses, courseIndex, 1) && (
                          <button
                            aria-label="下移课程"
                            data-tooltip="下移课程"
                            onClick={() => {
                              const ids = moveItem(
                                section.courses,
                                courseIndex,
                                1,
                              );
                              if (ids)
                                orderCourses.mutate({
                                  ids,
                                  sectionId: section.id,
                                });
                            }}
                            type="button"
                          >
                            <ArrowDown size={14} />
                          </button>
                        )}
                        <button
                          aria-label="授权本节课"
                          data-tooltip="授权本节课"
                          onClick={() => setGrantCourse(course)}
                          type="button"
                        >
                          <ShieldCheck size={15} />
                        </button>
                        <button
                          aria-label="上传资源"
                          data-tooltip="上传资源"
                          onClick={() => {
                            setUploadCourse(course);
                            resourceInput.current?.click();
                          }}
                          type="button"
                        >
                          <Upload size={15} />
                        </button>
                        <button
                          aria-label="添加外部链接"
                          data-tooltip="添加外部链接"
                          onClick={() => setLinkCourse(course)}
                          type="button"
                        >
                          <Link2 size={15} />
                        </button>
                        <button
                          aria-label="编辑课程"
                          data-tooltip="编辑课程"
                          onClick={() =>
                            setCourseForm({
                              course,
                              sectionId: section.id,
                            })
                          }
                          type="button"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          aria-label="删除课程"
                          data-tooltip="删除课程"
                          onClick={() => {
                            if (window.confirm('确定删除这门课程？')) {
                              deleteCourse.mutate(course);
                            }
                          }}
                          type="button"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="resource-table">
                    <div className="resource-table-head">
                      <span>资源名称</span>
                      <span>类型</span>
                      <span>学生可见</span>
                      <span>更新时间</span>
                      <span>操作</span>
                    </div>
                    {course.resources.map((resource, resourceIndex) => (
                      <div className="resource-table-row" key={resource.id}>
                        <span>
                          {resource.source === 'LINK' ? (
                            <Link2 size={15} />
                          ) : (
                            <FileText size={15} />
                          )}
                          <b>{resource.name}</b>
                          <small>{formatSize(resource.size)}</small>
                        </span>
                        <span>{resource.kind}</span>
                        <span>{course.visibleToStudent ? '是' : '否'}</span>
                        <span>
                          {new Date(resource.updatedAt).toLocaleDateString(
                            'zh-CN',
                          )}
                        </span>
                        <span className="resource-actions">
                          <button
                            aria-label="试看资源"
                            data-tooltip="试看资源"
                            onClick={() => setPreview(resource)}
                            type="button"
                          >
                            <Eye size={15} />
                          </button>
                          {item.canEdit && (
                            <>
                              <button
                                aria-label="编辑资源"
                                data-tooltip="编辑资源"
                                onClick={() => setEditingResource(resource)}
                                type="button"
                              >
                                <Edit3 size={15} />
                              </button>
                              {moveItem(
                                course.resources,
                                resourceIndex,
                                -1,
                              ) && (
                                <button
                                  aria-label="上移资源"
                                  data-tooltip="上移资源"
                                  onClick={() => {
                                    const ids = moveItem(
                                      course.resources,
                                      resourceIndex,
                                      -1,
                                    );
                                    if (ids)
                                      orderResources.mutate({
                                        courseId: course.id,
                                        ids,
                                      });
                                  }}
                                  type="button"
                                >
                                  <ArrowUp size={15} />
                                </button>
                              )}
                              {moveItem(course.resources, resourceIndex, 1) && (
                                <button
                                  aria-label="下移资源"
                                  data-tooltip="下移资源"
                                  onClick={() => {
                                    const ids = moveItem(
                                      course.resources,
                                      resourceIndex,
                                      1,
                                    );
                                    if (ids)
                                      orderResources.mutate({
                                        courseId: course.id,
                                        ids,
                                      });
                                  }}
                                  type="button"
                                >
                                  <ArrowDown size={15} />
                                </button>
                              )}
                              {resource.source === 'UPLOAD' && (
                                <button
                                  aria-label="替换文件"
                                  data-tooltip="替换文件"
                                  onClick={() => {
                                    setReplaceResource(resource);
                                    replaceInput.current?.click();
                                  }}
                                  type="button"
                                >
                                  <RefreshCw size={15} />
                                </button>
                              )}
                              <button
                                aria-label="删除资源"
                                data-tooltip="删除资源"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `删除资源“${resource.name}”？`,
                                    )
                                  ) {
                                    deleteResource.mutate(resource);
                                  }
                                }}
                                type="button"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {item.canEdit && (
                <button
                  className="add-course-button"
                  onClick={() =>
                    setCourseForm({
                      sectionId: section.id,
                    })
                  }
                  type="button"
                >
                  <Plus size={18} /> 添加课程
                </button>
              )}
            </article>
          ))}
        </section>
      )}

      <input
        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,image/*,audio/*,video/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file && uploadCourse) {
            void upload(
              `上传 ${file.name}`,
              file,
              `/teacher/courses/${uploadCourse.id}/resources/upload`,
              refresh,
            );
          }
          setUploadCourse(null);
          event.target.value = '';
        }}
        ref={resourceInput}
        type="file"
      />
      <input
        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,image/*,audio/*,video/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file && replaceResource) {
            void upload(
              `替换 ${replaceResource.name}`,
              file,
              `/teacher/resources/${replaceResource.id}/replace`,
              refresh,
            );
          }
          setReplaceResource(null);
          event.target.value = '';
        }}
        ref={replaceInput}
        type="file"
      />

      {editingMetadata && (
        <MetadataDialog
          item={item}
          onClose={() => setEditingMetadata(false)}
          onSaved={refresh}
        />
      )}
      {preview && (
        <ResourcePreview onClose={() => setPreview(null)} resource={preview} />
      )}
      {editingResource && (
        <ResourceEditDialog
          onClose={() => setEditingResource(null)}
          onSubmit={(form) =>
            resourceMutation.mutate({ form, resource: editingResource })
          }
          resource={editingResource}
        />
      )}
      {sectionForm && (
        <TextDialog
          initial={sectionForm.id ? sectionForm.title : ''}
          label="阶段名称"
          onClose={() => setSectionForm(null)}
          onSubmit={(title) =>
            sectionMutation.mutate({
              section: sectionForm.id ? sectionForm : undefined,
              title,
            })
          }
          title={sectionForm.id ? '编辑阶段' : '新增阶段'}
        />
      )}
      {courseForm && (
        <CourseDialog
          course={courseForm.course}
          onClose={() => setCourseForm(null)}
          onSubmit={(data) =>
            courseMutation.mutate({
              course: courseForm.course,
              data,
              sectionId: courseForm.sectionId,
            })
          }
        />
      )}
      {linkCourse && (
        <LinkDialog
          course={linkCourse}
          onClose={() => setLinkCourse(null)}
          onSubmit={(form) => linkMutation.mutate({ course: linkCourse, form })}
        />
      )}
      {grantCourse && (
        <GrantDialog
          course={grantCourse}
          current={grantsQuery.data?.studentIds ?? []}
          loading={studentsQuery.isLoading || grantsQuery.isLoading}
          onClose={() => setGrantCourse(null)}
          onSubmit={(studentIds) =>
            grantMutation.mutate({ courseId: grantCourse.id, studentIds })
          }
          students={studentsQuery.data ?? []}
        />
      )}
    </div>
  );
}

function TextDialog({
  initial,
  label,
  onClose,
  onSubmit,
  title,
}: {
  initial: string;
  label: string;
  onClose: () => void;
  onSubmit: (value: string) => void;
  title: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog onClose={onClose} title={title}>
      <form
        className="courseware-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(value);
        }}
      >
        <label>
          <span>{label}</span>
          <input
            autoFocus
            onChange={(event) => setValue(event.target.value)}
            required
            value={value}
          />
        </label>
        <button className="primary-button" type="submit">
          保存
        </button>
      </form>
    </Dialog>
  );
}

function ResourceEditDialog({
  onClose,
  onSubmit,
  resource,
}: {
  onClose: () => void;
  onSubmit: (form: { kind: string; title: string; url?: string }) => void;
  resource: CourseResource;
}) {
  const [form, setForm] = useState<{
    kind: ResourceKind;
    title: string;
    url: string;
  }>({
    kind: resource.kind,
    title: resource.name,
    url: resource.externalUrl ?? '',
  });
  const link = resource.source === 'LINK';
  return (
    <Dialog onClose={onClose} title="编辑课程资源">
      <form
        className="courseware-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({
            kind: form.kind,
            title: form.title,
            ...(link ? { url: form.url } : {}),
          });
        }}
      >
        <label>
          <span>资源名称</span>
          <input
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            required
            value={form.title}
          />
        </label>
        <label>
          <span>资源类型</span>
          <select
            onChange={(event) =>
              setForm({ ...form, kind: event.target.value as ResourceKind })
            }
            value={form.kind}
          >
            {link ? (
              <>
                <option value="LINK">普通外链</option>
                <option value="VIDEO">视频外链</option>
                <option value="AUDIO">音频外链</option>
              </>
            ) : (
              <>
                <option value="DOCUMENT">文档</option>
                <option value="IMAGE">图片</option>
                <option value="VIDEO">视频</option>
                <option value="AUDIO">音频</option>
              </>
            )}
          </select>
        </label>
        {link && (
          <label>
            <span>链接地址</span>
            <input
              onChange={(event) =>
                setForm({ ...form, url: event.target.value })
              }
              required
              type="url"
              value={form.url}
            />
          </label>
        )}
        <button className="primary-button" type="submit">
          保存修改
        </button>
      </form>
    </Dialog>
  );
}

function CourseDialog({
  course,
  onClose,
  onSubmit,
}: {
  course?: Course;
  onClose: () => void;
  onSubmit: (data: { description: string; title: string }) => void;
}) {
  const [title, setTitle] = useState(course?.title ?? '');
  const [description, setDescription] = useState(course?.description ?? '');
  return (
    <Dialog onClose={onClose} title={course ? '编辑课程' : '添加课程'}>
      <form
        className="courseware-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ description, title });
        }}
      >
        <label>
          <span>课程名称</span>
          <input
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
            required
            value={title}
          />
        </label>
        <label>
          <span>课程说明</span>
          <textarea
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            value={description}
          />
        </label>
        <button className="primary-button" type="submit">
          保存
        </button>
      </form>
    </Dialog>
  );
}

function LinkDialog({
  course,
  onClose,
  onSubmit,
}: {
  course: Course;
  onClose: () => void;
  onSubmit: (form: { kind: string; title: string; url: string }) => void;
}) {
  const [form, setForm] = useState({ kind: 'LINK', title: '', url: '' });
  return (
    <Dialog onClose={onClose} title={`为“${course.title}”添加外链`}>
      <form
        className="courseware-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(form);
        }}
      >
        <label>
          <span>资源名称</span>
          <input
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            required
            value={form.title}
          />
        </label>
        <label>
          <span>链接地址</span>
          <input
            onChange={(event) => setForm({ ...form, url: event.target.value })}
            placeholder="https://"
            required
            type="url"
            value={form.url}
          />
        </label>
        <label>
          <span>链接类型</span>
          <select
            onChange={(event) => setForm({ ...form, kind: event.target.value })}
            value={form.kind}
          >
            <option value="LINK">普通外链</option>
            <option value="VIDEO">视频外链</option>
            <option value="AUDIO">音频外链</option>
          </select>
        </label>
        <button className="primary-button" type="submit">
          添加资源
        </button>
      </form>
    </Dialog>
  );
}

function GrantDialog({
  course,
  current,
  loading,
  onClose,
  onSubmit,
  students,
}: {
  course: Course;
  current: string[];
  loading: boolean;
  onClose: () => void;
  onSubmit: (ids: string[]) => void;
  students: Array<{ id: string; name: string; phone: string }>;
}) {
  const [selected, setSelected] = useState(current);
  return (
    <Dialog onClose={onClose} title={`授权“${course.title}”`}>
      <p className="dialog-hint">学生被授权后即可查看本课程中的全部资源。</p>
      {loading ? (
        <div className="courseware-loading">正在加载学生…</div>
      ) : (
        <div className="grant-student-list">
          {students.map((student) => (
            <label key={student.id}>
              <input
                checked={selected.includes(student.id)}
                onChange={() =>
                  setSelected((values) =>
                    values.includes(student.id)
                      ? values.filter((id) => id !== student.id)
                      : [...values, student.id],
                  )
                }
                type="checkbox"
              />
              <span>
                <strong>{student.name}</strong>
                <small>{student.phone}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      <button
        className="primary-button full"
        disabled={loading}
        onClick={() => onSubmit(selected)}
        type="button"
      >
        <ShieldCheck size={16} /> 保存课程授权
      </button>
    </Dialog>
  );
}
