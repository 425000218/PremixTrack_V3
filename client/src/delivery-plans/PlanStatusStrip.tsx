// Dải trạng thái MỘT dòng phía trên lưới Kế hoạch giao (AC-DEL-03.24, chủ dự án duyệt 02/12/2026, phương án A): thay ba khối thông báo xếp chồng
// (đang lọc, "đã điền n ô nháp", thiếu nguồn) cao ~300 px. Hai chip: "17/23 dòng · 6 ẩn do lọc" (+ Bỏ lọc, ⓘ giải thích) và "⚠ Thiếu nguồn: n cặp ▾"
// mở bảng nổi liệt kê từng cặp. Mọi số lấy từ dữ liệu sẵn có (số dòng của planView, số cặp server trả): không tính lại nghiệp vụ (G3).
// Bảng nổi dựng ở document.body (portal) như SortMenu, vì thanh lọc dính và khung cuộn tạo stacking context; dưới 640 px dùng Dialog.
import { AlertTriangle, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { useMediaQuery } from '../layout/useMediaQuery';
import { heldError, type Held } from '../purchase-requests/heldMessage';
import { addNeed } from '../purchase-requests/purchaseNeedApi';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { HelpButton, HelpPanel, HelpToggle, useHelp } from '../ui/help/HelpToggle';
import { FOCUS_RING } from '../ui/styles';
import type { PairSuggestion } from './deliveryPlanApi';

export interface HiddenSummary {
  shown: number;
  total: number;
  hidden: number;
}

interface Props {
  /** Có dòng ẩn do lọc thì truyền số dòng; không thì null (chip lọc không hiện). */
  hidden: HiddenSummary | null;
  /** Kết quả "Đề xuất" lần gần nhất; chỉ các cặp có `shortage` vào chip thiếu nguồn. */
  pairs: PairSuggestion[];
  canEdit: boolean;
  canAddNeed: boolean;
  onClearFilter(): void;
}

const CHIP = 'inline-flex min-h-8 items-center gap-1 rounded-chip px-2 text-xs font-medium tabular-nums max-md:min-h-10';
const POPOVER_MAX = 576; // 36rem

export function PlanStatusStrip({ hidden, pairs, canEdit, canAddNeed, onClearFilter }: Props) {
  const { t, fmt } = useI18n();
  const dp = t.deliveryPlans;
  const help = useHelp('delivery.filter');
  const short = pairs.filter((p) => p.shortage);
  if (!hidden && short.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label={dp.statusStrip.label} className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {hidden && (
          <>
            <span role="status" className={`${CHIP} bg-info-soft text-info-soft-fg`}>
              {dp.hiddenChip(fmt.int(hidden.shown), fmt.int(hidden.total), fmt.int(hidden.hidden))}
            </span>
            <Button size="sm" className="min-h-8 px-2 text-xs" onClick={onClearFilter}>
              {dp.filter.clear}
            </Button>
            <HelpButton help={help} kind="explain" />
          </>
        )}
        {short.length > 0 && <ShortageChip pairs={short} canAddNeed={canAddNeed} />}
      </div>
      {hidden && <HelpPanel help={help} lines={canEdit ? [dp.hiddenHelp, dp.suggestScope] : [dp.hiddenHelp]} />}
    </div>
  );
}

type NeedMark = { state: 'busy' } | { state: 'added' | 'updated'; kg: number } | { state: 'error'; held: Held };

/**
 * Chip "⚠ Thiếu nguồn: n cặp ▾" (AC-SUP-05.2): PO còn lại không đủ. Nút "Đưa vào danh sách cần mua" (F08b, AC-SUP-10.1, .2; cần purchase-need.edit) chỉ gửi cặp;
 * lượng ghi vào danh sách do server tính tới hết 28 ngày dự phóng + mức an toàn (Q-027), khác số "thiếu" của tuần đang xem.
 * Hệ thống không tự tạo đề nghị mua (đặc tả 5.9). Trạng thái từng cặp (đang ghi, đã thêm) nằm ở chip nên đóng, mở bảng nổi không mất.
 */
function ShortageChip({ pairs, canAddNeed }: { pairs: PairSuggestion[]; canAddNeed: boolean }) {
  const { t, fmt } = useI18n();
  const sp = t.deliveryPlans.shortage;
  const narrow = useMediaQuery('(max-width: 639px)');
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [marks, setMarks] = useState<Record<string, NeedMark>>({});
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const popover = open && !narrow;

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  async function put(factoryId: number, materialId: number) {
    const key = `${factoryId}|${materialId}`;
    setMarks((m) => ({ ...m, [key]: { state: 'busy' } }));
    try {
      const { need, created } = await addNeed(factoryId, materialId);
      setMarks((m) => ({ ...m, [key]: { state: created ? 'added' : 'updated', kg: need.shortageKg } }));
    } catch (err) {
      const message = heldError(err, (m) => m.deliveryPlans.shortage.putFailed);
      if (message !== null) setMarks((m) => ({ ...m, [key]: { state: 'error', held: message } }));
    }
  }

  // Đặt bảng ngay dưới chip, không tràn mép phải.
  useLayoutEffect(() => {
    if (!popover) return;
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(POPOVER_MAX, window.innerWidth - 16);
    setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), width });
  }, [popover]);

  // Mở thì focus vào bảng; Esc, bấm ra ngoài, cuộn trang (toạ độ cố định sẽ lệch), đổi cỡ cửa sổ thì đóng.
  useEffect(() => {
    if (!popover || !pos) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!panelRef.current?.contains(n) && !buttonRef.current?.contains(n)) setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [popover, pos]);

  const body = <ShortageBody pairs={pairs} marks={marks} canAddNeed={canAddNeed} onPut={put} />;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={sp.panelTitle}
        onClick={() => setOpen((v) => !v)}
        className={`${CHIP} border border-warning bg-warning-soft font-semibold text-warning-soft-fg hover:brightness-95 ${FOCUS_RING}`}
      >
        <AlertTriangle aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />
        {sp.chip(fmt.int(pairs.length))}
        <ChevronDown aria-hidden="true" focusable="false" strokeWidth={1.8} className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {popover &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={sp.panelTitle}
            tabIndex={-1}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-50 max-h-[min(24rem,calc(100dvh-8rem))] overflow-y-auto rounded-card border border-line-strong bg-surface-raised p-3 text-sm text-fg shadow-card outline-none"
          >
            {body}
          </div>,
          document.body,
        )}
      {open && narrow && (
        <Dialog title={sp.panelTitle} onClose={() => close(true)}>
          {body}
        </Dialog>
      )}
    </>
  );
}

