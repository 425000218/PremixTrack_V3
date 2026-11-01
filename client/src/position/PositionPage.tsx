// Màn hình "Vị thế" (F04a, US-POS-01, US-VIE-02): mỗi cặp (nhà máy, NL) đang theo dõi một dòng với mức cảnh báo, DOI, tồn khả dụng.
// Lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã, tên NL; sắp xếp; phân trang Tất cả / 50 / 20 / 10 đều do API xử lý SAU khi
// tính. Chỉ xem: nút sửa nhu cầu, khóa, kế hoạch giao thuộc các bước sau. Thanh "dữ liệu cũ" (BR-48) nằm ở đầu trang.
// Chữ hiển thị qua t, số và ngày qua fmt (US-ALL-04); lỗi do chính client sinh giữ dạng "chưa có chữ" trong state rồi dịch lúc vẽ,
// nên đổi ngôn ngữ giữa chừng vẫn đúng. Thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { LEVELS, listPosition, listSnapshotDates, type PositionRow } from './positionApi';
import { FlagChips, FLAG_OPTIONS, flagLabel, levelLabel, LevelBadge, MATERIAL_GROUPS, useDisplay } from './positionUi';

interface Filters {
  snapshotDate: string;
  factoryId: string;
  category: string;
  materialGroup: string;
  level: string;
  flag: string;
}

/** Bộ lọc mở sẵn từ Bảng điều khiển (UF-09): giá trị lạ bị bỏ, server vẫn kiểm lại. */
function filtersFromUrl(params: URLSearchParams): Filters {
  const level = params.get('level') ?? '';
  const flag = params.get('flag') ?? '';
  const group = params.get('materialGroup') ?? '';
  const factoryId = params.get('factoryId') ?? '';
  const date = params.get('snapshotDate') ?? '';
  return {
    snapshotDate: /^d{4}-d{2}-d{2}$/.test(date) ? date : '',
    factoryId: /^d+$/.test(factoryId) ? factoryId : '',
    category: params.get('category') ?? '',
    materialGroup: (MATERIAL_GROUPS as readonly string[]).includes(group) ? group : '',
    level: (LEVELS as readonly string[]).includes(level) ? level : '',
    flag: (FLAG_OPTIONS as readonly string[]).includes(flag) ? flag : '',
  };
}

/** Lỗi đang hiện: `server` là nguyên văn thông báo của server (không dịch); null thì hiện chữ của client theo ngôn ngữ đang chọn. */
interface Failure {
  server: string | null;
}
const failureOf = (err: unknown): Failure => ({ server: err instanceof ApiError ? err.message : null });

