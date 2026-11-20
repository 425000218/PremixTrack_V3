// Tab "Biến động dự báo" của trang Báo cáo (F10, M15 bước B6, US-RPT-04, R4): biểu đồ đường (trục ngang là ngày lập phiên bản, mỗi nhà máy
// một đường) + bảng (phiên bản, nhà máy, nguyên liệu) dùng DataTable. Chênh so bản trước và bản đầu, nhãn "đang dùng" (BR-55), "không có dự báo"
// (BR-79), lọc, tìm, sắp xếp, phân trang Tất cả / 50 / 20 / 10 và phạm vi nhà máy đều do API xử lý; chart tính trên toàn bộ dòng sau lọc.
// Giao diện chỉ hiển thị, không cộng, trừ hay chia (AC-RPT-00.10). Tab chỉ đọc: không có nút chọn file chốt (việc đó ở Nạp dữ liệu).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { listCatalog, listFactoryOptions, type Factory, type Material } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';
import { countActiveFilters } from '../ui/filterCount';
import { MaterialCell } from '../ui/MaterialCell';
import { ALERT_ERROR } from '../ui/styles';
import { hasChartData } from './charts/chartData';
import { TrendLineChart } from './charts/ReportCharts';
import { getForecastChanges, getForecastMonths, type ForecastChangeRow, type ForecastChangesData, type ForecastMonth } from './forecastApi';

interface Filters {
  /** '' = tháng mặc định của API (tháng của ngày chốt). */
  periodMonth: string;
  factoryId: string;
  materialId: string;
  changedOnly: boolean;
}

const NO_FILTERS: Filters = { periodMonth: '', factoryId: '', materialId: '', changedOnly: false };
/** Bảng báo cáo mặc định 50 dòng mỗi trang (AC-RPT-00.5). */
const REPORT_QUERY: TableQuery = { ...DEFAULT_TABLE_QUERY, pageSize: '50' };
const TIME_ZONE = 'UTC'; // ngày nghiệp vụ YYYY-MM-DD: fmt.date giữ nguyên ngày, không đổi múi giờ

/** "2026-11" → "11/2026" (chỉ đổi dạng chữ). */
const monthLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

