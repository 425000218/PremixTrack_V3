// Màn hình "Điều chuyển (TO)" (plan TASK-TO, US-TO-01, US-TO-02): danh sách theo dòng (số TO, nguyên liệu), lọc, tìm,
// sắp xếp, phân trang Tất cả / 50 / 20 / 10. Chỉ đọc. Lọc, cắt trang và phạm vi nhà máy đều do API xử lý.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions } from '../catalog/catalogApi';
import type { Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, FOCUS_RING } from '../ui/styles';
import { countActiveFilters } from '../ui/filterCount';
import { MaterialCell } from '../ui/MaterialCell';
import { listTransfers, type LineDisplayStatus, type TransferLine } from './transferApi';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { TabPanel, Tabs } from '../ui/Tabs';
import { TransferRequestsTab } from './TransferRequestsTab';
import { searchFromUrl } from '../position/pairLinks';
import { canViewTransferRequests, defaultInTransitOnly, tabFromUrl, type TransferTab } from './transferRequestLogic';

const STATUS_CLASS: Record<LineDisplayStatus, string> = {
  NOT_SHIPPED: 'border border-line-strong bg-surface-muted text-fg',
  IN_TRANSIT: 'border border-primary/40 bg-primary-tint text-primary',
  RECEIVED: 'border border-success/40 bg-success-soft text-success-soft-fg',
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
  return <span className={`rounded-chip px-2 py-0.5 text-xs ${STATUS_CLASS[status]}`}>{t.transfers.status[status]}</span>;
}

/** Bề rộng cột Số TO (cột cố định đầu bảng): số TO dài nhất (HQ/TO/00091246) rộng 113 px ở cỡ chữ 14 px + đệm 24 px = 137 px; 160 px chứa được số TO đến ~17 ký tự. */
const TO_CELL_WIDTH = 160;
const dash = <span className="text-fg-muted">—</span>;

interface Filters {
  status: string;
  fromFactoryId: string;
  toFactoryId: string;
  inTransitOnly: boolean;
  shippedFrom: string;
  shippedTo: string;
}

const NO_FILTERS: Filters = { status: '', fromFactoryId: '', toFactoryId: '', inTransitOnly: false, shippedFrom: '', shippedTo: '' };

