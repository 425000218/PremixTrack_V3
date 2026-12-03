// Tab "Theo dõi PO" của trang Báo cáo (F10, M15 bước B4, US-RPT-05, R5): bảng tóm tắt theo NCC, biểu đồ đường "PO còn lại qua các ngày chốt"
// theo NCC và bảng chi tiết (PO, nhà máy, nguyên liệu). Tuổi, cờ trễ, phần chưa có lịch, nhóm "Khác" đều do API tính (AC-RPT-00.10);
// giao diện chỉ hiển thị. Lọc, tìm, sắp xếp, phân trang Tất cả / 50 / 20 / 10 và phạm vi nhà máy do API xử lý; mỗi bảng có truy vấn riêng.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, localizeApiMessage, type ApiSuccess, type PageMeta } from '../../api/client';
import { listCatalogOptions, listFactoryOptions, type Factory, type Material, type Supplier } from '../../catalog/catalogApi';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n';
import { listSnapshotDates } from '../../position/positionApi';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../../ui/DataTable';
import { Field, Select } from '../../ui/Field';
import { countActiveFilters } from '../../ui/filterCount';
import { MaterialCell } from '../../ui/MaterialCell';
import { StatusChip } from '../../ui/StatusChip';
import { ALERT_ERROR, ALERT_WARN } from '../../ui/styles';
import { hasChartData } from '../charts/chartData';
import { TrendLineChart } from '../charts/ReportCharts';
import { getPoSuppliers, getPoTracking, type PoSupplierSummaryData, type PoSupplierSummaryRow, type PoTrackingData, type PoTrackingRow } from './poTrackingApi';
import { DateInput } from '../../ui/DateInput';

const REPORT_QUERY: TableQuery = { ...DEFAULT_TABLE_QUERY, pageSize: '50' };

interface Loaded<T> {
  data: T | null;
  meta: PageMeta | null;
  loading: boolean;
  error: ApiError | Error | null;
  reload(): void;
}

