// Thân chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3), dùng ở hai nơi: trang đầy đủ (PositionDetailPage) và panel trượt của bảng Vị thế
// (PositionPage + ui/Drawer). Cùng một API, cùng dữ liệu, không thêm số mới: chỉ gom khối thành nhóm có tiêu đề, số quan trọng (DOI, khả dụng,
// ngày hết hàng, tiêu hao/ngày) nằm trên cùng. Thứ tự: số chính → tồn kho và nhu cầu → dự phóng → đơn hàng và vận chuyển → khóa tồn.
// Mỗi mục là một khối gập/mở trong một danh sách (FoldBlock, AC-POS-01.80, UI-5): tồn kho, dự phóng, PO chưa giao mở sẵn; còn lại đóng.
// 403 là cặp ngoài phạm vi nhà máy được gán; 404 là ngày chưa nạp hoặc cặp không theo dõi. Chữ qua t, số và ngày qua fmt (US-ALL-04);
// thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4). Công thức ở server (G3), đây chỉ hiển thị.
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useToast } from '../notifications/NotificationProvider';
import { CreateBlockDialog, ReleaseBlockDialog, type ReleasableBlock } from '../blocks/BlockDialogs';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import { Skeleton } from '../ui/Skeleton';
import { ALERT_ERROR, ALERT_OK, BUTTON, FOCUS_RING } from '../ui/styles';
import { DemandOverrideSection } from './DemandOverrideSection';
import { blockOpenByDefault, canShowCreateBlock, canShowCreatePurchase, canShowPlanButtons, canShowTransferLink, canShowReleaseBlock, foldToOpenOnJump, jumpKeysFor, showJumpBar, showPoLineStatus, type JumpKey, type MainBlockKey } from './detailLogic';
import { deliveryPlanDayPath, transferDetailFromPairPath, transfersFromPairPath, type JumpParam } from './pairLinks';
import { CreatePurchaseDialog, QuickScheduleDialog, type DialogPo } from './PairActionDialogs';
import { planWeekPath, purchaseRequestCreatedPath } from './scheduleDraft';
import { listSuggestions, type Suggestion } from '../purchase-requests/purchaseRequestApi';
import { ManualTransferDialog } from '../transfers/ManualTransferDialog';
import { CreateTransferRequestDialog } from '../transfers/TransferRequestDialogs';
import { canCreateTransferRequest, canViewTransferRequests, pairCreatedPath } from '../transfers/transferRequestLogic';
import type { TransferSource } from '../transfers/transferRequestApi';
import { FoldBlock, type FoldBlockProps } from './FoldBlock';
import { ManualTransferButton, ManualTransferInline, PendingTransferSection, SentRequestsSection, SourcesSection, usePairTransfer } from './PairTransferSections';
import { ProjectionSection } from './ProjectionSection';
import { getPositionDetail, type PositionDetail } from './positionApi';
import { BlockedKg, FlagChips, formatAge, LevelBadge, useDisplay } from './positionUi';

/** Lỗi đang hiện: mã HTTP và nguyên văn thông báo server; chữ của client chọn lúc vẽ để đổi ngôn ngữ giữa chừng vẫn đúng. */
interface Failure {
  status: number | null;
  server: string | null;
}

/** Khung trượt giảm đệm khối (AC-POS-01.29); trang đầy đủ rộng rãi hơn. */
const CompactContext = createContext(false);

function Section(props: Omit<FoldBlockProps, 'compact'>) {
  const compact = useContext(CompactContext);
  return <FoldBlock compact={compact} {...props} />;
}

/** Vùng đích trong DOM: các mục của thanh nhảy, thêm hai khối TO mà URL quay về gọi tên được (AC-POS-01.110). */
type JumpDom = JumpKey | 'pending' | 'transit';
/** `jump=` trên URL → vùng đích: URL gọi "po", "block"; thanh nhảy gọi "orders", "blocks". */
const JUMP_DOM: Record<JumpParam, JumpDom> = { stock: 'stock', demand: 'demand', projection: 'projection', po: 'orders', block: 'blocks', transfer: 'transfer', pending: 'pending', transit: 'transit' };

/** Vùng đích của thanh nhảy mục (AC-POS-01.28): chừa chỗ dưới thanh dính khi cuộn tới. */
function JumpTarget({ id, children }: { id: JumpDom; children: ReactNode }) {
  return (
    <div data-jump={id} className="scroll-mt-14">
      {children}
    </div>
  );
}

/** Ô lưới chồng đôi (AC-POS-01.23): hai dòng "nhãn — số"; dòng 2 có thể bỏ (ô một số); `note` là dòng chú thích nhỏ phía dưới. */
function Pair({ a, b, note }: { a: { label: ReactNode; value: ReactNode }; b?: { label: ReactNode; value: ReactNode }; note?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-card border border-line bg-surface px-1.5 py-1.5 sm:px-2">
      <div className="flex items-baseline justify-between gap-2">
        <dt className="whitespace-nowrap text-xs text-fg-muted sm:whitespace-normal">{a.label}</dt>
        <dd className="font-medium tabular-nums">{a.value}</dd>
      </div>
      {b && (
        <div className="flex items-baseline justify-between gap-2">
          <dt className="whitespace-nowrap text-xs text-fg-muted sm:whitespace-normal">{b.label}</dt>
          <dd className="font-medium tabular-nums">{b.value}</dd>
        </div>
      )}
      {/* AC-POS-01.30: dưới 640 px chú thích của ô gom về một dòng chung cuối thẻ, ô chỉ còn các dòng "nhãn — số". */}
      {note && <dd className="text-xs text-fg-muted max-sm:hidden">{note}</dd>}
    </div>
  );
}

/** Nhãn hai bản (AC-POS-01.30): dưới 640 px nhãn ngắn một dòng, từ 640 px nhãn đầy đủ như cũ. */
function Lbl({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  );
}