function ShortageBody({ pairs, marks, canAddNeed, onPut }: { pairs: PairSuggestion[]; marks: Record<string, NeedMark>; canAddNeed: boolean; onPut(factoryId: number, materialId: number): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const sp = t.deliveryPlans.shortage;
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có

  function mark(m: NeedMark | undefined) {
    if (!m) return null;
    if (m.state === 'busy') return <span className="text-xs">{sp.busy}</span>;
    if (m.state === 'error') {
      return (
        <span role="alert" className="text-xs text-danger">
          {m.held.msg(t)}
        </span>
      );
    }
    return (
      <span role="status" className="text-xs font-semibold text-success-soft-fg">
        {m.state === 'added' ? sp.added : sp.updated}
        {sp.markTons(fmt.dec(m.kg / 1000, 3))}
      </span>
    );
  }

  return (
    <>
      <ul className="flex flex-col">
        {pairs.map((p) => {
          const key = `${p.factoryId}|${p.materialId}`;
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line py-1.5 first:border-t-0 first:pt-0">
              <span className="min-w-0 flex-1 basis-56">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <span className="shrink-0 rounded-chip border border-line-strong px-1 text-xs font-normal text-fg-muted">{p.factoryCode}</span>
                  <span className="shrink-0">{p.materialCode}</span>
                  <span className="truncate font-normal text-fg-muted" title={p.materialName}>
                    {p.materialName}
                  </span>
                </span>
                <span className="block text-xs text-warning-soft-fg">
                  {sp.since(fmt.date(p.shortage!.fromDate, timeZone))} · {sp.tonsShort(fmt.dec(p.shortage!.tons, 3))}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {mark(marks[key])}
                <Button disabled={!canAddNeed || marks[key]?.state === 'busy'} title={canAddNeed ? sp.putTitle : sp.needPermission} onClick={() => onPut(p.factoryId, p.materialId)}>
                  {sp.put}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {/* Cách tính lượng ghi vào danh sách cần mua ẩn sau nút (AC-ALL-07.22), nằm cuối bảng nổi. */}
      <HelpToggle topic="delivery.shortage" kind="calc" lines={[sp.note]} className="mt-2 border-t border-line pt-1" />
    </>
  );
}
