// Màn hình "Bảng điều khiển" (F05, US-VIE-01): số cặp theo mức, ma trận NL (dòng) × NM (cột) tô màu theo mức kèm DOI,
// tồn bị khóa (số cặp, tổng kg; không có tỷ lệ — Q-017), cờ dữ liệu, ngày chốt và lần nạp gần nhất. Chỉ xem.
// Mức và DOI lấy nguyên từ server (kết quả vị thế đã tính); giao diện không tính lại. Bấm ô mức hoặc ô cặp → sang màn hình Vị thế
// (UF-09) với bộ lọc giữ nhà máy, Category, Nhóm. Thanh "dữ liệu cũ" (BR-48, UF-11a) nằm ở đầu trang.
// Chữ qua t, số và ngày giờ qua fmt (US-ALL-04); thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4).
// Hai tab (AC-VIE-01.6): "Tổng quan" (mặc định; có thẻ "Lịch NCC giao" khi có delivery-plan.view, AC-VIE-01.7 → .9) và "Ma trận"; bộ lọc dùng chung.
// Giao diện thương hiệu (M4a, US-ALL-06): thẻ KPI, ô bản đồ nhiệt và chú giải đều có biểu tượng riêng của mức (LevelIcon, cùng bộ với LevelBadge) bên cạnh màu
// và số. Màu mức lấy từ ui/levelStyle.ts (tối đa 3 màu, 02/12/2026): chỉ Nguy cấp đỏ, Cảnh báo vàng; ba mức còn lại ô trung tính.
// Bố cục tab Tổng quan (sửa 02/12/2026: chủ dự án chọn về bố cục trước UI-2, 2A; AC-VIE-01.10, .11, .13 → .15): hàng 6 thẻ KPI (5 mức + Tồn bị khóa)
// → ba cột "Lịch NCC giao" | "Cặp cần xử lý ngay" | "Cơ cấu mức cặp" → dải "Cờ dữ liệu" + "Lần nạp gần nhất" ở cuối.
import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { todayIn } from '../delivery-plans/planView';
import { positionOpenPath } from '../position/pairLinks';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { LEVELS, listSnapshotDates, type AlertLevel, type PositionFlag } from '../position/positionApi';
import { flagChipClass, flagLabel, INFO_FLAGS, LEVEL_CLASS, levelLabel, MATERIAL_GROUPS, useDisplay } from '../position/positionUi';
import { PageHeader } from '../layout/PageHeader';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Select } from '../ui/Field';
import { LevelIcon } from '../ui/LevelBadge';
import { TabPanel, Tabs } from '../ui/Tabs';
import { ALERT_ERROR, CARD, CARD_INTERACTIVE, FOCUS_RING } from '../ui/styles';
import { DASHBOARD_TABS, parseDashboardTab, withDashboardTab } from './dashboardTab';
import { DeliveryScheduleCard } from './DeliveryScheduleCard';
import { LevelShareCard } from './LevelShareCard';
import { UrgentPairsCard } from './UrgentPairsCard';
import { getDashboardSummary, type DashboardSummary, type ImportType, type MatrixCell } from './dashboardApi';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

interface Filters {
  snapshotDate: string;
  factoryId: string;
  category: string;
  materialGroup: string;
}

const NO_FILTERS: Filters = { snapshotDate: '', factoryId: '', category: '', materialGroup: '' };
/** Thứ tự thẻ KPI theo đặc tả 5.5: nặng → nhẹ, "không nhu cầu" cuối (LEVELS của positionApi có thứ tự khác, dùng cho chú giải ma trận). */
const LEVELS_ORDER: readonly AlertLevel[] = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'];
/** Tên loại file nạp: tên riêng của file nguồn, giữ nguyên ở cả hai ngôn ngữ. */
const IMPORT_LABEL: Record<ImportType, string> = {
  ONHAND: 'On Hand',
  MOVEMENT: 'Movement',
  PO_PENDING: 'PO Pending',
  POR: 'PO Receipt',
  TRANSFER: 'TO',
  FORECAST: 'Forecast',
};