/** Nhóm có tiêu đề: gom vài khối cùng chủ đề; tên nhóm là tên của vùng cho trình đọc màn hình. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  // Khung trượt bỏ dòng tiêu đề nhìn thấy (thanh nhảy mục thay vai trò); nhóm vẫn có tên cho trình đọc màn hình. Trang đầy đủ giữ tiêu đề (AC-POS-01.29).
  const compact = useContext(CompactContext);
  return (
    <div role="group" {...(compact ? { 'aria-label': title } : { 'aria-labelledby': id })} className="flex flex-col">
      {!compact && (
        <h2 id={id} className="border-b border-line-strong pb-1 text-xs font-medium text-fg-muted">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

/** Ô số chính: chữ lớn, viền mảnh; không tô màu theo mức (màu mức nằm ở LevelBadge, BR-10). */
function Key({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  const compact = useContext(CompactContext);
  return (
    <div className={`flex flex-col rounded-card border border-line bg-surface ${compact ? 'gap-0 p-1.5 sm:gap-0.5 sm:p-2' : 'gap-0.5 p-3'}`}>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-lg font-bold leading-tight">{value}</dd>
      {hint && <dd className="text-xs text-fg-muted">{hint}</dd>}
    </div>
  );
}

// Đầu bảng cùng kiểu bảng Vị thế: nền xám nhạt, chữ phụ (AC-POS-01.81); hàng chẵn tô xanh 5% (xem ROW).
const HEAD = 'bg-surface-muted text-fg-muted';
const TH = 'px-3 py-2 font-medium';
const TD = 'px-3 py-2';
// Bảng PO ở dạng ô chồng (AC-POS-01.26): đệm ngang hẹp để vừa 375 px không cuộn ngang.
const TH_C = 'px-2 py-1.5 font-medium';
const TD_C = 'px-2 py-1.5';
const ROW = 'border-t border-line even:bg-primary-soft';
// Mục không có dữ liệu: một dòng trong danh sách khối, cùng đường kẻ ngăn (AC-POS-01.27).
const EMPTY_LINE = 'border-b border-line py-2 text-sm text-fg-muted';

export interface PositionDetailBodyProps {
  factoryId: string;
  materialId: string;
  snapshotDate?: string;
  /** page: có tiêu đề h1 của cặp; drawer: tiêu đề đã nằm ở Drawer nên bỏ. */
  layout: 'page' | 'drawer';
  /** Gọi sau khi sửa nhu cầu hoặc khóa / mở khóa xong, để màn chứa (bảng Vị thế phía sau khung trượt) tải lại số đã tính. */
  onChanged?(): void;
  /** Gọi khi tải xong chi tiết: khung trượt dùng để đặt tiêu đề khi cặp không nằm trong trang đang hiện của bảng (AC-POS-01.22). */
  onLoaded?(info: { factoryCode: string; materialCode: string; materialName: string }): void;
  /** Mục cần cuộn tới khi tải xong (`jump=` của URL, AC-POS-01.110); chỉ làm một lần. */
  jump?: JumpParam | null;
  /** Đã xử lý `jump` (kể cả khi không tải được): màn chứa gỡ tham số khỏi URL (AC-POS-01.112). */
  onJumped?(): void;
}

export function PositionDetailBody({ factoryId, materialId, snapshotDate, layout, onChanged, onLoaded, jump, onJumped }: PositionDetailBodyProps) {
  const { t, kg, doi, date } = useDisplay();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const d = t.position.detail;
  const [detail, setDetail] = useState<PositionDetail | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  // Hộp thoại khóa / mở khóa mở từ mục "Lệnh khóa" (AC-LOC-02.6, AC-LOC-02.7); notice là thông báo sau khi lưu.
  const [blockDialog, setBlockDialog] = useState<null | { kind: 'create' } | { kind: 'release'; block: ReleasableBlock }>(null);
  const [notice, setNotice] = useState<((m: typeof t) => string) | null>(null);
  // Lọc bảng TO theo kho đi (Q-061 a): chỉ lọc dữ liệu đã có trên màn hình, không gọi thêm API; '' = tất cả.
  const [transitFrom, setTransitFrom] = useState('');
  // Đề nghị điều chuyển (F09): dòng nguồn đang mở hộp tạo; tạo xong chuyển sang tab đề nghị (AC-SUP-14.1).
  const [createSource, setCreateSource] = useState<TransferSource | null>(null);
  // Chuyển hàng (US-SUP-15): hộp thoại mở từ hàng nút điều chuyển, ở mọi mức.
  const [manualOpen, setManualOpen] = useState(false);
  // Khối chính (AC-POS-01.80): chỉ giữ khối người dùng đã bấm; khối chưa bấm theo mặc định của blockOpenByDefault.
  const [blockChoice, setBlockChoice] = useState<Partial<Record<MainBlockKey, boolean>>>({});
  // Hai mục điều chuyển đóng mặc định (AC-SUP-13.9).
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  // TO đang đi đường và Phiếu nhận sau ngày chốt đóng mặc định, ở cả khung trượt và trang đầy đủ (AC-POS-01.27, sửa 30/11/2026, UI-5).
  const [pendingOpen, setPendingOpen] = useState(false);
  const [transitOpen, setTransitOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  // Hộp "Thêm lịch giao" ngay tại chỗ (AC-POS-01.88): po = dòng PO đã bấm, null = nút chung "PO bổ sung sau".
  const [scheduleFor, setScheduleFor] = useState<{ po: DialogPo | null } | null>(null);
  // Hộp "Tạo đề nghị mua" (AC-POS-01.92) và dòng Gợi ý mua của cặp do server tính (BR-25) để điền sẵn.
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [pairSuggestion, setPairSuggestion] = useState<Suggestion | null>(null);
  // Thông báo sau khi lưu lịch giao / tạo đề nghị: chữ dựng lúc vẽ (đổi ngôn ngữ vẫn đúng) kèm liên kết.
  const [actionNotice, setActionNotice] = useState<{ text: (m: typeof t) => string; warn?: (m: typeof t) => string; link: { to: string; label: (m: typeof t) => string } } | null>(null);
  useEffect(() => {
    setScheduleFor(null);
    setPurchaseOpen(false);
    setActionNotice(null);
    setTransitFrom('');
    setNotice(null);
    setBlockDialog(null);
    setManualOpen(false);
    setCreateSource(null);
    setBlockChoice({});
    setSourcesOpen(false);
    setRequestsOpen(false);
    setPendingOpen(false);
    setTransitOpen(false);
    setReceiptsOpen(false);
  }, [factoryId, materialId, snapshotDate]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getPositionDetail({ factoryId, materialId, snapshotDate }, controller.signal)
      .then(setDetail)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setDetail(null);
        setError(err instanceof ApiError ? { status: err.status, server: err.message } : { status: null, server: null });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [factoryId, materialId, snapshotDate, reloadKey]);

  // 404 và 403 dùng câu của client (hiểu theo ngữ cảnh màn hình); lỗi khác hiện nguyên văn server.
  const errorMessage = (e: Failure) => (e.status === 404 ? d.notFound : e.status === 403 ? d.forbidden : (e.server !== null ? localizeApiMessage(e.server) : d.loadError));
  const emptyList = <p className="text-sm text-fg-muted">{d.emptyList}</p>;

  const p = detail?.position;
  useEffect(() => {
    if (p) onLoaded?.({ factoryCode: p.factoryCode, materialCode: p.materialCode, materialName: p.materialName });
  }, [p?.factoryId, p?.materialId]); // eslint-disable-line react-hooks/exhaustive-deps
  const lockPair = useMemo(
    () => (p ? { factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName } : null),
    [p?.factoryId, p?.factoryCode, p?.materialId, p?.materialCode, p?.materialName], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const changed = () => {
    setReloadKey((k) => k + 1);
    onChanged?.();
  };
  const drawer = layout === 'drawer';
  // Hai mục điều chuyển (AC-SUP-13.9, .10): chỉ gọi API khi có quyền (nguồn: create + phạm vi ALL; đang gửi: view). Server kiểm lại (G5).
  const canSources = canCreateTransferRequest(user);
  const canRequests = canViewTransferRequests(user);
  const { sources, requests } = usePairTransfer({
    factoryId: p?.factoryId ?? 0,
    materialId: p?.materialId ?? 0,
    snapshotDate: detail?.snapshotDate ?? '',
    canSources: canSources && p !== undefined,
    canRequests: canRequests && p !== undefined,
    reloadKey,
  });
  const sourceList = sources.state === 'ready' ? sources.list : [];
  const requestList = requests.state === 'ready' ? requests.list : [];
  const hasTransferSection = sourceList.length > 0 || requestList.length > 0;
  // Mục rỗng hoặc lỗi tải thu thành một chữ ngắn, gom chung dòng với TO và Phiếu nhận rỗng (AC-POS-01.27).
  const transferEmptyParts = hasTransferSection ? [] : [
    ...(sources.state === 'ready' && sourceList.length === 0 ? [t.transferRequests.pair.sourcesEmpty] : sources.state === 'error' ? [t.transferRequests.pair.sourcesLoadError] : []),
    ...(requests.state === 'ready' && requestList.length === 0 ? [t.transferRequests.pair.requestsEmpty] : requests.state === 'error' ? [t.transferRequests.pair.requestsLoadError] : []),
  ];
  const transferEmptyShort = hasTransferSection ? [] : [
    ...(sources.state === 'ready' && sourceList.length === 0 ? [t.transferRequests.pair.sourcesShort('0')] : sources.state === 'error' ? [t.transferRequests.pair.sourcesLoadError] : []),
    ...(requests.state === 'ready' && requestList.length === 0 ? [t.transferRequests.pair.requestsShort('0')] : requests.state === 'error' ? [t.transferRequests.pair.requestsLoadError] : []),
  ];
  const jumpLabel = (key: JumpKey) => (key === 'transfer' ? t.transferRequests.pair.jump : d.jump[key]);
  // Nút lịch giao (AC-SUP-06.10 sửa 02/12/2026, AC-POS-01.88): mở hộp "Thêm lịch giao" tại chỗ; chỉ ẩn / hiện, server kiểm quyền và phạm vi khi lưu (G5).
  const showPlanButtons = p ? canShowPlanButtons(user, p.factoryId) : false;
  const openSchedule = (po: DialogPo | null) => {
    setActionNotice(null);
    setScheduleFor({ po });
  };
  const planButton = `${BUTTON} min-h-8 px-2 py-0.5 text-xs`;
  const planButtonSize = 'min-h-8 px-2 py-0.5 text-xs';
  // Nút "Tạo đề nghị mua" (AC-POS-01.92): đọc dòng Gợi ý mua của cặp (server tính) chỉ khi có quyền; lỗi đọc thì coi như không có gợi ý.
  const showPurchase = p ? canShowCreatePurchase(user, p.factoryId) : false;
  useEffect(() => {
    setPairSuggestion(null);
    if (!showPurchase || !p || !detail) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ snapshotDate: detail.snapshotDate, factoryId: String(p.factoryId), search: p.materialCode, pageSize: 'all' }).toString();
    listSuggestions(qs, controller.signal)
      .then((res) => setPairSuggestion(res.data.find((r) => r.materialId === p.materialId && r.factoryId === p.factoryId) ?? null))
      .catch(() => undefined);
    return () => controller.abort();
  }, [showPurchase, p?.factoryId, p?.materialId, p?.materialCode, detail?.snapshotDate, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const shortage = detail?.projection?.tier2.sourceShortage ?? null;
  const openPurchase = () => {
    setActionNotice(null);
    setPurchaseOpen(true);
  };
  const purchaseButton =
    showPurchase && p ? (
      <Button size="sm" className={planButtonSize} aria-label={t.position.createPr.aria(p.factoryCode, p.materialCode)} onClick={openPurchase}>
        {t.position.createPr.button}
      </Button>
    ) : null;
  const showTransferLink = canShowTransferLink(user);
  // Liên kết đi mang theo cặp, ngày chốt và mục đang bấm để quay về đúng chỗ (AC-POS-01.107 → .109). Thiếu quyền thì không có liên kết (AC-POS-01.114).
  const planHref = p && can(user, 'delivery-plan.view') ? (day: string) => deliveryPlanDayPath(p, day, detail?.snapshotDate) : undefined;
  const toHref = (no: string, from: 'pending' | 'transit') => transferDetailFromPairPath(no, p!, detail?.snapshotDate, from); // chỉ gọi trong phần vẽ đã có p
  const anyRelease = p ? (detail?.lines.blocks ?? []).some((b) => canShowReleaseBlock(user, p.factoryId, b.endDate)) : false;
  // Ô chọn chỉ liệt kê kho đi có trong dữ liệu server trả về (phạm vi nhà máy do server kiểm, G5).
  const transitAll = detail?.lines.inTransit ?? [];
  const transitFromOptions = [...new Set(transitAll.map((x) => x.fromFactoryCode))].sort();
  const transitSelected = transitFromOptions.includes(transitFrom) ? transitFrom : '';
  const transitRows = transitSelected === '' ? transitAll : transitAll.filter((x) => x.fromFactoryCode === transitSelected);
  // Thanh nhảy mục (AC-POS-01.28): cuộn tới vùng đích rồi đưa tiêu điểm vào tiêu đề mục (bàn phím và trình đọc màn hình theo tới nơi).
  const forecastNewer = p?.dataWarnings.includes('FORECAST_NEWER_THAN_OVERRIDE') ?? false;
  const isOpen = (key: MainBlockKey) => blockChoice[key] ?? blockOpenByDefault(key, forecastNewer);
  const setBlock = (key: MainBlockKey, open: boolean) => setBlockChoice((c) => ({ ...c, [key]: open }));
  const fold = (key: MainBlockKey) => ({ open: isOpen(key), onToggle: () => setBlock(key, !isOpen(key)) });
  const jumpTo = (key: JumpDom, restoreRoot?: Element | null) => (e?: MouseEvent<HTMLButtonElement>) => {
    // Đích đang đóng thì mở ra rồi mới cuộn (AC-POS-01.28).
    let opened = false;
    if (key === 'pending') {
      opened = !pendingOpen;
      setPendingOpen(true);
    } else if (key === 'transit') {
      if (transitEmpty) return; // cặp không còn TO đang đi đường: chỉ mở khung ở đầu (AC-POS-01.113)
      opened = !transitOpen;
      setTransitOpen(true);
    } else if (key !== 'transfer') {
      opened = !isOpen(key);
      setBlock(key, true);
    } else {
      const open = foldToOpenOnJump(
        { transit: !transitEmpty, receipts: !receiptsEmpty, sources: sourceList.length > 0, requests: requestList.length > 0 },
        { transit: transitOpen, receipts: receiptsOpen, sources: sourcesOpen, requests: requestsOpen },
      );
      opened = open !== null;
      if (open === 'transit') setTransitOpen(true);
      else if (open === 'receipts') setReceiptsOpen(true);
      else if (open === 'sources') setSourcesOpen(true);
      else if (open === 'requests') setRequestsOpen(true);
    }
    const root = e ? e.currentTarget.closest('[data-drawer-body]') : restoreRoot;
    const target = root?.querySelector<HTMLElement>(`[data-jump="${key === 'transit' ? 'transfer' : key}"]`); // khối TO đang đi đường đứng đầu nhóm "Chuyển"
    if (!target) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'start', behavior: reduce || !e ? 'auto' : 'smooth' });
    // Khối vừa mở dài dần trong 200ms: cuộn lại khi trượt xong để đích nằm sát thanh nhảy.
    if (opened) window.setTimeout(() => target.scrollIntoView({ block: 'start', behavior: 'auto' }), 260);
    const heading = target.querySelector<HTMLElement>('h2, h3, [data-jump-title]');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  // Quay về từ Kế hoạch giao hoặc Điều chuyển (AC-POS-01.110): đợi chi tiết tải xong rồi mới cuộn. Mục không có ở cặp này thì không cuộn (AC-POS-01.113).
  // "Chuyển" còn đợi hai danh sách của cặp, vì khi không có TO đang đi đường và phiếu nhận thì khối chỉ có nhờ chúng.
  const bodyRef = useRef<HTMLDivElement>(null);
  const jumped = useRef(false);
  const pairListPending = (allowed: boolean, state: string) => allowed && (state === 'loading' || state === 'off');
  useEffect(() => {
    if (!jump || jumped.current || loading) return;
    if (p && jump === 'transfer' && (pairListPending(canSources, sources.state) || pairListPending(canRequests, requests.state))) return;
    jumped.current = true;
    if (p) jumpTo(JUMP_DOM[jump], bodyRef.current)();
    onJumped?.();
  });
  const forecastNote = p?.forecastVersionDate
    ? p.forecastSource
      ? d.usage.forecastSource[p.forecastSource](date(p.forecastVersionDate))
      : d.usage.forecastVersion(date(p.forecastVersionDate))
    : undefined;
  const factsTitle = (
    <>
      {d.facts.title}
      <span className="sm:hidden">{d.facts.unitSuffix}</span>
    </>
  );
  const transitEmpty = transitAll.length === 0;
  const receiptsAll = detail?.lines.receiptsAfter ?? [];
  const receiptsEmpty = receiptsAll.length === 0;
  // TO chờ xuất, chờ về (BR-81): server trả rỗng ở ngày chốt không phải mới nhất; không dữ liệu thì không có mục (AC-POS-01.100).
  const pendingList = detail?.lines.pendingTransfers ?? [];
  // Nhóm điều chuyển có khối để nhảy tới khi một trong bốn mục có dữ liệu.
  const showTransferBlocks = hasTransferSection || !transitEmpty || !receiptsEmpty;
  const jumpKeys = jumpKeysFor(showTransferBlocks);
  // Chuyển hàng (AC-SUP-15.23): đặt cuối nhóm khối điều chuyển; không có khối nào thì nằm trong dòng chữ "mục rỗng" đã có, nên không thêm hàng mới.
  const manualLabel = t.transferRequests.manual.trigger;
  const manualAria = p ? t.transferRequests.manual.triggerAria(p.factoryCode, p.materialCode) : manualLabel;
  const manualInline = canSources && !showTransferBlocks ? <ManualTransferInline label={manualLabel} aria={manualAria} onClick={() => setManualOpen(true)} /> : null;
  // Dòng chữ chứa nút khi không có khối nào: dòng gộp "TO (0) · Phiếu nhận (0) · …". Dưới 640 px dùng nhãn ngắn để nút không làm dòng dài thêm (AC-SUP-15.23).
  const manualHostParts = [d.transit.title(0), d.receipts.title(0)];
  const manualHostText = [...manualHostParts, ...transferEmptyParts].join(' · ');
  const manualHostShort = [...manualHostParts, ...transferEmptyShort].join(' · ');
  const emptyLine = (text: string) =>
    manualInline && text === manualHostText ? (
      <p className={EMPTY_LINE}>
        <span className="sm:hidden">{manualHostShort}</span>
        <span className="max-sm:hidden">{text}</span>
        {text ? ' · ' : ''}
        {manualInline}
      </p>
    ) : (
      <p className={EMPTY_LINE}>{text}</p>
    );
  const transitSection = !transitEmpty && (
    <Section
      title={d.transit.title(transitRows.length)}
      // Tổng đi đường là số server trả cho cả cặp (G3); đang lọc một kho đi thì ẩn để không đọc nhầm là tổng của phần lọc.
      summary={transitSelected === '' ? `${kg(p?.inTransitKg ?? 0)} kg` : undefined}
      open={transitOpen}
      onToggle={() => setTransitOpen((o) => !o)}
    >
      <Field label={d.transit.filterFactory} className="max-w-xs">
        {(c) => (
          <Select {...c} value={transitSelected} onChange={(e) => setTransitFrom(e.target.value)}>
            <option value="">{d.transit.filterAll}</option>
            {transitFromOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {transitRows.length === 0 ? (
        <p className="text-sm text-fg-muted">{d.transit.emptyFiltered}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left text-sm">
            <thead className={HEAD}>
              <tr>
                <th className={TH}>{d.transit.toNumber}</th>
                <th className={TH}>{d.transit.from}</th>
                <th className={TH}>{d.transit.shipped}</th>
                <th className={`${TH} text-right`}>{d.transit.shippedKg}</th>
              </tr>
            </thead>
            <tbody>
              {transitRows.map((tr) => (
                <tr key={tr.transferNumber} className={ROW}>
                  <td className={TD}>
                    {showTransferLink ? (
                      <Link className={`inline-flex items-center rounded text-primary hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`} to={toHref(tr.transferNumber, 'transit')}>
                        {tr.transferNumber}
                      </Link>
                    ) : (
                      tr.transferNumber
                    )}
                  </td>
                  <td className={TD}>{tr.fromFactoryCode}</td>
                  <td className={TD}>{date(tr.shippedDate)}</td>
                  <td className={`${TD} text-right`}>{kg(tr.shippedKg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
  const receiptsSection = !receiptsEmpty && (
    <Section title={d.receipts.title(receiptsAll.length)} open={receiptsOpen} onToggle={() => setReceiptsOpen((o) => !o)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-left text-sm">
          <thead className={HEAD}>
            <tr>
              <th className={TH}>{d.receipts.number}</th>
              <th className={TH}>{d.receipts.poNumber}</th>
              <th className={TH}>{d.receipts.date}</th>
              <th className={`${TH} text-right`}>{d.receipts.kg}</th>
            </tr>
          </thead>
          <tbody>
            {receiptsAll.map((r) => (
              <tr key={r.receiptNumber} className={ROW}>
                <td className={TD}>{r.receiptNumber}</td>
                <td className={TD}>{r.poNumber}</td>
                <td className={TD}>{date(r.inventoryDate)}</td>
                <td className={`${TD} text-right`}>{kg(r.receivedKg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-muted">{d.receipts.note}</p>
    </Section>
  );
  return (
    <CompactContext.Provider value={drawer}>
    <div aria-busy={loading || undefined} ref={bodyRef} className={`flex flex-col ${drawer ? 'gap-3' : 'gap-4'} max-sm:gap-2`}>
      {loading && detail && <p className="text-sm text-fg-muted">{t.common.loading}</p>}
      {/* Lần tải đầu (AC-POS-01.79): khung chờ đúng dáng khung chi tiết (bốn ô số chính, vài khối). */}
      {loading && !detail && (
        <div data-detail-loading className="flex flex-col gap-3">
          <span className="sr-only">{t.common.loading}</span>
          <Skeleton className="h-5 w-2/3" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
          <Skeleton className="h-32" />
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{errorMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.position.retry}</Button>
        </div>
      )}

      {detail && p && (
        <>
          {showJumpBar(layout) && (
            <nav aria-label={d.jump.label} className="sticky top-0 z-10 -mx-3 -mt-3 mb-3 flex gap-1 border-b border-line bg-surface-raised px-3 py-1.5 max-sm:py-px sm:flex-wrap before:absolute before:inset-x-0 before:-top-3 before:h-3 before:bg-surface-raised">
              {jumpKeys.map((key) => (
                <Button key={key} size="sm" onClick={jumpTo(key)} className="min-h-10 whitespace-nowrap px-2.5 lg:min-h-8 text-xs max-sm:min-w-0 max-sm:flex-1 max-sm:px-1">
                  {jumpLabel(key)}
                </Button>
              ))}
              {/* AC-POS-01.38: từ 640 px, mã nhà máy · mã nguyên liệu — tên cùng hàng với các nút (canh phải, cắt bằng dấu ba chấm, title đủ tên). flex-basis 0 và min-w-0 nên không đẩy nút co hay xuống dòng; aria-hidden vì tiêu đề khung đã đọc đúng nội dung này. */}
              <span aria-hidden="true" title={`${p.factoryCode} · ${p.materialCode} — ${p.materialName}`} className="hidden min-w-0 flex-1 basis-0 self-center truncate pl-2 text-right text-xs text-fg-muted sm:block">
                {p.factoryCode} · {p.materialCode} — {p.materialName}
              </span>
            </nav>
          )}
          <header className="flex flex-col gap-1">
            {layout === 'page' && (
              <h1 className="text-xl font-bold">
                {p.factoryCode} · {p.materialCode} — {p.materialName}
              </h1>
            )}
            <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <LevelBadge level={p.level} />
              <span>
                {d.snapshot(date(detail.snapshotDate))} · {p.category} · {p.materialGroup}
              </span>
            </p>
            <FlagChips flags={p.dataWarnings} poLateAge={p.poLateAge} usageDeviation={p.usageDeviation} />
          </header>

          <dl className={`grid grid-cols-2 sm:grid-cols-4 ${drawer ? 'gap-1.5 sm:gap-2' : 'gap-2'}`}>
            <Key label={d.stock.doi} value={doi(p.doi)} />
            <Key label={d.stock.available} value={kg(p.availableKg)} hint={d.stock.availableHint} />
            <Key label={d.stock.stockoutDate} value={date(p.stockoutDate)} />
            <Key label={d.usage.used} value={kg(p.dailyKg)} />
          </dl>

          {/* Danh sách khối (AC-POS-01.80): khung trượt nối liền các khối, trang đầy đủ chừa khoảng giữa các nhóm. */}
          <div className={`flex flex-col ${drawer ? 'border-t border-line' : 'gap-4'}`}>
          <Group title={d.group.stockDemand}>
            <JumpTarget id="stock">
              <Section title={factsTitle} {...fold('stock')}>
                <dl className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
                  <Pair a={{ label: <Lbl short={d.facts.short.soh} full={d.stock.soh} />, value: kg(p.sohKg) }} b={{ label: <Lbl short={d.facts.short.blocked} full={d.stock.blocked} />, value: <BlockedKg value={p.blockedKg} /> }} />
                  <Pair a={{ label: <Lbl short={d.facts.short.inTransit} full={d.stock.inTransit} />, value: kg(p.inTransitKg) }} b={{ label: <Lbl short={d.facts.short.poPending} full={d.stock.poPending} />, value: kg(p.poPendingKg) }} />
                  <Pair
                    a={{ label: <Lbl short={d.facts.short.demand} full={d.usage.demand} />, value: kg(p.demandMonthKg) }}
                    b={{ label: <Lbl short={d.facts.short.forecast} full={d.usage.forecast} />, value: kg(p.forecastMonthKg) }}
                    note={forecastNote}
                  />
                  <Pair a={{ label: <Lbl short={d.facts.short.planned} full={d.usage.planned} />, value: kg(p.stdDailyKg) }} b={{ label: <Lbl short={d.facts.short.actual} full={d.usage.actual} />, value: kg(p.actualDailyKg) }} />
                  <Pair a={{ label: <Lbl short={d.facts.short.mtd} full={d.usage.mtd} />, value: kg(p.mtdUsageKg) }} b={{ label: <Lbl short={d.facts.short.activeDays} full={d.facts.activeDays} />, value: p.activeDays }} />
                  <Pair a={{ label: <Lbl short={d.facts.short.cover} full={d.stock.cover} />, value: doi(p.coverDoi) }} note={d.stock.coverHint} />
                </dl>
                {p.demandOverride && (
                  <p className="text-sm text-fg-muted">
                    {d.usage.override(kg(p.demandOverride.demandKg), date(p.demandOverride.effectiveDate), p.demandOverride.createdBy, p.demandOverride.reason)}
                  </p>
                )}
                <p className="text-sm">
                  {d.facts.thresholdLine(p.thresholds.criticalDays, p.thresholds.warningDays, p.thresholds.overstockDays, d.thresholdSource[p.thresholds.source])}
                  <span className="text-xs text-fg-muted"> · {d.stock.doiHint}</span>
                </p>
                {/* AC-POS-01.30: dưới 640 px các chú thích phụ của ô gom thành một dòng chung cuối thẻ. */}
                <p className="text-xs text-fg-muted sm:hidden">{[d.facts.dailyUnitNote, forecastNote, d.stock.coverHint].filter(Boolean).join(' · ')}</p>
              </Section>
            </JumpTarget>

            <JumpTarget id="demand">
            <DemandOverrideSection
              compact={drawer}
              factoryId={p.factoryId}
              materialId={p.materialId}
              snapshotDate={detail.snapshotDate}
              usedKg={p.demandMonthKg}
              override={p.demandOverride}
              forecastNewer={forecastNewer}
              onSaved={() => {
                setBlock('demand', true); // hết cờ "dự báo mới hơn" thì khối vẫn mở để đọc thông báo đã lưu
                changed();
              }}
              {...fold('demand')}
            />
            </JumpTarget>

          </Group>

          <Group title={d.group.projection}>
            <JumpTarget id="projection">
              {/* AC-POS-01.92: "Tạo đề nghị mua" đứng cạnh "Thiếu nguồn từ …" khi dự phóng báo thiếu nguồn. */}
              <ProjectionSection key={`${p.factoryId}-${p.materialId}`} projection={detail.projection} compact={drawer} shortageAction={shortage ? purchaseButton : null} planHref={planHref} {...fold('projection')} />
            </JumpTarget>
          </Group>

          <Group title={d.group.orders}>
            <JumpTarget id="orders">
              {actionNotice && (
                <div role="status" className={`${ALERT_OK} my-2 flex flex-col gap-1`}>
                  <span>{actionNotice.text(t)}</span>
                  {actionNotice.warn && <span>{actionNotice.warn(t)}</span>}
                  <Link className="font-medium underline" to={actionNotice.link.to}>
                    {actionNotice.link.label(t)}
                  </Link>
                </div>
              )}
              <Section
                tight
                title={d.po.title(detail.lines.purchaseOrders.length)}
                summary={`${kg(p.poPendingKg)} kg`}
                {...fold('orders')}
                actions={
                  (showPlanButtons || showTransferLink || (pairSuggestion && purchaseButton)) && (
                    <span className="flex flex-wrap items-center gap-2">
                      {showPlanButtons && (
                        <Button size="sm" className={planButtonSize} onClick={() => openSchedule(null)} aria-label={d.po.addScheduleGeneral}>
                          {/* AC-POS-01.31: dưới 640 px nhãn rút gọn; tên đầy đủ vẫn là nhãn cho trình đọc màn hình. */}
                          <span className="sm:hidden">{d.po.addScheduleShort}</span>
                          <span className="max-sm:hidden">{d.po.addScheduleGeneral}</span>
                        </Button>
                      )}
                      {/* AC-POS-01.92: cặp đang có gợi ý mua (BR-25, server tính) thì có "Tạo đề nghị mua" ngay ở khối PO. */}
                      {pairSuggestion && purchaseButton}
                      {/* AC-POS-01.36: cùng dòng với nút lịch giao nên không thêm hàng; hiện cả khi không có TO đang đi đường; dưới 640 px nhãn ngắn, tên đầy đủ là nhãn cho trình đọc màn hình. */}
                      {showTransferLink && (
                        <Link className={planButton} to={transfersFromPairPath(p.materialCode, p, detail.snapshotDate)} aria-label={d.po.allTransfers}>
                          {drawer ? (
                            // Khung trượt: nhãn ngắn ở mọi bề rộng (không theo breakpoint 640 px của viewport, vì khung rộng tối đa 48rem); nhãn đầy đủ nằm ở aria-label.
                            d.po.allTransfersShort
                          ) : (
                            <>
                              <span className="sm:hidden">{d.po.allTransfersShort}</span>
                              <span className="max-sm:hidden">{d.po.allTransfers}</span>
                            </>
                          )}
                        </Link>
                      )}
                    </span>
                  )
                }
              >
                {detail.lines.purchaseOrders.length === 0 ? (
                  emptyList
                ) : (
                  // AC-POS-01.26: ô chồng hai dòng, không đặt độ rộng tối thiểu nên không cuộn ngang ở 375 px; cột "Trạng thái dòng" chỉ ở trang đầy đủ (AC-POS-01.21).
                  <>
                  {/* AC-POS-01.31: dưới 640 px mỗi PO là khối hai dòng (trên: số PO, còn lại; dưới: mã NCC, ngày tạo, tuổi, nhãn trễ hạn, nút lịch giao); từ 640 px giữ bảng. */}
                  <div className="sm:hidden" role="list" aria-label={d.po.title(detail.lines.purchaseOrders.length)}>
                    <div className={`flex items-baseline justify-between gap-2 text-sm ${HEAD} ${TH_C}`} aria-hidden="true">
                      <span>{d.po.poNumber}</span>
                      <span>{d.po.remaining}</span>
                    </div>
                    {detail.lines.purchaseOrders.map((l) => (
                      <div key={`${l.poNumber}-${l.createdDate ?? ''}`} role="listitem" className={`${ROW} px-2 py-1 ${l.lateReceipt ? 'bg-danger-soft text-danger-soft-fg even:bg-danger-soft' : ''}`}>
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{l.poNumber}</span>
                          <span className="shrink-0 tabular-nums">{kg(l.remainingKg)}</span>
                        </div>
                        <div className={`mt-0.5 flex items-center justify-between gap-2 text-xs ${l.lateReceipt ? '' : 'text-fg-muted'}`}>
                          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span title={l.supplierName ?? undefined} aria-label={`${l.supplierCode} · ${l.supplierName}`}>
                              {l.supplierCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{date(l.createdDate)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatAge(t, l.age)}</span>
                            {l.lateReceipt && <span className="inline-block rounded-chip border border-danger/40 bg-surface px-1.5 py-0 text-xs font-semibold text-danger">{d.po.late}</span>}
                          </span>
                          {showPlanButtons && (
                            <Button size="sm" className={`${planButtonSize} shrink-0`} onClick={() => openSchedule(l)} aria-label={d.po.addScheduleAria(l.poNumber)}>
                              {d.po.addSchedule}
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="overflow-x-auto max-sm:hidden">
                    <table className="w-full text-left text-sm">
                      <thead className={HEAD}>
                        <tr>
                          <th className={TH_C}>
                            {d.po.poNumber} · {d.po.supplier}
                          </th>
                          <th className={`${TH_C} text-right`}>{d.po.remaining}</th>
                          <th className={TH_C}>
                            {d.po.created} · {d.po.age}
                          </th>
                          {showPoLineStatus(layout) && <th className={TH_C}>{d.po.status}</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {detail.lines.purchaseOrders.map((l) => (
                          <tr key={`${l.poNumber}-${l.createdDate ?? ''}`} className={`${ROW} align-top ${l.lateReceipt ? 'bg-danger-soft text-danger-soft-fg even:bg-danger-soft' : ''}`}>
                            <td className={TD_C}>
                              <div className="font-medium [overflow-wrap:anywhere]">{l.poNumber}</div>
                              <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${l.lateReceipt ? '' : 'text-fg-muted'}`}>
                                {drawer ? (
                                  // Khung trượt chỉ hiện mã NCC; tên đầy đủ hiện khi rê chuột hoặc nhận tiêu điểm (AC-POS-01.21, .26).
                                  <span tabIndex={0} title={l.supplierName ?? undefined} aria-label={`${l.supplierCode} · ${l.supplierName}`} className={`group relative cursor-help rounded ${FOCUS_RING}`}>
                                    {l.supplierCode}
                                    <span aria-hidden="true" className="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-max max-w-56 rounded-chip border border-line bg-surface-raised px-2 py-1 text-xs text-fg group-hover:block group-focus:block">
                                      {l.supplierName}
                                    </span>
                                  </span>
                                ) : (
                                  <>
                                    {l.supplierCode} · {l.supplierName}
                                  </>
                                )}
                                {showPlanButtons && (
                                  <Button size="sm" className={planButtonSize} onClick={() => openSchedule(l)} aria-label={d.po.addScheduleAria(l.poNumber)}>
                                    {d.po.addSchedule}
                                  </Button>
                                )}
                              </div>
                            </td>
                            <td className={`${TD_C} text-right`}>
                              <div>{kg(l.remainingKg)}</div>
                            </td>
                            <td className={TD_C}>
                              <div>{date(l.createdDate)}</div>
                              <div className={`text-xs ${l.lateReceipt ? '' : 'text-fg-muted'}`}>
                                {formatAge(t, l.age)}
                                {l.lateReceipt && <span className="ml-1 inline-block rounded-chip border border-danger/40 bg-surface px-1.5 py-0.5 text-xs font-semibold text-danger">{d.po.late}</span>}
                              </div>
                            </td>
                            {showPoLineStatus(layout) && <td className={TD_C}>{l.lineStatus ?? t.position.dash}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
                <p className="text-xs text-fg-muted">{d.po.basis(detail.poAgeBasis.reference, date(detail.poAgeBasis.refDate), detail.poAgeBasis.lateMonths)}</p>
              </Section>
            </JumpTarget>

            {/* AC-POS-01.100: TO chờ xuất, chờ về là khối riêng, đóng mặc định, chỉ khi có dữ liệu (ngày chốt mới nhất). */}
            {pendingList.length > 0 && (
              <JumpTarget id="pending">
                <PendingTransferSection
                  items={pendingList}
                  afterShip={p.pendingTransfer?.afterShip ?? null}
                  toHref={showTransferLink ? (no) => toHref(no, 'pending') : undefined}
                  compact={drawer}
                  open={pendingOpen}
                  onToggle={() => setPendingOpen((o) => !o)}
                />
              </JumpTarget>
            )}

            {/* AC-POS-01.27: mục rỗng thu thành một dòng (TO và Phiếu nhận rỗng chung một dòng), không vẽ thẻ và bảng trống. */}
            {transitEmpty && receiptsEmpty && emptyLine([d.transit.title(0), d.receipts.title(0), ...transferEmptyParts].join(' · '))}
            {transitEmpty && !receiptsEmpty && emptyLine(d.transit.title(0))}
            {receiptsEmpty && !transitEmpty && emptyLine(d.receipts.title(0))}

            {/* AC-SUP-13.9: TO, phiếu nhận và hai mục điều chuyển có dữ liệu là khối đóng mặc định; không dữ liệu thì chữ một dòng. */}
            {showTransferBlocks && (
              <JumpTarget id="transfer">
                {transitSection}
                {receiptsSection}
                {sourceList.length > 0 && (
                  <SourcesSection sources={sourceList} compact={drawer} onCreate={setCreateSource} open={sourcesOpen} onToggle={() => setSourcesOpen((o) => !o)} />
                )}
                {requestList.length > 0 && (
                  <SentRequestsSection requests={requestList} factoryId={p.factoryId} materialId={p.materialId} compact={drawer} open={requestsOpen} onToggle={() => setRequestsOpen((o) => !o)} />
                )}
                {(transferEmptyParts.length > 0 || canSources) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
                    <p className="text-sm text-fg-muted">{transferEmptyParts.join(' · ')}</p>
                    {canSources ? <ManualTransferButton label={manualLabel} aria={manualAria} onClick={() => setManualOpen(true)} /> : null}
                  </div>
                )}
              </JumpTarget>
            )}
          </Group>

          <Group title={d.group.blocks}>
            <JumpTarget id="blocks">
              {notice && (
                <p role="status" className={`${ALERT_OK} my-2`}>
                  {notice(t)}
                </p>
              )}
              {detail.lines.blocks.length === 0 ? (
                // AC-POS-01.27: không có lệnh khóa thì một dòng, vẫn có nút "Khóa hàng" khi có quyền (AC-LOC-02.6).
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
                  <p data-jump-title className="text-sm text-fg-muted">
                    {d.blocks.title(0)}
                  </p>
                  {canShowCreateBlock(user, p.factoryId) && (
                    <Button variant="primary" onClick={() => setBlockDialog({ kind: 'create' })}>
                      {d.blocks.lock}
                    </Button>
                  )}
                </div>
              ) : (
                <Section
                  title={d.blocks.title(detail.lines.blocks.length)}
                  summary={d.blocks.lockedSummary(kg(p.blockedKg))}
                  {...fold('blocks')}
                  // Nút "Khóa hàng" đứng ngoài thân khối nên đóng khối vẫn bấm được (AC-LOC-02.6).
                  actions={
                    canShowCreateBlock(user, p.factoryId) && (
                      <Button variant="primary" size="sm" onClick={() => setBlockDialog({ kind: 'create' })}>
                        {d.blocks.lock}
                      </Button>
                    )
                  }
                >
                  <div className={drawer ? 'relative max-sm:overflow-x-auto' : 'relative overflow-x-auto'}>
                    <table className={`w-full text-left text-sm ${drawer ? '' : 'min-w-max'}`}>
                      <thead className={HEAD}>
                        <tr>
                          <th className={`${TH} text-right`}>{d.blocks.kg}</th>
                          <th className={TH}>{d.blocks.reason}</th>
                          <th className={TH}>{d.blocks.from}</th>
                          <th className={TH}>{d.blocks.to}</th>
                          {anyRelease && (
                            <th className={TH}>
                              <span className="sr-only">{d.blocks.actions}</span>
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {detail.lines.blocks.map((b) => (
                          <tr key={b.blockId} className={ROW}>
                            <td className={`${TD} text-right`}><BlockedKg value={b.blockedKg} /></td>
                            <td className={TD}>{b.reason ?? t.position.dash}</td>
                            <td className={TD}>{date(b.startDate)}</td>
                            <td className={TD}>{b.endDate ? date(b.endDate) : d.blocks.open}</td>
                            {anyRelease && (
                              <td className={`${TD} text-right`}>
                                {canShowReleaseBlock(user, p.factoryId, b.endDate) && (
                                  <Button onClick={() => setBlockDialog({ kind: 'release', block: { blockId: b.blockId, factoryCode: p.factoryCode, materialCode: p.materialCode, materialName: p.materialName, blockedKg: b.blockedKg, startDate: b.startDate } })}>
                                    {d.blocks.release}
                                  </Button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>
              )}
            </JumpTarget>
          </Group>
          </div>

          {scheduleFor && lockPair && (
            <QuickScheduleDialog
              pair={lockPair}
              po={scheduleFor.po}
              projection={detail.projection}
              defaultSupplier={detail.defaultSupplier ?? null}
              onClose={() => setScheduleFor(null)}
              onSaved={({ kg: savedKg, date: savedDate, result }) => {
                setScheduleFor(null);
                toast.success((m) => m.position.quickAdd.saved(kg(savedKg), date(savedDate)));
                const over = result.warnings.map((w) => w.poNumber);
                setActionNotice({
                  text: (m) => m.position.quickAdd.saved(kg(savedKg), date(savedDate)),
                  warn: over.length > 0 ? (m) => over.map((po) => m.position.quickAdd.overPo(po)).join(' · ') : undefined,
                  link: { to: planWeekPath(p.factoryId, p.materialId, savedDate), label: (m) => m.position.quickAdd.viewOnPlan },
                });
                changed(); // tải lại chi tiết: dự phóng, PO, kế hoạch (cache vị thế ở server đã xóa sau request ghi, #289)
              }}
            />
          )}
          {purchaseOpen && lockPair && (
            <CreatePurchaseDialog
              pair={lockPair}
              suggestion={pairSuggestion}
              shortage={shortage}
              defaultSupplier={detail.defaultSupplier ?? null}
              onClose={() => setPurchaseOpen(false)}
              onCreated={(r) => {
                setPurchaseOpen(false);
                toast.success((m) => m.position.createPr.created(r.requestCode));
                setActionNotice({
                  text: (m) => m.position.createPr.created(r.requestCode),
                  link: { to: purchaseRequestCreatedPath(r.requestId, r.requestCode), label: (m) => m.position.createPr.openList },
                });
                changed(); // dòng "PO bổ sung sau" của dự phóng ghi theo đề nghị SENT mới (BR-36), gợi ý mua trừ đề nghị SENT (BR-25a)
              }}
            />
          )}
          {createSource && (
            <CreateTransferRequestDialog
              source={createSource}
              pair={{ toFactoryCode: p.factoryCode, materialCode: p.materialCode, materialName: p.materialName }}
              onClose={() => setCreateSource(null)}
              onCreated={(r) => {
                setCreateSource(null);
                navigate(pairCreatedPath(p.factoryId, p.materialId, r.transferRequestId)); // AC-SUP-14.1: sang tab đề nghị đã lọc theo cặp, làm nổi dòng vừa tạo
              }}
            />
          )}
          {manualOpen && lockPair && (
            <ManualTransferDialog
              pair={lockPair}
              onClose={() => setManualOpen(false)}
              onCreated={(r) => {
                setManualOpen(false);
                navigate(pairCreatedPath(p.factoryId, p.materialId, r.transferRequestId)); // AC-SUP-15.1: như luồng Tạo TO, sang tab đề nghị và làm nổi dòng vừa tạo
              }}
            />
          )}
          {blockDialog?.kind === 'create' && lockPair && (
            <CreateBlockDialog
              pair={lockPair}
              defaultStartDate={detail.snapshotDate}
              onClose={() => setBlockDialog(null)}
              onSaved={() => {
                setBlockDialog(null);
                setNotice(() => (m: typeof t) => m.position.detail.blocks.created);
                setBlock('blocks', true);
                changed();
              }}
            />
          )}
          {blockDialog?.kind === 'release' && (
            <ReleaseBlockDialog
              block={blockDialog.block}
              onClose={() => setBlockDialog(null)}
              onSaved={() => {
                setBlockDialog(null);
                setNotice(() => (m: typeof t) => m.position.detail.blocks.released);
                changed();
              }}
            />
          )}
        </>
      )}
    </div>
    </CompactContext.Provider>
  );
}
