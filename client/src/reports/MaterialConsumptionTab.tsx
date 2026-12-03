// Tab "Tiêu hao" của trang Báo cáo (F10, M15 bước B5, US-RPT-03, R3): biểu đồ đường tiêu hao mỗi nhà máy một đường (kỳ tháng thêm đường dự báo
// nét đứt) + bảng (kỳ, nhà máy, nguyên liệu) dùng DataTable. Lọc, tìm, sắp xếp, phân trang Tất cả / 50 / 20 / 10, phạm vi nhà máy, tách ngày
// từ MTD (BR-15a), chọn dự báo (BR-55) và % (BR-78) đều do API xử lý; chart tính trên toàn bộ dòng sau lọc nên đổi trang không đổi biểu đồ.
// Giao diện chỉ hiển thị, không cộng, trừ hay chia (AC-RPT-00.10).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { listCatalogOptions, listFactoryOptions, listMaterialCategories, type Factory, type Material } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';
import { countActiveFilters } from '../ui/filterCount';
import { MaterialCell } from '../ui/MaterialCell';
import { ALERT_ERROR } from '../ui/styles';
import { hasChartData, type ReportGranularity } from './charts/chartData';
import { TrendLineChart } from './charts/ReportCharts';
import { getMaterialConsumption, type ConsumptionRow, type MaterialConsumptionData } from './consumptionApi';
import { DateInput } from '../ui/DateInput';

interface Filters {
  from: string;
  to: string;
  granularity: '' | ReportGranularity;
  factoryId: string;
  category: string;
  materialGroup: string;
  materialId: string;
}

const NO_FILTERS: Filters = { from: '', to: '', granularity: '', factoryId: '', category: '', materialGroup: '', materialId: '' };
/** Hai nhóm nguyên liệu theo CSDL (như bảng Vị thế). */
const MATERIAL_GROUPS = ['Premix', 'Ngo\u{00E0}i premix'] as const;
/** Bảng báo cáo mặc định 50 dòng mỗi trang (AC-RPT-00.5). */
const REPORT_QUERY: TableQuery = { ...DEFAULT_TABLE_QUERY, pageSize: '50' };

export function MaterialConsumptionTab() {
  const { t, fmt } = useI18n();
  const m = t.reportsConsumption;
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const mRef = useRef(m);
  mRef.current = m;
  const [query, setQuery] = useState<TableQuery>(REPORT_QUERY);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [data, setData] = useState<MaterialConsumptionData | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = useMemo(() => toQueryString(query, { ...filters }), [query, filters]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listMaterialCategories().then(setCategories).catch(() => setCategories([]));
    listCatalogOptions('/materials', 'pageSize=all').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getMaterialConsumption(queryString, controller.signal)
      .then((res) => {
        setData(res.data);
        setMeta(res.meta ?? null);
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
  }, [queryString, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const nowrap = 'whitespace-nowrap';
  const right = 'text-right whitespace-nowrap';
  const dash = <span className="text-fg-muted">{m.noValue}</span>;
  const columns: Column<ConsumptionRow>[] = [
    {
      key: 'period',
      label: m.col.period,
      sortKey: 'period',
      render: (r) => (
        <span className="flex flex-wrap items-center gap-1">
          <span className="whitespace-nowrap">{r.periodLabel}</span>
          {r.partial && <span className="rounded-chip border border-line-strong px-1.5 py-0.5 text-xs text-fg-muted">{m.partialPeriod}</span>}
          {r.merged && r.mergedFrom && (
            <span title={m.mergedHint} className="rounded-chip border border-line-strong px-1.5 py-0.5 text-xs text-fg-muted">
              {m.merged(fmt.date(r.mergedFrom, 'UTC'))}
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
    { key: 'consumedQtyKg', label: m.col.consumedKg, sortKey: 'consumedQtyKg', render: (r) => fmt.kg(r.consumedQtyKg), className: right },
    { key: 'runDays', label: m.col.runDays, sortKey: 'runDays', render: (r) => fmt.int(r.runDays), className: right },
    { key: 'mtdQtyKg', label: m.col.mtdKg, sortKey: 'mtdQtyKg', render: (r) => fmt.kg(r.mtdQtyKg), className: right },
    { key: 'forecastQtyKg', label: m.col.forecastKg, sortKey: 'forecastQtyKg', render: (r) => (r.forecastQtyKg === null ? dash : fmt.kg(r.forecastQtyKg)), className: right },
    { key: 'forecastPercent', label: m.col.percent, sortKey: 'forecastPercent', render: (r) => (r.forecastPercent === null ? dash : `${fmt.day1(r.forecastPercent)}%`), className: right },
  ];

  const range = data?.range;
  const all = <option value="">{m.filters.all}</option>;
  const filterControls = (
    <>
      <Field label={m.filters.from} className="sm:w-36">
        {(c) => <DateInput {...c} value={filters.from || range?.from || ''} onChange={(value) => setFilter('from', value)} />}
      </Field>
      <Field label={m.filters.to} className="sm:w-36">
        {(c) => <DateInput {...c} value={filters.to || range?.to || ''} onChange={(value) => setFilter('to', value)} />}
      </Field>
      <Field label={m.filters.granularity} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.granularity || range?.granularity || 'week'} onChange={(e) => setFilter('granularity', e.target.value as ReportGranularity)}>
            {(['day', 'week', 'month'] as const).map((g) => (
              <option key={g} value={g}>
                {m.filters.granularityOption[g]}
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
      <Field label={m.filters.category} className="sm:w-32">
        {(c) => (
          <Select {...c} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
            {all}
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.group} className="sm:w-28">
        {(c) => (
          <Select {...c} value={filters.materialGroup} onChange={(e) => setFilter('materialGroup', e.target.value)}>
            {all}
            {MATERIAL_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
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
    </>
  );

  const filtered = query.search.trim() !== '' || countActiveFilters({ factoryId: filters.factoryId, category: filters.category, materialGroup: filters.materialGroup, materialId: filters.materialId }) > 0;
  const emptyText = error ? m.emptyLoadFailed : filtered ? m.emptyFiltered : m.emptyNoData;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{m.retry}</Button>
        </div>
      )}

      {data && hasChartData(data.chart) && <TrendLineChart title={m.chartTitle} chart={data.chart} range={data.range} />}

      <DataTable
        toolbarCard
        activeFilterCount={countActiveFilters(filters)}
        wrap
        columnsId="reports-material-consumption"
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(r) => `${r.periodKey}|${r.factoryId}|${r.materialId}`}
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
