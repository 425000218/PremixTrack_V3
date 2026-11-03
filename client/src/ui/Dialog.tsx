// Khung hộp thoại dùng chung (US-ALL-06, M3): lớp phủ, tiêu đề dùng SectionTitle trên dải xanh nhạt. Nội dung, nút do màn hình truyền vào.
// Bàn phím: Esc đóng; Tab/Shift+Tab xoay vòng trong hộp thoại; mở thì focus vào hộp thoại (giữ nếu nội dung đã tự focus, ví dụ autoFocus), đóng thì trả focus về nút đã mở.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { SectionTitle } from '../layout/SectionTitle';
import { isCloseKey, trapTarget } from './dialogKeys';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Nút đã mở hộp thoại: lấy ở lần render đầu (trước khi React autoFocus ô nhập ở bước commit), để đóng xong trả focus đúng nút đó.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(() => {
    const panel = panelRef.current;
    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (panel && !panel.contains(document.activeElement)) (focusables()[0] ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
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
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-overlay px-4 py-6">
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`flex max-h-full w-full ${wide ? 'max-w-lg' : 'max-w-sm'} flex-col gap-4 overflow-y-auto rounded border border-line-strong bg-surface-raised p-5 text-fg outline-none`}
      >
        <div className="-mx-5 -mt-5 border-b border-line bg-primary-soft px-5 py-3">
          <SectionTitle id={titleId}>{title}</SectionTitle>
        </div>
        {children}
      </div>
    </div>
  );
}
