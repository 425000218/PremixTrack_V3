// Ô chọn nhiều mục trong thanh lọc (AC-POS-01.72): nút trông như ô chọn, bấm mở panel liệt kê ô đánh dấu (checkbox thật của trình duyệt).
// Nhãn khi đóng: "Tất cả" (không chọn gì), tên mục nếu chọn một, `countLabel(n)` nếu nhiều. Chỉ hiển thị và báo lựa chọn, không tự lọc dữ liệu.
// Bàn phím như menu sẵn có (SortMenu, ColumnPicker): Enter / Space / ↓ mở, ↑ ↓ Home End di chuyển, Space / Enter đánh dấu, Esc đóng và trả
// focus về nút, Tab ra khỏi panel hoặc bấm ra ngoài thì đóng. aria: nút `aria-haspopup="dialog"`, `aria-expanded`, tên đọc "<nhãn>: <đang chọn>".
// Panel đặt absolute ngay dưới nút: vùng lọc (StickyHeaderRegion, z-30) nằm trên tiêu đề bảng nên không cần portal.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { FieldControlProps } from './Field';
import { Button } from './Button';
import { FOCUS_RING, INPUT } from './styles';

export interface MultiSelectOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> extends FieldControlProps {
  /** Nhãn của ô (trùng nhãn của Field), để đọc cùng giá trị đang chọn và đặt tên panel. */
  label: string;
  options: readonly MultiSelectOption<T>[];
  selected: readonly T[];
  onChange(next: T[]): void;
  /** Chữ khi không chọn gì, cũng là nút bỏ chọn hết trong panel. */
  allLabel: string;
  countLabel(n: number): string;
}

export function MultiSelect<T extends string>({ label, options, selected, onChange, allLabel, countLabel, ...control }: Props<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const picked = options.filter((o) => selected.includes(o.value));
  const summary = picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : countLabel(picked.length);
  const boxes = () => [...(panelRef.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])];

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  // Mở panel thì focus ô đang chọn đầu tiên (không có thì ô đầu); bấm ra ngoài thì đóng.
  useEffect(() => {
    if (!open) return;
    const items = boxes();
    (items.find((x) => x.checked) ?? items[0])?.focus();
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  function onPanelKey(e: KeyboardEvent) {
    const items = boxes();
    const i = items.indexOf(document.activeElement as HTMLInputElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i < 0 ? items.length - 1 : i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Enter' && i >= 0) {
      e.preventDefault();
      items[i].click();
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next && rootRef.current && !rootRef.current.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        {...control}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`${label}: ${summary}`}
        title={picked.length > 0 ? picked.map((o) => o.label).join(', ') : undefined}
        // py-1.5 px-2 text-sm: cao bằng các ô <select> của thẻ lọc (FilterCard chỉnh select, input; nút phải tự chỉnh).
        className={`${INPUT} flex items-center justify-between gap-1 px-2! py-1.5! text-left`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            close(true);
          }
        }}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden="true" className="shrink-0 text-xs">
          ▾
        </span>
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={label}
          onKeyDown={onPanelKey}
          className="absolute left-0 top-full z-40 mt-1 flex w-max min-w-full max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-card border border-line-strong bg-surface-raised p-1 text-sm text-fg shadow-card"
        >
          {options.map((o) => {
            const on = selected.includes(o.value);
            return (
              <label key={o.value} className={`flex min-h-8 cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm! hover:bg-primary-tint max-md:min-h-10 ${on ? 'font-semibold text-primary' : ''}`}>
                <input
                  type="checkbox"
                  className={`size-4 shrink-0 accent-primary ${FOCUS_RING}`}
                  checked={on}
                  // Giữ thứ tự của danh sách mục, không theo thứ tự bấm, để cùng một lựa chọn luôn ra cùng một URL.
                  onChange={() => onChange(options.map((x) => x.value).filter((v) => (v === o.value ? !on : selected.includes(v))))}
                />
                <span className="whitespace-nowrap">{o.label}</span>
              </label>
            );
          })}
          <Button size="sm" variant="ghost" disabled={picked.length === 0} onClick={() => { onChange([]); boxes()[0]?.focus(); }}>
            {allLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
