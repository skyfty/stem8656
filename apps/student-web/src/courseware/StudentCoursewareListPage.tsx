import {
  api,
  type Courseware,
  coursewareSubjects,
  put,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Heart, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import './student-courseware.css';

export interface CoursewareCatalog {
  items: Courseware[];
  total: number;
}

export function StudentCourseCard({ item }: { item: Courseware }) {
  const queryClient = useQueryClient();
  const favorite = useMutation({
    mutationFn: () =>
      put(`/student/coursewares/${item.id}/favorite`, {
        favorite: !item.favorite,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['student-coursewares'] }),
  });
  return (
    <article className="student-courseware-card">
      <Link className="student-courseware-cover" to={`/courses/${item.id}`}>
        {item.coverUrl ? (
          <img alt="" src={item.coverUrl} />
        ) : (
          <span>
            <BookOpen size={34} />
            {item.subject}
          </span>
        )}
      </Link>
      <div className="student-courseware-body">
        <div className="student-card-tags">
          <span>{item.subject}</span>
          <span>{item.level}</span>
          {item.visibility === 'PLATFORM' && <span>公开课</span>}
        </div>
        <Link to={`/courses/${item.id}`}>{item.title}</Link>
        <p>{item.description || '等待你来发现新的学习内容。'}</p>
        <div>
          <small>
            {item.courseCount} 节课 · {item.resourceCount} 个资源
          </small>
          <button
            aria-label={item.favorite ? '取消收藏' : '收藏课程'}
            className={item.favorite ? 'is-favorite' : ''}
            onClick={() => favorite.mutate()}
            type="button"
          >
            <Heart fill={item.favorite ? 'currentColor' : 'none'} size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}

export function StudentCoursewareListPage() {
  const [subject, setSubject] = useState('全部');
  const [favorite, setFavorite] = useState(false);
  const [keyword, setKeyword] = useState('');
  const query = new URLSearchParams();
  if (subject !== '全部') query.set('subject', subject);
  if (favorite) query.set('favorite', 'true');
  if (keyword.trim()) query.set('keyword', keyword.trim());
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<CoursewareCatalog>(`/student/coursewares?${query.toString()}`),
    queryKey: ['student-coursewares', subject, favorite, keyword],
  });
  return (
    <div className="student-courseware-page">
      <header className="student-page-title">
        <span className="student-eyebrow">我的学习星球</span>
        <h1>课程探索站</h1>
        <p>发现公开课程，继续已授权给你的专属学习内容。</p>
      </header>
      <div className="student-courseware-toolbar">
        <button
          className={favorite ? '' : 'is-active'}
          onClick={() => setFavorite(false)}
          type="button"
        >
          全部课程
        </button>
        <button
          className={favorite ? 'is-active' : ''}
          onClick={() => setFavorite(true)}
          type="button"
        >
          <Heart size={15} /> 我的收藏
        </button>
        <label>
          <Search size={16} />
          <input
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索课程名称"
            value={keyword}
          />
        </label>
      </div>
      <div className="student-filter-pills">
        {['全部', ...coursewareSubjects].map((item) => (
          <button
            className={subject === item ? 'is-active' : ''}
            key={item}
            onClick={() => setSubject(item)}
            type="button"
          >
            {item}
          </button>
        ))}
      </div>
      {isLoading ? (
        <div className="student-empty">正在探索课程…</div>
      ) : (
        <div className="student-courseware-grid">
          {(data?.items ?? []).map((item) => (
            <StudentCourseCard item={item} key={item.id} />
          ))}
        </div>
      )}
      {!isLoading && (data?.items ?? []).length === 0 && (
        <div className="student-empty">
          <BookOpen size={34} />
          <h3>这个星球还没有匹配课程</h3>
          <p>换个科目，或查看全部课程吧。</p>
        </div>
      )}
    </div>
  );
}