/** Tải một báo cáo theo chuỗi truy vấn; truy vấn mới hủy lần tải cũ. 401 để AuthProvider đưa về đăng nhập. */
function useReport<T>(load: (qs: string, signal: AbortSignal) => Promise<ApiSuccess<T>>, queryString: string): Loaded<T> {
  const [state, setState] = useState<Omit<Loaded<T>, 'reload'>>({ data: null, meta: null, loading: false, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    loadRef
      .current(queryString, controller.signal)
      .then((res) => setState({ data: res.data, meta: res.meta ?? null, loading: false, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setState({ data: null, meta: null, loading: false, error: err instanceof Error ? err : new Error(String(err)) });
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);
  return { ...state, reload: () => setReloadKey((k) => k + 1) };
}

/** Bộ lọc dùng chung cho hai bảng và biểu đồ. */
interface Common {
  snapshotDate: string;
  factoryId: string;
}
interface DetailFilters {
  supplierId: string;
  materialId: string;
  onlyLate: boolean;
  onlyUnscheduled: boolean;
  trendFrom: string;
  trendTo: string;
}

const NO_COMMON: Common = { snapshotDate: '', factoryId: '' };
const NO_DETAIL: DetailFilters = { supplierId: '', materialId: '', onlyLate: false, onlyUnscheduled: false, trendFrom: '', trendTo: '' };

export function PoTrackingTab() {
  const { t, fmt } = useI18n();
  const m = t.reportsPo;
  const { user } = useAuth();
  const timeZone = user?.timeZone ?? 'UTC';
  const date = (iso: string | null) => fmt.date(iso, timeZone);

  const [common, setCommon] = useState<Common>(NO_COMMON);
  const [detailFilters, setDetailFilters] = useState<DetailFilters>(NO_DETAIL);
  const [summaryQuery, setSummaryQuery] = useState<TableQuery>(REPORT_QUERY);
  const [detailQuery, setDetailQuery] = useState<TableQuery>(REPORT_QUERY);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [snapshotDates, setSnapshotDates] = useState<string[]>([]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalogOptions('/materials', 'pageSize=all').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
    listCatalogOptions('/suppliers', 'pageSize=all').then((r) => setSuppliers(r.data)).catch(() => setSuppliers([]));
    listSnapshotDates().then(setSnapshotDates).catch(() => setSnapshotDates([]));
  }, []);

  const summaryQs = useMemo(() => toQueryString(summaryQuery, { ...common }), [summaryQuery, common]);
  const detailQs = useMemo(
    () => toQueryString(detailQuery, { ...common, ...detailFilters, onlyLate: detailFilters.onlyLate || undefined, onlyUnscheduled: detailFilters.onlyUnscheduled || undefined }),
    [detailQuery, common, detailFilters],
  );
  const summary = useReport<PoSupplierSummaryData>(getPoSuppliers, summaryQs);
  const detail = useReport<PoTrackingData>(getPoTracking, detailQs);

  const resetPages = () => {
    setSummaryQuery((q) => ({ ...q, page: 1 }));
    setDetailQuery((q) => ({ ...q, page: 1 }));
  };
  const setCommonFilter = <K extends keyof Common>(key: K, value: Common[K]) => {
    setCommon((c) => ({ ...c, [key]: value }));
    resetPages();
  };
  const setDetailFilter = <K extends keyof DetailFilters>(key: K, value: DetailFilters[K]) => {
    setDetailFilters((f) => ({ ...f, [key]: value }));
    setDetailQuery((q) => ({ ...q, page: 1 }));
  };

  const age = (months: number | null, days: number | null) => (months === null || days === null ? '—' : m.age(months, days));
  const nowrap = 'whitespace-nowrap';
  const right = 'text-right whitespace-nowrap';

  const summaryColumns: Column<PoSupplierSummaryRow>[] = [
    {
      key: 'supplier',
      label: m.summaryCol.supplier,
      sortKey: 'supplierCode',
      altSorts: [{ sortKey: 'supplierName', label: m.summaryCol.supplierName }],
      render: (r) => <MaterialCell code={r.supplierCode} name={r.supplierName} />,
      className: 'min-w-40',
    },
    { key: 'poCount', label: m.summaryCol.poCount, sortKey: 'poCount', render: (r) => fmt.int(r.poCount), className: right },
    { key: 'remaining', label: m.summaryCol.remaining, sortKey: 'remainingQtyKg', render: (r) => fmt.kg(r.remainingQtyKg), className: right },
    { key: 'unscheduled', label: m.summaryCol.unscheduled, sortKey: 'unscheduledKg', render: (r) => fmt.kg(r.unscheduledKg), className: right },
    { key: 'latePoCount', label: m.summaryCol.latePoCount, sortKey: 'latePoCount', render: (r) => fmt.int(r.latePoCount), className: right },
    { key: 'oldestLate', label: m.summaryCol.oldestLate, sortKey: 'oldestLate', render: (r) => age(r.oldestLateMonths, r.oldestLateDays), className: nowrap },
  ];

  const detailColumns: Column<PoTrackingRow>[] = [
    {
      key: 'po',
      label: m.col.po,
      sortKey: 'poNumber',
      render: (r) => (
        <span className="whitespace-nowrap">
          {r.poNumber} <span className="text-xs text-fg-muted">{r.docType}</span>
        </span>
      ),
    },
    {
      key: 'supplier',
      label: m.col.supplier,
      sortKey: 'supplierCode',
      altSorts: [{ sortKey: 'supplierName', label: m.col.supplierName }],
      render: (r) => <MaterialCell code={r.supplierCode} name={r.supplierName} />,
      className: 'min-w-40',
    },
    { key: 'factory', label: m.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode, className: nowrap },
    {
      key: 'material',
      label: m.col.material,
      sortKey: 'materialCode',
      altSorts: [{ sortKey: 'materialName', label: m.col.materialName }],
      render: (r) => <MaterialCell code={r.materialCode} name={r.materialName} />,
      className: 'min-w-40',
    },
    {
      key: 'created',
      label: m.col.created,
      sortKey: 'age',
      render: (r) => (
        <span className="flex flex-col whitespace-nowrap">
          {date(r.createdDate)}
          <span className="text-xs text-fg-muted">{age(r.ageMonths, r.ageDays)}</span>
        </span>
      ),
    },
    { key: 'late', label: m.col.late, sortKey: 'late', render: (r) => (r.late ? <StatusChip tone="danger">{m.lateFlag}</StatusChip> : '—'), className: nowrap },
    {
      key: 'ordered',
      label: m.col.ordered,
      sortKey: 'orderedQtyKg',
      altSorts: [{ sortKey: 'receivedQtyKg', label: m.col.receivedSort }],
      render: (r) => (
        <span className="flex flex-col items-end">
          {fmt.kg(r.orderedQtyKg)}
          <span className="text-xs text-fg-muted">{fmt.kg(r.receivedQtyKg)}</span>
        </span>
      ),
      className: right,
    },
    { key: 'remaining', label: m.col.remaining, sortKey: 'remainingQtyKg', render: (r) => fmt.kg(r.remainingQtyKg), className: right },
    {
      key: 'planned',
      label: m.col.planned,
      sortKey: 'plannedAfterKg',
      render: (r) => (
        <span className="flex flex-col items-end gap-1">
          {fmt.kg(r.plannedAfterKg)}
          {r.planExceedsPo && (
            <span title={m.planExceedsTitle}>
              <StatusChip tone="warning">{m.planExceeds}</StatusChip>
            </span>
          )}
        </span>
      ),
      className: right,
    },
    { key: 'unscheduled', label: m.col.unscheduled, sortKey: 'unscheduledKg', render: (r) => fmt.kg(r.unscheduledKg), className: right },
  ];

  const all = <option value="">{m.filters.all}</option>;
  const used = detail.data?.snapshotDate ?? summary.data?.snapshotDate ?? '';
  // Danh sách ngày chốt là các ngày có On Hand; thêm ngày đang dùng nếu chưa có trong đó để ô chọn luôn hiện đúng.
  const dateOptions = used && !snapshotDates.includes(used) ? [used, ...snapshotDates] : snapshotDates;
  const trend = detail.data?.trendRange;

  const commonControls = (
    <>
      <Field label={m.filters.snapshotDate} className="sm:w-40">
        {(c) => (
          <Select {...c} value={common.snapshotDate} onChange={(e) => setCommonFilter('snapshotDate', e.target.value)}>
            <option value="">{m.filters.latest}</option>
            {dateOptions.map((d) => (
              <option key={d} value={d}>
                {date(d)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.factory} className="sm:w-28">
        {(c) => (
          <Select {...c} value={common.factoryId} onChange={(e) => setCommonFilter('factoryId', e.target.value)}>
            {all}
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </>
  );

  const detailControls = (
    <>
      {commonControls}
      <Field label={m.filters.supplier} className="sm:w-48">
        {(c) => (
          <Select {...c} value={detailFilters.supplierId} onChange={(e) => setDetailFilter('supplierId', e.target.value)}>
            {all}
            {suppliers.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.supplierCode} · {s.supplierName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.material} className="sm:w-48">
        {(c) => (
          <Select {...c} value={detailFilters.materialId} onChange={(e) => setDetailFilter('materialId', e.target.value)}>
            {all}
            {materials.map((mt) => (
              <option key={mt.materialId} value={mt.materialId}>
                {mt.materialCode} · {mt.materialName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="filter-check flex items-center gap-2 self-end text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={detailFilters.onlyLate} onChange={(e) => setDetailFilter('onlyLate', e.target.checked)} />
        {m.filters.onlyLate}
      </label>
      <label className="filter-check flex items-center gap-2 self-end text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={detailFilters.onlyUnscheduled} onChange={(e) => setDetailFilter('onlyUnscheduled', e.target.checked)} />
        {m.filters.onlyUnscheduled}
      </label>
    </>
  );

  const notFound = (e: Loaded<unknown>['error']) => e instanceof ApiError && e.status === 404;
  const failure = detail.error ?? summary.error;
  const noSnapshot = notFound(detail.error) || notFound(summary.error);
  const reloadAll = () => {
    summary.reload();
    detail.reload();
  };
  const emptyText = (filtered: boolean, error: Loaded<unknown>['error']) => (error ? m.emptyLoadFailed : filtered ? m.emptyFiltered : m.emptyNoData);
  const detailFiltered = detailQuery.search.trim() !== '' || countActiveFilters({ ...detailFilters, trendFrom: '', trendTo: '' }) > 0 || common.factoryId !== '';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {failure &&
        (noSnapshot ? (
          <div role="alert" className={ALERT_WARN}>
            {m.noSnapshot}
          </div>
        ) : (
          <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
            <span>{localizeApiMessage(failure instanceof ApiError ? failure.message : m.loadFailed)}</span>
            <Button onClick={reloadAll}>{m.retry}</Button>
          </div>
        ))}

      {detail.data && <p className="text-xs text-fg-muted">{m.note(date(detail.data.snapshotDate), date(detail.data.refDate))}</p>}

      <Card collapsible summary={summary.meta ? m.summaryCollapsed(fmt.int(summary.meta.totalItems)) : undefined} title={m.summaryTitle} bodyClassName="p-0">
        <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters(common)}
          wrap
          columnsId="reports-po-suppliers"
          columns={summaryColumns}
          rows={summary.data?.rows ?? []}
          rowKey={(r) => r.supplierId}
          meta={summary.meta}
          query={summaryQuery}
          onQueryChange={setSummaryQuery}
          loading={summary.loading}
          searchPlaceholder={m.searchSummary}
          emptyText={emptyText(summaryQuery.search.trim() !== '' || common.factoryId !== '', summary.error)}
          filters={commonControls}
        />
      </Card>

      <Card collapsible summary={trend ? m.chartCollapsed(date(trend.from), date(trend.to)) : undefined} title={m.chartTitle} bodyClassName="flex flex-col gap-3 p-4">
        <div className="filter-bar flex flex-wrap items-end gap-3 [&_label]:text-xs">
          <Field label={m.filters.trendFrom} className="sm:w-36">
            {(c) => <DateInput {...c} value={detailFilters.trendFrom || trend?.from || ''} onChange={(value) => setDetailFilter('trendFrom', value)} />}
          </Field>
          <Field label={m.filters.trendTo} className="sm:w-36">
            {(c) => <DateInput {...c} value={detailFilters.trendTo || trend?.to || ''} onChange={(value) => setDetailFilter('trendTo', value)} />}
          </Field>
        </div>
        {detail.data && trend && hasChartData(detail.data.chart) ? (
          <TrendLineChart title={m.chartTitle} chart={detail.data.chart} range={{ from: trend.from, to: trend.to, granularity: 'day' }} bySupplier hideTitle />
        ) : (
          !detail.loading && <p className="text-sm text-fg-muted">{m.chartEmpty}</p>
        )}
      </Card>

      <Card title={m.detailTitle} bodyClassName="p-0">
        <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ ...common, ...detailFilters, trendFrom: '', trendTo: '' })}
          wrap
          columnsId="reports-po-tracking"
          columns={detailColumns}
          rows={detail.data?.rows ?? []}
          rowKey={(r) => `${r.poNumber}|${r.factoryId}|${r.materialId}`}
          meta={detail.meta}
          query={detailQuery}
          onQueryChange={setDetailQuery}
          loading={detail.loading}
          searchPlaceholder={m.searchDetail}
          emptyText={emptyText(detailFiltered, detail.error)}
          filters={detailControls}
        />
      </Card>
    </div>
  );
}
