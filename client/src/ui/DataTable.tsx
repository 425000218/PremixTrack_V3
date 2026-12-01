// Bảng danh sách dùng chung (GV-08, skill.md mục 8): phân trang Tất cả / 50 / 20 / 10, sắp xếp theo cột, tìm kiếm, chỗ gắn
// bộ lọc riêng của từng màn hình. Bảng chỉ hiển thị; dữ liệu, tổng số dòng do API trả (meta), không tự lọc, cắt trang ở đây.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { PageMeta } from '../api/client';
import { useI18n } from '../i18n';
import { Button } from './Button';
import { Skeleton } from './Skeleton';
import { FilterCard } from './FilterCard';
import { ColumnPicker } from './columns/ColumnPicker';
import type { ColumnSpec } from './columns/columnPrefs';
import { useColumnPrefs } from './columns/useColumnPrefs';
import { isActivateKey, navStep } from './drawerKeys';
import { SortMenu } from './SortMenu';
import { StickyHeaderRegion } from './StickyHeaderRegion';
import { StickyTableFrame } from './StickyTableFrame';
import { FOCUS_RING, INPUT, TRANSITION } from './styles';
import { SummaryRowContext, SummaryToggle, useSummaryCollapse } from './summary/SummaryRow';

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

/** Cột của bảng. `pin`, `locked`, `minor` chỉ có tác dụng khi bảng bật bộ chọn cột (prop `columnsId`). */
export interface Column<T> extends ColumnSpec {
  key: string;
  label: string;
  /** Dòng thứ hai của tiêu đề (AC-POS-01.49); có thì tiêu đề hai dòng, ngắt sau `label` (không `nowrap` cả cụm). Bộ chọn cột ghi `label label2`. */
  label2?: string;
  /** Chú thích của cột, hiện làm `title` của ô tiêu đề (AC-POS-01.76). Không thay chữ thấy được: ý nghĩa chính vẫn phải nằm ở `label` / `label2`. */
  headTitle?: string;
  /** Có thì bấm tiêu đề để sắp xếp theo tên cột này (API kiểm danh sách cột cho phép). */
  sortKey?: string;
  /** Cột gộp nhiều thông tin (vd. Mã NL + Tên NL + Nhà máy): thêm các nút sắp xếp theo khóa khác, đặt cạnh tiêu đề. */
  altSorts?: { sortKey: string; label: string }[];
  render(row: T): ReactNode;
  className?: string;
  /** Lớp thêm CHỈ cho ô tiêu đề (vd. tô đậm tiêu đề cột đang được so sánh, AC-RPT-04.4); ô dữ liệu không nhận. */
  headClassName?: string;
  /** Nội dung ô của cột trên hàng tổng (AC-POS-01.70); chỉ hiện khi bảng bật `summaryLabel`. Số do server tính, ô chỉ hiển thị (G3). */
  summary?: ReactNode;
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
  /** Có thì cả dòng bấm được (và Enter/Space khi dòng đang focus); mũi tên lên/xuống chuyển focus giữa các dòng. Link, nút trong dòng giữ việc riêng của chúng. */
  onRowClick?(row: T): void;
  /** Cho tiêu đề và ô chữ xuống dòng, bảng co theo khung thay vì `min-w-max`: bảng nhiều cột khỏi cuộn ngang ở 1239-1536 px. Ô số nên có `whitespace-nowrap` để không ngắt giữa số. Mặc định tắt (các bảng khác giữ nguyên). */
  wrap?: boolean;
  /** Có thì bật nút "Cột" (chọn hiện/ẩn, đổi thứ tự, nhớ theo người dùng + bảng ở localStorage); giá trị là mã bảng, duy nhất trong ứng dụng. Không có: bảng giữ nguyên mọi cột như khai báo. */
  columnsId?: string;
  /** Lớp thêm cho từng dòng (vd. vạch màu mép trái theo mức cảnh báo, AC-POS-01.40). */
  rowClassName?(row: T): string;
  /** Dòng đang chọn (khớp `rowKey`): tô nổi, aria-selected. */
  selectedKey?: string | number | null;
  /** Bật: thanh tìm + lọc nằm trong thẻ riêng (FilterCard) thay vì một hàng trần, nút chọn cột chuyển xuống thanh dưới bảng (cạnh số dòng, panel mở lên); bảng không cần khung bọc ngoài. Mặc định tắt. */
  toolbarCard?: boolean;
  /** Số bộ lọc đang bật, hiện ở nút "Bộ lọc (n)" của FilterCard (dưới 640px). Dùng countActiveFilters (ui/filterCount.ts). */
  activeFilterCount?: number;
  /** Gọi mỗi khi tập cột đang hiện (sau bộ chọn cột) hoặc thứ tự của chúng đổi: khóa cột theo thứ tự hiển thị. Chỉ có tác dụng khi bật `columnsId`. */
  onVisibleColumns?(keys: string[]): void;
  /** Khối đặt giữa thanh lọc và bảng (ví dụ dải thẻ mức LevelStrip). */
  beforeTable?: ReactNode;
  /** Có thì hiện hàng tổng (ô `summary` của từng cột) ngay trên hàng tiêu đề, dính cùng tiêu đề khi cuộn (AC-POS-01.70); giá trị là tên hàng cho
   * trình đọc màn hình. Ô đầu có nút gập/mở hàng tổng, nhớ theo `columnsId` (AC-ALL-07.24): bảng có hàng tổng cần đặt `columnsId` để nhớ riêng. */
  summaryLabel?: string;
  /** Tiêu đề cột nền xám nhạt, chữ phụ thay nền xanh (AC-POS-01.81, UI-5): màu trên dòng chỉ còn mang nghĩa. Mặc định tắt. */
  neutralHead?: boolean;
  /** Đang tải mà chưa có dòng: vẽ dòng khung chờ thay chữ "Đang tải…", bảng đặt `aria-busy` (AC-POS-01.79). Mặc định tắt. */
  skeletonRows?: boolean;
}