export function PositionPage() {
  const { user } = useAuth();
  const { t, kg, doi, date } = useDisplay();
  const [params] = useSearchParams();
  const [dates, setDates] = useState<string[] | null>(null);
  const [optionsError, setOptionsError] = useState(false); // RS-14
  const [datesError, setDatesError] = useState<Failure | null>(null);
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'level' });
  const [filters, setFilters] = useState<Filters>(() => filtersFromUrl(params));
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [rows, setRows] = useState<PositionRow[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDatesError(null);
    listSnapshotDates(controller.signal)
      .then(setDates)
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setDatesError(failureOf(err));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const failed = () => setOptionsError(true);
    listFactoryOptions().then(setFactories).catch(() => (setFactories([]), failed()));
    listMaterialCategories().then(setCategories).catch(() => (setCategories([]), failed()));
  }, []);

  const queryString = useMemo(() => toQueryString(query, { ...filters }), [query, filters]);
  const hasData = dates !== null && dates.length > 0;

  useEffect(() => {
    if (!hasData) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listPosition(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setRows([]);
        setMeta(null);
        setError(failureOf(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, hasData, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const p = t.position.page;
  const effectiveDate = filters.snapshotDate || dates?.[0] || '';
  const detailLink = (r: PositionRow) =>
    `/position/detail?factoryId=${r.factoryId}&materialId=${r.materialId}${effectiveDate ? `&snapshotDate=${effectiveDate}` : ''}`;
  const right = 'text-right';
  const columns: Column<PositionRow>[] = [
    { key: 'factoryCode', label: p.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    {
      key: 'materialCode',
      label: p.col.materialCode,
      sortKey: 'materialCode',
      render: (r) => (
        <Link className="font-medium text-sky-700 hover:underline dark:text-sky-400" to={detailLink(r)}>
          {r.materialCode}
        </Link>
      ),
    },
    { key: 'materialName', label: p.col.materialName, sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'level', label: p.col.level, sortKey: 'level', render: (r) => <LevelBadge level={r.level} /> },
    { key: 'doi', label: p.col.doi, sortKey: 'doi', render: (r) => doi(r.doi), className: right },
    { key: 'stockoutDate', label: p.col.stockoutDate, sortKey: 'stockoutDate', render: (r) => date(r.stockoutDate), className: right },
    { key: 'sohKg', label: p.col.soh, sortKey: 'sohKg', render: (r) => kg(r.sohKg), className: right },
    { key: 'blockedKg', label: p.col.blocked, sortKey: 'blockedKg', render: (r) => kg(r.blockedKg), className: right },
    { key: 'availableKg', label: p.col.available, sortKey: 'availableKg', render: (r) => kg(r.availableKg), className: right },
    { key: 'dailyKg', label: p.col.daily, sortKey: 'dailyKg', render: (r) => kg(r.dailyKg), className: right },
    { key: 'inTransitKg', label: p.col.inTransit, sortKey: 'inTransitKg', render: (r) => kg(r.inTransitKg), className: right },
    { key: 'poPendingKg', label: p.col.poPending, sortKey: 'poPendingKg', render: (r) => kg(r.poPendingKg), className: right },
    { key: 'dataWarnings', label: p.col.flags, render: (r) => <FlagChips flags={r.dataWarnings} poLateAge={r.poLateAge} usageDeviation={r.usageDeviation} /> },
  ];

  const selectClass = `${INPUT} w-auto`;
  const all = t.common.table.all;
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.snapshotDate}
        <select className={selectClass} value={filters.snapshotDate} onChange={(e) => setFilter('snapshotDate', e.target.value)}>
          <option value="">{p.filter.latest(dates?.[0] ? date(dates[0]) : null)}</option>
          {(dates ?? []).map((d) => (
            <option key={d} value={d}>
              {date(d)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.factory}
        <select className={selectClass} value={filters.factoryId} onChange={(e) => setFilter('factoryId', e.target.value)}>
          <option value="">{all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.category}
        <select className={selectClass} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
          <option value="">{all}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.group}
        <select className={selectClass} value={filters.materialGroup} onChange={(e) => setFilter('materialGroup', e.target.value)}>
          <option value="">{all}</option>
          {MATERIAL_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.level}
        <select className={selectClass} value={filters.level} onChange={(e) => setFilter('level', e.target.value)}>
          <option value="">{all}</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {levelLabel(t, l)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {p.filter.flag}
        <select className={selectClass} value={filters.flag} onChange={(e) => setFilter('flag', e.target.value)}>
          <option value="">{all}</option>
          {FLAG_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {flagLabel(t, f)}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || Object.entries(filters).some(([k, v]) => k !== 'snapshotDate' && v !== '');
  const emptyText = error ? p.emptyError : filtered ? p.emptyFiltered : p.emptyNoPairs;

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">{p.title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{p.subtitle}</p>
      </header>

      <StaleDataBanner />

      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          {p.optionsError}
        </div>
      )}
      {datesError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{datesError.server !== null ? localizeApiMessage(datesError.server) : p.datesError}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.position.retry}
          </button>
        </div>
      )}

      {dates !== null && dates.length === 0 && (
        <div className={`${CARD} p-5 text-sm`} data-testid="position-empty">
          <p className="font-semibold">{p.noSnapshotTitle}</p>
          <p className="mt-1 text-slate-600 dark:text-slate-400">
            {p.noSnapshotNeed}{' '}
            {can(user, 'import.run') ? (
              <>
                {p.importBefore}
                <Link className="text-sky-700 hover:underline dark:text-sky-400" to="/imports">
                  {p.importLink}
                </Link>
                {p.importAfter}
              </>
            ) : (
              p.askPlanner
            )}
          </p>
        </div>
      )}

      {hasData && (
        <>
          {error && (
            <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
              <span>{error.server !== null ? localizeApiMessage(error.server) : p.loadError}</span>
              <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
                {t.position.retry}
              </button>
            </div>
          )}
          <div className={CARD}>
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(r) => `${r.factoryId}-${r.materialId}`}
              meta={meta}
              query={query}
              onQueryChange={setQuery}
              loading={loading}
              searchPlaceholder={p.searchPlaceholder}
              emptyText={emptyText}
              filters={filterControls}
            />
          </div>
        </>
      )}
    </section>
  );
}
