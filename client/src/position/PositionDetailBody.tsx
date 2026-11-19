// Thân chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3), dùng ở hai nơi: trang đầy đủ (PositionDetailPage) và panel trượt của bảng Vị thế
// (PositionPage + ui/Drawer). Cùng một API, cùng dữ liệu, không thêm số mới: chỉ gom khối thành nhóm có tiêu đề, số quan trọng (DOI, khả dụng,
// ngày hết hàng, tiêu hao/ngày) nằm trên cùng. Thứ tự: số chính → tồn kho và nhu cầu → dự phóng → đơn hàng và vận chuyển → khóa tồn.
// 403 là cặp ngoài phạm vi nhà máy được gán; 404 là ngày chưa nạp hoặc cặp không theo dõi. Chữ qua t, số và ngày qua fmt (US-ALL-04);
// thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4). Công thức ở server (G3), đây chỉ hiển thị.
import { createContext, useContext, useEffect, useId, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { CreateBlockDialog, ReleaseBlockDialog, type ReleasableBlock } from '../blocks/BlockDialogs';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_OK, BUTTON, FOCUS_RING } from '../ui/styles';
import { DemandOverrideSection } from './DemandOverrideSection';
import { canShowCreateBlock, canShowPlanButtons, canShowTransferLink, canShowReleaseBlock, foldToOpenOnJump, jumpKeysFor, showJumpBar, showPoLineStatus, type JumpKey } from './detailLogic';
import { deliveryPlanPath, transfersSearchPath } from './pairLinks';
import { ManualTransferDialog } from '../transfers/ManualTransferDialog';
import { CreateTransferRequestDialog } from '../transfers/TransferRequestDialogs';
import { canCreateTransferRequest, canViewTransferRequests, pairCreatedPath } from '../transfers/transferRequestLogic';
import type { TransferSource } from '../transfers/transferRequestApi';
import { type FoldItem, ManualTransferButton, ManualTransferInline, SentRequestsSection, SourcesSection, TransferToggleRow, usePairTransfer } from './PairTransferSections';
import { ProjectionSection } from './ProjectionSection';
import { getPositionDetail, type PositionDetail } from './positionApi';
import { BlockedKg, FlagChips, formatAge, LevelBadge, useDisplay } from './positionUi';

/** Lỗi đang hiện: mã HTTP và nguyên văn thông báo server; chữ của client chọn lúc vẽ để đổi ngôn ngữ giữa chừng vẫn đúng. */
interface Failure {
  status: number | null;
  server: string | null;
}

/** Khung trượt giảm đệm thẻ (AC-POS-01.29); trang đầy đủ giữ đệm cũ. */
const CompactContext = createContext(false);

function Section({ title, actions, children, tight = false }: { title: ReactNode; actions?: ReactNode; children: ReactNode; tight?: boolean }) {
  const compact = useContext(CompactContext);
  return (
    <Card title={title} band actions={actions} compact={compact} headingAs="h3" bodyClassName={`flex flex-col ${compact ? 'gap-2 p-3' : 'gap-3 p-4'}${compact && tight ? ' max-sm:gap-1.5 max-sm:p-2' : ''}`}>
      {children}
    </Card>
  );
}

