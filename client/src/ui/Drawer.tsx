// Panel chi tiết trượt từ bên phải, dùng chung (US-ALL-06; màn Vị thế, Đề nghị mua): lớp phủ mờ, tiêu đề + nút ×, vùng nội dung cuộn riêng,
// chân panel cho nút hành động. Phẳng như Dialog: viền mảnh, góc 4px, không bóng; màu chỉ qua token nên Sáng/Tối tự đúng.
// Bàn phím: Esc đóng; Tab/Shift+Tab xoay vòng trong panel; Alt+↑/↓ gọi onNavigate (chuyển dòng trước/sau, tùy chọn).
// Đóng bằng ×, Esc, hoặc bấm lớp phủ. Mở thì focus vào panel; đóng thì trả focus về `restoreFocus()` (ví dụ dòng đang chọn),
// không có thì về phần tử đã focus lúc mở. Dùng chung modalStack với Dialog nên hộp thoại mở từ trong panel nhận Esc trước.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { SectionTitle } from '../layout/SectionTitle';
import { useI18n } from '../i18n';
import { drawerStep } from './drawerKeys';
import { isCloseKey, trapTarget } from './dialogKeys';
import { scrollLock, stack } from './modalStack';
import { FOCUS_RING } from './styles';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DrawerProps {
  /** Tiêu đề (đã dịch). Dùng làm tên của hộp thoại cho trình đọc màn hình. */
  title: ReactNode;
  /** Dòng phụ dưới tiêu đề (mức, ngày chốt…). */
  subtitle?: ReactNode;
  onClose(): void;
  children: ReactNode;
  /** Chân panel cố định: nút hành động. Không truyền thì không vẽ chân. */
  footer?: ReactNode;
  /** md = 36rem, lg = 48rem (từ 640px trở lên; màn hẹp luôn tràn chiều ngang). */
  size?: 'md' | 'lg';
  /** Trả focus về đâu khi đóng; trả null/undefined thì về phần tử đã focus lúc mở. */
  restoreFocus?: () => HTMLElement | null | undefined;
  /** Alt+↑ (−1) / Alt+↓ (+1): chuyển sang bản ghi trước/sau. Không truyền thì không bắt phím. */
  onNavigate?(step: -1 | 1): void;
  /** Đệm vùng nội dung gọn (p-3 thay p-5) cho khung có nhiều thẻ xếp dọc (AC-POS-01.29). */
  compact?: boolean;
}

export function Drawer({ title, subtitle, onClose, children, footer, size = 'lg', restoreFocus, onNavigate, compact = false }: DrawerProps) {
  const { t } = useI18n();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Giữ props mới nhất trong ref để effect chỉ chạy một lần lúc mở/đóng (đổi dòng không làm panel mất focus).
  const live = useRef({ onClose, onNavigate, restoreFocus });
  live.current = { onClose, onNavigate, restoreFocus };
  // Phần tử đã focus lúc mở: lấy ở lần render đầu, trước khi panel nhận focus.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(() => {
    const panel = panelRef.current;
    const self = Symbol('drawer');
    if (stack.push(self) === 'lock') {
      scrollLock.saved = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    panel?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (!stack.isTop(self)) return;
      if (isCloseKey(e.key)) {
        e.preventDefault();
        live.current.onClose();
        return;
      }
      if (e.key === 'Tab') {
        const nodes = Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
        const target = trapTarget(nodes.length, nodes.indexOf(document.activeElement as HTMLElement), e.shiftKey);
        if (target !== null) {
          e.preventDefault();
          nodes[target].focus();
        } else if (nodes.length === 0) {
          e.preventDefault();
        }
        return;
      }
      const step = live.current.onNavigate ? drawerStep(e.key, e.altKey) : null;
      if (step !== null) {
        e.preventDefault();
        live.current.onNavigate?.(step);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (stack.remove(self) === 'unlock') document.body.style.overflow = scrollLock.saved;
      const back = live.current.restoreFocus?.() ?? opener;
      if (back?.isConnected) back.focus();
    };
  }, [opener]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-50 flex justify-end">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-overlay" />
      <div
        ref={panelRef}
        tabIndex={-1}
        data-drawer-panel
        className={`drawer-in relative flex h-full w-full ${size === 'md' ? 'sm:max-w-xl' : 'sm:max-w-3xl'} flex-col border-l border-line-strong bg-surface-raised text-fg shadow-lift outline-none`}
      >
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line bg-primary-soft py-2 pl-5 pr-2">
          <div className="flex min-w-0 flex-col gap-1 py-1.5">
            <SectionTitle id={titleId}>{title}</SectionTitle>
            {subtitle && <div className="text-sm text-fg-muted">{subtitle}</div>}
          </div>
          <button
            type="button"
            data-dialog-close
            onClick={onClose}
            aria-label={t.common.close}
            title={t.common.close}
            className={`flex size-10 shrink-0 items-center justify-center rounded text-primary hover:bg-primary-tint ${FOCUS_RING}`}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className={`relative min-h-0 flex-1 overflow-y-auto ${compact ? 'p-3' : 'p-5'}`} data-drawer-body>{children}</div>
        {/* Khung gọn (compact): dưới 640 px đệm hẹp để chân khung chỉ một hàng (AC-POS-01.32). */}
        {footer && <div className={`flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-raised ${compact ? 'px-3 py-2 sm:px-5 sm:py-3' : 'px-5 py-3'}`}>{footer}</div>}
      </div>
    </div>
  );
}