/** Lỗi đang hiện: `server` là nguyên văn thông báo của server; null thì hiện chữ của client theo ngôn ngữ đang chọn (dịch lúc vẽ). */
interface Failure {
  server: string | null;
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

/** Thẻ KPI theo mức (AC-VIE-01.13, khôi phục 02/12/2026): thẻ trắng bấm được, ô biểu tượng theo màu mức (LEVEL_CLASS: đỏ, vàng hoặc trung tính) + nhãn + số lớn.
 *  Mức = biểu tượng + chữ (+ màu cho hai mức cảnh báo), không chỉ màu (AC-ALL-06.10, .17). Số do server trả (G3). */
function Tile({ level, label, value, hint }: { level: AlertLevel; label: string; value: string; hint: string }) {
  return (
    <div data-level={level} className={`h-full ${CARD} ${CARD_INTERACTIVE} px-4 py-2.5`}>
      <div className="flex items-center gap-2 text-sm font-semibold text-fg-muted">
        <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-control ${LEVEL_CLASS[level]}`}>
          <LevelIcon level={level} className="size-4" />
        </span>
        <span className="min-w-0">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-fg">{value}</div>
      <div className="text-xs text-fg-muted">{hint}</div>
    </div>
  );
}

/** Thẻ "Tồn bị khóa": cùng khuôn với thẻ mức nhưng không phải mức, nên ô biểu tượng trung tính (không LevelIcon, không màu mức). */
function BlockedTile({ label, value, hint, interactive = false }: { label: string; value: string; hint: string; interactive?: boolean }) {
  return (
    <div className={`h-full ${CARD} ${interactive ? CARD_INTERACTIVE : ''} px-4 py-2.5`}>
      <div className="flex items-center gap-2 text-sm font-semibold text-fg-muted">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-control border border-line bg-surface-muted text-fg">
          <Lock aria-hidden="true" focusable="false" strokeWidth={2.2} className="size-4" />
        </span>
        <span className="min-w-0">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-fg">{value}</div>
      <div className="text-xs text-fg-muted">{hint}</div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { t, fmt, kg, doi, date, dateTime } = useDisplay();
  const d = t.dashboard;
  const matrixHelp = useHelp('dashboard.matrix');
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseDashboardTab(searchParams); // AC-VIE-01.6: tab giữ trên URL như trang Danh mục
  // AC-VIE-01.9: thiếu quyền thì không gắn thẻ lịch, nên không có lời gọi API kế hoạch giao nào; phạm vi nhà máy do server lọc.
  const canViewSchedule = can(user, 'delivery-plan.view');
  const canViewBlocks = can(user, 'block.view');
  const todayIso = todayIn(user?.timeZone ?? 'UTC');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [dates, setDates] = useState<string[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Failure | null>(null);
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
        setError({ server: err instanceof ApiError ? err.message : null });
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

  // Lần nạp gần nhất = mới nhất trong các loại file (chuỗi ISO so sánh được theo thứ tự chữ); chi tiết từng loại ở khung "Lần nạp gần nhất".
  const lastImportAt = (data?.latestImports ?? []).reduce<string | null>((m, l) => (l.lastImportedAt && (!m || l.lastImportedAt > m) ? l.lastImportedAt : m), null);
  const all = t.common.table.all;
  const snapshotDate = data?.snapshotDate ?? null;
  const filterBar = (
    <div className={`${CARD} grid grid-cols-1 gap-3 px-3 py-2 sm:grid-cols-2 lg:grid-cols-4`}>
      <Field label={d.filter.snapshotDate}>
        {(c) => (
          <Select {...c} value={filters.snapshotDate} onChange={(e) => setFilter('snapshotDate', e.target.value)}>
            <option value="">{d.filter.latest(dates[0] ? date(dates[0]) : null)}</option>
            {dates.map((day) => (
              <option key={day} value={day}>
                {date(day)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={d.filter.factory}>
        {(c) => (
          <Select {...c} value={filters.factoryId} onChange={(e) => setFilter('factoryId', e.target.value)}>
            <option value="">{all}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={d.filter.category}>
        {(c) => (
          <Select {...c} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
            <option value="">{all}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={d.filter.group}>
        {(c) => (
          <Select {...c} value={filters.materialGroup} onChange={(e) => setFilter('materialGroup', e.target.value)}>
            <option value="">{all}</option>
            {MATERIAL_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );

  return (
    <section className="flex flex-col gap-3">
      <PageHeader
        title={d.title}
        subtitle={
          data?.hasData ? (
            <span data-testid="dashboard-snapshot">
              {d.snapshot}
              <strong>{date(snapshotDate)}</strong> · {d.totalPairs}
              <strong>{fmt.int(data.summary.total)}</strong>
            </span>
          ) : (
            d.subtitle
          )
        }
        actions={
          data?.hasData && (
            <Tabs
              label={d.tabs.label}
              idPrefix="dashboard"
              active={tab}
              onChange={(next) => setSearchParams(withDashboardTab(searchParams, next), { replace: true })}
              tabs={DASHBOARD_TABS.map((key) => ({ id: key, label: d.tabs[key] }))}
            />
          )
        }
      />

      <StaleDataBanner />

      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          {d.optionsError}
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error.server !== null ? localizeApiMessage(error.server) : d.loadError}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{d.retry}</Button>
        </div>
      )}

      {data && !data.hasData && (
        <div data-testid="dashboard-empty">
          <Card title={d.noSnapshotTitle} band bodyClassName="p-5 text-sm">
            <p className="text-fg-muted">
              {d.noSnapshotNeed}{' '}
              {can(user, 'import.run') ? (
                <>
                  {d.importBefore}
                  <Link className="font-medium text-primary underline" to="/imports">
                    {d.importLink}
                  </Link>
                  {d.importAfter}
                </>
              ) : (
                d.askPlanner
              )}
            </p>
          </Card>
        </div>
      )}

      {data?.hasData && (
        <>
          {filterBar}
          <div aria-busy={loading} className={`flex flex-col gap-4 ${loading ? 'opacity-60' : ''}`}>
            <TabPanel idPrefix="dashboard" id={tab}>
            {tab === 'overview' && (
            <div className="flex flex-col gap-3">
            {/* Hàng 6 thẻ KPI (AC-VIE-01.13): 5 mức (bấm → Vị thế lọc đúng mức) + Tồn bị khóa (số cặp, kg). Hẹp 2 cột, từ sm 3, từ lg 6. */}
            <ul data-testid="dashboard-kpis" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label={d.byLevelLabel}>
              {LEVELS_ORDER.map((level) => (
                <li key={level}>
                  <Link
                    to={`/position?${positionQuery(filters, snapshotDate, { level })}`}
                    className={`block h-full rounded-card ${FOCUS_RING}`}
                    aria-label={d.levelAria(levelLabel(t, level), data.summary.byLevel[level])}
                  >
                    <Tile level={level} label={levelLabel(t, level)} value={fmt.int(data.summary.byLevel[level])} hint={d.pairsUnit(data.summary.byLevel[level])} />
                  </Link>
                </li>
              ))}
              <li data-testid="dashboard-blocked">
                {canViewBlocks ? (
                  <Link to="/blocks" className={`block h-full rounded-card ${FOCUS_RING}`}>
                    <BlockedTile label={d.blocked.title} value={fmt.int(data.summary.blocked.pairs)} hint={d.blocked.hint(kg(data.summary.blocked.kg))} interactive />
                  </Link>
                ) : (
                  <BlockedTile label={d.blocked.title} value={fmt.int(data.summary.blocked.pairs)} hint={d.blocked.hint(kg(data.summary.blocked.kg))} />
                )}
              </li>
            </ul>

            {/* Ba cột (AC-VIE-01.10, .11): Lịch NCC giao | Cặp cần xử lý ngay | Cơ cấu mức cặp; chiều cao theo màn hình, mỗi thẻ cuộn bên trong; dưới lg xếp chồng. */}
            <div
              data-testid="dashboard-columns"
              className={`grid grid-cols-1 gap-3 lg:h-[clamp(22rem,calc(100vh-29rem),44rem)] lg:grid-rows-[minmax(0,1fr)] ${canViewSchedule ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,0.85fr)]' : 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]'}`}
            >
              {canViewSchedule && <DeliveryScheduleCard factoryId={filters.factoryId} todayIso={todayIso} />}
              <UrgentPairsCard urgent={data.urgentPairs} snapshotDate={snapshotDate} viewAllTo={`/position?${positionQuery(filters, snapshotDate)}`} />
              <LevelShareCard shares={data.levelShares} total={data.summary.total} levelTo={(level) => `/position?${positionQuery(filters, snapshotDate, { level })}`} />
            </div>

            {/* Dải cuối (AC-VIE-01.15): cờ dữ liệu và lần nạp gần nhất; chi tiết từng loại file mở lên trên. */}
            <div data-testid="dashboard-footer" className={`${CARD} flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 text-sm`}>
              <div data-testid="dashboard-flags" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{d.flags.title}:</span>
                {data.summary.pairsWithWarnings === 0 ? (
                  <span className="text-fg-muted">{d.flags.none}</span>
                ) : (
                  <>
                    <span>
                      <strong className="tabular-nums">{fmt.int(data.summary.pairsWithWarnings)}</strong> {d.flags.count(data.summary.pairsWithWarnings)}
                    </span>
                    <ul className="flex flex-wrap gap-1">
                      {(Object.entries(data.summary.byWarning) as [PositionFlag, number][])
                        .filter(([flag]) => !INFO_FLAGS.includes(flag))
                        .map(([flag, count]) => (
                          <li key={flag}>
                            <Link
                              className={`inline-flex items-center rounded-chip px-1.5 py-0.5 text-xs hover:underline max-md:min-h-10 max-md:px-3 ${flagChipClass(flag)} ${FOCUS_RING}`}
                              to={`/position?${positionQuery(filters, snapshotDate, { flag })}`}
                            >
                              {flagLabel(t, flag)}: {fmt.int(count)}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </div>
              <details data-testid="dashboard-imports" className="relative">
                <summary className={`cursor-pointer rounded-control text-fg-muted hover:text-fg max-md:min-h-10 max-md:content-center ${FOCUS_RING}`}>
                  <span className="font-semibold text-fg">{d.imports.title}:</span> {lastImportAt ? dateTime(lastImportAt) : d.imports.never}
                </summary>
                <dl aria-label={d.imports.toggle} className={`${CARD} absolute bottom-full z-20 mb-2 grid w-max max-w-[calc(100vw-2rem)] grid-cols-1 gap-x-6 gap-y-1 p-4 text-sm max-sm:left-0 sm:right-0 sm:grid-cols-2`}>
                  {data.latestImports.map((l) => (
                    <div key={l.batchType} className="flex flex-wrap justify-between gap-x-3">
                      <dt className="text-fg-muted">{IMPORT_LABEL[l.batchType]}</dt>
                      <dd className="text-right">
                        {l.latestSnapshotDate ? `${date(l.latestSnapshotDate)} · ` : ''}
                        {l.lastImportedAt ? dateTime(l.lastImportedAt) : d.imports.never}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
            </div>
            )}

            {tab === 'matrix' && (
            <Card title={d.matrix.title} band bodyClassName="p-4" actions={<HelpButton help={matrixHelp} />}>
              <HelpPanel help={matrixHelp} lines={[d.matrix.help]} className="mb-2" />
              {data.matrix.materials.length === 0 ? (
                <p className="text-sm text-fg-muted">{d.matrix.empty}</p>
              ) : (
                <div className="overflow-x-auto" data-testid="dashboard-matrix">
                  <table className="w-full border-separate border-spacing-1 text-sm">
                    <thead>
                      <tr>
                        <th scope="col" className="sticky left-0 z-10 bg-surface-raised p-1 text-left">
                          {d.matrix.material}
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
                          <th scope="row" className="sticky left-0 z-10 min-w-40 bg-surface-raised p-1 text-left font-normal">
                            <span className="font-medium">{m.materialCode}</span>
                            <span className="block max-w-56 truncate text-xs text-fg-muted" title={m.materialName}>
                              {m.materialName}
                            </span>
                          </th>
                          {data.matrix.factories.map((f) => {
                            const c = cellMap.get(`${m.materialId}-${f.factoryId}`);
                            if (!c) {
                              return (
                                <td key={f.factoryId} className="p-1 text-center text-fg-muted" aria-label={d.matrix.notTracked}>
                                  ·
                                </td>
                              );
                            }
                            const problems = c.dataWarnings.filter((w) => !INFO_FLAGS.includes(w));
                            return (
                              <td key={f.factoryId} className="p-0">
                                <Link
                                  to={positionOpenPath(snapshotDate, c.factoryId, c.materialId)}
                                  data-level={c.level}
                                  className={`flex items-center justify-center gap-1 rounded-chip px-1 py-1.5 text-center text-xs font-semibold tabular-nums hover:outline-2 hover:outline-offset-1 hover:outline-primary max-md:min-h-10 ${FOCUS_RING} ${LEVEL_CLASS[c.level]}`}
                                  title={`${m.materialCode} · ${f.factoryCode}: ${levelLabel(t, c.level)}${problems.length ? ` · ${problems.map((p) => flagLabel(t, p)).join(', ')}` : ''}`}
                                  aria-label={d.matrix.cellAria(m.materialCode, f.factoryCode, levelLabel(t, c.level), doi(c.doi))}
                                >
                                  <LevelIcon level={c.level} className="size-3" />
                                  {doi(c.doi)}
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
              <ul className="mt-3 flex flex-wrap gap-2 text-xs" aria-label={d.matrix.legend}>
                {LEVELS.map((l) => (
                  <li key={l} data-level={l} className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 ${LEVEL_CLASS[l]}`}>
                    <LevelIcon level={l} />
                    {levelLabel(t, l)}
                  </li>
                ))}
                <li className="px-2 py-0.5 text-fg-muted">{d.matrix.flagLegend}</li>
              </ul>
            </Card>
            )}
            </TabPanel>
          </div>
        </>
      )}

      {/* Lần tải đầu: khung xương (.skeleton của UI-1) đúng hình bố cục thay cho dòng chữ; chữ "Đang tải" vẫn cho trình đọc màn hình. */}
      {!data && loading && (
        <div data-testid="dashboard-loading" className="flex flex-col gap-3">
          <span className="sr-only">{t.common.loading}</span>
          <div aria-hidden="true" className="skeleton h-24 rounded-card" />
          <div aria-hidden="true" className="skeleton h-80 rounded-card" />
          <div aria-hidden="true" className="skeleton h-10 rounded-card" />
        </div>
      )}
    </section>
  );
}
