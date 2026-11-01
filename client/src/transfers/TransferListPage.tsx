// Màn hình "Điều chuyển (TO)" (plan TASK-TO, US-TO-01, US-TO-02): danh sách theo dòng (số TO, nguyên liệu), lọc, tìm,
// sắp xếp, phân trang Tất cả / 50 / 20 / 10. Chỉ đọc. Lọc, cắt trang và phạm vi nhà máy đều do API xử lý.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions } from '../catalog/catalogApi';
import type { Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { listTransfers, type LineDisplayStatus, type TransferLine } from './transferApi';

const STATUS_CLASS: Record<LineDisplayStatus, string> = {
  NOT_SHIPPED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  IN_TRANSIT: 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300',
  RECEIVED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
};
const ORIGINAL_STATUSES = ['Created', 'Shipped', 'Received'];

/** Ngày YYYY-MM-DD → DD/MM/YYYY (không đổi múi giờ). Còn export vì delivery-plans (nhóm T2) đang dùng; màn của T3 dùng `fmt.date`. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function StatusBadge({ status }: { status: LineDisplayStatus }) {
  const { t } = useI18n();
  return <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[status]}`}>{t.transfers.status[status]}</span>;
}

const dash = <span className="text-slate-400">—</span>;

interface Filters {
  status: string;
  fromFactoryId: string;
  toFactoryId: string;
  inTransitOnly: boolean;
  shippedFrom: string;
  shippedTo: string;
}

const NO_FILTERS: Filters = { status: '', fromFactoryId: '', toFactoryId: '', inTransitOnly: false, shippedFrom: '', shippedTo: '' };

export function TransferListPage() {
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const date = (iso: string | null) => fmt.date(iso, user?.timeZone ?? '');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'transferNumber' });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<TransferLine[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = useMemo(
    () =>
      toQueryString(query, {
        status: filters.status,
        fromFactoryId: filters.fromFactoryId,
        toFactoryId: filters.toFactoryId,
        inTransitOnly: filters.inTransitOnly ? 'true' : '',
        shippedFrom: filters.shippedFrom,
        shippedTo: filters.shippedTo,
      }),
    [query, filters],
  );

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listTransfers(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : tRef.current.transfers.list.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const columns: Column<TransferLine>[] = [
    {
      key: 'transferNumber',
      label: t.transfers.col.transferNumber,
      sortKey: 'transferNumber',
      render: (r) => (
        <Link className="font-medium text-sky-700 hover:underline dark:text-sky-400" to={`/transfers/${encodeURIComponent(r.transferNumber)}`}>
          {r.transferNumber}
        </Link>
      ),
    },
    { key: 'materialCode', label: t.transfers.col.materialCode, sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: t.transfers.col.materialName, render: (r) => r.materialName },
    { key: 'fromFactoryCode', label: t.transfers.col.fromFactory, sortKey: 'fromFactoryCode', render: (r) => r.fromFactoryCode },
    { key: 'toFactoryCode', label: t.transfers.col.toFactory, sortKey: 'toFactoryCode', render: (r) => r.toFactoryCode },
    {
      key: 'displayStatus',
      label: t.transfers.col.status,
      render: (r) => (
        <span className="flex flex-wrap items-center gap-1">
          <StatusBadge status={r.displayStatus} />
          {r.longTransit && <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">{t.transfers.longTransit}</span>}
        </span>
      ),
    },
    { key: 'shippedDate', label: t.transfers.col.shippedDate, sortKey: 'shippedDate', render: (r) => date(r.shippedDate) },
    { key: 'receivedDate', label: t.transfers.col.receivedDate, sortKey: 'receivedDate', render: (r) => date(r.receivedDate) },
    {
      key: 'transitAgeDays',
      label: t.transfers.col.transitDays,
      render: (r) => (r.transitAgeDays === null ? dash : fmt.int(r.transitAgeDays)),
      className: 'text-right',
    },
    { key: 'shippedQtyKg', label: t.transfers.col.shippedKg, sortKey: 'shippedQtyKg', render: (r) => fmt.dec(r.shippedQtyKg, 3), className: 'text-right' },
    { key: 'receivedQtyKg', label: t.transfers.col.receivedKg, sortKey: 'receivedQtyKg', render: (r) => fmt.dec(r.receivedQtyKg, 3), className: 'text-right' },
  ];

  const selectClass = `${INPUT} w-auto`;
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        {t.transfers.list.originalStatus}
        <select className={selectClass} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {ORIGINAL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.transfers.col.fromFactory}
        <select className={selectClass} value={filters.fromFactoryId} onChange={(e) => setFilter('fromFactoryId', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.transfers.col.toFactory}
        <select className={selectClass} value={filters.toFactoryId} onChange={(e) => setFilter('toFactoryId', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.transfers.list.shippedFrom}
        <input type="date" className={selectClass} value={filters.shippedFrom} onChange={(e) => setFilter('shippedFrom', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.transfers.list.shippedTo}
        <input type="date" className={selectClass} value={filters.shippedTo} onChange={(e) => setFilter('shippedTo', e.target.value)} />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" checked={filters.inTransitOnly} onChange={(e) => setFilter('inTransitOnly', e.target.checked)} />
        {t.transfers.list.inTransitOnly}
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || Object.values(filters).some((v) => v !== '' && v !== false);
  const emptyText = error
    ? t.transfers.list.emptyLoadFailed
    : filtered
      ? t.transfers.list.emptyFiltered
      : t.transfers.list.emptyNoData;

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">{t.transfers.list.title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.transfers.list.subtitle}</p>
      </header>

      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.transfers.list.retry}
          </button>
        </div>
      )}

      <div className={CARD}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.transferId}`}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={t.transfers.list.searchPlaceholder}
          emptyText={emptyText}
          filters={filterControls}
        />
      </div>
    </section>
  );
}
