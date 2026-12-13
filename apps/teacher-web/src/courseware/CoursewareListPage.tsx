import {
  api,
  type Courseware,
  coursewareExamCategories,
  coursewareSubjects,
  coursewareTypes,
  put,
} from '@stem86/platform-shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Eye, Heart, Library, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { ListPagination } from '../components/ListPagination';
import { CoursewareMetadataDialog } from './CoursewareMetadataDialog';

import './courseware.css';

interface CoursewareList {
  items: Courseware[];
  total: number;
}

function CoursewareCard({ item }: { item: Courseware }) {
  const queryClient = useQueryClient();
  const favorite = useMutation({
    mutationFn: () =>
      put(`/teacher/coursewares/${item.id}/favorite`, {
        favorite: !item.favorite,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coursewares'] });
    },
  });
  return (
    <article className="courseware-card">
      <Link className="courseware-cover" to={`/resources/${item.id}`}>
        {item.coverUrl ? (
          <img alt="" src={item.coverUrl} />
        ) : (
          <span className="courseware-cover-placeholder">
            <BookOpen size={34} />
            <b>{item.subject}</b>
          </span>
        )}
        <strong className="courseware-cover-title">{item.title}</strong>
        <em>{item.courseType === 'EXAM_PAPER' ? '考试真题' : '系统教学'}</em>
      </Link>
      <div className="courseware-card-body">
        <div className="courseware-meta">
          <span>{item.level}</span>
          {item.examCategory && <span>{item.examCategory}</span>}
          {item.visibility === 'PLATFORM' && item.published && (
            <span>公开</span>
          )}
        </div>
        <p>{item.description || '这份课件还没有填写简介。'}</p>
        <div className="courseware-card-footer">
          <span>
            {item.courseCount} 节 · {item.resourceCount} 个资源
          </span>
          <button
            aria-label={item.favorite ? '取消收藏' : '收藏课件'}
            className={item.favorite ? 'is-favorite' : ''}
            disabled={favorite.isPending}
            onClick={() => favorite.mutate()}
            type="button"
          >
            <Heart fill={item.favorite ? 'currentColor' : 'none'} size={17} />
            {item.favoriteCount ?? 0}
          </button>
          <Link
            aria-label="查看课件详情"
            className="card-open-link icon-action"
            data-tooltip="查看课件详情"
            to={`/resources/${item.id}`}
          >
            <Eye size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function CoursewareListPage({
  initialView = 'owned',
  scope,
}: {
  initialView?: 'favorite' | 'owned';
  scope: 'all' | 'mine';
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get('create') === '1');
  const requestedView = params.get('view');
  const mineView =
    requestedView === 'favorite' || requestedView === 'owned'
      ? requestedView
      : initialView;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = 8;
  const [keyword, setKeyword] = useState(params.get('keyword') ?? '');
  const hasFilters =
    keyword.trim().length > 0 ||
    Boolean(
      params.get('type') ||
        params.get('subject') ||
        params.get('competition') ||
        params.get('keyword'),
    );
  const query = new URLSearchParams(params);
  query.set('scope', scope === 'mine' && mineView === 'owned' ? 'mine' : 'all');
  if (scope === 'mine' && mineView === 'favorite')
    query.set('favorite', 'true');
  else query.delete('favorite');
  query.delete('view');
  query.set('page', String(page));
  query.set('pageSize', String(pageSize));
  const { data, isLoading } = useQuery({
    queryFn: () =>
      api<CoursewareList>(`/teacher/coursewares?${query.toString()}`),
    queryKey: ['coursewares', scope, initialView, params.toString()],
  });
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }
  function clearFilters() {
    const next = new URLSearchParams();
    if (scope === 'mine') next.set('view', mineView);
    setParams(next);
    setKeyword('');
  }
  function closeCreateDialog() {
    setCreating(false);
    if (params.get('create')) {
      const next = new URLSearchParams(params);
      next.delete('create');
      setParams(next, { replace: true });
    }
  }
  return (
    <div className="courseware-page">
      {scope === 'mine' && mineView === 'owned' && (
        <div className="floating-page-action">
          <button
            aria-label="新建课件"
            className="floating-action-button primary-button"
            data-tooltip="新建课件"
            onClick={() => setCreating(true)}
            type="button"
          >
            <Plus size={24} />
          </button>
        </div>
      )}
      {scope === 'mine' && (
        <div className="courseware-tabs">
          <button
            className={mineView === 'owned' ? 'is-active' : ''}
            onClick={() => update('view', 'owned')}
            type="button"
          >
            <Library size={16} /> 我创建的
          </button>
          <button
            className={mineView === 'favorite' ? 'is-active' : ''}
            onClick={() => update('view', 'favorite')}
            type="button"
          >
            <Heart size={16} /> 我的收藏
          </button>
        </div>
      )}
      <section className="surface-card bank-filter-panel courseware-bank-filter">
        <div className="bank-search-row">
          <div className="bank-search">
            <Search size={17} />
            <input
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') update('keyword', keyword.trim());
              }}
              placeholder="搜索课件名称或简介"
              value={keyword}
            />
            <button
              aria-label="清除筛选条件"
              className="filter-clear-button"
              data-tooltip="清除筛选条件"
              disabled={!hasFilters}
              onClick={clearFilters}
              type="button"
            >
              <X size={15} />
            </button>
          </div>
          <button
            className="primary-button"
            onClick={() => update('keyword', keyword.trim())}
            type="button"
          >
            <Search size={16} /> 搜索
          </button>
        </div>
        <div className="bank-filter-row">
          <strong>类型</strong>
          <div className="bank-filter-options">
            <button
              className={params.get('type') ? '' : 'is-active'}
              onClick={() => update('type', '')}
              type="button"
            >
              全部
            </button>
            {coursewareTypes.map((item) => (
              <button
                className={params.get('type') === item.value ? 'is-active' : ''}
                key={item.value}
                onClick={() => update('type', item.value)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="bank-filter-row">
          <strong>科目</strong>
          <div className="bank-filter-options">
            {['', ...coursewareSubjects].map((item) => (
              <button
                className={
                  (params.get('subject') ?? '') === item ? 'is-active' : ''
                }
                key={item || 'all'}
                onClick={() => update('subject', item)}
                type="button"
              >
                {item || '全部'}
              </button>
            ))}
          </div>
        </div>
        <div className="bank-filter-row">
          <strong>考试/比赛</strong>
          <div className="bank-filter-options">
            {['', ...coursewareExamCategories].map((item) => (
              <button
                className={
                  (params.get('competition') ?? '') === item ? 'is-active' : ''
                }
                key={item || 'all'}
                onClick={() => update('competition', item)}
                type="button"
              >
                {item || '全部'}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="courseware-result-line">
        共找到 <strong>{data?.total ?? 0}</strong> 个课件
      </div>
      {isLoading ? (
        <div className="courseware-loading">正在加载课件…</div>
      ) : (
        <div className="courseware-grid">
          {(data?.items ?? []).map((item) => (
            <CoursewareCard item={item} key={item.id} />
          ))}
        </div>
      )}
      {!isLoading && (data?.items ?? []).length === 0 && (
        <div className="courseware-empty">
          <Search size={34} />
          <h2>没有找到匹配课件</h2>
          <p>调整筛选条件，或创建一份新的课件。</p>
        </div>
      )}
      <ListPagination
        onChange={(nextPage) => update('page', String(nextPage))}
        page={page}
        pageSize={pageSize}
        total={data?.total ?? 0}
      />
      {creating && (
        <CoursewareMetadataDialog
          mode="create"
          onClose={closeCreateDialog}
          onSaved={async (result) => {
            await queryClient.invalidateQueries({ queryKey: ['coursewares'] });
            setCreating(false);
            navigate(`/resources/${result.id}`, { replace: true });
          }}
        />
      )}
    </div>
  );
}
