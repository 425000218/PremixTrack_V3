// Màn hình "Bảng điều khiển" (F05, US-VIE-01): số cặp theo mức, ma trận NL (dòng) × NM (cột) tô màu theo mức kèm DOI,
// tồn bị khóa (số cặp, tổng kg; không có tỷ lệ — Q-017), cờ dữ liệu, ngày chốt và lần nạp gần nhất. Chỉ xem.
// Mức và DOI lấy nguyên từ server (kết quả vị thế đã tính); giao diện không tính lại. Bấm ô mức hoặc ô cặp → sang màn hình Vị thế
// (UF-09) với bộ lọc giữ nhà máy, Category, Nhóm. Thanh "dữ liệu cũ" (BR-48, UF-11a) nằm ở đầu trang.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { LEVELS, listSnapshotDates, type AlertLevel } from '../position/positionApi';
import { FLAG_LABEL, formatDate, formatDoi, formatKg, INFO_FLAGS, LEVEL_CLASS, LEVEL_LABEL } from '../position/positionUi';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { getDashboardSummary, type DashboardSummary, type ImportType, type MatrixCell } from './dashboardApi';

interface Filters {
  snapshotDate: string;
  factoryId: string;
  category: string;
  materialGroup: string;
}

const NO_FILTERS: Filters = { snapshotDate: '', factoryId: '', category: '', materialGroup: '' };
const GROUPS = ['Premix', 'Ngoài premix'];
/** Thứ tự hiển thị đặc tả 5.5: nặng → nhẹ, "không nhu cầu" cuối. */
const LEVEL_ORDER: readonly AlertLevel[] = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'];
const IMPORT_LABEL: Record<ImportType, string> = {
  ONHAND: 'On Hand',
  MOVEMENT: 'Movement',
  PO_PENDING: 'PO Pending',
  POR: 'PO Receipt',
  TRANSFER: 'TO',
  FORECAST: 'Forecast',
};

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Không tải được Bảng điều khiển');