/** Tiêu đề cột: một hoặc hai dòng (dòng 2 chữ nhỏ); ngắt dòng sau `label`, mỗi dòng tự không ngắt giữa chừng nếu còn chỗ. */
function HeaderText({ label, label2 }: { label: string; label2?: string }) {
  return (
    <span className="flex flex-col leading-tight">
      <span>{label}</span>
      {label2 && <span className="text-xs font-normal">{label2}</span>}
    </span>
  );
}

const SKELETON_ROWS = 6;

/** Phần tử con có việc riêng (link, nút, ô nhập): bấm vào đó không tính là bấm dòng. */
const INTERACTIVE = 'a,button,input,select,textarea,label,summary';

export function DataTable<T>(props: DataTableProps<T>) {
  const { rows, rowKey, meta, query, onQueryChange, onRowClick, selectedKey = null, loading = false } = props;
  const { t, fmt } = useI18n();
  // Hàng tổng nằm TRÊN hàng tiêu đề như row 16 của Excel (chủ dự án yêu cầu 27/11/2026) và dính ở mép trên khung bảng; hàng tiêu đề dính
  // ngay dưới nó: mép trên của tiêu đề = chiều cao hàng tổng (đổi theo số dòng chữ, cỡ chữ), đo bằng ResizeObserver.
  const sumRowRef = useRef<HTMLTableRowElement>(null);
  const [sumRowH, setSumRowH] = useState(0);
  const hasSummary = props.summaryLabel !== undefined;
  const summary = useSummaryCollapse(props.columnsId ?? 'table');
  useLayoutEffect(() => {
    const el = sumRowRef.current;
    if (!hasSummary || !el) return;
    const update = () => setSumRowH(el.getBoundingClientRect().height);
    update();
    // Khi hàng tổng đang co/giãn (AC-ALL-07.24), vẽ lại ngay trong khung hình đó (flushSync): cập nhật trễ một khung làm tiêu đề dính hở hoặc đè.
    const measure = () => flushSync(update);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasSummary]);
  const [search, setSearch] = useState(query.search);
  const colPrefs = useColumnPrefs(props.columnsId, props.columns);
  const columns = colPrefs.visible;
  const visibleKeys = columns.map((c) => c.key).join('|');
  const { onVisibleColumns } = props;
  useEffect(() => onVisibleColumns?.(visibleKeys === '' ? [] : visibleKeys.split('|')), [visibleKeys, onVisibleColumns]);
  // Cột cố định nằm đầu bảng và dính khi cuộn ngang; vị trí dính của cột sau = tổng bề rộng các cột cố định đứng trước.
  const pinLeft = new Map<string, number>();
  let pinTotal = 0;
  for (const c of columns) {
    if (c.pin === undefined) continue;
    pinLeft.set(c.key, pinTotal);
    pinTotal += c.pin;
  }
  const lastPinKey = [...pinLeft.keys()].pop();
  const headBg = props.neutralHead ? 'bg-surface-muted' : 'bg-primary-tint';
  /** Lớp và style cho ô (th/td) của cột cố định; cột thường: chỉ className của cột. */
  const pinned = (c: Column<T>, head: boolean) => {
    const left = pinLeft.get(c.key);
    // Ô tiêu đề thường cần nền đặc: tiêu đề dính bằng CSS (index.css: [data-table-frame] thead th = sticky top-0 z-20), dòng dữ liệu trượt phía dưới nó.
    if (left === undefined) return { cls: `${head ? `${headBg} ` : ''}${c.className ?? ''}`, style: undefined };
    const edge = c.key === lastPinKey ? ' after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-line-strong' : '';
    // overflow-hidden: nội dung dài hơn bề rộng ghim bị cắt tại vạch cột, không bao giờ tràn đè lên cột sau (có title khi bị cắt, xem `titleIfClipped`).
    return {
      cls: `sticky overflow-hidden ${head ? `z-25 ${headBg}` : 'z-10 bg-inherit'}${edge} ${c.className ?? ''}`,
      style: { left, width: c.pin, minWidth: c.pin, maxWidth: c.pin },
    };
  };

  /** Ô cố định bị cắt (nội dung rộng hơn ô) thì gắn `title` là toàn bộ chữ để vẫn đọc được khi rê chuột hoặc chạm giữ; chưa bị cắt thì không có title. */
  const titleIfClipped = (e: { currentTarget: HTMLElement }) => {
    const el = e.currentTarget;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) el.title = el.innerText.trim();
    else el.removeAttribute('title');
  };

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
  const pickerProps = { columns: props.columns.filter((c) => !c.dynamic).map((c) => (c.label2 ? { ...c, label: `${c.label} ${c.label2}` } : c)), prefs: colPrefs.prefs, onChange: colPrefs.update, onReset: colPrefs.reset, placement: props.toolbarCard ? ('up' as const) : ('down' as const) };
  const searchBox = (
    <label className={`flex flex-1 flex-col gap-1 text-sm ${props.toolbarCard ? 'min-w-40' : 'min-w-48'}`}>
      {t.common.table.search}
      <input className={INPUT} type="search" value={search} placeholder={props.searchPlaceholder} onChange={(e) => setSearch(e.target.value)} />
    </label>
  );
  const toolbar = (
    <>
      {searchBox}
      {props.filters}
      {props.columnsId && !props.toolbarCard && <ColumnPicker {...pickerProps} />}
    </>
  );
  return (
    <div className={`table-fill flex flex-col md:flex-1 ${props.toolbarCard ? 'gap-2' : 'gap-3'}`}>
      {/* Thanh lọc + khối thẻ phía trên bảng; bảng lấp phần màn hình còn lại và tự cuộn, tiêu đề cột dính trong khung bảng (StickyTableFrame fill). */}
      <StickyHeaderRegion>
        {props.toolbarCard ? (
          <FilterCard search={searchBox} toggleLabel={t.common.table.filters(fmt.int(props.activeFilterCount ?? 0))}>
            {props.filters}
          </FilterCard>
        ) : (
          <div className="flex flex-wrap items-end gap-2">{toolbar}</div>
        )}
        {props.beforeTable}
      </StickyHeaderRegion>

      <StickyTableFrame fill className="rounded-card border border-line bg-surface shadow-card">
        <table className={`w-full text-left text-sm ${props.wrap ? '' : 'min-w-max'}`} aria-busy={(props.skeletonRows && loading) || undefined}>
          {/* Đầu bảng trung tính: nút ▾ của cột đang sắp xếp không tô nền (đã có ▲▼); rê chuột vẫn tô. */}
          <thead className={props.neutralHead ? 'text-fg-muted [&_[aria-haspopup=menu]:not(:hover)]:bg-transparent' : 'text-primary'}>
            {hasSummary && (
              <SummaryRowContext.Provider value={summary}>
                <tr ref={sumRowRef} data-summary-row aria-label={props.summaryLabel}>
                  {columns.map((c, col) => {
                    const pin = pinned(c, true);
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        style={{ ...pin.style, top: 0 }}
                        // Cùng nền đặc với hàng tiêu đề (một khối đầu bảng), chữ màu thường, đậm, số thẳng cột; vạch mảnh ngăn với hàng tiêu đề bên dưới.
                        className={`border-b border-line px-3 py-1.5 align-top font-semibold tabular-nums text-fg ${pin.cls}`}
                      >
                        {col === 0 ? (
                          <div className="flex items-start gap-2 text-left">
                            <SummaryToggle collapsed={summary.collapsed} onToggle={summary.toggle} />
                            <div className="min-w-0 flex-1">{c.summary}</div>
                          </div>
                        ) : (
                          c.summary
                        )}
                      </th>
                    );
                  })}
                </tr>
              </SummaryRowContext.Provider>
            )}
            <tr>
              {columns.map((c) => {
                const active = c.sortKey !== undefined && (query.sort === c.sortKey || (c.altSorts ?? []).some((a) => a.sortKey === query.sort));
                const pin = pinned(c, true);
                return (
                  <th
                    key={c.key}
                    scope="col"
                    style={hasSummary ? { ...pin.style, top: sumRowH } : pin.style}
                    className={`px-3 py-2 ${props.neutralHead ? 'font-medium' : 'font-semibold'} ${pin.cls} ${c.headClassName ?? ''}`}
                    title={c.headTitle}
                    aria-sort={active ? (query.order === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.sortKey ? (
                      <span className="inline-flex items-start gap-1">
                        {/* Nút chính sắp xếp theo khóa chính; khóa phụ (altSorts) gom vào menu ▾ cạnh nút (AC-POS-01.50). */}
                        <button
                          type="button"
                          className={`inline-flex items-start gap-1 rounded hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-md:min-h-10 max-md:min-w-10 ${/\btext-right\b/.test(c.className ?? '') ? 'text-right' : 'text-left'}`}
                          onClick={() => toggleSort(c.sortKey as string)}
                        >
                          <HeaderText label={c.label} label2={c.label2} />
                          <span aria-hidden="true" className="text-xs">
                            {active ? (query.order === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                        {(c.altSorts ?? []).length > 0 && (
                          <SortMenu
                            options={[{ sortKey: c.sortKey, label: c.label }, ...(c.altSorts ?? [])]}
                            current={query.sort}
                            order={query.order}
                            columnLabel={c.label2 ? `${c.label} ${c.label2}` : c.label}
                            onSelect={toggleSort}
                          />
                        )}
                      </span>
                    ) : (
                      <HeaderText label={c.label} label2={c.label2} />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={loading ? 'opacity-60' : undefined}>
            {rows.length === 0 && loading && props.skeletonRows ? (
              Array.from({ length: SKELETON_ROWS }, (_, i) => (
                <tr key={i} data-skeleton-row className="border-t border-line">
                  {columns.map((c, col) => {
                    const pin = pinned(c, false);
                    return (
                      <td key={c.key} style={pin.style} className={`px-3 py-3 ${pin.cls}`}>
                        <Skeleton className={`h-4 w-full ${col === 0 ? 'max-w-40' : 'ml-auto max-w-16'}`} />
                        {i === 0 && col === 0 && <span className="sr-only">{t.common.loading}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-fg-muted">
                  {loading ? t.common.loading : (props.emptyText ?? t.common.noRows)}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const key = rowKey(row);
                const selected = selectedKey !== null && selectedKey === key;
                return (
                  <tr
                    key={key}
                    data-row-key={key}
                    aria-selected={onRowClick ? selected : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={
                      onRowClick
                        ? (e) => {
                            if (!(e.target as HTMLElement).closest(INTERACTIVE)) onRowClick(row);
                          }
                        : undefined
                    }
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.target !== e.currentTarget) return; // phím gõ trong link, nút con là của chúng
                            if (isActivateKey(e.key)) {
                              e.preventDefault();
                              onRowClick(row);
                              return;
                            }
                            const step = navStep(e.key, e.currentTarget.tagName);
                            if (step === null) return;
                            e.preventDefault();
                            const sibling = step < 0 ? e.currentTarget.previousElementSibling : e.currentTarget.nextElementSibling;
                            if (sibling instanceof HTMLElement && sibling.hasAttribute('tabindex')) sibling.focus();
                          }
                        : undefined
                    }
                    className={`border-t border-line ${props.rowClassName?.(row) ?? ''} ${TRANSITION} ${onRowClick ? `cursor-pointer -outline-offset-2 ${FOCUS_RING}` : ''} ${
                      selected ? 'bg-primary-tint outline-2 outline-primary' : `${pinTotal > 0 ? 'odd:bg-surface ' : ''}even:bg-primary-soft hover:bg-primary-tint`
                    }`}
                  >
                    {columns.map((c) => {
                      const pin = pinned(c, false);
                      return (
                        <td key={c.key} style={pin.style} className={`px-3 py-2 align-top ${pin.cls}`} onMouseEnter={pin.style ? titleIfClipped : undefined}>
                          {c.render(row)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </StickyTableFrame>

      <div className="table-footer flex shrink-0 flex-wrap items-center justify-between gap-2">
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
        {props.columnsId && props.toolbarCard && <ColumnPicker {...pickerProps} />}
        <span className="text-fg-muted">{meta ? t.common.table.rows(fmt.int(meta.totalItems)) : ''}</span>
        <div className="flex items-center gap-2">
          <Button disabled={query.page <= 1 || loading} onClick={() => onQueryChange({ ...query, page: query.page - 1 })}>
            {t.common.table.prev}
          </Button>
          <span>{t.common.table.page(fmt.int(totalPages === 0 ? 0 : query.page), fmt.int(totalPages))}</span>
          <Button disabled={query.page >= totalPages || loading} onClick={() => onQueryChange({ ...query, page: query.page + 1 })}>
            {t.common.table.next}
          </Button>
        </div>
      </div>
    </div>
  );
}