/** Vùng đích của thanh nhảy mục (AC-POS-01.28): chừa chỗ dưới thanh dính khi cuộn tới. */
function JumpTarget({ id, children }: { id: JumpKey; children: ReactNode }) {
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
    <div role="group" {...(compact ? { 'aria-label': title } : { 'aria-labelledby': id })} className="flex flex-col gap-2 sm:gap-3">
      {!compact && (
        <h2 id={id} className="border-b border-line pb-1 text-xs font-bold uppercase tracking-wide text-fg-muted">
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

// Đầu bảng cùng kiểu DataTable: nền xanh nhạt 12%, chữ xanh; hàng chẵn tô xanh 5% (xem ROW).
const HEAD = 'bg-primary-tint text-primary';
const TH = 'px-3 py-2 font-semibold';
const TD = 'px-3 py-2';
// Bảng PO ở dạng ô chồng (AC-POS-01.26): đệm ngang hẹp để vừa 375 px không cuộn ngang.
const TH_C = 'px-2 py-1.5 font-semibold';
const TD_C = 'px-2 py-1.5';
const ROW = 'border-t border-line even:bg-primary-soft';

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
}

export function PositionDetailBody({ factoryId, materialId, snapshotDate, layout, onChanged, onLoaded }: PositionDetailBodyProps) {
  const { t, kg, doi, date } = useDisplay();
  const { user } = useAuth();
  const navigate = useNavigate();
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
  // Hai mục điều chuyển đóng mặc định (AC-SUP-13.9).
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  // Khung trượt: TO đang đi đường và Phiếu nhận sau ngày chốt gập sau nút "tên (n)", đóng mặc định (AC-POS-01.27, chủ dự án duyệt 18/11/2026).
  const [transitOpen, setTransitOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const transitPanelId = useId();
  const receiptsPanelId = useId();
  const sourcesPanelId = useId();
  const requestsPanelId = useId();
  useEffect(() => {
    setTransitFrom('');
    setNotice(null);
    setBlockDialog(null);
    setManualOpen(false);
    setCreateSource(null);
    setSourcesOpen(false);
    setRequestsOpen(false);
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
  // Nút lịch giao (AC-SUP-06.10, .14): chỉ ẩn / hiện; quyền và phạm vi nhà máy do server kiểm khi mở Kế hoạch giao (G5).
  const showPlanButtons = p ? canShowPlanButtons(user, p.factoryId) : false;
  const planPath = (po: string | null) => (p && detail ? deliveryPlanPath(p, po, detail.snapshotDate) : '#');
  const planButton = `${BUTTON} min-h-8 px-2 py-0.5 text-xs`;
  const showTransferLink = canShowTransferLink(user);
  const anyRelease = p ? (detail?.lines.blocks ?? []).some((b) => canShowReleaseBlock(user, p.factoryId, b.endDate)) : false;
  // Ô chọn chỉ liệt kê kho đi có trong dữ liệu server trả về (phạm vi nhà máy do server kiểm, G5).
  const transitAll = detail?.lines.inTransit ?? [];
  const transitFromOptions = [...new Set(transitAll.map((x) => x.fromFactoryCode))].sort();
  const transitSelected = transitFromOptions.includes(transitFrom) ? transitFrom : '';
  const transitRows = transitSelected === '' ? transitAll : transitAll.filter((x) => x.fromFactoryCode === transitSelected);
  // Thanh nhảy mục (AC-POS-01.28): cuộn tới vùng đích rồi đưa tiêu điểm vào tiêu đề mục (bàn phím và trình đọc màn hình theo tới nơi).
  const jumpTo = (key: JumpKey) => (e: MouseEvent<HTMLButtonElement>) => {
    if (key === 'transfer') {
      const open = foldToOpenOnJump(
        { transit: !transitEmpty, receipts: !receiptsEmpty, sources: sourceList.length > 0, requests: requestList.length > 0 },
        { transit: transitOpen, receipts: receiptsOpen, sources: sourcesOpen, requests: requestsOpen },
      );
      if (open === 'transit') setTransitOpen(true);
      else if (open === 'receipts') setReceiptsOpen(true);
      else if (open === 'sources') setSourcesOpen(true);
      else if (open === 'requests') setRequestsOpen(true);
    }
    const target = e.currentTarget.closest('[data-drawer-body]')?.querySelector<HTMLElement>(`[data-jump="${key}"]`);
    if (!target) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    // "Chuyển" vừa mở một mục gập: nội dung dài ra sau lần cuộn đầu, cuộn lại để hàng nút nằm sát thanh nhảy và mục vừa mở hiện ngay dưới.
    if (key === 'transfer') requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'auto' }));
    const heading = target.querySelector<HTMLElement>('h2, h3, [data-jump-title]');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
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
  const foldItems: FoldItem[] = drawer
    ? [
        ...(transitEmpty ? [] : [{ open: transitOpen, panelId: transitPanelId, short: d.transit.short(transitRows.length), full: d.transit.title(transitRows.length), onToggle: () => setTransitOpen((o) => !o) }]),
        ...(receiptsEmpty ? [] : [{ open: receiptsOpen, panelId: receiptsPanelId, short: canSources ? d.receipts.tiny(receiptsAll.length) : d.receipts.short(receiptsAll.length), full: d.receipts.title(receiptsAll.length), onToggle: () => setReceiptsOpen((o) => !o) }]),
      ]
    : [];
  const showToggleRow = hasTransferSection || foldItems.length > 0;
  const jumpKeys = jumpKeysFor(showToggleRow);
  // Chuyển hàng (AC-SUP-15.23): đặt trên hàng nút điều chuyển; không có hàng đó thì nằm trong dòng chữ "mục rỗng" đã có, nên không thêm hàng mới.
  const manualLabel = t.transferRequests.manual.trigger;
  const manualAria = p ? t.transferRequests.manual.triggerAria(p.factoryCode, p.materialCode) : manualLabel;
  const manualInline = canSources && !showToggleRow ? <ManualTransferInline label={manualLabel} aria={manualAria} onClick={() => setManualOpen(true)} /> : null;
  // Dòng chữ chứa nút: dòng gộp khi TO và Phiếu nhận đều rỗng, ngược lại là dòng của mục điều chuyển. Dưới 640 px dùng nhãn ngắn để nút không làm dòng dài thêm (AC-SUP-15.23).
  const manualHostParts = transitEmpty && receiptsEmpty ? [d.transit.title(0), d.receipts.title(0)] : [];
  const manualHostText = [...manualHostParts, ...transferEmptyParts].join(' · ');
  const manualHostShort = [...manualHostParts, ...transferEmptyShort].join(' · ');
  const emptyLine = (text: string) =>
    manualInline && text === manualHostText ? (
      <p className="text-sm text-fg-muted">
        <span className="sm:hidden">{manualHostShort}</span>
        <span className="max-sm:hidden">{text}</span>
        {text ? ' · ' : ''}
        {manualInline}
      </p>
    ) : (
      <p className="text-sm text-fg-muted">{text}</p>
    );
  const transitSection = !transitEmpty && (
    <Section title={d.transit.title(transitRows.length)}>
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
                    <Link className={`inline-flex items-center rounded text-primary hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`} to={`/transfers/${encodeURIComponent(tr.transferNumber)}`}>
                      {tr.transferNumber}
                    </Link>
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
    <Section title={d.receipts.title(receiptsAll.length)}>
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
    <div className={`flex flex-col ${drawer ? 'gap-3' : 'gap-4'} max-sm:gap-2`}>
      {loading && <p className="text-sm text-fg-muted">{t.common.loading}</p>}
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

          <Group title={d.group.stockDemand}>
            <JumpTarget id="stock">
              <Section title={factsTitle}>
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
              forecastNewer={p.dataWarnings.includes('FORECAST_NEWER_THAN_OVERRIDE')}
              onSaved={changed}
            />
            </JumpTarget>

          </Group>

          <Group title={d.group.projection}>
            <JumpTarget id="projection">
              <ProjectionSection key={`${p.factoryId}-${p.materialId}`} projection={detail.projection} compact={drawer} />
            </JumpTarget>
          </Group>

          <Group title={d.group.orders}>
            <JumpTarget id="orders">
              <Section
                tight
                title={d.po.title(detail.lines.purchaseOrders.length)}
                actions={
                  (showPlanButtons || showTransferLink) && (
                    <span className="flex flex-wrap items-center gap-2">
                      {showPlanButtons && (
                        <Link className={`${planButton}`} to={planPath(null)} aria-label={d.po.addScheduleGeneral}>
                          {/* AC-POS-01.31: dưới 640 px nhãn rút gọn; tên đầy đủ vẫn là nhãn cho trình đọc màn hình. */}
                          <span className="sm:hidden">{d.po.addScheduleShort}</span>
                          <span className="max-sm:hidden">{d.po.addScheduleGeneral}</span>
                        </Link>
                      )}
                      {/* AC-POS-01.36: cùng dòng với nút lịch giao nên không thêm hàng; hiện cả khi không có TO đang đi đường; dưới 640 px nhãn ngắn, tên đầy đủ là nhãn cho trình đọc màn hình. */}
                      {showTransferLink && (
                        <Link className={planButton} to={transfersSearchPath(p.materialCode)} aria-label={d.po.allTransfers}>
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
                            <Link className={`${planButton} shrink-0`} to={planPath(l.poNumber)} aria-label={d.po.addScheduleAria(l.poNumber)}>
                              {d.po.addSchedule}
                            </Link>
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
                                  <Link className={planButton} to={planPath(l.poNumber)} aria-label={d.po.addScheduleAria(l.poNumber)}>
                                    {d.po.addSchedule}
                                  </Link>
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

            {/* AC-POS-01.27: mục rỗng thu thành một dòng (TO và Phiếu nhận rỗng chung một dòng), không vẽ thẻ và bảng trống. */}
            {transitEmpty && receiptsEmpty && emptyLine([d.transit.title(0), d.receipts.title(0), ...transferEmptyParts].join(' · '))}
            {transitEmpty && !receiptsEmpty && emptyLine(d.transit.title(0))}
            {!drawer && transitSection}

            {receiptsEmpty && !transitEmpty && emptyLine(d.receipts.title(0))}
            {!drawer && receiptsSection}

            {/* AC-SUP-13.9: hai mục điều chuyển đóng mặc định sau nút "tên (n)" (aria-expanded) để giữ AC-POS-01.29, .33; không dữ liệu thì chữ chung dòng ở trên hoặc dưới đây. */}
            {!(transitEmpty && receiptsEmpty) && !showToggleRow && (transferEmptyParts.length > 0 || manualInline) && emptyLine(transferEmptyParts.join(' · '))}
            {showToggleRow && (
              <JumpTarget id="transfer">
                <div className={`flex flex-col ${drawer ? 'gap-2' : 'gap-3'}`}>
                  <TransferToggleRow
                    leading={foldItems}
                    action={canSources ? <ManualTransferButton label={manualLabel} aria={manualAria} onClick={() => setManualOpen(true)} /> : undefined}
                    sources={sources}
                    requests={requests}
                    sourcesOpen={sourcesOpen}
                    requestsOpen={requestsOpen}
                    onToggleSources={() => setSourcesOpen((o) => !o)}
                    onToggleRequests={() => setRequestsOpen((o) => !o)}
                    sourcesId={sourcesPanelId}
                    requestsId={requestsPanelId}
                  />
                  {drawer && !transitEmpty && transitOpen && <div id={transitPanelId}>{transitSection}</div>}
                  {drawer && !receiptsEmpty && receiptsOpen && <div id={receiptsPanelId}>{receiptsSection}</div>}
                  {sourceList.length > 0 && sourcesOpen && (
                    <div id={sourcesPanelId}>
                      <SourcesSection sources={sourceList} compact={drawer} onCreate={setCreateSource} />
                    </div>
                  )}
                  {requestList.length > 0 && requestsOpen && (
                    <div id={requestsPanelId}>
                      <SentRequestsSection requests={requestList} factoryId={p.factoryId} materialId={p.materialId} compact={drawer} />
                    </div>
                  )}
                </div>
              </JumpTarget>
            )}
          </Group>

          <Group title={d.group.blocks}>
            <JumpTarget id="blocks">
              {notice && (
                <p role="status" className={`${ALERT_OK} mb-2`}>
                  {notice(t)}
                </p>
              )}
              {detail.lines.blocks.length === 0 ? (
                // AC-POS-01.27: không có lệnh khóa thì một dòng, vẫn có nút "Khóa hàng" khi có quyền (AC-LOC-02.6).
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                <Section title={d.blocks.title(detail.lines.blocks.length)}>
                  {canShowCreateBlock(user, p.factoryId) && (
                    <div>
                      <Button variant="primary" onClick={() => setBlockDialog({ kind: 'create' })}>
                        {d.blocks.lock}
                      </Button>
                    </div>
                  )}
                  <div className={drawer ? 'max-sm:overflow-x-auto' : 'overflow-x-auto'}>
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
