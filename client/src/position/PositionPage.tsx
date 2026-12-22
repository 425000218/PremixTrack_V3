// Màn hình "Vị thế" (F04a, US-POS-01, US-VIE-02): mỗi cặp (nhà máy, NL) đang theo dõi một dòng với mức cảnh báo, DOI, tồn khả dụng.
// Lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã, tên NL; sắp xếp; phân trang Tất cả / 50 / 20 / 10 đều do API xử lý SAU khi
// tính. Thanh lọc hiện sẵn Tìm kiếm, Ngày chốt, Nhà máy, Mức; Category, Nhóm, Cờ nằm sau nút "Lọc thêm (n)" (AC-POS-01.78). Chỉ xem: nút sửa nhu cầu, khóa, kế hoạch giao thuộc các bước sau. Thanh "dữ liệu cũ" (BR-48) nằm ở đầu trang.
// Chữ hiển thị qua t, số và ngày qua fmt (US-ALL-04); lỗi do chính client sinh giữ dạng "chưa có chữ" trong state rồi dịch lúc vẽ,
// nên đổi ngôn ngữ giữa chừng vẫn đúng. Thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { can } from '../auth/authApi';
import { listFactoryOptions, listMaterialCategories, type Factory } from '../catalog/catalogApi';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Button } from '../ui/Button';
import { Drawer } from '../ui/Drawer';
import { stepIndex } from '../ui/drawerKeys';
import { PageHeader } from '../layout/PageHeader';
import { Card } from '../ui/Card';
import { countActiveFilters } from '../ui/filterCount';
import { LevelStrip, StripStat, StripToggle } from '../ui/LevelStrip';
import { LEVELS, parseLevels } from '../ui/levelStyle';
import { MoreFilters } from '../ui/MoreFilters';
import { MultiSelect } from '../ui/MultiSelect';
import { Skeleton } from '../ui/Skeleton';
import { getDashboardSummary, type DashboardSummary } from '../dashboard/dashboardApi';
import { Field, Select } from '../ui/Field';
import { ALERT_ERROR, BUTTON, FOCUS_RING } from '../ui/styles';
import { SummarySub } from '../ui/summary/SummaryRow';
import { PositionDetailBody } from './PositionDetailBody';
import { dateOrEmpty, idOrEmpty, jumpOrNull, openParamOf, parseOpenParam, withoutJump } from './pairLinks';
import { exportColumnsOf, exportPosition, getPositionSummary, listPosition, listSnapshotDates, type PositionListRow as PositionRow, type PositionSummary } from './positionApi';
import { snapshotMonths, levelStripeClass, manualFileText } from './positionColumns';
import { CoverCell, DailyCell, Delivery7dCell, DoiCell, FLAG_OPTIONS, flagLabel, ForecastCell, InTransitCell, levelLabel, LevelFlagsCell, MATERIAL_CELL_WIDTH, MaterialCell, MATERIAL_GROUPS, MtdCell, OrderByCell, SohCell, SupplyKgCell, useDisplay } from './positionUi';

interface Filters {
  snapshotDate: string;
  factoryId: string;
  category: string;
  materialGroup: string;
  /** Các mức đang lọc, cách nhau dấu phẩy ('' = mọi mức), đúng dạng tham số `level` của API (AC-POS-01.72). */
  level: string;
  flag: string;
  /** 'true': chỉ cặp có tồn khóa (AC-POS-01.73); '' = không lọc. */
  blocked: string;
}

/**
 * Bộ lọc mở sẵn từ Bảng điều khiển (UF-09): giá trị lạ bị bỏ, server vẫn kiểm lại. `level`, `blocked` đọc lại mỗi khi URL đổi (URL là nơi
 * giữ hai lựa chọn này, F5 và Back không mất); các ô còn lại chỉ lấy một lần lúc mở trang.
 */
