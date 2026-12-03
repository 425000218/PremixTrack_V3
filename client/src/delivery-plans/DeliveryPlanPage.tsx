// Màn hình "Kế hoạch giao" (F07, US-SUP-06, US-LOC-01, US-VIE-03; UF-03): lưới tuần Thứ 2 → CN theo từng dòng (NM, NL, NCC, PO, ghi chú),
// nhập TẤN (tối đa 3 số lẻ), kèm đã nhận theo ngày nhận thực tế và còn thiếu (BR-26b). Xem: delivery-plan.view; sửa, thêm dòng, Lưu: delivery-plan.edit.
// Lưới KHÔNG phân trang (Q-023, chủ dự án chốt 27/10/2026): nút Lưu gửi CẢ lưới của phạm vi lưu (Tuần + Nhà máy + Nguyên liệu) trong một transaction.
// Q-062 (04/11/2026): nháp luôn giữ đủ dòng của phạm vi; lọc NCC và ô Tìm chỉ ẨN bớt dòng khi vẽ (planView.ts), Lưu vẫn gửi đủ dòng nên dòng ẩn không
// bị xóa nhầm. Chỉ Tuần, Nhà máy, Nguyên liệu mới tải lại từ server (đổi phạm vi). Mọi luật (BR-26, BR-26a, BR-26c, BR-26d, 409) do server kiểm.
// Chữ qua t, số và ngày qua fmt (US-ALL-04). Thông báo, lỗi do client sinh cất dạng hàm `(t) => chữ` (heldMessage.ts) và dịch lúc vẽ; lời giải thích
// đề xuất dựng lúc vẽ từ dữ liệu trong nháp (planDraft.ts): đổi ngôn ngữ khi lưới đang sửa dở không làm mất ô nào. Lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listCatalogOptions, listFactoryOptions, type Factory, type Material, type Supplier } from '../catalog/catalogApi';
import { useI18n, type Messages } from '../i18n';
import { useNotify, useToast } from '../notifications/NotificationProvider';
import { PageHeader } from '../layout/PageHeader';
import { held, heldLoadError, type Held } from '../purchase-requests/heldMessage';
import { ALERT_ERROR, ALERT_INFO, CARD } from '../ui/styles';
import { decideDeliveryPlanLinkAction, parseDeliveryPlanLink, positionOpenPath, withoutOneShotParams } from '../position/pairLinks';
import { AddLineDialog, type AddLinePrefill, type NewLine, type NewLineCell } from './AddLineDialog';
import { getSuggestions, getWeek, listPoOptions, saveWeek, type PlanLine, type PlanSuggestions, type PlanWeek } from './deliveryPlanApi';
import { applySuggestions, countSuggestedCells, explainLines, type DraftLine } from './planDraft';
import { exportPlanXlsx, planExportFileName } from './planExport';
import { tripsFromDraft, type Trip } from './planTrips';
import { SnapshotDialog } from './SnapshotDialog';
import { browserStorage, sentCountOfWeek } from './snapshotStore';
import { MonthView } from './MonthView';
import { TripDialog } from './TripDialog';
import { dm, WeekView } from './WeekView';
import { SupplierLabel } from '../ui/SupplierLabel';
import { supplierLabelText } from '../ui/supplierNames';
import { modeHeading, monthGrid, moveTrip, parseMonth, parseViewMode, poLabel, shiftMonth, undoMove, weeksOfMonth, withViewParams, type MoveRecord, type ViewMode } from './planCalendar';
import { addDays, mondayOf, parseWeekLink } from './weekLink';
import { buildSaveLines, cellChanged, countChangedCells, countChangedNotes, dayTotals, editedCellIds, editedWarningKeys, isFiltering, noteChanged, normalizeNote, orderWarnings, savedCellKeys, toBaseline, toNoteBaseline, todayIn, visibleLines, type Baseline, type DeliveryState, type NoteBaseline, type OrderedWarnings } from './planView';
import { NoteEditor } from './NoteEditor';
import { RowMenu } from '../imports/RowMenu';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { FilterCard } from '../ui/FilterCard';
import { countActiveFilters } from '../ui/filterCount';
import { TabPanel, Tabs } from '../ui/Tabs';
import { Dialog } from '../ui/Dialog';
import { PlanStatusStrip } from './PlanStatusStrip';
import { DateInput } from '../ui/DateInput';

const CELL_FIELD = /^lines\[(\d+)\]\.planned\[(\d+)\]$/;

let keySeed = 0;
const nextKey = () => `n${++keySeed}`;

function fromServer(line: PlanLine, i: number): DraftLine {
  return {
    key: `s${i}`,
    factoryId: line.factoryId,
    factoryCode: line.factoryCode,
    materialId: line.materialId,
    materialCode: line.materialCode,
    materialName: line.materialName,
    supplierId: line.supplierId,
    supplierCode: line.supplierCode,
    supplierName: line.supplierName,
    supplierShortName: line.supplierShortName,
    poNumber: line.poNumber,
    note: line.note,
    cells: line.planned.map((v) => (v === null ? '' : String(v))),
    received: line.received,
    short: line.short,
  };
}

// Cột trái dính khi cuộn ngang theo điểm gãy (AC-SUP-06.9):
// - dưới xl (<1280px): chỉ MỘT cột dính COL1 (144px dưới md, 160px từ md); COL2 ẩn, NCC · PO · ghi chú gộp vào dòng phụ của COL1;
//   Xóa không dính, nằm cuối hàng và cuộn cùng. Khung cuộn hẹp (375px: 326px; 768px: ≈ 460px; 1024px có thanh bên mở: ≈ 700px) nên
//   vẫn thấy ≥ 2 / 3 / 4 ô ngày không cuộn;
// - xl+ (≥1280px): COL1 192px + COL2 112px = 304px đều dính, vẫn đủ chỗ cho 7 ô ngày + Tổng + Xóa trong 976px (test AC-SUP-06.7).
/** Cột Chủ nhật của lưới tuần (AC-DEL-03.16): gạch chéo nhạt, token --weekend-hatch của brand.css (ngoại lệ gradient chủ dự án duyệt 26/11/2026). */
const SUNDAY_HATCH = 'bg-weekend-hatch';
const SUNDAY_INDEX = 6;
const COL1 = 'sticky left-0 z-[1] w-36 min-w-36 max-w-36 md:w-40 md:min-w-40 md:max-w-40 xl:w-48 xl:min-w-48 xl:max-w-48 bg-surface-raised';
const COL2 = 'max-xl:hidden xl:sticky xl:left-48 xl:w-28 xl:min-w-28 xl:max-w-28 bg-surface-raised';
// Cột hành động (Xóa) chỉ dính phải từ xl: dưới 1280px nó nằm cuối hàng và cuộn cùng, vì dính phải sẽ đè ô ngày (đo 375, 768, 1024px).
const ACT = 'xl:sticky xl:right-0 z-[1] w-18 min-w-18 bg-surface-raised px-2';

const RESULT_KEY = 'delivery-plan:result';
const SUGGEST_KEY = 'delivery-plan:suggest';
const SAVE_ERROR_KEY = 'delivery-plan:save-error';
const OVER_PO_KEY = 'delivery-plan:over-po';
const UNSAVED_KEY = 'delivery-plan:unsaved';
const VIEW_TABS = 'delivery-view';
/** Thời gian giữ lớp `row-flash` sau khi lưới tải lại: bằng thời lượng hiệu ứng ở index.css (AC-ALL-06.35). */
const FLASH_MS = 1400;