function formatInstant(iso: string | null, timeZone: string): string {
  if (!iso) return 'Chưa nạp';
  try {
    return new Date(iso).toLocaleString('vi-VN', { timeZone, dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

/** Chuỗi lọc truyền sang màn hình Vị thế (giữ ngày chốt, nhà máy, Category, Nhóm). */
function positionQuery(filters: Filters, snapshotDate: string | null, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  if (filters.factoryId) q.set('factoryId', filters.factoryId);
  if (filters.category) q.set('category', filters.category);
  if (filters.materialGroup) q.set('materialGroup', filters.materialGroup);
  if (snapshotDate) q.set('snapshotDate', snapshotDate);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return q.toString();
}

function Tile({ label, value, hint, className = '' }: { label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className={`rounded-lg px-4 py-3 ${className}`}>
      <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {hint && <div className="text-xs opacity-80">{hint}</div>}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [dates, setDates] = useState<string[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [optionsError, setOptionsError] = useState(false); // RS-14

  useEffect(() => {
    const failed = () => setOptionsError(true);
    listSnapshotDates().then(setDates).catch(() => (setDates([]), failed()));
    listFactoryOptions().then(setFactories).catch(() => (setFactories([]), failed()));
    listMaterialCategories().then(setCategories).catch(() => (setCategories([]), failed()));
  }, []);

  const queryString = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) q.set(k, v);
    return q.toString();
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getDashboardSummary(queryString, controller.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setData(null);
        setError(errorText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const setFilter = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const cellMap = useMemo(() => {
    const map = new Map<string, MatrixCell>();
    for (const c of data?.matrix.cells ?? []) map.set(`${c.materialId}-${c.factoryId}`, c);
    return map;
  }, [data]);

  const selectClass = `${INPUT} w-auto`;
  const snapshotDate = data?.snapshotDate ?? null;
  const filterBar = (
    <div className={`${CARD} flex flex-wrap items-end gap-3 p-3`}>
      <label className="flex flex-col gap-1 text-sm">
        Ngày chốt
        <select className={selectClass} value={filters.snapshotDate} onChange={(e) => setFilter('snapshotDate', e.target.value)}>
          <option value="">Mới nhất{dates[0] ? ` (${formatDate(dates[0])})` : ''}</option>
          {dates.map((d) => (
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
    </div>
  );

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">Bảng điều khiển</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Tổng quan tồn kho theo mức cảnh báo tại ngày chốt. Số liệu lấy từ bảng Vị thế, chỉ xem.
        </p>
      </header>

      <StaleDataBanner />

      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          Không tải được danh sách để lọc (nhà máy, nhóm nguyên liệu). Tải lại trang để thử lại.
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {data && !data.hasData && (
        <div className={`${CARD} p-5 text-sm`} data-testid="dashboard-empty">
          <p className="font-semibold">Chưa có dữ liệu ngày chốt</p>
          <p className="mt-1 text-slate-600 dark:text-slate-400">
            Bảng điều khiển cần bộ 5 file ngày chốt (On Hand, Movement, PO Pending, PO Receipt, TO).{' '}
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

      {data?.hasData && (
        <>
          {filterBar}
          <div aria-busy={loading} className={`flex flex-col gap-4 ${loading ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm" data-testid="dashboard-snapshot">
              <span>
                Ngày chốt: <strong>{formatDate(snapshotDate)}</strong>
              </span>
              <span>
                Tổng số cặp: <strong>{data.summary.total}</strong>
              </span>
            </div>

            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="Số cặp theo mức">
              {LEVEL_ORDER.map((level) => (
                <li key={level}>
                  <Link
                    to={`/position?${positionQuery(filters, snapshotDate, { level })}`}
                    className="block rounded-lg ring-sky-500 focus-visible:outline-none focus-visible:ring-2"
                    aria-label={`${LEVEL_LABEL[level]}: ${data.summary.byLevel[level]} cặp`}
                  >
                    <Tile label={LEVEL_LABEL[level]} value={String(data.summary.byLevel[level])} hint="cặp" className={LEVEL_CLASS[level]} />
                  </Link>
                </li>
              ))}
            </ul>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className={`${CARD} p-4`} data-testid="dashboard-blocked">
                <h2 className="font-semibold">Tồn bị khóa</h2>
                <p className="mt-1 text-sm">
                  <strong className="tabular-nums">{data.summary.blocked.pairs}</strong> cặp ·{' '}
                  <strong className="tabular-nums">{formatKg(data.summary.blocked.kg)}</strong> kg
                </p>
              </div>
              <div className={`${CARD} p-4`} data-testid="dashboard-flags">
                <h2 className="font-semibold">Cờ dữ liệu</h2>
                {data.summary.pairsWithWarnings === 0 ? (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Không có cặp nào có cờ dữ liệu.</p>
                ) : (
                  <>
                    <p className="mt-1 text-sm">
                      <strong className="tabular-nums">{data.summary.pairsWithWarnings}</strong> cặp có cờ dữ liệu
                    </p>
                    <ul className="mt-2 flex flex-wrap gap-1">
                      {(Object.entries(data.summary.byWarning) as [keyof typeof FLAG_LABEL, number][])
                        .filter(([flag]) => !INFO_FLAGS.includes(flag))
                        .map(([flag, count]) => (
                          <li key={flag}>
                            <Link
                              className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-900 hover:underline dark:bg-amber-900/30 dark:text-amber-200"
                              to={`/position?${positionQuery(filters, snapshotDate, { flag })}`}
                            >
                              {FLAG_LABEL[flag]}: {count}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </div>
            </div>

            <div className={`${CARD} p-4`} data-testid="dashboard-imports">
              <h2 className="mb-2 font-semibold">Lần nạp gần nhất</h2>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {data.latestImports.map((l) => (
                  <div key={l.batchType} className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-slate-600 dark:text-slate-400">{IMPORT_LABEL[l.batchType]}</dt>
                    <dd className="text-right">
                      {l.latestSnapshotDate ? `${formatDate(l.latestSnapshotDate)} · ` : ''}
                      {formatInstant(l.lastImportedAt, user?.timeZone ?? 'Asia/Ho_Chi_Minh')}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className={`${CARD} p-4`}>
              <h2 className="font-semibold">Ma trận nguyên liệu × nhà máy</h2>
              <p className="mb-2 text-xs text-slate-600 dark:text-slate-400">
                Màu theo mức, số là DOI (ngày). Nguyên liệu mức nặng nhất ở trên. Bấm một ô để mở chi tiết cặp.
              </p>
              {data.matrix.materials.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">Không có cặp nào khớp bộ lọc.</p>
              ) : (
                <div className="overflow-x-auto" data-testid="dashboard-matrix">
                  <table className="w-full border-separate border-spacing-1 text-sm">
                    <thead>
                      <tr>
                        <th scope="col" className="sticky left-0 z-10 bg-white p-1 text-left dark:bg-slate-900">
                          Nguyên liệu
                        </th>
                        {data.matrix.factories.map((f) => (
                          <th key={f.factoryId} scope="col" className="min-w-16 p-1 text-center" title={f.factoryName ?? undefined}>
                            {f.factoryCode}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.matrix.materials.map((m) => (
                        <tr key={m.materialId}>
                          <th scope="row" className="sticky left-0 z-10 min-w-40 bg-white p-1 text-left font-normal dark:bg-slate-900">
                            <span className="font-medium">{m.materialCode}</span>
                            <span className="block max-w-56 truncate text-xs text-slate-600 dark:text-slate-400" title={m.materialName}>
                              {m.materialName}
                            </span>
                          </th>
                          {data.matrix.factories.map((f) => {
                            const c = cellMap.get(`${m.materialId}-${f.factoryId}`);
                            if (!c) {
                              return (
                                <td key={f.factoryId} className="p-1 text-center text-slate-400" aria-label="Không theo dõi">
                                  ·
                                </td>
                              );
                            }
                            const problems = c.dataWarnings.filter((w) => !INFO_FLAGS.includes(w));
                            return (
                              <td key={f.factoryId} className="p-0">
                                <Link
                                  to={`/position/detail?factoryId=${c.factoryId}&materialId=${c.materialId}${snapshotDate ? `&snapshotDate=${snapshotDate}` : ''}`}
                                  className={`block rounded px-1 py-1.5 text-center text-xs font-semibold tabular-nums hover:ring-2 hover:ring-sky-500 ${LEVEL_CLASS[c.level]}`}
                                  title={`${m.materialCode} · ${f.factoryCode}: ${LEVEL_LABEL[c.level]}${problems.length ? ` · ${problems.map((p) => FLAG_LABEL[p]).join(', ')}` : ''}`}
                                  aria-label={`${m.materialCode} tại ${f.factoryCode}: ${LEVEL_LABEL[c.level]}, DOI ${formatDoi(c.doi)}`}
                                >
                                  {formatDoi(c.doi)}
                                  {problems.length > 0 && <span aria-hidden="true"> ⚑</span>}
                                </Link>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <ul className="mt-3 flex flex-wrap gap-2 text-xs" aria-label="Chú giải màu">
                {LEVELS.map((l) => (
                  <li key={l} className={`rounded px-2 py-0.5 ${LEVEL_CLASS[l]}`}>
                    {LEVEL_LABEL[l]}
                  </li>
                ))}
                <li className="px-2 py-0.5 text-slate-600 dark:text-slate-400">⚑ có cờ dữ liệu</li>
              </ul>
            </div>
          </div>
        </>
      )}

      {!data && loading && <p className="text-sm text-slate-600 dark:text-slate-400">Đang tải…</p>}
    </section>
  );
}
