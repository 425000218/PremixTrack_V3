// Khung hộp thoại dùng chung (US-ALL-06, M3): lớp phủ, tiêu đề dùng SectionTitle trên dải xanh nhạt. Nội dung, nút do màn hình truyền vào.
// Thanh tiêu đề (có nút ×) dính ở mép trên (sticky, M4a; `-top-5` bù đệm p-5 vì sticky tính theo vùng nội dung, không phải mép khung, AC-ALL-06.25) để nút × luôn thấy khi nội dung dài làm hộp cuộn.
// Bàn phím: Esc đóng; Tab/Shift+Tab xoay vòng trong hộp thoại; mở thì focus vào hộp thoại (giữ nếu nội dung đã tự focus, ví dụ autoFocus), đóng thì trả focus về nút đã mở.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { SectionTitle } from '../layout/SectionTitle';
import { useI18n } from '../i18n';
import { isCloseKey, trapTarget } from './dialogKeys';
import { scrollLock, stack } from './modalStack';
import { FOCUS_RING } from './styles';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Ngăn xếp chung (modalStack, dùng cả với Drawer): Esc chỉ đóng lớp trên cùng; khóa cuộn nền gỡ khi lớp cuối đóng.

/** wide: max-w-lg (form); full: max-w-6xl (bảng nhiều cột, ví dụ xem nội dung file nạp US-SUP-12);
 * split: như wide, từ 1280 px rộng tới 96rem cho hộp thoại hai cột (AC-DEL-02.18). */
export function Dialog({ title, onClose, children, wide = false, full = false, split = false }: { title: string; onClose(): void; children: ReactNode; wide?: boolean; full?: boolean; split?: boolean }) {
  const { t } = useI18n();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Nút đã mở hộp thoại: lấy ở lần render đầu (trước khi React autoFocus ô nhập ở bước commit), để đóng xong trả focus đúng nút đó.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(() => {
    const panel = panelRef.current;
    const self = Symbol('dialog');
    if (stack.push(self) === 'lock') {
      scrollLock.saved = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (panel && !panel.contains(document.activeElement)) (focusables().find((n) => !n.hasAttribute('data-dialog-close')) ?? focusables()[0] ?? panel).focus(); // ưu tiên ô/nút nội dung, không phải nút ×

    const onKey = (e: KeyboardEvent) => {
      if (!stack.isTop(self)) return;
      if (isCloseKey(e.key)) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = focusables();
      const target = trapTarget(nodes.length, nodes.indexOf(document.activeElement as HTMLElement), e.shiftKey);
      if (target !== null) {
        e.preventDefault();
        nodes[target].focus();
      } else if (nodes.length === 0) {
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (stack.remove(self) === 'unlock') document.body.style.overflow = scrollLock.saved;
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-overlay px-4 py-6">
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative flex max-h-full w-full ${split ? 'max-w-lg xl:max-w-[96rem]' : full ? 'max-w-6xl' : wide ? 'max-w-lg' : 'max-w-sm'} flex-col gap-4 overflow-y-auto rounded-card border border-line-strong bg-surface-raised p-5 text-fg shadow-lift outline-none`}
      >
        <div className="sticky -top-5 z-10 -mx-5 -mt-5 flex items-center justify-between gap-2 border-b border-line bg-primary-soft py-2 pl-5 pr-2">
          <SectionTitle id={titleId}>{title}</SectionTitle>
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
        {children}
      </div>
    </div>
  );
}