export function ForecastChangesTab() {
  const { t, fmt } = useI18n();
  const m = t.reportsForecast;
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const mRef = useRef(m);
  mRef.current = m;
  const [query, setQuery] = useState<TableQuery>(REPORT_QUERY);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [months, setMonths] = useState<ForecastMonth[]>([]);
  /** Tháng mặc định (tháng của ngày chốt) do API trả khi bộ lọc tháng để trống: không tính là bộ lọc người dùng bật. */
  const [defaultMonth, setDefaultMonth] = useState<string | null>(null);
  const [data, setData] = useState<ForecastChangesData | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = useMemo(
    () => toQueryString(query, { ...filters, changedOnly: filters.changedOnly || undefined }),
    [query, filters],
  );

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalog('/materials', 'pageSize=all').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
    getForecastMonths().then((r) => setMonths(r.data)).catch(() => setMonths([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getForecastChanges(queryString, controller.signal)
      .then((res) => {
        setData(res.data);
        setMeta(res.meta ?? null);
        if (filters.periodMonth === '') setDefaultMonth(res.data.periodMonth);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setData(null);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : mRef.current.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters.periodMonth đã nằm trong queryString
  }, [queryString, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const nowrap = 'whitespace-nowrap';
  const right = 'text-right whitespace-nowrap';
  const dash = <span className="text-fg-muted">{m.noValue}</span>;
  /** "+200", "−300": chỉ thêm dấu + cho số dương khi hiển thị. */
  const signedKg = (v: number | null) => (v === null ? dash : v > 0 ? `+${fmt.kg(v)}` : fmt.kg(v));
  const signedPct = (v: number | null) => (v === null ? dash : `${v > 0 ? '+' : ''}${fmt.day1(v)}%`);
  const columns: Column<ForecastChangeRow>[] = [
    {
      key: 'version',
      label: m.col.version,
      sortKey: 'version',
      render: (r) => (
        <span className="flex flex-wrap items-center gap-1">
          <span className="whitespace-nowrap">{fmt.date(r.versionDate, TIME_ZONE)}</span>
          {r.inUse !== null && (
            <span title={m.inUseHint} className="rounded-chip border border-line-strong px-1.5 py-0.5 text-xs text-fg-muted">
              {r.inUse === 'SELECTED' ? m.inUseSelected : m.inUseDefault}
            </span>
          )}
        </span>
      ),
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
      key: 'forecastQtyKg',
      label: m.col.forecastKg,
      sortKey: 'forecastQtyKg',
      render: (r) => (r.forecastQtyKg === null ? <span title={m.noForecastHint} className="text-fg-muted">{m.noForecast}</span> : fmt.kg(r.forecastQtyKg)),
      className: right,
    },
    { key: 'diffPrevKg', label: m.col.diffPrevKg, sortKey: 'diffPrevKg', render: (r) => signedKg(r.diffPrevKg), className: right },
    { key: 'diffPrevPct', label: m.col.diffPrevPct, sortKey: 'diffPrevPct', render: (r) => signedPct(r.diffPrevPct), className: right },
    { key: 'diffFirstKg', label: m.col.diffFirstKg, sortKey: 'diffFirstKg', render: (r) => signedKg(r.diffFirstKg), className: right },
    { key: 'diffFirstPct', label: m.col.diffFirstPct, sortKey: 'diffFirstPct', render: (r) => signedPct(r.diffFirstPct), className: right },
  ];

  const all = <option value="">{m.filters.all}</option>;
  const shownMonth = filters.periodMonth || data?.periodMonth || '';
  // Tháng đang xem luôn có trong ô chọn, kể cả khi chưa có dự báo (tháng của ngày chốt, hiện trạng thái rỗng).
  const monthOptions = shownMonth !== '' && !months.some((x) => x.periodMonth === shownMonth) ? [{ periodMonth: shownMonth, versionCount: 0 }, ...months] : months;
  const filterControls = (
    <>
      <Field label={m.filters.month} className="sm:w-44">
        {(c) => (
          <Select {...c} value={shownMonth} onChange={(e) => setFilter('periodMonth', e.target.value)}>
            {monthOptions.map((x) => (
              <option key={x.periodMonth} value={x.periodMonth}>
                {m.monthOption(monthLabel(x.periodMonth), x.versionCount)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.factory} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.factoryId} onChange={(e) => setFilter('factoryId', e.target.value)}>
            {all}
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.material} className="sm:w-48">
        {(c) => (
          <Select {...c} value={filters.materialId} onChange={(e) => setFilter('materialId', e.target.value)}>
            {all}
            {materials.map((mt) => (
              <option key={mt.materialId} value={mt.materialId}>
                {mt.materialCode} · {mt.materialName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="flex min-h-9 items-center gap-2 self-end text-sm text-fg">
        <input type="checkbox" className="size-4 accent-primary" checked={filters.changedOnly} onChange={(e) => setFilter('changedOnly', e.target.checked)} />
        {m.filters.changedOnly}
      </label>
    </>
  );

  // Bộ đếm "Bộ lọc (n)": tháng chỉ tính khi người dùng chọn tháng khác tháng mặc định (tháng của ngày chốt do hệ thống điền).
  const userMonth = filters.periodMonth !== '' && filters.periodMonth !== defaultMonth ? filters.periodMonth : '';
  const countedFilters = { periodMonth: userMonth, factoryId: filters.factoryId, materialId: filters.materialId, changedOnly: filters.changedOnly ? 'true' : '' };
  const filtered = query.search.trim() !== '' || countActiveFilters(countedFilters) > 0;
  const emptyText = error ? m.emptyLoadFailed : filtered ? m.emptyFiltered : m.emptyNoData;
  const periods = data?.chart.periods ?? [];
  const chartRange = periods.length > 0 ? { from: periods[0].key, to: periods[periods.length - 1].key, granularity: 'day' as const } : null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{m.retry}</Button>
        </div>
      )}

      {data && chartRange && hasChartData(data.chart) && <TrendLineChart title={m.chartTitle} chart={data.chart} range={chartRange} connectNulls />}

      <DataTable
        toolbarCard
        activeFilterCount={countActiveFilters(countedFilters)}
        wrap
        columnsId="reports-forecast-changes"
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(r) => `${r.versionDate}|${r.factoryId}|${r.materialId}`}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder={m.searchPlaceholder}
        emptyText={emptyText}
        filters={filterControls}
      />
    </div>
  );
}