function filtersFromUrl(params: URLSearchParams): Filters {
  const flag = params.get('flag') ?? '';
  const group = params.get('materialGroup') ?? '';
  const factoryId = params.get('factoryId') ?? '';
  return {
    snapshotDate: dateOrEmpty(params.get('snapshotDate')),
    factoryId: idOrEmpty(factoryId),
    category: params.get('category') ?? '',
    materialGroup: (MATERIAL_GROUPS as readonly string[]).includes(group) ? group : '',
    level: parseLevels(params.get('level')).join(','),
    flag: (FLAG_OPTIONS as readonly string[]).includes(flag) ? flag : '',
    blocked: params.get('blocked') === 'true' ? 'true' : '',
  };
}

/** Lỗi đang hiện: `server` là nguyên văn thông báo của server (không dịch); null thì hiện chữ của client theo ngôn ngữ đang chọn. */
interface Failure {
  server: string | null;
}
const failureOf = (err: unknown): Failure => ({ server: err instanceof ApiError ? err.message : null });

export function PositionPage() {
  const { user } = useAuth();
  const { t, fmt, kg, doi, date } = useDisplay();
  const [params, setParams] = useSearchParams();
  const [dates, setDates] = useState<string[] | null>(null);
  const [optionsError, setOptionsError] = useState(false); // RS-14
  const [datesError, setDatesError] = useState<Failure | null>(null);
  // Mặc định sắp theo nhà máy, cùng nhà máy theo mã NL (AC-POS-01.71, chủ dự án duyệt 27/11/2026; trước đó: mức nặng trước).
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'factoryCode' });
  const [picked, setPicked] = useState<Filters>(() => filtersFromUrl(params));
  const { level: urlLevel, blocked: urlBlocked } = filtersFromUrl(params);
  const filters = useMemo<Filters>(() => ({ ...picked, level: urlLevel, blocked: urlBlocked }), [picked, urlLevel, urlBlocked]);
  const levels = parseLevels(filters.level);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [rows, setRows] = useState<PositionRow[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true); // true từ lần vẽ đầu: bảng hiện khung chờ, không nháy dòng "chưa có cặp"
  const [error, setError] = useState<Failure | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Cặp đang mở ở khung trượt nằm trên URL (`open=<factoryId>-<materialId>`, AC-POS-01.22): đi sang Kế hoạch giao rồi Back, hoặc F5, vẫn đúng cặp.
  const openPair = useMemo(() => parseOpenParam(params.get('open')), [params]);
  const [loadedTitle, setLoadedTitle] = useState<{ id: string; title: string } | null>(null); // tên cặp khi cặp không nằm trong trang đang hiện
  const tableRef = useRef<HTMLDivElement>(null);
  const { language } = useI18n();
  const [visibleKeys, setVisibleKeys] = useState<string[]>([]); // cột đang hiện của bảng, để file Excel có đúng các cột đó
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<Failure | null>(null);
  const [exportedName, setExportedName] = useState<string | null>(null);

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

  // Số trên dải thẻ mức: lấy từ GET /dashboard/summary (server đã đếm theo mức; UI không đếm lại, G3). Chỉ theo ngày chốt, nhà máy,
  // Category, Nhóm: không theo Mức, Cờ, ô tìm, để các thẻ giữ nguyên số khi đang lọc một mức. Lỗi hoặc không có quyền dashboard.view → thẻ hiện "—".
  const canSummary = can(user, 'dashboard.view');
  const summaryQuery = useMemo(() => {
    const q = new URLSearchParams();
    for (const k of ['snapshotDate', 'factoryId', 'category', 'materialGroup'] as const) if (filters[k]) q.set(k, filters[k]);
    return q.toString();
  }, [filters]);
  const [summary, setSummary] = useState<DashboardSummary['summary'] | null>(null);
  // Chuỗi truy vấn (kèm lần thử lại) đã có kết quả hoặc đã lỗi: khác chuỗi hiện tại nghĩa là đang tải (AC-POS-01.79).
  const [summaryDone, setSummaryDone] = useState('');
  const summaryRequest = `${reloadKey}:${summaryQuery}`;
  useEffect(() => {
    if (!hasData || !canSummary) return;
    const controller = new AbortController();
    getDashboardSummary(summaryQuery, controller.signal)
      .then((res) => setSummary(res.summary))
      .catch(() => {
        if (!controller.signal.aborted) setSummary(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSummaryDone(`${reloadKey}:${summaryQuery}`);
      });
    return () => controller.abort();
  }, [summaryQuery, hasData, canSummary, reloadKey]);

  // Hàng tổng (AC-POS-01.70): GET /position/summary cùng bộ lọc và ô tìm của bảng, tính trên MỌI dòng khớp ở server (G3); đổi trang,
  // sắp xếp không tải lại. Đang tải thì ô là khung chờ; lỗi thì hàng tổng hiện "—" (bảng vẫn dùng được).
  const totalsQuery = useMemo(() => toQueryString({ ...DEFAULT_TABLE_QUERY, search: query.search }, { ...filters }), [query.search, filters]);
  const [totals, setTotals] = useState<PositionSummary | null>(null);
  const [totalsDone, setTotalsDone] = useState('');
  const totalsRequest = `${reloadKey}:${totalsQuery}`;
  useEffect(() => {
    if (!hasData) return;
    const controller = new AbortController();
    getPositionSummary(totalsQuery, controller.signal)
      .then(setTotals)
      .catch(() => {
        if (!controller.signal.aborted) setTotals(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setTotalsDone(`${reloadKey}:${totalsQuery}`);
      });
    return () => controller.abort();
  }, [totalsQuery, hasData, reloadKey]);

  /** Đổi một bộ lọc thì về trang 1. */
  const setFilter = <K extends Exclude<keyof Filters, 'level' | 'blocked'>>(key: K, value: Filters[K]) => {
    setPicked((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };
  /** Mức và "Có tồn khóa" ghi lên URL (THAY mục lịch sử như `open`), rỗng thì gỡ tham số (AC-POS-01.72, .73). */
  const setUrlFilter = (key: 'level' | 'blocked', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const p = t.position.page;
  const dd = t.position.detail;
  const effectiveDate = filters.snapshotDate || dates?.[0] || '';
  const detailLink = (r: PositionRow) =>
    `/position/detail?factoryId=${r.factoryId}&materialId=${r.materialId}${effectiveDate ? `&snapshotDate=${effectiveDate}` : ''}`;
  const rowId = (r: PositionRow) => `${r.factoryId}-${r.materialId}`;
  const selectedId = openPair ? openParamOf(openPair.factoryId, openPair.materialId) : null;
  const selectedIndex = selectedId ? rows.findIndex((r) => rowId(r) === selectedId) : -1;
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  /** Mở hoặc đóng khung bằng cách THAY `open` trên URL (không thêm mục lịch sử: nút Back về đúng trang trước đó). */
  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('open', id);
    else next.delete('open');
    next.delete('jump'); // `jump` chỉ thuộc cặp vừa quay về, không theo sang cặp khác
    setParams(next, { replace: true });
  };
  /** Alt+↑/↓ hoặc nút trước/sau trong panel: đổi sang dòng kế trong trang đang hiện (không tự đổi trang). Cặp ngoài trang thì không có dòng kế. */
  const moveSelection = (step: -1 | 1) => {
    if (selectedIndex < 0) return;
    const next = rows[stepIndex(rows.length, selectedIndex, step)];
    if (next) setOpen(rowId(next));
  };
  // Đổi dòng bằng phím thì cuộn bảng phía sau để dòng đang chọn luôn thấy được.
  useEffect(() => {
    if (selectedId) tableRef.current?.querySelector(`tr[data-row-key="${selectedId}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  /** US-POS-03: server dựng file từ CÙNG bộ lọc, ô tìm, cách sắp xếp (mọi trang) và các cột đang hiện; lỗi thì không có file nào được tải. */
  async function doExport() {
    setExportError(null);
    setExportedName(null);
    setExporting(true);
    try {
      setExportedName(await exportPosition(queryString, exportColumnsOf(visibleKeys), language));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setExportError(failureOf(err));
    } finally {
      setExporting(false);
    }
  }
  const canExport = hasData && !loading && !error && !exporting && (meta?.totalItems ?? 0) > 0;
  const mo = snapshotMonths(effectiveDate);
  const h = p.col.head;
  const kgOf = (m: number | undefined, y: number | undefined) => (m === undefined || y === undefined ? '(kg)' : `${p.col.monthTag(m, y)} (kg)`);
  const right = 'text-right whitespace-nowrap';
  // Ô hàng tổng (AC-POS-01.70): số nguyên từ GET /position/summary, giao diện chỉ định dạng (G3); đang tải → khung chờ (AC-POS-01.79), lỗi → "—".
  const S = totals;
  const totalsLoading = !S && totalsDone !== totalsRequest;
  const summaryLoading = canSummary && !summary && summaryDone !== summaryRequest;
  const noSum = totalsLoading ? <Skeleton className="ml-auto h-4 w-12" /> : t.position.dash;
  const sumKg = (pick: (s: PositionSummary) => number) => (S ? kg(pick(S)) : noSum);
  const narrowed = query.search.trim() !== '' || countActiveFilters(filters, ['snapshotDate']) > 0;
  const columns: Column<PositionRow>[] = [
    // 13 cột, tiêu đề hai dòng (AC-POS-01.48 → 01.53). Cột gộp vẫn sắp xếp được: khóa chính + khóa phụ (altSorts, menu ▾).
    {
      key: 'materialCode',
      label: h.name.h1,
      label2: h.name.h2,
      sortKey: 'materialCode',
      altSorts: [
        { sortKey: 'materialName', label: p.col.materialNameShort },
        { sortKey: 'factoryCode', label: p.col.factory },
      ],
      pin: MATERIAL_CELL_WIDTH,
      summary: (
        <span className="flex flex-col leading-tight">
          {totalsLoading ? <Skeleton className="h-4 w-20" /> : <span>{p.summary.rows(S ? String(S.rowCount) : t.position.dash)}</span>}
          <SummarySub>
            <span className="text-xs font-normal text-fg-muted">{narrowed ? p.summary.filtered : p.summary.all}</span>
          </SummarySub>
        </span>
      ),
      render: (r) => (
        <MaterialCell
          name={r.materialName}
          factory={r.factoryCode}
          factoryLabel={p.col.factory}
          code={
            <Link className={`inline-flex items-center rounded text-primary underline-offset-2 hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`} to={detailLink(r)}>
              {r.materialCode}
            </Link>
          }
        />
      ),
    },
    {
      key: 'sohKg',
      label: h.soh.h1,
      label2: h.soh.h2,
      sortKey: 'sohKg',
      altSorts: [
        { sortKey: 'blockedKg', label: p.col.blockedShort },
        { sortKey: 'availableKg', label: p.col.availableShort },
      ],
      render: (r) => <SohCell soh={r.sohKg} blocked={r.blockedKg} available={r.availableKg} />,
      summary: S ? <SohCell soh={S.sohKg} blocked={S.blockedKg} available={S.availableKg} /> : noSum,
      className: right,
    },
    // Ba cột tiêu hao, dự báo: tắt mặc định (có trong bộ chọn cột); số lấy nguyên từ API, giao diện không tính lại (G3).
    { key: 'prevMonthUsageKg', label: h.prevMonth.h1, label2: kgOf(mo?.prevMonth, mo?.prevYear), sortKey: 'prevMonthUsageKg', render: (r) => kg(r.prevMonthUsageKg), summary: sumKg((s) => s.prevMonthUsageKg), className: right, defaultHidden: true },
    {
      key: 'mtdUsageKg',
      label: h.mtd.h1,
      label2: kgOf(mo?.month, mo?.year),
      sortKey: 'mtdUsageKg',
      altSorts: [{ sortKey: 'activeDays', label: p.col.activeDaysShort }],
      render: (r) => <MtdCell mtdKg={r.mtdUsageKg} activeDays={r.activeDays} />,
      summary: sumKg((s) => s.mtdUsageKg),
      className: right,
      defaultHidden: true,
    },
    // AC-POS-01.120 → .124: ô hiện nhu cầu tháng đang dùng để tính; mã cột giữ `forecastMonthKg` để không mất cài đặt cột đã lưu.
    {
      key: 'forecastMonthKg',
      label: h.forecast.h1,
      label2: kgOf(mo?.month, mo?.year),
      sortKey: 'demandMonthKg',
      altSorts: [{ sortKey: 'usageProgressPct', label: p.col.progress }, { sortKey: 'forecastMonthKg', label: p.col.fileForecast }],
      defaultHidden: true,
      render: (r) => (
        <ForecastCell
          kg={kg(r.demandMonthKg)}
          source={r.forecastSource}
          versionDate={r.forecastVersionDate}
          progress={p.col.progressLine(r.usageProgressPct === null ? t.position.dash : `${doi(r.usageProgressPct)}%`)}
          paceStatus={r.usagePaceStatus}
          manualFileKg={manualFileText(r.demandOverrideKg, r.forecastMonthKg, kg, t.position.dash)}
        />
      ),
      className: right,
      // Ngưỡng % gộp = Σ MTD ÷ Σ nhu cầu tháng (server), tô đỏ khi vượt nhịp chuẩn quá 10 điểm như từng dòng (AC-POS-01.69).
      summary: S ? (
        <ForecastCell
          kg={kg(S.demandMonthKg)}
          source={null}
          versionDate={null}
          progress={p.col.progressLine(S.usagePct === null ? t.position.dash : `${doi(S.usagePct)}%`)}
          paceStatus={S.usagePaceStatus}
        />
      ) : (
        noSum
      ),
    },
    {
      key: 'dailyKg',
      label: h.daily.h1,
      label2: h.daily.h2,
      sortKey: 'dailyKg',
      altSorts: [
        { sortKey: 'actualDailyKg', label: p.col.dailyActual },
        { sortKey: 'stdDailyKg', label: p.col.dailyPlan },
      ],
      render: (r) => <DailyCell dailyKg={r.dailyKg} actualDailyKg={r.actualDailyKg} stdDailyKg={r.stdDailyKg} />,
      summary: S ? <DailyCell dailyKg={S.dailyKg} actualDailyKg={S.actualDailyKg} stdDailyKg={S.stdDailyKg} wrapSub /> : noSum,
      className: right,
    },
    {
      key: 'doi',
      label: h.doi.h1,
      label2: h.doi.h2,
      sortKey: 'doi',
      altSorts: [{ sortKey: 'stockoutDate', label: p.col.stockoutDate }],
      render: (r) => <DoiCell doiDays={r.doi} stockoutDate={r.stockoutDate} level={r.level} afterShip={r.pendingTransfer?.afterShip} />,
      // DOI gộp = Σ khả dụng ÷ Σ tiêu hao/ngày (server); không tô theo mức vì không phải một cặp.
      summary: S ? <OrderByCell orderBy={doi(S.doi)} needBy={date(S.stockoutDate)} /> : noSum,
      className: right,
    },
    // AC-POS-01.77: số 0 của Đi đường, Giao 7 ngày, PO chưa giao hiện mờ (vẫn "0"), hàng tổng cùng quy tắc (zeroTone).
    // Thứ tự đi đường → giao 7 ngày → PO chưa giao → ngày được bảo vệ → đặt muộn nhất: theo trình tự kiểm hàng bù (AC-POS-01.53).
    { key: 'inTransitKg', label: h.inTransit.h1, label2: h.inTransit.h2, sortKey: 'inTransitKg', render: (r) => <InTransitCell value={r.inTransitKg} pending={r.pendingTransfer} />, summary: S ? <SupplyKgCell value={S.inTransitKg} /> : noSum, className: right },
    // AC-POS-01.76: số khác 0 chữ xanh lá + tooltip; tiêu đề ghi "chỉ xem" và có title (không cộng vào DOI hay ngày được bảo vệ, BR-16a).
    {
      key: 'delivery7dKg',
      label: h.delivery7d.h1,
      label2: h.delivery7d.h2,
      headTitle: p.col.delivery7dHint,
      sortKey: 'delivery7dKg',
      render: (r) => <Delivery7dCell deliveryKg={r.delivery7dKg} />,
      summary: S ? <Delivery7dCell deliveryKg={S.delivery7dKg} /> : noSum,
      className: right,
    },
    { key: 'poPendingKg', label: h.poPending.h1, label2: h.poPending.h2, sortKey: 'poPendingKg', render: (r) => <SupplyKgCell value={r.poPendingKg} />, summary: S ? <SupplyKgCell value={S.poPendingKg} /> : noSum, className: right },
    // AC-POS-01.75: dòng phụ "Hết hàng (tính cả PO)" do server tính; hàng tổng cùng kiểu cột DOI.
    {
      key: 'coverDoi',
      label: h.cover.h1,
      label2: h.cover.h2,
      sortKey: 'coverDoi',
      render: (r) => <CoverCell coverDays={r.coverDoi} coverStockoutDate={r.coverStockoutDate} />,
      summary: S ? <OrderByCell orderBy={doi(S.coverDoi)} needBy={date(S.coverStockoutDate)} /> : noSum,
      className: right,
    },
    {
      key: 'orderByDate',
      label: h.orderBy.h1,
      label2: h.orderBy.h2,
      sortKey: 'orderByDate',
      altSorts: [{ sortKey: 'needByDate', label: p.col.needBy }],
      render: (r) => <OrderByCell orderBy={date(r.orderByDate)} needBy={date(r.needByDate)} missingTitle={r.orderByMissing ? t.position.projection.missing[r.orderByMissing] : undefined} />,
      // Mốc sớm nhất trong các dòng = dòng gấp nhất (server).
      summary: S ? <OrderByCell orderBy={date(S.earliestOrderByDate)} needBy={date(S.earliestNeedByDate)} /> : noSum,
      className: right,
    },
    // Cuối bảng, khóa (không ẩn được): nhãn mức + chip cờ thu gọn.
    {
      key: 'level',
      label: h.level.h1,
      label2: h.level.h2,
      sortKey: 'level',
      render: (r) => <LevelFlagsCell level={r.level} flags={r.dataWarnings} poLateAge={r.poLateAge} usageDeviation={r.usageDeviation} />,
      locked: true,
      className: 'whitespace-nowrap',
    },
  ];

  const all = t.common.table.all;
  const filterControls = (
    <>
      <Field label={p.filter.snapshotDate} className="sm:w-44">
        {(c) => (
          <Select {...c} value={filters.snapshotDate} onChange={(e) => setFilter('snapshotDate', e.target.value)}>
          <option value="">{p.filter.latest(dates?.[0] ? date(dates[0]) : null)}</option>
          {(dates ?? []).map((d) => (
            <option key={d} value={d}>
              {date(d)}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={p.filter.factory} className="sm:w-24">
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
      <Field label={p.filter.level} className="sm:w-28">
        {(c) => (
          <MultiSelect
            {...c}
            label={p.filter.level}
            allLabel={all}
            countLabel={(n) => p.filter.levelCount(fmt.int(n))}
            options={LEVELS.map((l) => ({ value: l, label: levelLabel(t, l) }))}
            selected={levels}
            onChange={(next) => setUrlFilter('level', next.join(','))}
          />
        )}
      </Field>
      <MoreFilters label={p.filter.more(fmt.int(countActiveFilters({ category: filters.category, materialGroup: filters.materialGroup, flag: filters.flag })))}>
      <Field label={p.filter.category} className="sm:w-48">
        {(c) => (
          <Select {...c} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
          <option value="">{all}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={p.filter.group} className="sm:w-32">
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
      <Field label={p.filter.flag} className="sm:w-56">
        {(c) => (
          <Select {...c} value={filters.flag} onChange={(e) => setFilter('flag', e.target.value)}>
          <option value="">{all}</option>
          {FLAG_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {flagLabel(t, f)}
            </option>
          ))}
          </Select>
        )}
      </Field>
      </MoreFilters>
    </>
  );

  const filtered = query.search.trim() !== '' || Object.entries(filters).some(([k, v]) => k !== 'snapshotDate' && v !== '');
  const emptyText = error ? p.emptyError : filtered ? p.emptyFiltered : p.emptyNoPairs;

  return (
    <section className="flex flex-col gap-2">
      <PageHeader
        title={p.title}
        subtitle={p.subtitle}
        actions={
          hasData ? (
            <Button disabled={!canExport} onClick={() => void doExport()}>
              {exporting ? p.exporting : p.exportButton}
            </Button>
          ) : undefined
        }
      />
      {exportedName && (
        <div role="status" className="text-sm text-fg-muted">
          {p.exported(exportedName)}
        </div>
      )}
      {exportError && (
        <div role="alert" className={ALERT_ERROR}>
          {exportError.server !== null ? localizeApiMessage(exportError.server) : p.exportError}
        </div>
      )}

      <StaleDataBanner compact />

      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          {p.optionsError}
        </div>
      )}
      {datesError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{datesError.server !== null ? localizeApiMessage(datesError.server) : p.datesError}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.position.retry}</Button>
        </div>
      )}

      {dates !== null && dates.length === 0 && (
        <div data-testid="position-empty">
          <Card title={p.noSnapshotTitle} band bodyClassName="p-5 text-sm">
          <p className="text-fg-muted">
            {p.noSnapshotNeed}{' '}
            {can(user, 'import.run') ? (
              <>
                {p.importBefore}
                <Link className="font-medium text-primary underline" to="/imports">
                  {p.importLink}
                </Link>
                {p.importAfter}
              </>
            ) : (
              p.askPlanner
            )}
          </p>
          </Card>
        </div>
      )}

      {dates === null && !datesError && (
        <div data-testid="position-loading" aria-busy="true" className="flex flex-col gap-2">
          <span className="sr-only">{t.common.loading}</span>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {hasData && (
        <>
          {error && (
            <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
              <span>{error.server !== null ? localizeApiMessage(error.server) : p.loadError}</span>
              <Button onClick={() => setReloadKey((k) => k + 1)}>{t.position.retry}</Button>
            </div>
          )}
          <div ref={tableRef}>
            <DataTable
              toolbarCard
              neutralHead
              skeletonRows
              activeFilterCount={countActiveFilters(filters, ['snapshotDate'])}
              beforeTable={
                <LevelStrip
                  label={p.levelStrip.label}
                  counts={summary?.byLevel ?? null}
                  loading={summaryLoading}
                  active={levels}
                  onChange={(next) => setUrlFilter('level', next.join(','))}
                  extra={
                    <>
                      {/* AC-POS-01.73: thẻ luôn có (thiếu quyền dashboard.view thì số "—") để bộ lọc đang bật luôn tắt được. */}
                      <StripToggle
                        label={p.levelStrip.blocked}
                        value={summary ? `${kg(summary.blocked.kg)} kg` : t.position.dash}
                        loading={summaryLoading}
                        filterName={p.levelStrip.blockedFilter}
                        hint={p.levelStrip.blockedHint}
                        pressed={filters.blocked === 'true'}
                        onToggle={() => setUrlFilter('blocked', filters.blocked === 'true' ? '' : 'true')}
                      />
                      {/* AC-POS-01.69: nhịp chuẩn của ngày chốt (BR-37) do server trả, làm mốc so cho Ngưỡng % từng dòng. */}
                      {totals ? (
                        <StripStat label={p.pace.label(date(totals.snapshotDate))} value={`${doi(totals.pacePct)}%`} hint={p.pace.hint} />
                      ) : (
                        totalsLoading && <StripStat label={p.pace.label(date(effectiveDate))} value={t.position.dash} hint={p.pace.hint} loading />
                      )}
                    </>
                  }
                />
              }
              columns={columns}
              rowClassName={(r) => levelStripeClass(r.level)}
              summaryLabel={p.summary.label}
              rows={rows}
              rowKey={(r) => `${r.factoryId}-${r.materialId}`}
              meta={meta}
              query={query}
              onQueryChange={setQuery}
              loading={loading}
              searchPlaceholder={p.searchPlaceholder}
              emptyText={emptyText}
              filters={filterControls}
              wrap
              columnsId="position"
              onVisibleColumns={setVisibleKeys}
              onRowClick={(r: PositionRow) => setOpen(rowId(r))}
              selectedKey={selectedId}
            />
          </div>
        </>
      )}

      {openPair && selectedId && dates !== null && (
        <Drawer
          title={selected ? `${selected.factoryCode} · ${selected.materialCode} — ${selected.materialName}` : loadedTitle?.id === selectedId ? loadedTitle.title : dd.pairFallbackTitle}
          onClose={() => setOpen(null)}
          restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${selectedId}"]`)}
          onNavigate={moveSelection}
          compact
          footer={
            <>
              <span className="mr-auto hidden text-xs text-fg-muted sm:inline">{dd.rowNavHint}</span>
              {/* AC-POS-01.32: dưới 640 px chân khung một hàng; hai nút dòng trước / sau chỉ còn mũi tên, nhãn đọc qua aria-label. */}
              <Button disabled={selectedIndex <= 0} onClick={() => moveSelection(-1)} aria-label={dd.prevRowAria}>
                <span aria-hidden="true" className="sm:hidden">‹</span>
                <span className="max-sm:hidden">{dd.prevRow}</span>
              </Button>
              {selectedIndex >= 0 && <span className="text-sm text-fg-muted">{dd.rowOf(String(selectedIndex + 1), String(rows.length))}</span>}
              <Button disabled={selectedIndex < 0 || selectedIndex >= rows.length - 1} onClick={() => moveSelection(1)} aria-label={dd.nextRowAria}>
                <span aria-hidden="true" className="sm:hidden">›</span>
                <span className="max-sm:hidden">{dd.nextRow}</span>
              </Button>
              <Link className={`${BUTTON} max-sm:ml-auto`} to={`/position/detail?factoryId=${openPair.factoryId}&materialId=${openPair.materialId}${effectiveDate ? `&snapshotDate=${effectiveDate}` : ''}`}>
                <span className="sm:hidden">{dd.openFullShort}</span>
                <span className="max-sm:hidden">{dd.openFull}</span>
              </Link>
            </>
          }
        >
          <PositionDetailBody
            key={selectedId}
            factoryId={String(openPair.factoryId)}
            materialId={String(openPair.materialId)}
            snapshotDate={effectiveDate || undefined}
            layout="drawer"
            onChanged={() => setReloadKey((k) => k + 1)}
            onLoaded={(info) => setLoadedTitle({ id: selectedId, title: `${info.factoryCode} · ${info.materialCode} — ${info.materialName}` })}
            jump={jumpOrNull(params.get('jump'))}
            onJumped={() => {
              const next = withoutJump(params);
              if (next) setParams(next, { replace: true });
            }}
          />
        </Drawer>
      )}
    </section>
  );
}
