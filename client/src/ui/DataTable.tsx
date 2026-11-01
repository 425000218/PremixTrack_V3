// Bảng danh sách dùng chung (GV-08, skill.md mục 8): phân trang Tất cả / 50 / 20 / 10, sắp xếp theo cột, tìm kiếm, chỗ gắn
// bộ lọc riêng của từng màn hình. Bảng chỉ hiển thị; dữ liệu, tổng số dòng do API trả (meta), không tự lọc, cắt trang ở đây.
import { useEffect, useState, type ReactNode } from 'react';
import type { PageMeta } from '../api/client';
import { useI18n } from '../i18n';
import { BUTTON, INPUT } from './styles';

export const PAGE_SIZES = ['all', '50', '20', '10'] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export interface TableQuery {
  page: number;
  pageSize: PageSize;
  sort?: string;
  order: 'asc' | 'desc';
  search: string;
}

export const DEFAULT_TABLE_QUERY: TableQuery = { page: 1, pageSize: '20', order: 'asc', search: '' };

/** Query chung + bộ lọc riêng → chuỗi query của API (bỏ giá trị rỗng). */
export function toQueryString(query: TableQuery, filters: Record<string, string | number | boolean | undefined> = {}): string {
  const params = new URLSearchParams({ page: String(query.page), pageSize: query.pageSize, order: query.order });
  if (query.sort) params.set('sort', query.sort);
  if (query.search.trim()) params.set('search', query.search.trim());
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== '') params.set(k, String(v));
  return params.toString();
}

export interface Column<T> {
  key: string;
  label: string;
  /** Có thì bấm tiêu đề để sắp xếp theo tên cột này (API kiểm danh sách cột cho phép). */
  sortKey?: string;
  render(row: T): ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey(row: T): string | number;
  meta: PageMeta | null;
  query: TableQuery;
  onQueryChange(next: TableQuery): void;
  loading?: boolean;
  searchPlaceholder?: string;
  /** Bộ lọc riêng (ô chọn) đặt cạnh ô tìm. */
  filters?: ReactNode;
  emptyText?: string;
}

export function DataTable<T>(props: DataTableProps<T>) {
  const { columns, rows, rowKey, meta, query, onQueryChange, loading = false } = props;
  const { t, fmt } = useI18n();
  const [search, setSearch] = useState(query.search);

  // Gõ xong 300 ms mới gọi API; đổi từ khóa thì về trang 1.
  useEffect(() => {
    if (search === query.search) return;
    const timer = setTimeout(() => onQueryChange({ ...query, search, page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [search, query, onQueryChange]);

  function toggleSort(sortKey: string) {
    const order = query.sort === sortKey && query.order === 'asc' ? 'desc' : 'asc';
    onQueryChange({ ...query, sort: sortKey, order, page: 1 });
  }

  const totalPages = meta?.totalPages ?? 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          {t.common.table.search}
          <input className={INPUT} type="search" value={search} placeholder={props.searchPlaceholder} onChange={(e) => setSearch(e.target.value)} />
        </label>
        {props.filters}
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-max text-left text-sm">
          <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <tr>
              {columns.map((c) => {
                const active = c.sortKey !== undefined && query.sort === c.sortKey;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    className={`px-3 py-2 font-medium ${c.className ?? ''}`}
                    aria-sort={active ? (query.order === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.sortKey ? (
                      <button type="button" className="inline-flex items-center gap-1 hover:underline" onClick={() => toggleSort(c.sortKey!)}>
                        {c.label}
                        <span aria-hidden="true" className="text-xs">
                          {active ? (query.order === 'asc' ? '▲' : '▼') : '↕'}
                        </span>
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={loading ? 'opacity-60' : undefined}>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">
                  {loading ? t.common.loading : (props.emptyText ?? t.common.noRows)}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)} className="border-t border-slate-100 dark:border-slate-800">
                  {columns.map((c) => (
                    <td key={c.key} className={`px-3 py-2 align-top ${c.className ?? ''}`}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2 whitespace-nowrap">
          {t.common.table.pageSize}
          <select
            className={`${INPUT} w-auto`}
            value={query.pageSize}
            onChange={(e) => onQueryChange({ ...query, pageSize: e.target.value as PageSize, page: 1 })}
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s === 'all' ? t.common.table.all : s}
              </option>
            ))}
          </select>
        </label>
        <span className="text-slate-500 dark:text-slate-400">{meta ? t.common.table.rows(fmt.int(meta.totalItems)) : ''}</span>
        <div className="flex items-center gap-2">
          <button type="button" className={BUTTON} disabled={query.page <= 1 || loading} onClick={() => onQueryChange({ ...query, page: query.page - 1 })}>
            {t.common.table.prev}
          </button>
          <span>{t.common.table.page(fmt.int(totalPages === 0 ? 0 : query.page), fmt.int(totalPages))}</span>
          <button
            type="button"
            className={BUTTON}
            disabled={query.page >= totalPages || loading}
            onClick={() => onQueryChange({ ...query, page: query.page + 1 })}
          >
            {t.common.table.next}
          </button>
        </div>
      </div>
    </div>
  );
}
