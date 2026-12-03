// Menu "⋯" nhỏ ở cột Thao tác (hành động theo CẢ FILE chỉ nằm trong menu, không lặp thành nút lớn ở mỗi dòng nhà máy; AC-SUP-11.7).
// Bảng nằm trong khung cuộn ngang nên popover dùng position: fixed theo tọa độ nút (không bị cắt). Bàn phím: Enter/Space/↓ mở và focus mục đầu,
// ↑/↓ đổi mục, Home/End về đầu/cuối, Esc đóng và trả focus về nút, Tab đóng, bấm ra ngoài hoặc cuộn/đổi cỡ cửa sổ thì đóng. Vùng bấm ≥ 40px ở màn hẹp.
// 03/12/2026 (AC-DEL-03.19): có `primary` thì là NÚT TÁCH: nút chính làm ngay việc mặc định, nút ▾ cạnh bên mở menu; không có thì giữ nút "⋯".
import { useEffect, useId, useRef, useState } from 'react';
import { BUTTON, FOCUS_RING } from '../ui/styles';

export interface RowMenuItem {
  key: string;
  label: string;
  onSelect(): void;
  /** Khóa mục: vẫn hiện để người dùng biết có thao tác này; `hint` nêu lý do ngay dưới nhãn. */
  disabled?: boolean;
  hint?: string;
  /** Chú thích khi rê chuột. */
  title?: string;
}

export interface RowMenuPrimary {
  text: string;
  /** Tên đầy đủ cho trình đọc màn hình và chú thích khi rê chuột. */
  label: string;
  /** Chữ phụ nhỏ trong nút (vd "✓ 1"). */
  badge?: string;
  disabled?: boolean;
  onClick(): void;
}

export function RowMenu({ label, items, primary, disabled = false }: { label: string; items: RowMenuItem[]; primary?: RowMenuPrimary; disabled?: boolean }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const open = pos !== null;

  const close = (refocus: boolean) => {
    setPos(null);
    if (refocus) buttonRef.current?.focus();
  };

  function openMenu() {
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const right = Math.max(8, window.innerWidth - r.right);
    // Gần mép dưới thì mở lên trên để không bị cắt.
    setPos(r.bottom > window.innerHeight - 140 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!menuRef.current?.contains(n) && !buttonRef.current?.contains(n)) setPos(null);
    };
    const away = () => setPos(null);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', away);
    window.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', away);
      window.removeEventListener('scroll', away, true);
    };
  }, [open]);

  function onMenuKey(e: React.KeyboardEvent) {
    const els = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      els[e.key === 'Home' ? 0 : els.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setPos(null);
    }
  }

  const trigger = (
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            openMenu();
          }
        }}
        className={primary ? `${BUTTON} -ml-px rounded-l-none px-2! focus-visible:relative` : `inline-flex size-8 shrink-0 items-center justify-center rounded border border-line-strong bg-surface text-fg hover:bg-surface-muted max-md:size-10 ${FOCUS_RING}`}
      >
        {primary ? (
          <span aria-hidden="true" className="text-xs">
            ▾
          </span>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        )}
      </button>
  );

  return (
    <>
      {primary ? (
        <span className="inline-flex shrink-0">
          <button type="button" aria-label={primary.label} title={primary.label} disabled={primary.disabled} onClick={primary.onClick} className={`${BUTTON} rounded-r-none focus-visible:relative`}>
            {primary.text}
            {primary.badge && <span className="rounded-chip bg-success-soft px-1 text-[11px] font-semibold text-success-soft-fg">{primary.badge}</span>}
          </button>
          {trigger}
        </span>
      ) : (
        trigger
      )}
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          style={{ position: 'fixed', top: pos.top, bottom: pos.bottom, right: pos.right }}
          className="z-40 flex w-64 max-w-[calc(100vw-1rem)] flex-col rounded-card border border-line-strong bg-surface p-1"
        >
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              title={it.title}
              onClick={() => {
                close(false);
                it.onSelect();
              }}
              className={`flex min-h-10 w-full flex-col justify-center rounded-control px-3 py-1 text-left text-sm text-fg hover:bg-surface-muted disabled:cursor-not-allowed disabled:text-fg-muted disabled:hover:bg-transparent ${FOCUS_RING}`}
            >
              {it.label}
              {it.hint && <span className="text-xs text-fg-muted">{it.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
