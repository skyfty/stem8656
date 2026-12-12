import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';

export const DEFAULT_PAGE_SIZE = 9;

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function ListPagination({
  onChange,
  page,
  pageSize = DEFAULT_PAGE_SIZE,
  total,
}: {
  onChange: (page: number) => void;
  page: number;
  pageSize?: number;
  total: number;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);

  useEffect(() => {
    if (page > pageCount) onChange(pageCount);
  }, [onChange, page, pageCount]);

  if (total === 0) return null;

  return (
    <nav aria-label="列表分页" className="list-pagination">
      <button
        aria-label="上一页"
        className="icon-action"
        data-tooltip="上一页"
        disabled={current <= 1}
        onClick={() => onChange(current - 1)}
        type="button"
      >
        <ChevronLeft size={18} />
      </button>
      <span>
        第 {current} / {pageCount} 页 · 共 {total} 条
      </span>
      <button
        aria-label="下一页"
        className="icon-action"
        data-tooltip="下一页"
        disabled={current >= pageCount}
        onClick={() => onChange(current + 1)}
        type="button"
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
