// Tab "Biến động dự báo" của trang Báo cáo (F10, M15 bước B6, US-RPT-04, R4; làm lại 25/11/2026, Q-131, theo bản xem thử đã duyệt): bảng kiểu sheet
// PV_COMPARE. Mỗi dòng là (nhà máy, nguyên liệu); mỗi cột là một LẦN NẠP Forecast (xuyên tháng, không còn ô chọn tháng); có đường biến động (sparkline) cũ → mới,
// cột "So sánh" (%) và "Chênh (kg)" giữa "Bản mới" và "Bản trước", hàng tổng dính TRÊN hàng tiêu đề (AC-RPT-04.8, như bảng Vị thế). Chênh, %, chip "Mới", tổng, lọc "có thay đổi / giảm", sắp xếp,
// phân trang Tất cả / 50 / 20 / 10 và phạm vi nhà máy đều do API xử lý; giao diện chỉ vẽ (AC-RPT-00.10). Tab chỉ đọc: không chọn file chốt (việc đó ở Nạp dữ liệu).
// Dòng giảm: nền đỏ nhạt + ▼ đỏ; dòng tăng: ▲ xanh; luôn có chữ, dấu và mũi tên, không chỉ dựa vào màu.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';
import { countActiveFilters } from '../ui/filterCount';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';
import { MaterialCell } from '../ui/MaterialCell';
import { ALERT_ERROR, FOCUS_RING, INPUT } from '../ui/styles';
import { SummarySub } from '../ui/summary/SummaryRow';
import { getForecastChanges, type ForecastChangesData, type ForecastCompareRow, type ForecastComparison, type ForecastVersion } from './forecastApi';
import { sparkGeometry } from './forecastSparkline';

interface Filters {
  factoryId: string;
  materialGroup: string;
  category: string;
  changedOnly: boolean;
  decreasedOnly: boolean;
}

const NO_FILTERS: Filters = { factoryId: '', materialGroup: '', category: '', changedOnly: false, decreasedOnly: false };
/** Bảng báo cáo mặc định 50 dòng mỗi trang (AC-RPT-00.5). */
const REPORT_QUERY: TableQuery = { ...DEFAULT_TABLE_QUERY, pageSize: '50' };
const TIME_ZONE = 'UTC'; // ngày nghiệp vụ YYYY-MM-DD: fmt.date giữ nguyên ngày, không đổi múi giờ
const SPARK_W = 120;
const SPARK_H = 30;

