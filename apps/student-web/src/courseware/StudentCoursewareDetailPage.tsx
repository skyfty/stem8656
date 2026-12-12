import {
  api,
  type CourseResource,
  type CoursewareDetail,
  put,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Heart,
  PlayCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import './student-courseware.css';

function resourceIcon(resource: CourseResource) {
  if (resource.kind === 'VIDEO' || resource.kind === 'AUDIO') {
    return <PlayCircle size={18} />;
  }
  return resource.source === 'LINK' ? (
    <ExternalLink size={18} />
  ) : (
    <Download size={18} />
  );
}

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
  function openResource(resource: CourseResource) {
    if (resource.url)
      window.open(resource.url, '_blank', 'noopener,noreferrer');
  }
  if (isLoading) return <div className="student-empty">正在打开课程…</div>;
  if (!data) {
    return (
      <div className="student-empty">
        <h3>这门课程暂时不可用</h3>
        <Link to="/courses">返回课程探索站</Link>
      </div>
    );
  }
  const slides = data.slides ?? [];
  return (
    <div className="student-courseware-page student-courseware-detail">
      <Link className="student-back" to="/courses">
        <ArrowLeft size={16} /> 返回课程探索站
      </Link>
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
          课程介绍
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
          <article>
            <span className="student-eyebrow">COURSE STORY</span>
            <h2>{data.title}</h2>
            <p>{data.description || '这门课程暂时还没有更详细的介绍。'}</p>
            <div className="student-course-stats">
              <span>
                <b>{data.courseCount}</b> 节课
              </span>
              <span>
                <b>{data.resourceCount}</b> 个资源
              </span>
            </div>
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
              {section.courses.map((course, courseIndex) => (
                <div className="student-course-unit" key={course.id}>
                  <div className="student-course-unit-heading">
                    <span>{courseIndex + 1}</span>
                    <div>
                      <h3>{course.title}</h3>
                      <p>{course.description || '打开本节资源开始学习。'}</p>
                    </div>
                    {course.progress === 100 ? (
                      <em className="is-complete">
                        <CheckCircle2 size={15} /> 已完成
                      </em>
                    ) : (
                      <button
                        disabled={complete.isPending}
                        onClick={() => complete.mutate(course.id)}
                        type="button"
                      >
                        标记完成
                      </button>
                    )}
                  </div>
                  <div className="student-resource-list">
                    {course.resources.map((resource) => (
                      <button
                        key={resource.id}
                        onClick={() => openResource(resource)}
                        type="button"
                      >
                        {resourceIcon(resource)}
                        <span>
                          <strong>{resource.name}</strong>
                          <small>{resource.kind}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