/** Tab "Danh sách TO" (tra cứu, chỉ đọc). */
function TransferOrdersTab({ initialSearch = '' }: { initialSearch?: string }) {
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const date = (iso: string | null) => fmt.date(iso, user?.timeZone ?? '');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'transferNumber', search: initialSearch });
  const [filters, setFilters] = useState<Filters>(() => ({ ...NO_FILTERS, inTransitOnly: defaultInTransitOnly(initialSearch) }));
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

  const nowrap = 'whitespace-nowrap';
  const right = 'text-right whitespace-nowrap';
  const columns: Column<TransferLine>[] = [
    {
      key: 'transferNumber',
      label: t.transfers.col.transferNumber,
      sortKey: 'transferNumber',
      pin: TO_CELL_WIDTH,
      render: (r) => (
        <Link className={`inline-flex items-center rounded font-medium text-primary hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`} to={`/transfers/${encodeURIComponent(r.transferNumber)}`}>
          {r.transferNumber}
        </Link>
      ),
    },
    {
      key: 'materialCode',
      label: t.transfers.col.materialCode,
      sortKey: 'materialCode',
      render: (r) => <MaterialCell code={r.materialCode} name={r.materialName} />,
      className: 'min-w-40',
    },
    {
      key: 'route',
      label: t.transfers.col.route,
      sortKey: 'fromFactoryCode',
      altSorts: [{ sortKey: 'toFactoryCode', label: t.transfers.col.toFactory }],
      render: (r) => (
        <span title={`${t.transfers.col.fromFactory}: ${r.fromFactoryCode} → ${t.transfers.col.toFactory}: ${r.toFactoryCode}`}>
          {r.fromFactoryCode} → {r.toFactoryCode}
        </span>
      ),
      className: nowrap,
    },
    {
      key: 'displayStatus',
      label: t.transfers.col.status,
      locked: true,
      render: (r) => (
        <span className="flex items-center gap-1 whitespace-nowrap">
          <StatusBadge status={r.displayStatus} />
          {r.longTransit && (
            <span title={t.transfers.longTransit} aria-label={t.transfers.longTransit} className="rounded-chip border border-warning/40 bg-warning-soft px-1.5 py-0.5 text-xs text-warning-soft-fg">
              <span aria-hidden="true">⚠</span>
            </span>
          )}
        </span>
      ),
    },
    // Ngày xuất và ngày nhận gộp một cột hai dòng (giữ cả hai khóa sắp xếp) để bảng vừa khung 1280px.
    {
      key: 'shippedDate',
      label: t.transfers.col.shippedDate,
      sortKey: 'shippedDate',
      altSorts: [{ sortKey: 'receivedDate', label: t.transfers.col.receivedDate }],
      render: (r) => (
        <div className="flex flex-col leading-tight">
          <span title={t.transfers.col.shippedDate}>{date(r.shippedDate)}</span>
          <span title={t.transfers.col.receivedDate} className="text-xs text-fg-muted">
            {date(r.receivedDate)}
          </span>
        </div>
      ),
      className: nowrap,
    },
    { key: 'transitAgeDays', label: t.transfers.col.transitDays, render: (r) => (r.transitAgeDays === null ? dash : fmt.int(r.transitAgeDays)), className: right, minor: true },
    { key: 'shippedQtyKg', label: t.transfers.col.shippedKg, sortKey: 'shippedQtyKg', render: (r) => fmt.dec(r.shippedQtyKg, 3), className: right },
    { key: 'receivedQtyKg', label: t.transfers.col.receivedKg, sortKey: 'receivedQtyKg', render: (r) => fmt.dec(r.receivedQtyKg, 3), className: right },
  ];

  const filterControls = (
    <>
      <Field label={t.transfers.list.originalStatus} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {ORIGINAL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={t.transfers.col.fromFactory} className="sm:w-24">
        {(c) => (
          <Select {...c} value={filters.fromFactoryId} onChange={(e) => setFilter('fromFactoryId', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={t.transfers.col.toFactory} className="sm:w-24">
        {(c) => (
          <Select {...c} value={filters.toFactoryId} onChange={(e) => setFilter('toFactoryId', e.target.value)}>
          <option value="">{t.transfers.list.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={t.transfers.list.shippedFrom} className="sm:w-36">
        {(c) => <Input {...c} type="date" value={filters.shippedFrom} onChange={(e) => setFilter('shippedFrom', e.target.value)} />}
      </Field>
      <Field label={t.transfers.list.shippedTo} className="sm:w-36">
        {(c) => <Input {...c} type="date" value={filters.shippedTo} onChange={(e) => setFilter('shippedTo', e.target.value)} />}
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm max-md:min-h-10">
        <input type="checkbox" className="size-4 accent-primary" checked={filters.inTransitOnly} onChange={(e) => setFilter('inTransitOnly', e.target.checked)} />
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
    <div className="flex flex-col gap-2">
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.transfers.list.retry}</Button>
        </div>
      )}

      <div>
        <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ ...filters, inTransitOnly: filters.inTransitOnly ? 'true' : '' })}
          wrap
          columnsId="transfers"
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
    </div>
  );
}

/**
 * Màn "Điều chuyển" (US-TO-01, US-SUP-13): tab "Danh sách TO" (tra cứu) và tab "Đề nghị điều chuyển" (F09). Tab đang mở ghi vào URL (?tab=requests,
 * AC-SUP-13.9). Người không có `transfer-request.view` không thấy tab và trang không gọi API đề nghị (AC-SUP-13.10).
 */
export function TransferListPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const canRequests = canViewTransferRequests(user);
  const [params, setParams] = useSearchParams();
  const tab = tabFromUrl(params, canRequests);
  const tr = t.transferRequests;
  // AC-POS-01.37: `?search=` từ chi tiết cặp điền sẵn ô tìm kiếm của tab Danh sách TO; đổi chuỗi trên URL thì dựng lại tab (key) để ô và danh sách theo kịp.
  const urlSearch = searchFromUrl(params);

  function openTab(key: TransferTab) {
    setParams(key === 'orders' ? {} : { tab: key }, { replace: true });
  }

  return (
    <section className="flex flex-col gap-2">
      <PageHeader title={t.transfers.list.title} subtitle={tab === 'requests' ? tr.page.subtitle : t.transfers.list.subtitle} />
      {canRequests && (
        <Tabs
          label={tr.tabs.label}
          idPrefix="to"
          active={tab}
          onChange={openTab}
          tabs={[
            { id: 'orders' as const, label: tr.tabs.orders },
            { id: 'requests' as const, label: tr.tabs.requests },
          ]}
        />
      )}
      {tab === 'requests' ? (
        <TabPanel idPrefix="to" id="requests">
          <TransferRequestsTab />
        </TabPanel>
      ) : canRequests ? (
        <TabPanel idPrefix="to" id="orders">
          <TransferOrdersTab key={urlSearch} initialSearch={urlSearch} />
        </TabPanel>
      ) : (
        <TransferOrdersTab key={urlSearch} initialSearch={urlSearch} />
      )}
    </section>
  );
}
