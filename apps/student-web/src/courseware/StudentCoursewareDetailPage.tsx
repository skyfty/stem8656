import {
  api,
  type CoursewareDetail,
  put,
  SafeHtml,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  PlayCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { StudentBackRow } from '../components/StudentBackRow';

import './student-courseware.css';

export function StudentCoursewareDetailPage() {
  const { courseId = '' } = useParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'detail' | 'directory'>('detail');
  const [slide, setSlide] = useState(0);
  const { data, isLoading } = useQuery({
    queryFn: () => api<CoursewareDetail>(`/student/coursewares/${courseId}`),
    queryKey: ['student-courseware', courseId],
  });
  const favorite = useMutation({
    mutationFn: () =>
      put(`/student/coursewares/${courseId}/favorite`, {
        favorite: !data?.favorite,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['student-courseware', courseId],
      });
      await queryClient.invalidateQueries({
        queryKey: ['student-coursewares'],
      });
    },
  });
  const complete = useMutation({
    mutationFn: (id: string) =>
      put(`/student/courses/${id}/progress`, { percent: 100 }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ['student-courseware', courseId],
      }),
  });
  if (isLoading) return <div className="student-empty">正在打开课程…</div>;
  if (!data) {
    return (
      <div className="student-empty">
        <h3>这门课程暂时不可用</h3>
        <StudentBackRow>
          <Link className="student-back" to="/courses">
            <ArrowLeft size={16} /> 返回课程探索站
          </Link>
        </StudentBackRow>
      </div>
    );
  }
  const slides = data.slides ?? [];
  return (
    <div className="student-courseware-page student-courseware-detail">
      <StudentBackRow>
        <Link className="student-back" to="/courses">
          <ArrowLeft size={16} /> 返回课程探索站
        </Link>
      </StudentBackRow>
      <section className="student-courseware-hero">
        <div>
          {data.coverUrl ? (
            <img alt="" src={data.coverUrl} />
          ) : (
            <BookOpen size={48} />
          )}
        </div>
        <article>
          <div className="student-card-tags">
            <span>{data.subject}</span>
            <span>{data.level}</span>
            {data.examCategory && <span>{data.examCategory}</span>}
          </div>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <button
            className={
              data.favorite
                ? 'student-course-favorite is-active'
                : 'student-course-favorite'
            }
            onClick={() => favorite.mutate()}
            type="button"
          >
            <Heart fill={data.favorite ? 'currentColor' : 'none'} size={17} />
            {data.favorite ? '已收藏' : '收藏课程'}
          </button>
        </article>
      </section>
      <div className="student-courseware-tabs">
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
          学习目录
        </button>
      </div>
      {tab === 'detail' && (
        <section className="student-course-overview">
          <div className="student-slide-stage">
            {slides[slide] ? (
              <>
                <img alt={slides[slide].altText} src={slides[slide].url} />
                {slides.length > 1 && (
                  <>
                    <button
                      disabled={slide === 0}
                      onClick={() => setSlide((value) => value - 1)}
                      type="button"
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      disabled={slide === slides.length - 1}
                      onClick={() => setSlide((value) => value + 1)}
                      type="button"
                    >
                      <ChevronRight />
                    </button>
                  </>
                )}
              </>
            ) : (
              <div>
                <PlayCircle size={48} />
                <p>开始探索课程目录吧</p>
              </div>
            )}
          </div>
          {(data.courseCount > 0 || data.resourceCount > 0) && (
            <div className="student-course-stats">
              {data.courseCount > 0 && (
                <span>
                  <b>{data.courseCount}</b> 节课
                </span>
              )}
              {data.resourceCount > 0 && (
                <span>
                  <b>{data.resourceCount}</b> 个资源
                </span>
              )}
            </div>
          )}
          <article className="student-course-details">
            <span className="student-eyebrow">COURSEWARE DETAILS</span>
            <h2>课件详情</h2>
            {data.details ? (
              <SafeHtml
                className="courseware-rich-content"
                html={data.details}
              />
            ) : (
              <p>这份课件暂时还没有更多详情。</p>
            )}
          </article>
        </section>
      )}
      {tab === 'directory' && (
        <section className="student-directory">
          {data.sections.map((section, sectionIndex) => (
            <article key={section.id}>
              <header>
                <span>{sectionIndex + 1}</span>
                <h2>{section.title}</h2>
              </header>
              {section.courses.map((course, courseIndex) => {
                const resource = course.resources.find((item) => item.url);
                return (
                  <div
                    className={`student-course-unit${
                      course.progress === 100 ? 'is-complete' : ''
                    }`}
                    key={course.id}
                  >
                    <div className="student-course-unit-heading">
                      <span>{courseIndex + 1}</span>
                      <div>
                        <h3>
                          {resource?.url ? (
                            <a
                              className="student-course-unit-title"
                              href={resource.url}
                              rel="noreferrer noopener"
                              target="_blank"
                            >
                              {course.title}
                              <ExternalLink aria-hidden size={15} />
                            </a>
                          ) : (
                            course.title
                          )}
                        </h3>
                        <p>{course.description || '打开本节资源开始学习。'}</p>
                      </div>
                      {course.progress === 100 ? (
                        <em className="student-course-state is-complete">
                          <CheckCircle2 size={16} /> 已完成
                        </em>
                      ) : (
                        <button
                          className="student-course-state student-course-mark-complete"
                          disabled={complete.isPending}
                          onClick={() => complete.mutate(course.id)}
                          type="button"
                        >
                          <CheckCircle2 size={16} /> 标记完成
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