export function DeliveryPlanPage() {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const dp = t.deliveryPlans;
  const toast = useToast();
  const notify = useNotify();
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có
  const tons = (v: number) => fmt.dec(v, 3);
  const canEdit = can(user, 'delivery-plan.edit');
  const canAddNeed = can(user, 'purchase-need.edit');
  // AC-VIE-01.8: `weekStart` (thứ 2) và `factoryId` trên URL (từ thẻ Lịch NCC giao ở Bảng điều khiển) chỉ đọc MỘT lần lúc mở trang; sai định dạng hoặc không phải thứ 2 thì bỏ.
  const [searchParams, setSearchParams] = useSearchParams();
  const [weekLink] = useState(() => parseWeekLink(searchParams));
  const [weekRequest, setWeekRequest] = useState(weekLink.weekStart);
  const [factoryId, setFactoryId] = useState('');
  const [materialId, setMaterialId] = useState('');
  // Lọc NCC và tìm chỉ ẩn dòng khi vẽ (Q-062): không đi vào truy vấn tải lưới.
  const [supplierId, setSupplierId] = useState('');
  const [search, setSearch] = useState('');
  // AC-DEL-03.28: lọc theo trạng thái giao của dòng (tổng tuần); cùng cách với NCC: chỉ ẩn dòng khi vẽ, Lưu vẫn gửi đủ dòng.
  const [delivery, setDelivery] = useState<DeliveryState | ''>('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [week, setWeek] = useState<PlanWeek | null>(null);
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [baseline, setBaseline] = useState<Baseline>({});
  const [noteBaseline, setNoteBaseline] = useState<NoteBaseline>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<Held | null>(null);
  const [saveErrors, setSaveErrors] = useState<Held[]>([]);
  const [cellErrors, setCellErrors] = useState<Set<string>>(new Set());
  const [conflict, setConflict] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  /** Kết quả "Đề xuất" lần bấm gần nhất (khung thiếu nguồn, thông báo); bỏ khi đổi tuần, bộ lọc, tải lại. */
  const [suggestion, setSuggestion] = useState<PlanSuggestions | null>(null);
  // Bấm "Đề xuất" lúc đang có dòng ẩn do lọc: hỏi xác nhận trước (AC-DEL-03.24).
  const [confirmSuggest, setConfirmSuggest] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  // Số phạm vi "Đã gửi" của tuần (AC-DEL-02.9, localStorage trình duyệt này); tăng tick khi hộp thoại đổi trạng thái để đọc lại
  const [snapSentTick, setSnapSentTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- snapSentTick báo localStorage đã đổi (không phải state React)
  const snapSentCount = useMemo(() => (week ? sentCountOfWeek(browserStorage(), week.weekStart) : 0), [week, snapSentTick]);
  const snapCategoryOf = useMemo(() => new Map(materials.map((m) => [m.materialCode, m.category] as const)), [materials]);
  const snapFactoryNames = useMemo(() => new Map(factories.map((f) => [f.factoryCode, f.factoryName] as const)), [factories]);
  const [exporting, setExporting] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  // AC-DEL-03.22: ô vừa lưu (theo danh tính nghiệp vụ) của tuần vừa lưu; lưới tải lại xong thì sáng nhẹ một lần rồi bỏ.
  const [flash, setFlash] = useState<{ weekStart: string; ids: Set<string> } | null>(null);
  // US-DEL-03: chế độ xem nằm trên URL (`view`, Q-095 mặc định Tuần); nháp dùng chung giữa ba chế độ.
  const mode: ViewMode = parseViewMode(searchParams.get('view'));
  const month = parseMonth(searchParams.get('month'), todayIn(timeZone));
  const heading = modeHeading(dp, mode);
  const [moves, setMoves] = useState<MoveRecord[]>([]); // lịch sử dời chuyến để Hoàn tác (AC-DEL-03.5); bỏ khi tải lại lưới
  const [moveInfo, setMoveInfo] = useState<{ tons: string; day: string; received: string | null } | 'blocked' | null>(null);
  const [openTrip, setOpenTrip] = useState<Trip | null>(null);
  const [monthWeeks, setMonthWeeks] = useState<Record<string, PlanWeek | null>>({});
  const [monthLoading, setMonthLoading] = useState(false);
  const [monthReload, setMonthReload] = useState(0);
  const navigate = useNavigate();
  // Vào từ chi tiết cặp ở Vị thế (AC-SUP-06.10 → .14): tham số URL chỉ đọc MỘT lần lúc mở trang, sai định dạng thì bỏ.
  const [link] = useState(() => parseDeliveryPlanLink(searchParams));
  // AC-SUP-06.15: `add` và `po` chỉ dùng một lần. Xử lý xong thì gỡ khỏi URL bằng thay thế (không thêm mục lịch sử), giữ factoryId, materialId, from, snapshotDate;
  // nhờ vậy F5 hoặc Back về trang này không mở lại hộp. `link` đã đọc vào state nên bộ lọc và nút "← Quay lại Vị thế" không đổi.
  const consumeOneShotParams = useRef(() => {});
  consumeOneShotParams.current = () => {
    const next = withoutOneShotParams(searchParams);
    if (next) setSearchParams(next, { replace: true });
  };
  const hasLink = link.factoryId !== '';
  /** Chưa kiểm xong cặp trên URL thì chưa tải lưới (tránh tải lưới "tất cả" rồi tải lại theo cặp). */
  // Nhà máy trên URL không kèm NL (từ Bảng điều khiển): phải thuộc phạm vi của người dùng mới lọc; chưa kiểm xong thì chưa tải lưới.
  const hasWeekFactory = !hasLink && weekLink.factoryId !== '';
  const [linkReady, setLinkReady] = useState(!hasLink && !hasWeekFactory);
  const linkPending = useRef(false); // true: cặp trên URL hợp lệ, đang chờ lưới của cặp để quyết định mở hộp hay tô dòng
  const [linkValid, setLinkValid] = useState(false); // cặp trên URL đã qua kiểm phạm vi và theo dõi: chỉ khi đó mới có nút quay lại
  const [loadedScope, setLoadedScope] = useState('');
  const [prefill, setPrefill] = useState<AddLinePrefill | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalogOptions('/materials', 'pageSize=all&sort=materialCode').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
    listCatalogOptions('/suppliers', 'pageSize=all&sort=supplierName').then((r) => setSuppliers(r.data)).catch(() => setSuppliers([]));
  }, []);

  // AC-SUP-06.11, .12: cặp trên URL phải thuộc nhà máy trong phạm vi và đang theo dõi; sai một điều kiện thì bỏ cả cặp, trang mở như vào từ menu.
  useEffect(() => {
    if (!hasLink) return;
    let alive = true;
    Promise.all([listFactoryOptions(), listCatalogOptions('/factory-materials', `factoryId=${link.factoryId}&pageSize=all&sort=materialCode`)])
      .then(([fs, fm]) => {
        const valid = fs.some((f) => String(f.factoryId) === link.factoryId) && fm.data.some((m) => String(m.materialId) === link.materialId && m.isActive);
        if (!alive) return;
        if (!valid) {
          consumeOneShotParams.current(); // cặp sai: bỏ cả cặp, và không để tham số dùng một lần nằm lại trên URL
          return;
        }
        linkPending.current = true;
        setLinkValid(true);
        setFactoryId(link.factoryId);
        setMaterialId(link.materialId);
      })
      .catch(() => undefined)
      .finally(() => alive && setLinkReady(true));
    return () => {
      alive = false;
    };
  }, [hasLink, link.factoryId, link.materialId]);

  useEffect(() => {
    if (!hasWeekFactory) return;
    let alive = true;
    listFactoryOptions()
      .then((fs) => {
        if (alive && fs.some((f) => String(f.factoryId) === weekLink.factoryId)) setFactoryId(weekLink.factoryId);
      })
      .catch(() => undefined)
      .finally(() => alive && setLinkReady(true));
    return () => {
      alive = false;
    };
  }, [hasWeekFactory, weekLink.factoryId]);

  useEffect(() => {
    if (!linkReady) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    // Chỉ phạm vi lưu (Tuần + Nhà máy + Nguyên liệu): nháp luôn đủ dòng để Lưu không xóa nhầm dòng đang ẩn (Q-062).
    getWeek({ weekStart: weekRequest || undefined, factoryId, materialId }, controller.signal)
      .then((data) => {
        const lines = data.lines.map(fromServer);
        setWeek(data);
        setLoadedScope(`${weekRequest}|${factoryId}|${materialId}`);
        setDraft(lines);
        setBaseline(toBaseline(lines));
        setNoteBaseline(toNoteBaseline(lines));
        setSaveErrors([]);
        setCellErrors(new Set());
        setConflict(false);
        setSuggestion(null);
        setMoves([]);
        setMoveInfo(null);
        setOpenTrip(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setLoadError(heldLoadError(err, (m) => m.deliveryPlans.loadError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [linkReady, weekRequest, factoryId, materialId, reloadKey]);

  // Chế độ Tháng (AC-DEL-03.9, Q-097): gọi GET /delivery-plans?weekStart= hiện có song song cho từng tuần chạm tháng; một tuần lỗi chỉ làm ô của tuần đó báo lỗi.
  useEffect(() => {
    if (mode !== 'month' || !linkReady) return;
    const controller = new AbortController();
    const mondays = weeksOfMonth(month);
    setMonthLoading(true);
    Promise.all(
      mondays.map((w) =>
        getWeek({ weekStart: w, factoryId, materialId }, controller.signal).then(
          (r): [string, PlanWeek | null] => [w, r],
          (): [string, PlanWeek | null] => [w, null],
        ),
      ),
    ).then((pairs) => {
      if (controller.signal.aborted) return;
      setMonthWeeks(Object.fromEntries(pairs));
      setMonthLoading(false);
    });
    return () => controller.abort();
  }, [mode, linkReady, month, factoryId, materialId, monthReload]);

  // Ghi chú đã sửa tính như một ô đổi (AC-DEL-03.29): cùng nút Lưu, thanh nổi và cảnh báo chưa lưu.
  const changed = useMemo(() => countChangedCells(draft, baseline) + countChangedNotes(draft, noteBaseline), [draft, baseline, noteBaseline]);
  const dirty = changed > 0;
  const suggestedCells = useMemo(() => countSuggestedCells(draft), [draft]);
  // "Kế hoạch giao có thay đổi chưa lưu" là việc chưa xong trong chuông: tự mất khi đã lưu, bỏ thay đổi hoặc rời màn (AC-LAY-06.19).
  useEffect(() => {
    if (changed > 0) {
      notify.upsert({
        key: UNSAVED_KEY,
        level: 'todo',
        signature: 'unsaved', // đổi số ô không biến mục thành "chưa xem" lần nữa
        payload: { title: (m) => m.deliveryPlans.notify.unsaved(fmt.int(changed)), source: (m) => m.layout.menu.deliveryPlans, link: { label: (m) => m.deliveryPlans.notify.open, to: '/delivery-plans' } },
      });
    } else notify.remove(UNSAVED_KEY);
  }, [changed, notify, fmt]);
  useEffect(() => () => notify.remove(UNSAVED_KEY), [notify]);
  const filter = useMemo(() => ({ supplierId, search, delivery }), [supplierId, search, delivery]);
  const filtering = isFiltering(filter);
  const view = useMemo(() => visibleLines(draft, filter), [draft, filter]);
  const totals = useMemo(() => dayTotals(view.rows), [view.rows]);
  const flashCells = useMemo(() => (flash && week?.weekStart === flash.weekStart ? savedCellKeys(draft, flash.ids) : new Set<string>()), [flash, week, draft]);
  useEffect(() => {
    if (!flash || loading) return;
    const timer = window.setTimeout(() => setFlash(null), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [flash, loading]);
  const monthData = useMemo(() => monthGrid(month, monthWeeks, filter), [month, monthWeeks, filter]);
  const monthFailed = useMemo(() => weeksOfMonth(month).filter((w) => monthWeeks[w] === null || (!monthLoading && monthWeeks[w] === undefined)).length, [month, monthWeeks, monthLoading]);
  const editable = canEdit && !loadError && week !== null;
  const weekStart = week?.weekStart ?? weekRequest;
  const today = todayIn(timeZone);
  // Chuyến của lưới ĐANG THẤY (dòng sau lọc, kể cả nháp "Đề xuất" và ô chưa lưu) cho nút Xuất Excel (US-DEL-01); không tính lại gì (G3).
  const exportTrips = useMemo(() => (week ? tripsFromDraft(view.rows, week.days, today, baseline) : []), [week, view.rows, today, baseline]);

  /** Đổi chế độ xem: ghi `view` (và `month`) lên URL bằng thay thế, giữ mọi tham số khác (AC-DEL-03.11). Nháp không mất. */
  function setMode(next: ViewMode, opts: { month?: string; weekStart?: string } = {}) {
    const params = withViewParams(searchParams, next, next === 'month' ? (opts.month ?? month) : undefined);
    if (opts.weekStart) params.set('weekStart', opts.weekStart);
    setSearchParams(params, { replace: true });
    setMoveInfo(null);
  }

  /** Dời chuyến = đổi hai ô của nháp (AC-DEL-03.4); chưa ghi CSDL cho tới khi Lưu. */
  function handleMove(lineKey: string, from: number, to: number) {
    const r = moveTrip(draft, lineKey, from, to);
    if (!r) {
      setMoveInfo('blocked');
      return;
    }
    setDraft(r.rows);
    setMoves((m) => [...m, r.record]);
    setMoveInfo({ tons: tons(r.record.tons), day: `${dp.weekdaysLong[to]} ${dm(week?.days[to] ?? '')}`, received: r.record.received > 0 ? tons(r.record.received) : null });
  }

  function undoLastMove() {
    const rec = moves[moves.length - 1];
    if (!rec) return;
    setDraft((d) => undoMove(d, rec));
    setMoves((m) => m.slice(0, -1));
    setMoveInfo(null);
  }

  /** Bấm ngày ở lưới Tháng → chế độ Tuần của tuần chứa ngày đó; tuần khác thì hỏi bỏ nháp như đổi tuần (AC-DEL-03.10). */
  function pickMonthDay(iso: string) {
    const target = mondayOf(iso);
    if (target === weekStart) return setMode('week', { weekStart: target });
    guard(() => {
      setWeekRequest(target);
      setMode('week', { weekStart: target });
    });
  }

  /** Đổi tháng ở lưới Tháng (chỉ xem nên không cần hỏi nháp). */
  const gotoMonth = (ym: string) => setMode('month', { month: ym });

  /** Đổi tuần hoặc phạm vi (nhà máy, nguyên liệu) khi còn thay đổi chưa lưu: hỏi trước (mất bản nháp). Lọc NCC và tìm không tải lại nên không cần hỏi. */
  function guard(change: () => void) {
    if (dirty && !window.confirm(dp.unsavedConfirm)) return;
    change();
  }

  function setCell(key: string, day: number, value: string) {
    setDraft((rows) => rows.map((r) => (r.key === key ? { ...r, cells: r.cells.map((c, d) => (d === day ? value : c)) } : r)));
    setCellErrors((s) => {
      if (!s.has(`${key}:${day}`)) return s;
      const next = new Set(s);
      next.delete(`${key}:${day}`);
      return next;
    });
  }

  /** Cảnh báo "vượt PO còn lại" sau Lưu: thông báo nổi warn (nút "Xem danh sách" mở chuông) + một mục trong chuông; không còn cảnh báo thì gỡ cả hai. */
  function announceOverPo(result: OrderedWarnings) {
    const { items, editedCount } = result;
    if (items.length === 0) {
      notify.remove(OVER_PO_KEY);
      toast.dismiss(OVER_PO_KEY);
      return;
    }
    const count = fmt.int(items.length);
    const edited = fmt.int(editedCount);
    const details = items.map(({ warning: w, edited: isEdited }) => {
      const args = { factory: w.factoryCode, material: w.materialCode, po: w.poNumber, date: fmt.date(w.snapshotDate, timeZone), planned: tons(w.plannedAfter), remaining: tons(w.remaining) };
      return { badge: isEdited ? (m: Messages) => m.deliveryPlans.overPo.edited : undefined, text: (m: Messages) => m.deliveryPlans.overPo.item(args) };
    });
    notify.upsert({
      key: OVER_PO_KEY,
      level: 'warn',
      payload: {
        title: (m) => (editedCount > 0 ? `${m.deliveryPlans.overPo.summary(count)}. ${m.deliveryPlans.overPo.editedNote(edited)}` : m.deliveryPlans.overPo.summary(count)),
        source: (m) => m.layout.menu.deliveryPlans,
        details,
      },
      signature: String(Date.now()), // mỗi lần Lưu là một cảnh báo mới (chưa xem)
    });
    toast.warn((m) => m.deliveryPlans.overPo.summary(count), { key: OVER_PO_KEY, action: { label: (m) => m.deliveryPlans.overPo.show, onClick: () => notify.requestOpen(OVER_PO_KEY) } });
  }

  async function save() {
    if (!week) return;
    setSaveErrors([]);
    setConflict(false);
    // Gửi TOÀN BỘ nháp, kể cả dòng đang bị lọc ẩn (Q-062).
    const { sent, invalidCells } = buildSaveLines(draft);
    if (invalidCells.size > 0) {
      setCellErrors(invalidCells);
      setSaveErrors([held((m) => m.deliveryPlans.cellInvalid)]);
      return;
    }
    // Dòng vừa sửa tính trước khi Lưu (sau Lưu lưới tải lại, baseline mới): để ưu tiên cảnh báo của chúng trong banner.
    const edited = editedWarningKeys(draft, baseline);
    const editedCells = editedCellIds(draft, baseline);
    setSaving(true);
    try {
      const result = await saveWeek({
        weekStart: week.weekStart,
        factoryId: factoryId ? Number(factoryId) : undefined,
        materialId: materialId ? Number(materialId) : undefined,
        lines: sent.map((s) => s.line),
        lastUpdatedAt: week.lastUpdatedAt,
      });
      const n = result.changedCells;
      // Kết quả lưu là thông báo nổi tự tắt (AC-LAY-06.22); cảnh báo vượt PO (BR-26c, chỉ cảnh báo) ở lại tới khi đóng và có mục trong chuông.
      if (n > 0) toast.success((m) => m.deliveryPlans.saved(fmt.int(n)), { key: RESULT_KEY });
      else toast.info((m) => m.deliveryPlans.nothingToSave, { key: RESULT_KEY });
      announceOverPo(orderWarnings(result.warnings, edited));
      setFlash(n > 0 ? { weekStart: week.weekStart, ids: editedCells } : null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      if (!(err instanceof ApiError)) {
        toast.error((m) => m.deliveryPlans.saveError, { key: SAVE_ERROR_KEY });
        return setSaveErrors([held((m) => m.deliveryPlans.saveError)]);
      }
      if (err.status === 401) return;
      if (err.status === 409 && err.details.length === 0) setConflict(true);
      const cells = new Set<string>();
      const messages: string[] = [];
      for (const d of err.details) {
        const m = d.field ? CELL_FIELD.exec(d.field) : null;
        const target = m ? sent[Number(m[1])]?.draft : undefined;
        if (m && target) cells.add(`${target.key}:${Number(m[2])}`);
        // Ngày trong tuần dịch theo ngôn ngữ lúc lưu; phần còn lại (mã, thông báo server) giữ nguyên.
        const where = target ? `${target.factoryCode} · ${target.materialCode}${m ? ` · ${dp.days[Number(m[2])]}` : ''}` : '';
        messages.push(where ? `${where}: ${d.message}` : d.message);
      }
      setCellErrors(cells);
      const serverMessage = err.message;
      toast.error(localizeApiMessage(serverMessage), { key: SAVE_ERROR_KEY }); // lưu thất bại: ở lại tới khi đóng; chi tiết từng ô vẫn nằm tại chỗ
      setSaveErrors([held(() => localizeApiMessage(serverMessage)), ...messages.filter((x) => x !== serverMessage).map((x) => held(() => localizeApiMessage(x)))]);
    } finally {
      setSaving(false);
    }
  }

  /** Nút "Đề xuất" (BR-36b): chỉ chạy khi bấm, tại tuần và bộ lọc nhà máy, nguyên liệu đang xem; chỉ điền nháp, chưa ghi CSDL. Tác động cả nháp (không chỉ dòng đang hiện). */
  async function suggest() {
    if (!week) return;
    setSuggesting(true);
    setSaveErrors([]);
    try {
      const sug = await getSuggestions({ weekStart: week.weekStart, factoryId: factoryId || undefined, materialId: materialId || undefined });
      setSuggestion(sug);
      // AC-DEL-03.24: kết quả Đề xuất không còn khối xanh lá; số ô đã điền hiện ở thanh nổi đáy ("m từ Đề xuất"), thông tin khác vào thông báo nổi.
      if (sug.status !== 'OK') {
        const serverMessage = sug.message;
        toast.warn(serverMessage ? () => localizeApiMessage(serverMessage) : (m) => (sug.status === 'PAST_WEEK' ? m.deliveryPlans.suggestion.pastWeek : m.deliveryPlans.suggestion.noSnapshot), { key: SUGGEST_KEY });
        return;
      }
      const name = (id: number) => suppliers.find((s) => s.supplierId === id)?.supplierName;
      const shortName = (id: number) => suppliers.find((s) => s.supplierId === id)?.shortName;
      const result = applySuggestions(draft, sug, name, nextKey, shortName);
      setDraft(result.rows);
      if (result.filled === 0) toast.info((m) => m.deliveryPlans.suggestion.none, { key: SUGGEST_KEY });
      const info: ((m: Messages) => string)[] = [];
      if (result.kept.length > 0) info.push((m) => m.deliveryPlans.suggestion.kept(fmt.int(result.kept.length), result.kept.join('; ')));
      for (const p of sug.pairs) {
        if (p.beforeWeekCount > 0) info.push((m) => m.deliveryPlans.suggestion.beforeWeek(`${p.factoryCode} · ${p.materialCode}`, fmt.int(p.beforeWeekCount)));
      }
      if (info.length > 0) toast.info((m) => info.map((f) => f(m)).join('; '), { key: `${SUGGEST_KEY}:info` });
      // PO chưa có NCC: người dùng phải sửa nên là cảnh báo (ở lại tới khi đóng).
      if (result.skipped.length > 0) {
        toast.warn((m) => m.deliveryPlans.suggestion.skipped(result.skipped.map((x) => m.deliveryPlans.suggestion.skippedItem(x.where, x.poNumber)).join('; ')), { key: `${SUGGEST_KEY}:skipped` });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      const failed = heldLoadError(err, (m) => m.deliveryPlans.suggestion.failed);
      toast.error((m) => failed.msg(m), { key: SUGGEST_KEY });
    } finally {
      setSuggesting(false);
    }
  }

  /** Xuất Excel đúng những gì đang thấy trên lưới (AC-DEL-01.2); thư viện xlsx nạp khi bấm. */
  async function exportExcel() {
    if (!week || exportTrips.length === 0) return;
    setExporting(true);
    setSaveErrors([]);
    try {
      await exportPlanXlsx(exportTrips, week.days, week.weekStart, {
        sheet: dp.xlsx.sheet,
        headers: dp.xlsx.headers,
        noPo: dp.grid.noPo,
        weekdays: dp.days,
        status: dp.xlsx.status,
      });
      const file = planExportFileName(week.weekStart);
      const count = exportTrips.length;
      toast.success((m) => m.deliveryPlans.xlsx.done(fmt.int(count), file), { key: RESULT_KEY });
    } catch {
      setSaveErrors([held((m) => m.deliveryPlans.xlsx.failed)]);
    } finally {
      setExporting(false);
    }
  }

  // AC-SUP-06.11, .12, .14: lưới của cặp trên URL đã tải xong thì mở hộp "Thêm dòng" điền sẵn, hoặc tô dòng đã có. Chỉ chạy một lần; thiếu delivery-plan.edit thì chỉ lọc.
  useEffect(() => {
    if (!linkPending.current || loading || loadError || week === null) return;
    if (loadedScope !== `${weekRequest}|${link.factoryId}|${link.materialId}`) return;
    const factory = Number(link.factoryId);
    const material = Number(link.materialId);
    let alive = true;
    const run = async () => {
      let poOptions: Awaited<ReturnType<typeof listPoOptions>> = [];
      if (canEdit && link.po) {
        try {
          poOptions = await listPoOptions(factory, material);
        } catch {
          poOptions = [];
        }
      }
      if (!alive) return;
      linkPending.current = false;
      consumeOneShotParams.current();
      const action = decideDeliveryPlanLinkAction({ canEdit, link, poOptions, lines: draft, factoryId: factory, materialId: material });
      if (action.kind === 'highlight') {
        setHighlightKey(action.lineKey);
        toast.info((m) => m.deliveryPlans.fromPosition.existing(link.po), { key: RESULT_KEY });
      } else if (action.kind === 'dialog') {
        setPrefill({ factoryId: link.factoryId, materialId: link.materialId, poNumber: action.poNumber, supplierId: action.supplierId, missingPo: action.missingPo });
        setAdding(true);
      }
    };
    void run();
    return () => {
      alive = false;
    };
  }, [loading, loadError, week, loadedScope, weekRequest, link, canEdit, draft]);

  // Tô dòng đã có: cuộn tới giữa vùng cuộn của lưới, bỏ tô sau 6 giây.
  useEffect(() => {
    if (!highlightKey) return;
    gridRef.current?.querySelector(`[data-line-key="${highlightKey}"]`)?.scrollIntoView({ block: 'center' });
    const timer = window.setTimeout(() => setHighlightKey(null), 6000);
    return () => window.clearTimeout(timer);
  }, [highlightKey, view.rows.length]);

  /** Dòng mới (chưa lưu, short = null nên thẻ Tuần vẽ thành chuyến nháp); có ô ngày + tấn từ hộp thì điền sẵn ô đó (AC-DEL-03.23). */
  function addLine(line: NewLine, cell: NewLineCell | null) {
    setAdding(false);
    setPrefill(null);
    const cells: string[] = Array(7).fill('');
    if (cell) cells[cell.day] = cell.tons;
    setDraft((rows) => [...rows, { ...line, key: nextKey(), cells, received: Array(7).fill(0), short: null }]);
  }

  function clearFilter() {
    setSupplierId('');
    setSearch('');
    setDelivery('');
  }

  /** Sửa ghi chú của một dòng: chỉ đổi nháp (AC-DEL-03.29); server cập nhật Note của mọi ngày có lượng của dòng khi Lưu. */
  function setNote(key: string, value: string) {
    const note = normalizeNote(value);
    setDraft((rows) => rows.map((r) => (r.key === key && normalizeNote(r.note) !== note ? { ...r, note } : r)));
  }

  /** Enter / ↓ xuống ô cùng ngày của dòng kế, Shift+Enter / ↑ lên dòng trước (Tab đi sang ô kế theo thứ tự DOM: hết ngày thì xuống dòng sau). */
  const onCellKey = useMemo(
    () => (e: KeyboardEvent<HTMLInputElement>) => {
      const step = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (step === 0) return;
      const [r, d] = (e.currentTarget.dataset.cell ?? '').split(':').map(Number);
      const next = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r + step}:${d}"]`);
      if (!next) return;
      e.preventDefault();
      next.focus();
      next.select();
    },
    [],
  );

  // AC-DEL-03.24: cặp thiếu nguồn (server trả sau "Đề xuất") đánh dấu ⚠ ngay trên dòng của lưới Bảng và thẻ chuyến của Tuần; không tính lại số (G3).
  const shortageText = useMemo(() => {
    const byPair = new Map<string, string>();
    for (const p of suggestion?.pairs ?? []) if (p.shortage) byPair.set(`${p.factoryId}|${p.materialId}`, dp.shortage.gridMark(fmt.date(p.shortage.fromDate, timeZone), fmt.dec(p.shortage.tons, 3)));
    return byPair;
  }, [suggestion, dp, fmt, timeZone]);
  const shortageByLine = useMemo(() => {
    const byLine = new Map<string, string>();
    for (const l of draft) {
      const text = shortageText.get(`${l.factoryId}|${l.materialId}`);
      if (text) byLine.set(l.key, text);
    }
    return byLine;
  }, [draft, shortageText]);
  const excelDisabled = !week || mode === 'month' || exportTrips.length === 0 || exporting;
  const snapDisabled = !week || mode === 'month' || (week.lines.length === 0 && !factoryId && !materialId);
  const exportItems = [
    { key: 'xlsx', label: dp.xlsx.button, title: dp.xlsx.title, disabled: excelDisabled, onSelect: () => void exportExcel() },
    {
      key: 'snapshot',
      label: dp.snap.button,
      title: dp.snap.buttonTitle,
      disabled: snapDisabled,
      hint: snapSentCount > 0 ? dp.snap.sentCount(fmt.int(snapSentCount)) : undefined,
      onSelect: () => setSnapshotOpen(true),
    },
  ];

  const days = week?.days ?? [];
  const empty = !loading && !loadError && draft.length === 0;
  const allHidden = !loading && !loadError && draft.length > 0 && view.rows.length === 0;

  return (
    <section className="flex flex-col gap-2">
      <PageHeader title={dp.title} subtitle={heading.subtitle} />

      {/* Khung lọc dùng chung với Vị thế (AC-SUP-06.8): tuần luôn hiện; nhà máy, NL, NCC, tìm gập sau "Bộ lọc (n)" dưới 640px; nút hành động luôn hiện. Dính đầu trang từ md. */}
      <FilterCard
        label={dp.filter.bar}
        className="z-30 md:sticky md:top-(--sticky-top)"
        toggleLabel={t.common.table.filters(fmt.int(countActiveFilters({ factoryId, materialId, supplierId, delivery, search })))}
        leading={
          <Tabs
            idPrefix={VIEW_TABS}
            label={dp.calendar.modeGroup}
            tabs={(['week', 'month', 'table'] as const).map((id) => ({ id, label: dp.calendar[id] }))}
            active={mode}
            onChange={(next) => next !== mode && setMode(next)}
          />
        }
        search={
          <div className="flex min-w-0 flex-1 items-end gap-1 sm:flex-none">
            <Button aria-label={dp.filter.prevWeek} disabled={!week} onClick={() => guard(() => setWeekRequest(addDays(week!.weekStart, -7)))}>
              ‹
            </Button>
            <Field label={dp.filter.weekStart} className="min-w-0 flex-1 sm:w-32 sm:flex-none">
              {(c) => <DateInput {...c} inputClassName="max-sm:pl-1.5 max-sm:pr-7! max-sm:text-[13px]" value={weekStart} onChange={(v) => v && guard(() => setWeekRequest(mondayOf(v)))} />}
            </Field>
            <Button aria-label={dp.filter.nextWeek} disabled={!week} onClick={() => guard(() => setWeekRequest(addDays(week!.weekStart, 7)))}>
              ›
            </Button>
          </div>
        }
        actions={
          <>
            {link.fromPosition && linkValid && (
              <Button onClick={() => guard(() => navigate(positionOpenPath(link.snapshotDate, link.factoryId, link.materialId)))}>
                {dp.fromPosition.back(
                  [factories.find((f) => String(f.factoryId) === link.factoryId)?.factoryCode, materials.find((m) => String(m.materialId) === link.materialId)?.materialCode].filter(Boolean).join(' · '),
                )}
              </Button>
            )}
            {canEdit && mode !== 'month' && (
              <>
                <Button variant="ghost" disabled={!editable || suggesting} onClick={() => (view.summary.hidden > 0 ? setConfirmSuggest(true) : void suggest())} title={`${dp.suggestTitle}. ${dp.suggestScope}`}>
                  {suggesting ? dp.suggesting : dp.suggest}
                </Button>
                <Button variant="ghost" disabled={!editable} onClick={() => setAdding(true)}>
                  {dp.addLine}
                </Button>
              </>
            )}
            {/* AC-DEL-03.19 (sửa 03/12/2026): nút tách, mặc định mở "Chụp lịch"; ▾ mở menu; quyền xem là đủ nên luôn có. */}
            <RowMenu
              label={dp.exportMenu.label}
              disabled={excelDisabled && snapDisabled}
              items={exportItems}
              primary={{
                text: dp.exportMenu.button,
                label: [dp.exportMenu.imageLabel, snapSentCount > 0 ? dp.snap.sentCount(fmt.int(snapSentCount)) : ''].filter(Boolean).join(' · '),
                badge: snapSentCount > 0 ? `✓ ${fmt.int(snapSentCount)}` : undefined,
                disabled: snapDisabled,
                onClick: () => setSnapshotOpen(true),
              }}
            />
            {canEdit && mode !== 'month' && (
              <Button variant="primary" disabled={!editable || !dirty || saving} onClick={() => void save()}>
                {saving ? dp.saving : dirty ? dp.saveWithCount(fmt.int(changed)) : dp.save}
              </Button>
            )}
          </>
        }
      >
        <Field label={dp.filter.factory} className="sm:w-20">
          {(c) => (
            <Select {...c} value={factoryId} onChange={(e) => guard(() => setFactoryId(e.target.value))}>
              <option value="">{t.common.table.all}</option>
              {factories.map((f) => (
                <option key={f.factoryId} value={f.factoryId}>
                  {f.factoryCode}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={dp.filter.material} className="sm:w-24">
          {(c) => (
            <Select {...c} value={materialId} onChange={(e) => guard(() => setMaterialId(e.target.value))}>
              <option value="">{t.common.table.all}</option>
              {materials.map((m) => (
                <option key={m.materialId} value={m.materialId}>
                  {m.materialCode}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={dp.filter.supplier} className="sm:w-24">
          {(c) => (
            <Select {...c} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">{t.common.table.all}</option>
              {suppliers.map((s) => (
                <option key={s.supplierId} value={s.supplierId}>
                  {s.supplierCode}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={dp.filter.delivery} className="sm:w-32">
          {(c) => (
            <Select {...c} value={delivery} onChange={(e) => setDelivery(e.target.value as DeliveryState | '')}>
              <option value="">{t.common.table.all}</option>
              {(['none', 'partial', 'full'] as const).map((v) => (
                <option key={v} value={v}>
                  {dp.filter.deliveryOption[v]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={dp.filter.search} className="sm:min-w-20 sm:flex-1">
          {(c) => <Input {...c} type="search" placeholder={dp.filter.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} />}
        </Field>
      </FilterCard>

      {mode === 'month' && (
        <div className="flex items-center justify-end gap-1">
          <Button aria-label={dp.calendar.monthView.prev} onClick={() => gotoMonth(shiftMonth(month, -1))}>
            ‹
          </Button>
          <span className="min-w-28 text-center text-sm font-semibold tabular-nums" aria-live="polite">
            {dp.calendar.monthView.title(month.slice(5, 7), month.slice(0, 4))}
          </span>
          <Button aria-label={dp.calendar.monthView.next} onClick={() => gotoMonth(shiftMonth(month, 1))}>
            ›
          </Button>
          <Button disabled={month === today.slice(0, 7)} onClick={() => gotoMonth(today.slice(0, 7))}>
            {dp.calendar.monthView.thisMonth}
          </Button>
        </div>
      )}
      {mode === 'month' && dirty && (
        <p role="status" className={ALERT_INFO}>
          {dp.calendar.monthView.unsavedBanner(fmt.int(changed))}
        </p>
      )}
      {moveInfo === 'blocked' && (
        <p role="alert" className={ALERT_ERROR}>
          {dp.calendar.cannotMove}
        </p>
      )}
      {moveInfo !== null && moveInfo !== 'blocked' && (
        <div role="status" className={`${ALERT_INFO} flex flex-wrap items-center justify-between gap-2`}>
          <div>
            <p>{dp.calendar.moved(moveInfo.tons, moveInfo.day)}</p>
            {moveInfo.received !== null && <p className="text-xs">{dp.calendar.movedReceived(moveInfo.received)}</p>}
          </div>
          <Button onClick={undoLastMove}>{dp.calendar.undo}</Button>
        </div>
      )}
      {/* AC-DEL-03.24: một dải trạng thái một dòng thay ba khối thông báo (đang lọc, đã điền ô nháp, thiếu nguồn). */}
      {mode !== 'month' && !loadError && week !== null && (
        <PlanStatusStrip
          hidden={filtering && view.summary.hidden > 0 ? view.summary : null}
          pairs={suggestion?.pairs ?? []}
          canEdit={canEdit}
          canAddNeed={canAddNeed}
          onClearFilter={clearFilter}
        />
      )}
      {saveErrors.length > 0 && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-start justify-between gap-2`}>
          <ul className="list-disc pl-5">
            {saveErrors.map((m, i) => (
              <li key={i}>{m.msg(t)}</li>
            ))}
          </ul>
          {conflict && <Button onClick={() => setReloadKey((k) => k + 1)}>{dp.reloadGrid}</Button>}
        </div>
      )}
      {loadError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{loadError.msg(t)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{dp.retry}</Button>
        </div>
      )}

      {/* AC-DEL-03.21: không còn thẻ bọc có dải tiêu đề, lưới là vùng chính. `TabPanel` nối vùng này với tab đang chọn. */}
      <TabPanel idPrefix={VIEW_TABS} id={mode}>
        <div aria-busy={loading || undefined}>
          {mode === 'month' && (
            <MonthView ym={month} grid={monthData} todayIso={today} loading={monthLoading} failedWeeks={monthFailed} onPickDay={pickMonthDay} onReload={() => setMonthReload((k) => k + 1)} />
          )}
          {mode !== 'month' && loading && <p className="p-4 text-sm text-fg-muted">{t.common.loading}</p>}
          {mode === 'week' && !loading && !loadError && week !== null && (
            <WeekView trips={exportTrips} days={week.days} todayIso={today} flashCells={flashCells} canEdit={editable} hideSupplier={supplierId !== ''} shortageByLine={shortageByLine} onOpen={setOpenTrip} onMove={handleMove} />
          )}
          {mode === 'table' && !loading && empty && <p className="p-4 text-sm text-fg-muted">{factoryId || materialId ? dp.emptyFiltered(editable) : dp.emptyWeek(editable)}</p>}
          {mode !== 'month' && allHidden && <p className="p-4 text-sm text-fg-muted">{dp.emptyFiltered(false)}</p>}
          {mode === 'table' && !loading && !loadError && view.rows.length > 0 && (
            // Vùng cuộn riêng (cả hai chiều) để đầu bảng dính trên và hai cột trái dính trái cùng lúc. Khung viền chỉ còn ở lưới bảng (AC-DEL-03.21).
            <div className={`${CARD} overflow-hidden`}>
              <div ref={gridRef} role="region" aria-label={heading.scrollAria} tabIndex={0} className="table-fill relative max-h-[75vh] overflow-x-auto overflow-y-auto md:min-h-90 md:max-h-[max(22.5rem,calc(100dvh-10rem))] md:flex-1 md:[contain:size]">
                <table className="w-full min-w-[48rem] border-separate border-spacing-0 text-sm">
                  <thead className="text-left text-primary">
                    <tr>
                      <th className={`${COL1} sticky top-0 z-20 border-b border-line bg-primary-tint px-3 py-2 font-semibold`}>{dp.grid.factoryMaterial}</th>
                      <th className={`${COL2} sticky top-0 z-20 border-b border-line bg-primary-tint px-3 py-2 font-semibold xl:z-20`}>{dp.grid.supplierPoNote}</th>
                      {days.map((d, i) => (
                        <th
                          key={d}
                          aria-current={d === today ? 'date' : undefined}
                          className={`sticky top-0 z-10 border-b border-line bg-primary-tint px-2 py-2 text-right ${i === SUNDAY_INDEX && d !== today ? SUNDAY_HATCH : ''} ${d === today ? 'border-b-2 border-b-primary font-bold text-primary' : 'font-semibold text-fg'}`}
                        >
                          {dp.days[i]}
                          <span className={`block text-xs ${d === today ? 'font-semibold' : 'font-normal text-fg-muted'}`}>{fmt.date(d, timeZone).slice(0, 5)}</span>
                          {d === today && (
                            <span className="block text-[10px] font-bold uppercase tracking-wide" aria-hidden="true">
                              ● {dp.calendar.today}
                            </span>
                          )}
                          {d === today && <span className="sr-only"> ({dp.grid.todayAria})</span>}
                        </th>
                      ))}
                      <th className="sticky top-0 z-10 border-b border-line bg-primary-tint px-2 py-2 text-right font-semibold">{dp.grid.total}</th>
                      {editable && <th className="sticky top-0 z-20 xl:right-0 w-18 min-w-18 border-b border-line bg-primary-tint px-2 py-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {view.rows.map((l, r) => (
                      <PlanRows
                        key={l.key}
                        line={l}
                        row={r}
                        shortage={shortageByLine.get(l.key)}
                        editable={editable}
                        shortVisible={!dirty}
                        cellErrors={cellErrors}
                        highlighted={l.key === highlightKey}
                        baseline={baseline}
                        noteEdited={noteChanged(noteBaseline, l)}
                        onNote={setNote}
                        todayIndex={days.indexOf(today)}
                        onCell={setCell}
                        onKey={onCellKey}
                        onRemove={setDraft}
                        flashCells={flashCells}
                      />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <th scope="row" className={`${COL1} sticky bottom-0 z-20 border-t-2 border-line-strong bg-primary-tint px-3 py-2 text-left`}>
                        {dp.grid.dayTotal}
                        {filtering && <span className="ml-1 text-xs font-normal text-fg-muted">({fmt.int(view.summary.shown)}/{fmt.int(view.summary.total)})</span>}
                      </th>
                      <td className={`${COL2} sticky bottom-0 z-20 border-t-2 border-line-strong bg-primary-tint`} />
                      {totals.planned.map((v, d) => (
                        <td key={d} className="sticky bottom-0 z-10 border-t-2 border-line-strong bg-primary-tint px-2 py-2 text-right">
                          {tons(v)}
                          <span className="block text-xs font-normal text-fg-muted">{totals.received[d] === 0 ? '' : tons(totals.received[d])}</span>
                        </td>
                      ))}
                      <td className="sticky bottom-0 z-10 border-t-2 border-line-strong bg-primary-tint px-2 py-2 text-right">
                        {tons(totals.planned.reduce((s, v) => s + v, 0))}
                        <span className="block text-xs font-normal text-fg-muted">{tons(totals.received.reduce((s, v) => s + v, 0))}</span>
                      </td>
                      {editable && <td className="sticky bottom-0 z-20 xl:right-0 w-18 min-w-18 border-t-2 border-line-strong bg-primary-tint" />}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      </TabPanel>

      {/* Thanh lưu nổi (AC-DEL-03.15): hiện khi có ô đổi chưa lưu; gọi đúng save() và guard(tải lại lưới) như nút Lưu và "Tải lại lưới". Bọc h-0 + sticky để không chiếm chỗ bố cục. */}
      {editable && mode !== 'month' && dirty && (
        <div className="pointer-events-none sticky bottom-3 z-30 h-0 overflow-visible">
          <div
            role="status"
            aria-live="polite"
            aria-label={dp.floatBar.label}
            className="pointer-events-auto absolute bottom-0 left-1/2 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded border border-line-strong bg-fg px-3 py-2 text-sm text-surface shadow-card"
          >
            <span className="font-semibold tabular-nums">
              {dp.floatBar.count(fmt.int(changed))}
              {suggestedCells > 0 && <span className="ml-1 font-normal">{dp.floatBar.fromSuggest(fmt.int(suggestedCells))}</span>}
            </span>
            <Button className="min-h-10" disabled={saving} title={dp.floatBar.undoTitle} onClick={() => guard(() => setReloadKey((k) => k + 1))}>
              {dp.floatBar.undo}
            </Button>
            <Button variant="primary" className="min-h-10" disabled={saving} onClick={() => void save()}>
              {saving ? dp.saving : dp.save}
            </Button>
          </div>
        </div>
      )}

      {confirmSuggest && (
        <Dialog title={dp.suggestConfirm.title} onClose={() => setConfirmSuggest(false)}>
          <p className="text-sm">{dp.suggestScope}</p>
          <p className="text-sm text-fg-muted">{dp.hiddenHelp}</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirmSuggest(false)}>{t.common.cancel}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmSuggest(false);
                void suggest();
              }}
            >
              {dp.suggestConfirm.ok}
            </Button>
          </div>
        </Dialog>
      )}
      {openTrip && week && (
        <TripDialog
          trip={openTrip}
          days={week.days}
          canEdit={editable}
          onNote={(value) => {
            setNote(openTrip.lineKey, value);
            setOpenTrip((o) => (o ? { ...o, note: normalizeNote(value) ?? '' } : o));
          }}
          onMove={(to) => {
            handleMove(openTrip.lineKey, openTrip.day, to);
            setOpenTrip(null);
          }}
          onClose={() => setOpenTrip(null)}
        />
      )}
      {snapshotOpen && week && (
        <SnapshotDialog
          weekStart={week.weekStart}
          todayIso={today}
          timeZone={timeZone}
          unsaved={dirty}
          categoryOf={snapCategoryOf}
          factoryNames={snapFactoryNames}
          initial={{
            factory: factories.find((f) => String(f.factoryId) === factoryId)?.factoryCode ?? '',
            supplier: suppliers.find((x) => String(x.supplierId) === supplierId)?.supplierCode ?? '',
          }}
          onClose={() => setSnapshotOpen(false)}
          onChanged={() => setSnapSentTick((n) => n + 1)}
        />
      )}
      {adding && (
        <AddLineDialog
          defaultFactoryId={factoryId}
          prefill={prefill ?? undefined}
          days={week?.days}
          onClose={() => {
            setAdding(false);
            setPrefill(null);
          }}
          onAdd={addLine}
        />
      )}
    </section>
  );
}

function PlanRows({
  line,
  row,
  shortage,
  editable,
  shortVisible,
  cellErrors,
  highlighted,
  baseline,
  noteEdited,
  onNote,
  todayIndex,
  onCell,
  onKey,
  onRemove,
  flashCells,
}: {
  line: DraftLine;
  /** Cặp thiếu nguồn sau "Đề xuất" (AC-DEL-03.24): nhãn ⚠ đọc được bằng chữ; undefined = không thiếu. */
  shortage?: string;
  /** Chỉ số dòng trong danh sách ĐANG HIỆN: dùng cho phím Enter/mũi tên giữa các ô. */
  row: number;
  editable: boolean;
  /** Còn thiếu do server tính lúc tải; sửa ô thì số cũ không còn đúng nên chỉ hiện khi chưa có thay đổi nào. */
  shortVisible: boolean;
  cellErrors: Set<string>;
  /** Dòng được tô vì vào từ "+ Lịch giao" mà PO đã có dòng trong tuần (AC-SUP-06.11). */
  highlighted: boolean;
  baseline: Baseline;
  /** Ghi chú đã khác lúc tải (AC-DEL-03.29). */
  noteEdited: boolean;
  onNote(key: string, value: string): void;
  todayIndex: number;
  onCell(key: string, day: number, value: string): void;
  onKey(e: KeyboardEvent<HTMLInputElement>): void;
  onRemove(update: (rows: DraftLine[]) => DraftLine[]): void;
  /** Ô vừa lưu ("khóa dòng:ngày"): dòng của ô đó sáng nhẹ một lần (AC-DEL-03.22). */
  flashCells: ReadonlySet<string>;
}) {
  const { t, fmt } = useI18n();
  const g = t.deliveryPlans.grid;
  const tons = (v: number) => fmt.dec(v, 3);
  const muted = 'text-xs text-fg-muted';
  // Hai dòng phụ "Đã nhận", "Còn thiếu" (AC-DEL-03.18): chữ nhỏ, sát dòng chính để mỗi dòng lưới gọn hơn; số vẫn do server trả (G3).
  const sub = 'text-[11px] leading-4 text-fg-muted';
  const plannedTotal = line.cells.reduce((s, c) => s + (Number(c.trim().replace(',', '.')) || 0), 0);
  const receivedTotal = line.received.reduce((s, v) => s + v, 0);
  const shortOk = line.short !== null && shortVisible;
  // Sáng sau khi lưu: chỉ ô không dính (ô dính mà mờ về trong suốt sẽ lộ nội dung cuộn bên dưới).
  const saved = line.cells.some((_, d) => flashCells.has(`${line.key}:${d}`)) ? 'row-flash' : '';
  // Dòng nháp "Đề xuất": vạch vàng bên trái (nền ô dính phải đặc nên không tô cả hàng).
  const draftEdge = line.draft ? 'border-l-4 border-l-highlight' : 'border-l-4 border-l-transparent';
  // Dòng được tô: ô dính trái phải đặc (đè nội dung cuộn bên dưới) nên dùng màu nền đặc của theme + vạch vàng; các ô còn lại phủ nhẹ màu nhấn.
  const mark = highlighted ? 'bg-primary-tint! border-l-highlight!' : '';
  const todayCol = (d: number) => (d === todayIndex ? 'bg-primary-tint' : d === SUNDAY_INDEX ? SUNDAY_HATCH : '');
  const po = poLabel(line.poNumber, line.factoryCode);
  const poFull = po.kind === 'po' ? g.po(po.full) : g.poLater;
  const poShort = po.kind === 'po' ? po.text : g.poLater;
  const supplierTitle = `${line.supplierCode} · ${line.supplierName}`;
  return (
    <>
      <tr className={`group ${highlighted ? 'bg-highlight/20' : ''}`} data-line-key={line.key}>
        <td className={`${COL1} ${mark} ${draftEdge} border-t border-line px-3 py-1.5 align-top`}>
          {/* Mã + chip nhà máy một dòng, tên NL hai dòng, tooltip đủ tên (AC-SUP-06.8; nợ UI 06/11: tên bị cắt). */}
          <div className="flex items-center gap-1.5 font-semibold">
            <span title={`${t.deliveryPlans.filter.factory}: ${line.factoryCode}`} className="shrink-0 whitespace-nowrap rounded-chip border border-line-strong px-1 text-xs font-normal text-fg-muted">
              {line.factoryCode}
            </span>
            <span className="truncate" title={line.materialCode}>
              {line.materialCode}
            </span>
            {shortage && (
              <span title={shortage} className="shrink-0 text-warning">
                <AlertTriangle aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4" />
                <span className="sr-only">{shortage}</span>
              </span>
            )}
            {line.draft && <span className="shrink-0 rounded-chip bg-highlight px-1.5 py-0.5 text-xs font-semibold text-highlight-fg">{g.draft}</span>}
          </div>
          <div className={`${muted} line-clamp-2 leading-tight`} title={`${line.materialCode} — ${line.materialName}`}>
            {line.materialName}
          </div>
          {/* Dưới xl (<1280px): COL2 ẩn nên NCC (tên ngắn) · PO · ghi chú gộp thành dòng phụ của cột dính duy nhất. */}
          {/* Hai dòng ngắn (NCC, rồi PO · ghi chú) để số PO không bị cắt ở cột 144px (đo 375px). */}
          <div className="hidden truncate max-xl:block text-xs font-semibold text-primary" title={supplierTitle}>
            {supplierLabelText({ name: line.supplierName || line.supplierCode, shortName: line.supplierShortName })}
          </div>
          <div className="hidden max-xl:block">
            <NoteEditor
              note={line.note}
              editable={editable}
              edited={noteEdited}
              addLabel={g.noteAdd}
              editAria={g.noteEditAria(line.factoryCode, line.materialCode)}
              inputAria={g.noteInputAria(line.factoryCode, line.materialCode)}
              editedLabel={g.noteEdited}
              onCommit={(v) => onNote(line.key, v)}
              prefix={
                <span className={`shrink-0 tabular-nums ${po.kind === 'later' ? 'italic text-warning-soft-fg' : ''}`} title={poFull}>
                  {poShort}
                </span>
              }
            />
          </div>
        </td>
        <td className={`${COL2} xl:z-[1] border-t border-line px-2 py-1.5 align-top`}>
          {/* AC-DEL-03.18: tên NCC ngắn (Q-130), PO bỏ tiền tố nhà máy đã có ở chip cột trái; số đầy đủ ở title. */}
          <div className="truncate text-xs font-semibold text-primary" title={supplierTitle}>
            <SupplierLabel name={line.supplierName || line.supplierCode} shortName={line.supplierShortName} />
          </div>
          {po.kind === 'po' ? (
            <div className="truncate text-xs font-medium tabular-nums" title={poFull}>
              {po.text}
            </div>
          ) : (
            <div className="mt-0.5 w-fit max-w-full truncate rounded-chip bg-warning-soft px-1 text-[11px] font-medium italic text-warning-soft-fg">{g.poLater}</div>
          )}
          <NoteEditor
            note={line.note}
            editable={editable}
            edited={noteEdited}
            addLabel={g.noteAdd}
            editAria={g.noteEditAria(line.factoryCode, line.materialCode)}
            inputAria={g.noteInputAria(line.factoryCode, line.materialCode)}
            editedLabel={g.noteEdited}
            onCommit={(v) => onNote(line.key, v)}
          />
        </td>
        {line.cells.map((c, d) => {
          const bad = cellErrors.has(`${line.key}:${d}`);
          const edited = cellChanged(baseline, line.key, d, c);
          const delivery = c !== '' ? line.hints?.[d] : undefined;
          const lines = delivery ? explainLines(t, fmt, delivery) : [];
          return (
            <td key={d} className={`border-t border-line px-1 py-1 align-top ${todayCol(d)} ${saved}`}>
              {editable ? (
                <Input
                  inputMode="decimal"
                  data-cell={`${row}:${d}`}
                  aria-label={g.cellAria(line.factoryCode, line.materialCode, t.deliveryPlans.days[d])}
                  aria-invalid={bad}
                  className={`h-10 min-w-16 px-1.5 text-right ${edited ? 'bg-highlight/25! border-highlight!' : ''}`}
                  value={c}
                  onChange={(e) => onCell(line.key, d, e.target.value)}
                  onKeyDown={onKey}
                />
              ) : (
                <div className={`px-2 py-2 text-right ${edited ? 'bg-highlight/25' : ''}`}>{c === '' ? <span className="text-fg-muted">—</span> : tons(Number(c))}</div>
              )}
              {delivery && (
                <span className="block text-right text-xs text-primary" title={lines.join('\n')} aria-label={g.hintAria(lines.join('; '))}>
                  {g.hint}
                </span>
              )}
            </td>
          );
        })}
        <td className={`border-t border-line px-2 py-1.5 text-right align-top font-semibold ${saved}`}>{tons(plannedTotal)}</td>
        {editable && (
          <td className={`${ACT} border-t border-line py-1 align-top`}>
            <Button aria-label={g.removeAria(line.factoryCode, line.materialCode)} onClick={() => onRemove((rows) => rows.filter((r) => r.key !== line.key))}>
              {g.remove}
            </Button>
          </td>
        )}
      </tr>
      <tr className={`${sub} ${highlighted ? 'bg-highlight/20' : ''}`}>
        <td className={`${COL1} ${mark} ${draftEdge} px-3`}>{g.received}</td>
        <td className={`${COL2} xl:z-[1]`} />
        {line.received.map((v, d) => (
          <td key={d} className={`px-2 text-right ${todayCol(d)}`}>
            {v === 0 ? '' : tons(v)}
          </td>
        ))}
        <td className="px-2 text-right">{tons(receivedTotal)}</td>
        {editable && <td className={ACT} />}
      </tr>
      <tr className={`${sub} ${highlighted ? 'bg-highlight/20' : ''}`}>
        <td className={`${COL1} ${mark} ${draftEdge} px-3 pb-1.5`}>{g.short}</td>
        <td className={`${COL2} xl:z-[1]`} />
        {line.cells.map((_, d) => (
          <td key={d} className={`px-2 pb-1.5 text-right ${todayCol(d)} ${shortOk && line.short![d] < 0 ? 'text-warning' : ''}`}>
            {shortOk && line.short![d] !== 0 ? tons(line.short![d]) : ''}
          </td>
        ))}
        <td className="px-2 pb-1.5 text-right">{shortOk ? tons(line.short!.reduce((s, v) => s + v, 0)) : '—'}</td>
        {editable && <td className={ACT} />}
      </tr>
    </>
  );
}