/** Đường biến động: vẽ từ cũ (trái) sang mới (phải); lần nạp không có dòng thì không có điểm, đường đứt chỗ đó; rê chuột vào chấm hiện ngày nạp, tháng dự báo và kg. */
function Sparkline({ cells, label, empty, describe }: { cells: (number | null)[]; label: string; empty: string; describe(index: number, kg: number): string }) {
  const geo = sparkGeometry(cells, SPARK_W, SPARK_H);
  if (!geo) return <span className="text-fg-muted" title={empty}>—</span>;
  return (
    <svg width={SPARK_W} height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} role="img" aria-label={label} data-sparkline className="block text-primary">
      {geo.path && <path d={geo.path} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />}
      {geo.points.map((p) => (
        <g key={p.index}>
          <title>{describe(p.index, cells[p.index] as number)}</title>
          <circle cx={p.x} cy={p.y} r={p.last ? 2.8 : 1.8} className={p.last ? 'fill-accent' : 'fill-primary'} />
          {/* Vùng rê chuột rộng hơn chấm để dễ trúng; không có số thì không có chấm. */}
          <circle cx={p.x} cy={p.y} r={6} fill="transparent" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Hàng thẻ ngày nạp cuộn ngang (UI-10, AC-RPT-04.9): mỗi lần khung hiện ra (người dùng mở thẻ; thẻ mặc định gập, AC-RPT-04.10) thì cuộn tới cuối, nơi có các ngày mới nhất.
 * Chọn / bỏ chọn ngày không làm đổi bề rộng khung nên giữ nguyên chỗ người dùng đang xem.
 */
function useScrollToNewest() {
  return useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    let hidden = true;
    const observer = new ResizeObserver(() => {
      const nowHidden = el.clientWidth === 0;
      if (hidden && !nowHidden) el.scrollLeft = el.scrollWidth;
      hidden = nowHidden;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
}

export function ForecastChangesTab() {
  const { t, fmt } = useI18n();
  const m = t.reportsForecast;
  const help = useHelp('reports.forecast-compare');
  const versionStrip = useScrollToNewest();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const mRef = useRef(m);
  mRef.current = m;
  const [query, setQuery] = useState<TableQuery>(REPORT_QUERY);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  /** Các lần nạp người dùng chọn tay; null = mặc định của API (6 lần gần nhất). */
  const [chosen, setChosen] = useState<string[] | null>(null);
  /** Bản mới, bản trước người dùng chọn; '' = mặc định của API. */
  const [newVersion, setNewVersion] = useState('');
  const [oldVersion, setOldVersion] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [data, setData] = useState<ForecastChangesData | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Lỗi 400 của cặp so sánh ("Bản mới phải sau bản trước"): hiện cạnh ô chọn, bảng giữ nguyên bản trước đó. */
  const [compareError, setCompareError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = useMemo(
    () =>
      toQueryString(query, {
        ...filters,
        changedOnly: filters.changedOnly || undefined,
        decreasedOnly: filters.decreasedOnly || undefined,
        versions: chosen?.join(','),
        newVersion,
        oldVersion,
      }),
    [query, filters, chosen, newVersion, oldVersion],
  );

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listMaterialCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getForecastChanges(queryString, controller.signal)
      .then((res) => {
        setData(res.data);
        setMeta(res.meta ?? null);
        setCompareError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        if (err instanceof ApiError && err.status === 400 && data !== null) {
          setCompareError(err.message); // chọn sai cặp so sánh hoặc ngày nạp: báo ngay cạnh ô chọn, giữ bảng cũ
          return;
        }
        setData(null);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : mRef.current.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `data` chỉ đọc để biết đã có bảng cũ; không tải lại khi nó đổi
  }, [queryString, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const versions: ForecastVersion[] = data?.versions ?? [];
  const selected = data?.selected ?? [];
  const monthOf = (date: string) => versions.find((v) => v.versionDate === date)?.periodMonth ?? '';
  const dateLabel = (date: string) => fmt.date(date, TIME_ZONE).slice(0, 5);
  /** Cột ngày theo chiều hiển thị: cũ → mới. */
  const columnDates = selected.map((date, i) => ({ date, i })).reverse();
  /** Chú thích chấm: "06/11/2026 · dự báo T11: 1,018 kg". */
  const describePoint = (index: number, kg: number) => `${fmt.date(selected[index], TIME_ZONE)} · ${m.versions.monthTag(monthOf(selected[index]))}: ${fmt.kg(kg)} kg`;
  const versionsOldFirst = [...versions].reverse();
  /** Dòng tóm tắt khi thẻ ngày nạp đang gập (AC-RPT-04.10): lựa chọn hiện tại + hai bản bảng đang so (cũ → mới). */
  const picked = fmt.int(selected.length);
  const versionsSummary = [
    chosen === null ? m.versions.summaryLatest(picked) : selected.length === versions.length ? m.versions.summaryAll(picked) : m.versions.summaryChosen(picked),
    data?.compare ? m.versions.summaryCompare(fmt.date(data.compare.oldVersion, TIME_ZONE), fmt.date(data.compare.newVersion, TIME_ZONE)) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const shownNew = newVersion || data?.compare?.newVersion || '';
  const shownOld = oldVersion || data?.compare?.oldVersion || '';

  /** Bật/tắt một lần nạp; luôn giữ ít nhất 2. Gỡ lần nạp đang là bản mới/bản trước thì cặp đó về mặc định. */
  const toggleVersion = (date: string) => {
    const current = chosen ?? selected;
    const next = current.includes(date) ? current.filter((d) => d !== date) : [...current, date];
    if (next.length < 2) return;
    if (current.includes(date)) {
      if (newVersion === date) setNewVersion('');
      if (oldVersion === date) setOldVersion('');
    }
    setChosen(next);
    setQuery((q) => ({ ...q, page: 1 }));
  };
  const resetVersions = () => {
    setChosen(null);
    setNewVersion('');
    setOldVersion('');
    setQuery((q) => ({ ...q, page: 1 }));
  };
  const allVersions = () => {
    setChosen(versions.map((v) => v.versionDate));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const right = 'text-right whitespace-nowrap';
  const dash = <span className="text-fg-muted">{m.noValue}</span>;
  /** "+200", "−300": chỉ thêm dấu + cho số dương khi hiển thị. */
  const signedKg = (v: number | null) => (v === null ? dash : v > 0 ? `+${fmt.kg(v)}` : fmt.kg(v));
  const cell = (v: number | null) => (v === null ? <span title={m.noValueHint} className="text-fg-muted">{m.noValue}</span> : fmt.kg(v));

  /** Cột "So sánh": chip "Mới" (không %), ▲ xanh, ▼ đỏ, hoặc 0,0% khi không đổi; có chữ và dấu, không chỉ màu. */
  const compareCell = (c: ForecastComparison) => {
    if (c.isNew) return <span title={m.chipNewHint} className="rounded-chip border border-mc-warning-line bg-mc-warning-bg px-1.5 py-0.5 text-xs font-medium text-mc-warning-fg">{m.chipNew}</span>;
    if (c.pct === null) return dash;
    const pct = `${c.pct > 0 ? '+' : ''}${fmt.day1(c.pct)}%`;
    if (c.direction === 'UP') return <span className="inline-flex items-center gap-1 font-medium text-success"><span aria-hidden="true">▲</span>{pct}<span className="sr-only">{m.up}</span></span>;
    if (c.direction === 'DOWN') return <span className="inline-flex items-center gap-1 font-medium text-mc-critical-fg"><span aria-hidden="true">▼</span>{pct}<span className="sr-only">{m.down}</span></span>;
    return <span className="inline-flex items-center gap-1 text-fg-muted">{pct}<span className="sr-only">{m.flat}</span></span>;
  };
  const diffCell = (c: ForecastComparison) => {
    if (c.diffKg === null) return dash;
    const text = signedKg(c.diffKg);
    return c.direction === 'DOWN' ? <span className="font-medium text-mc-critical-fg">{text}</span> : text;
  };

  const compared = new Set([data?.compare?.newVersion, data?.compare?.oldVersion]);
  const activeFilters = countActiveFilters({ factoryId: filters.factoryId, materialGroup: filters.materialGroup, category: filters.category, changedOnly: filters.changedOnly ? 'true' : '', decreasedOnly: filters.decreasedOnly ? 'true' : '' });
  const filtered = query.search.trim() !== '' || activeFilters > 0;
  // Hàng tổng (AC-RPT-04.8): `data.total` server đã tính trên mọi dòng khớp lọc/tìm, không theo trang; giao diện chỉ đặt từng số vào cột (G3).
  // Không có dòng nào thì không vẽ hàng tổng.
  const total = data && data.rows.length > 0 ? data.total : null;
  const sparkline = (cells: (number | null)[]) => <Sparkline cells={cells} label={m.sparkLabel(selected.length)} empty={m.sparkNone} describe={describePoint} />;
  const columns: Column<ForecastCompareRow>[] = [
    {
      key: 'material',
      label: m.col.material,
      sortKey: 'materialCode',
      altSorts: [{ sortKey: 'materialName', label: m.col.materialName }],
      render: (r) => <MaterialCell code={r.materialCode} name={r.materialName} />,
      summary: total && (
        <span className="flex flex-col leading-tight">
          <span>{m.summary.rows(fmt.int(total.rowCount))}</span>
          <SummarySub>
            <span className="text-xs font-normal text-fg-muted">{filtered ? m.summary.filtered : m.summary.all}</span>
          </SummarySub>
        </span>
      ),
      className: 'min-w-48',
    },
    { key: 'group', label: m.col.group, sortKey: 'materialGroup', altSorts: [{ sortKey: 'category', label: m.col.category }], render: (r) => <span className="whitespace-nowrap">{m.groups[r.materialGroup] ?? r.materialGroup}</span> },
    { key: 'factory', label: m.col.factory, sortKey: 'factoryCode', render: (r) => <span className="whitespace-nowrap font-medium">{r.factoryCode}</span> },
    // Cột ngày xếp cũ → mới từ trái sang phải (bản mới nhất sát cột "Biến động"); `i` vẫn là chỉ số trong `cells` (mới nhất trước).
    ...columnDates.map<Column<ForecastCompareRow>>(({ date, i }) => ({
      key: `date:${date}`,
      dynamic: true, // khóa đổi theo lần nạp: không lưu thứ tự, không vào bộ chọn cột (ui/columns/columnPrefs.ts)
      label: dateLabel(date),
      label2: m.col.dateKg(m.versions.monthTag(monthOf(date))),
      sortKey: `date:${date}`,
      render: (r) => cell(r.cells[i]),
      summary: total && cell(total.cells[i]),
      className: right,
      headClassName: compared.has(date) ? 'bg-primary! text-primary-fg!' : undefined,
    })),
    {
      key: 'trend',
      label: m.col.trend,
      label2: m.col.trendHint,
      sortKey: 'trend',
      render: (r) => sparkline(r.cells),
      summary: total && sparkline(total.cells),
    },
    {
      key: 'comparePct',
      label: m.col.comparePct,
      label2: data?.compare ? m.compare.columnHint(dateLabel(data.compare.newVersion), dateLabel(data.compare.oldVersion)) : undefined,
      sortKey: 'comparePct',
      render: (r) => compareCell(r.compare),
      summary: total && compareCell(total.compare),
      className: right,
      headClassName: 'bg-primary! text-primary-fg!',
    },
    {
      key: 'diffKg',
      label: m.col.diffKg,
      label2: m.col.diffHint,
      sortKey: 'diffKg',
      render: (r) => diffCell(r.compare),
      summary: total && diffCell(total.compare),
      className: right,
      headClassName: 'bg-primary! text-primary-fg!',
    },
  ];

  const rowClassName = (r: ForecastCompareRow) => (r.compare.direction === 'DOWN' ? 'odd:bg-mc-critical-bg! even:bg-mc-critical-bg!' : '');

  const all = <option value="">{m.filters.all}</option>;
  const filterControls = (
    <>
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
      <Field label={m.filters.group} className="sm:w-36">
        {(c) => (
          <Select {...c} value={filters.materialGroup} onChange={(e) => setFilter('materialGroup', e.target.value)}>
            {all}
            {Object.entries(m.groups).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={m.filters.category} className="sm:w-48">
        {(c) => (
          <Select {...c} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
            {all}
            {categories.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="filter-check flex items-center gap-2 self-end text-sm text-fg">
        <input type="checkbox" className="size-4 accent-primary" checked={filters.changedOnly} onChange={(e) => setFilter('changedOnly', e.target.checked)} />
        {m.filters.changedOnly}
      </label>
      <label className="filter-check flex items-center gap-2 self-end text-sm text-fg">
        <input type="checkbox" className="size-4 accent-primary" checked={filters.decreasedOnly} onChange={(e) => setFilter('decreasedOnly', e.target.checked)} />
        {m.filters.decreasedOnly}
      </label>
    </>
  );

  const emptyText = error ? m.emptyLoadFailed : filtered ? m.emptyFiltered : m.emptyNoData;
  const versionOption = (v: ForecastVersion) => (
    <option key={v.versionDate} value={v.versionDate}>
      {m.compare.option(fmt.date(v.versionDate, TIME_ZONE), m.versions.monthTag(v.periodMonth))}
    </option>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{m.retry}</Button>
        </div>
      )}

      {versions.length > 0 && (
        <Card
          collapsible
          defaultOpen={false}
          titleToggles
          summary={versionsSummary}
          title={m.versions.title}
          compact
          bodyClassName="flex min-w-0 flex-col gap-1 px-3 pb-2 pt-1"
        >
          {/* UI-10 (AC-RPT-04.9): thẻ ngày một hàng, cuộn ngang trong khung (trang không cuộn ngang); thẻ đang chọn tô đậm. */}
          <div ref={versionStrip} role="group" aria-label={m.versions.groupLabel} className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {versionsOldFirst.map((v) => {
              const on = selected.includes(v.versionDate);
              return (
                <button
                  key={v.versionDate}
                  type="button"
                  aria-pressed={on}
                  title={on && selected.length <= 2 ? m.versions.minHint : m.versions.monthTitle(v.periodMonth)}
                  onClick={() => toggleVersion(v.versionDate)}
                  className={`flex shrink-0 flex-col items-start whitespace-nowrap rounded-control border px-2 py-0.5 text-xs leading-4 max-md:min-h-10 max-md:justify-center ${FOCUS_RING} ${on ? 'border-primary bg-primary font-semibold text-primary-fg' : 'border-line-strong bg-surface text-fg hover:bg-primary-tint'}`}
                >
                  <span className="font-medium">{fmt.date(v.versionDate, TIME_ZONE)}</span>
                  <span className={`font-normal ${on ? 'opacity-85' : 'text-fg-muted'}`}>{m.versions.monthTag(v.periodMonth)}</span>
                </button>
              );
            })}
          </div>
          {/* Một hàng điều khiển: nút chọn nhanh, hai bản đang so và "Cách tính"; màn hẹp thì xuống dòng. */}
          <div className="filter-bar flex flex-wrap items-end gap-x-1.5 gap-y-2">
            <span className="flex gap-2 max-sm:w-full">
              <Button size="sm" onClick={resetVersions}>{m.versions.latest6}</Button>
              <Button size="sm" onClick={allVersions}>{m.versions.all}</Button>
            </span>
            {data?.compare && (
              <>
                <span className="order-1 self-center text-xs font-bold uppercase tracking-wide text-fg-muted">{m.compare.title}</span>
                <label className="order-4 flex items-center gap-1.5 text-xs text-fg-muted max-sm:w-full [&>select]:max-sm:flex-1">
                  {m.compare.newVersion}
                  <select
                    className={`${INPUT} w-auto text-fg`}
                    value={shownNew}
                    aria-invalid={compareError ? true : undefined}
                    onChange={(e) => {
                      setNewVersion(e.target.value);
                      setQuery((q) => ({ ...q, page: 1 }));
                    }}
                  >
                    {versionsOldFirst.map(versionOption)}
                  </select>
                </label>
                <span className="order-3 self-center text-sm max-sm:hidden">{m.compare.with}</span>
                <label className="order-2 flex items-center gap-1.5 text-xs text-fg-muted max-sm:w-full [&>select]:max-sm:flex-1">
                  {m.compare.oldVersion}
                  <select
                    className={`${INPUT} w-auto text-fg`}
                    value={shownOld}
                    aria-invalid={compareError ? true : undefined}
                    onChange={(e) => {
                      setOldVersion(e.target.value);
                      setQuery((q) => ({ ...q, page: 1 }));
                    }}
                  >
                    {versionsOldFirst.map(versionOption)}
                  </select>
                </label>
                <HelpButton help={help} kind="calc" className="order-5 max-sm:order-1 max-sm:ml-auto" />
                {compareError && (
                  <span role="alert" className="order-6 self-center text-sm text-danger-soft-fg">
                    {localizeApiMessage(compareError)}
                  </span>
                )}
              </>
            )}
          </div>
          {data?.compare && <HelpPanel help={help} lines={[m.compare.hint]} />}
        </Card>
      )}

      <DataTable
        toolbarCard
        activeFilterCount={activeFilters}
        columnsId="reports-forecast-changes"
        columns={columns}
        summaryLabel={total ? m.summary.label : undefined}
        rows={data?.rows ?? []}
        rowKey={(r) => `${r.factoryId}|${r.materialId}`}
        rowClassName={rowClassName}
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
