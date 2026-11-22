// Menu ▾ chọn khóa sắp xếp phụ của cột gộp (AC-POS-01.50): thay cho dãy nút "/ Thực tế / Kế hoạch" trong tiêu đề, để tiêu đề hẹp lại.
// Bàn phím: Enter / Space / ↓ mở, ↑ ↓ Home End di chuyển, Enter / Space chọn, Esc đóng và trả focus về nút, Tab đóng. aria: nút có
// `aria-haspopup="menu"`, `aria-expanded`; menu `role="menu"`, mục `role="menuitemradio"` + `aria-checked`. Menu dựng ở document.body (portal)
// với toạ độ cố định, vì khung bảng cuộn (overflow) và tiêu đề dính (transform) sẽ cắt hoặc lệch menu nằm trong <th>.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { FOCUS_RING } from './styles';

export interface SortOption {
  sortKey: string;
  label: string;
}

interface Props {
  options: readonly SortOption[];
  /** Khóa đang sắp xếp của bảng (có thể không thuộc cột này). */
  current: string | undefined;
  order: 'asc' | 'desc';
  /** Tên cột, để nhãn đọc cho trình đọc màn hình. */
  columnLabel: string;
  onSelect(sortKey: string): void;
}

export function SortMenu({ options, current, order, columnLabel, onSelect }: Props) {
  const { t } = useI18n();
  const c = t.common.table;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const active = options.some((o) => o.sortKey === current);

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  // Đặt menu ngay dưới nút; không để tràn mép phải màn hình.
  useLayoutEffect(() => {
    if (!open) return;
    const r = buttonRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 216)) });
  }, [open]);

  // Mở menu thì focus mục đang chọn (hoặc mục đầu); cuộn, đổi cỡ cửa sổ, bấm ra ngoài thì đóng (toạ độ cố định sẽ lệch).
  useEffect(() => {
    if (!open || !pos) return;
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    const index = Math.max(0, options.findIndex((o) => o.sortKey === current));
    items?.[index]?.focus();
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!menuRef.current?.contains(n) && !buttonRef.current?.contains(n)) setOpen(false);
    };
    const onAway = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onAway, true);
    window.addEventListener('resize', onAway);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onAway, true);
      window.removeEventListener('resize', onAway);
    };
  }, [open, pos]);

  function onMenuKey(e: React.KeyboardEvent) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') setOpen(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={c.sortMenu(columnLabel)}
        title={c.sortMenu(columnLabel)}
        className={`inline-flex size-5 shrink-0 items-center justify-center rounded text-xs hover:bg-primary-tint max-md:size-10 ${active ? 'bg-primary-tint' : ''} ${FOCUS_RING}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span aria-hidden="true">▾</span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={c.sortMenu(columnLabel)}
            onKeyDown={onMenuKey}
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 flex min-w-40 max-w-52 flex-col rounded-card border border-line-strong bg-surface-raised p-1 text-sm font-normal text-fg shadow-card"
          >
            {options.map((o) => {
              const on = o.sortKey === current;
              return (
                <button
                  key={o.sortKey}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on}
                  tabIndex={-1}
                  className={`flex min-h-8 items-center gap-2 rounded px-2 py-1 text-left hover:bg-primary-tint max-md:min-h-10 ${on ? 'font-semibold text-primary' : ''} ${FOCUS_RING}`}
                  onClick={() => {
                    onSelect(o.sortKey);
                    close(true);
                  }}
                >
                  <span aria-hidden="true" className="w-3 shrink-0 text-xs">
                    {on ? (order === 'asc' ? '▲' : '▼') : ''}
                  </span>
                  {o.label}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
