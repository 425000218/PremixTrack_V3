// Màn hình "Vị thế" (F04a, US-POS-01, US-VIE-02): mỗi cặp (nhà máy, NL) đang theo dõi một dòng với mức cảnh báo, DOI, tồn khả dụng.
// Lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã, tên NL; sắp xếp; phân trang Tất cả / 50 / 20 / 10 đều do API xử lý SAU khi
// tính. Chỉ xem: nút sửa nhu cầu, khóa, kế hoạch giao thuộc các bước sau. Thanh "dữ liệu cũ" (BR-48) nằm ở đầu trang.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { LEVELS, listPosition, listSnapshotDates, type PositionRow } from './positionApi';
import { FlagChips, FLAG_LABEL, FLAG_OPTIONS, formatDate, formatDoi, formatKg, LEVEL_LABEL, LevelBadge } from './positionUi';

interface Filters {
  snapshotDate: string;
  factoryId: string;
  category: string;
  materialGroup: string;
  level: string;
  flag: string;
}

const GROUPS = ['Premix', 'Ngoài premix'];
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
    materialGroup: GROUPS.includes(group) ? group : '',
    level: (LEVELS as readonly string[]).includes(level) ? level : '',
    flag: (FLAG_OPTIONS as readonly string[]).includes(flag) ? flag : '',
  };
}

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

export function PositionPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [dates, setDates] = useState<string[] | null>(null);
  const [optionsError, setOptionsError] = useState(false); // RS-14
  const [datesError, setDatesError] = useState<string | null>(null);
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'level' });
  const [filters, setFilters] = useState<Filters>(() => filtersFromUrl(params));
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [rows, setRows] = useState<PositionRow[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDatesError(null);
    listSnapshotDates(controller.signal)
      .then(setDates)
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setDatesError(errorText(err, 'Không tải được danh sách ngày chốt'));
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
        setError(errorText(err, 'Không tải được bảng vị thế'));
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

  const effectiveDate = filters.snapshotDate || dates?.[0] || '';
  const detailLink = (r: PositionRow) =>
    `/position/detail?factoryId=${r.factoryId}&materialId=${r.materialId}${effectiveDate ? `&snapshotDate=${effectiveDate}` : ''}`;
  const right = 'text-right';
  const columns: Column<PositionRow>[] = [
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode },
    {
      key: 'materialCode',
      label: 'Mã NL',
      sortKey: 'materialCode',
      render: (r) => (
        <Link className="font-medium text-sky-700 hover:underline dark:text-sky-400" to={detailLink(r)}>
          {r.materialCode}
        </Link>
      ),
    },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'level', label: 'Mức', sortKey: 'level', render: (r) => <LevelBadge level={r.level} /> },
    { key: 'doi', label: 'DOI (ngày)', sortKey: 'doi', render: (r) => formatDoi(r.doi), className: right },
    { key: 'stockoutDate', label: 'Ngày hết hàng', sortKey: 'stockoutDate', render: (r) => formatDate(r.stockoutDate), className: right },
    { key: 'sohKg', label: 'SOH (kg)', sortKey: 'sohKg', render: (r) => formatKg(r.sohKg), className: right },
    { key: 'blockedKg', label: 'Khóa (kg)', sortKey: 'blockedKg', render: (r) => formatKg(r.blockedKg), className: right },
    { key: 'availableKg', label: 'Khả dụng (kg)', sortKey: 'availableKg', render: (r) => formatKg(r.availableKg), className: right },
    { key: 'dailyKg', label: 'Tiêu hao/ngày (kg)', sortKey: 'dailyKg', render: (r) => formatKg(r.dailyKg), className: right },
    { key: 'inTransitKg', label: 'Đi đường (kg)', sortKey: 'inTransitKg', render: (r) => formatKg(r.inTransitKg), className: right },
    { key: 'poPendingKg', label: 'PO đang về (kg)', sortKey: 'poPendingKg', render: (r) => formatKg(r.poPendingKg), className: right },
    { key: 'dataWarnings', label: 'Cờ dữ liệu', render: (r) => <FlagChips flags={r.dataWarnings} poLateAge={r.poLateAge} usageDeviation={r.usageDeviation} /> },
  ];

  const selectClass = `${INPUT} w-auto`;
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        Ngày chốt
        <select className={selectClass} value={filters.snapshotDate} onChange={(e) => setFilter('snapshotDate', e.target.value)}>
          <option value="">Mới nhất{dates?.[0] ? ` (${formatDate(dates[0])})` : ''}</option>
          {(dates ?? []).map((d) => (
            <option key={d} value={d}>
              {formatDate(d)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nhà máy
        <select className={selectClass} value={filters.factoryId} onChange={(e) => setFilter('factoryId', e.target.value)}>
          <option value="">Tất cả</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Category
        <select className={selectClass} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
          <option value="">Tất cả</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nhóm
        <select className={selectClass} value={filters.materialGroup} onChange={(e) => setFilter('materialGroup', e.target.value)}>
          <option value="">Tất cả</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Mức
        <select className={selectClass} value={filters.level} onChange={(e) => setFilter('level', e.target.value)}>
          <option value="">Tất cả</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABEL[l]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Cờ dữ liệu
        <select className={selectClass} value={filters.flag} onChange={(e) => setFilter('flag', e.target.value)}>
          <option value="">Tất cả</option>
          {FLAG_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {FLAG_LABEL[f]}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || Object.entries(filters).some(([k, v]) => k !== 'snapshotDate' && v !== '');
  const emptyText = error ? 'Không tải được dữ liệu' : filtered ? 'Không có dòng nào khớp bộ lọc' : 'Không có cặp nào đang theo dõi trong phạm vi của bạn';

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">Vị thế tồn kho</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Mỗi cặp (nhà máy, nguyên liệu) đang theo dõi một dòng, tính tại ngày chốt đã chọn. Chỉ xem.
        </p>
      </header>

      <StaleDataBanner />

      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          Không tải được danh sách để lọc (nhà máy, nhóm nguyên liệu). Tải lại trang để thử lại.
        </div>
      )}
      {datesError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{datesError}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {dates !== null && dates.length === 0 && (
        <div className={`${CARD} p-5 text-sm`} data-testid="position-empty">
          <p className="font-semibold">Chưa có dữ liệu ngày chốt</p>
          <p className="mt-1 text-slate-600 dark:text-slate-400">
            Bảng vị thế cần bộ 5 file ngày chốt (On Hand, Movement, PO Pending, PO Receipt, TO).{' '}
            {can(user, 'import.run') ? (
              <>
                Hãy{' '}
                <Link className="text-sky-700 hover:underline dark:text-sky-400" to="/imports">
                  nạp bộ ngày chốt
                </Link>{' '}
                ở màn hình Nạp dữ liệu.
              </>
            ) : (
              'Hãy nhờ người có quyền nạp dữ liệu (kế hoạch viên) nạp bộ file ngày chốt.'
            )}
          </p>
        </div>
      )}

      {hasData && (
        <>
          {error && (
            <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
              <span>{error}</span>
              <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
                Thử lại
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
              searchPlaceholder="Tìm mã hoặc tên nguyên liệu"
              emptyText={emptyText}
              filters={filterControls}
            />
          </div>
        </>
      )}
    </section>
  );
}
