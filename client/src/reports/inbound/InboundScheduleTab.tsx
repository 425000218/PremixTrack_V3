// Tab "Lịch nhập" (R1, F10, US-RPT-01): biểu đồ cột chồng bốn phần mỗi kỳ, ô "PO còn lại", bảng (kỳ, nhà máy, nguồn) có lọc, tìm,
// sắp xếp, phân trang Tất cả / 50 / 20 / 10. Chỉ đọc, không nút sửa (AC-RPT-01.8). Mọi số, tổng, chênh, khối chart đến từ API
// (AC-RPT-00.10): ở đây chỉ định dạng. Biểu đồ không đổi khi đổi trang vì API tính trên toàn bộ dòng sau lọc (AC-RPT-00.5).
import { Boxes } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, localizeApiMessage, type PageMeta } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { can } from '../../auth/authApi';
import { listCatalogOptions, listFactoryOptions, type Factory, type Material, type Supplier } from '../../catalog/catalogApi';
import { weekLinkPath } from '../../delivery-plans/weekLink';
import { useI18n } from '../../i18n';
import { useCollapsibleOpen } from '../../layout/fullscreenContext';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../../ui/DataTable';
import { Field, Select } from '../../ui/Field';
import { countActiveFilters } from '../../ui/filterCount';
import { ALERT_ERROR, FOCUS_RING } from '../../ui/styles';
import { StackedBarChart } from '../charts/ReportCharts';
import { hasChartData, type ReportChartData } from '../charts/chartData';
import { getInboundSchedule, type InboundScheduleReport, type InboundScheduleRow } from './inboundApi';
import { DateInput } from '../../ui/DateInput';

interface Filters {
  from: string;
  to: string;
  granularity: string;
  factoryId: string;
  sourceType: string;
  supplierId: string;
  materialId: string;
}

const NO_FILTERS: Filters = { from: '', to: '', granularity: '', factoryId: '', sourceType: '', supplierId: '', materialId: '' };
const dash = <span className="text-fg-muted">—</span>;
const right = 'text-right whitespace-nowrap tabular-nums';

export interface InboundScheduleTabProps {
  /** Tab "Theo dõi PO" đã có thì hiện liên kết sang đó (AC-RPT-01.1); chưa có thì không hiện (không để liên kết cụt). */
  onOpenPoTab?: () => void;
}

export function InboundScheduleTab({ onOpenPoTab }: InboundScheduleTabProps) {
  const { t, fmt } = useI18n();
  const tr = t.reportsInbound;
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const timeZone = user?.timeZone ?? 'UTC';
  const date = (iso: string | null) => fmt.date(iso, timeZone);
  const canOpenPlan = can(user, 'delivery-plan.view');

  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, pageSize: '50' });
  const [chartOpen, setChartOpen] = useCollapsibleOpen();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [report, setReport] = useState<InboundScheduleReport | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = useMemo(() => toQueryString(query, { ...filters }), [query, filters]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalogOptions('/suppliers', 'pageSize=all').then((r) => setSuppliers(r.data)).catch(() => setSuppliers([]));
    listCatalogOptions('/materials', 'pageSize=all').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getInboundSchedule(queryString, controller.signal)
      .then((res) => {
        setReport(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setReport(null);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : tRef.current.reportsInbound.loadFailed);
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

  const rows = report?.rows ?? [];
  const sign = (v: number) => (v > 0 ? `+${fmt.kg(v)}` : fmt.kg(v));
  const columns: Column<InboundScheduleRow>[] = [
    {
      key: 'period',
      label: tr.col.period,
      sortKey: 'period',
      render: (r) => (
        <span className="whitespace-nowrap">
          {r.periodLabel}
          {r.periodPartial && <span className="ml-1 rounded-chip border border-warning/40 bg-warning-soft px-1.5 py-0.5 text-xs text-warning-soft-fg">{tr.periodPartial}</span>}
        </span>
      ),
      locked: true,
    },
    { key: 'factoryCode', label: tr.col.factory, sortKey: 'factoryCode', render: (r) => <span title={r.factoryName ?? undefined}>{r.factoryCode}</span>, className: 'whitespace-nowrap' },
    { key: 'sourceType', label: tr.col.sourceType, sortKey: 'sourceType', render: (r) => tr.sourceType[r.sourceType], className: 'whitespace-nowrap' },
    {
      key: 'sourceCode',
      label: tr.col.source,
      sortKey: 'sourceCode',
      className: 'min-w-40',
      render: (r) => {
        const label = (
          <>
            <span className="font-medium">{r.sourceCode}</span>
            {r.sourceName && <span className="text-fg-muted"> · {r.sourceName}</span>}
          </>
        );
        // AC-RPT-01.8: dòng NCC kỳ tuần mở Kế hoạch giao đúng nhà máy và tuần đó; không có quyền xem kế hoạch thì dòng không bấm được.
        if (r.sourceType === 'SUPPLIER' && report?.range.granularity === 'week' && canOpenPlan) {
          return (
            <Link
              to={weekLinkPath(r.factoryId, r.periodKey)}
              aria-label={tr.openPlan(r.factoryCode, r.periodLabel)}
              className={`inline-flex items-center rounded text-primary hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`}
            >
              <span>{label}</span>
            </Link>
          );
        }
        return label;
      },
    },
    { key: 'plannedToSnapshotKg', label: tr.col.planned, sortKey: 'plannedToSnapshotKg', render: (r) => (r.sourceType === 'SUPPLIER' ? fmt.kg(r.plannedToSnapshotKg) : dash), className: right },
    { key: 'receivedKg', label: tr.col.received, sortKey: 'receivedKg', render: (r) => fmt.kg(r.receivedKg), className: right },
    { key: 'diffKg', label: tr.col.diff, sortKey: 'diffKg', render: (r) => (r.diffKg === null ? dash : sign(r.diffKg)), className: right },
    { key: 'expectedAfterSnapshotKg', label: tr.col.expected, sortKey: 'expectedAfterSnapshotKg', render: (r) => fmt.kg(r.expectedAfterSnapshotKg), className: right },
    { key: 'totalInboundKg', label: tr.col.total, sortKey: 'totalInboundKg', render: (r) => <span className="font-semibold">{fmt.kg(r.totalInboundKg)}</span>, className: right },
    { key: 'internalShippedKg', label: tr.col.shipped, sortKey: 'internalShippedKg', render: (r) => fmt.kg(r.internalShippedKg), className: right, minor: true },
  ];

  const filterControls = (
    <>
      <Field label={tr.filter.from} className="sm:w-36">
        {(c) => <DateInput {...c} value={filters.from} onChange={(value) => setFilter('from', value)} />}
      </Field>
      <Field label={tr.filter.to} className="sm:w-36">
        {(c) => <DateInput {...c} value={filters.to} onChange={(value) => setFilter('to', value)} />}
      </Field>
      <Field label={tr.filter.granularity} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.granularity} onChange={(e) => setFilter('granularity', e.target.value)}>
            <option value="">{report ? tr.granularity[report.range.granularity] : tr.filter.all}</option>
            {(['day', 'week', 'month'] as const).map((g) => (
              <option key={g} value={g}>
                {tr.granularity[g]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={tr.filter.factory} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.factoryId} onChange={(e) => setFilter('factoryId', e.target.value)}>
            <option value="">{tr.filter.all}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={tr.filter.sourceType} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.sourceType} onChange={(e) => setFilter('sourceType', e.target.value)}>
            <option value="">{tr.filter.all}</option>
            <option value="SUPPLIER">{tr.sourceType.SUPPLIER}</option>
            <option value="INTERNAL">{tr.sourceType.INTERNAL}</option>
          </Select>
        )}
      </Field>
      <Field label={tr.filter.supplier} className="sm:w-40">
        {(c) => (
          <Select {...c} value={filters.supplierId} onChange={(e) => setFilter('supplierId', e.target.value)}>
            <option value="">{tr.filter.all}</option>
            {suppliers.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.supplierCode} · {s.supplierName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={tr.filter.material} className="sm:w-44">
        {(c) => (
          <Select {...c} value={filters.materialId} onChange={(e) => setFilter('materialId', e.target.value)}>
            <option value="">{tr.filter.all}</option>
            {materials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.materialCode} · {m.materialName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button
        className="self-end"
        onClick={() => {
          setFilters(NO_FILTERS);
          setQuery((q) => ({ ...q, page: 1, search: '' }));
        }}
      >
        {tr.filter.reset}
      </Button>
    </>
  );

  const filtered = query.search.trim() !== '' || countActiveFilters(filters) > 0;
  // Chữ chuỗi của biểu đồ lấy theo ngôn ngữ giao diện (khóa chuỗi do API đặt); khóa lạ giữ nhãn API.
  const chart: ReportChartData | null = report
    ? { ...report.chart, series: report.chart.series.map((s) => ({ key: s.key, label: tr.series[s.key] ?? s.label })) }
    : null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{tr.retry}</Button>
        </div>
      )}

      {report && (
        <>
          <div className={`grid gap-3 ${chartOpen ? 'md:grid-cols-[minmax(0,1fr)_16rem]' : ''}`}>
            <Card
              collapsible
              open={chartOpen}
              onOpenChange={setChartOpen}
              summary={tr.collapsed(fmt.kg(report.poRemainingKg), date(report.range.from), date(report.range.to))}
              title={tr.chartTitle}
              bodyClassName="p-4"
              busy={loading}
            >
              {hasChartData(chart) && chart ? (
                <StackedBarChart title={tr.chartTitle} chart={chart} range={report.range} hideTitle />
              ) : (
                <p className="py-8 text-center text-sm text-fg-muted">{tr.emptyTitle}</p>
              )}
              <p className="mt-2 text-xs text-fg-muted">{report.snapshotDate ? tr.note(date(report.snapshotDate)) : tr.noteNoSnapshot}</p>
            </Card>
            {/* Thu gọn biểu đồ thì ẩn luôn ô PO còn lại bên cạnh; số kg đã nằm trong dòng tóm tắt (AC-ALL-06.34). */}
            <div className="flex flex-col gap-2" hidden={!chartOpen}>
              <div className="flex items-center gap-3 rounded-card border border-line bg-surface-raised p-4 shadow-card">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary">
                  <Boxes aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{report.snapshotDate ? tr.poRemaining(date(report.snapshotDate)) : tr.poRemaining('—')}</p>
                  <p className="text-xl font-bold tabular-nums leading-tight">{fmt.kg(report.poRemainingKg)} kg</p>
                  {onOpenPoTab && (
                    <button type="button" onClick={onOpenPoTab} className={`rounded text-xs text-primary hover:underline ${FOCUS_RING}`}>
                      {tr.poRemainingLink}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-fg-muted">{tr.rangeShown(date(report.range.from), date(report.range.to), tr.granularity[report.range.granularity].toLowerCase())}</p>
            </div>
          </div>
        </>
      )}

      <DataTable
        toolbarCard
        activeFilterCount={countActiveFilters(filters)}
        wrap
        columnsId="reports-inbound"
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.periodKey}|${r.factoryId}|${r.sourceType}|${r.sourceId}`}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder={tr.searchPlaceholder}
        emptyText={error ? tr.loadFailed : filtered ? tr.emptyFiltered : tr.emptyTitle}
        filters={filterControls}
      />
    </div>
  );
}
