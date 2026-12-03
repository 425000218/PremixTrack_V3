// Mảnh giao diện của thanh một hàng (AC-DEL-03.31 → .34): hộp nổi, nút biểu tượng có mô tả, ô gõ để tìm NCC. Tự viết, không thư viện.
// Hộp nổi và mô tả dùng position: fixed theo tọa độ nút (như RowMenu): thanh quá hẹp phải cuộn ngang cũng không cắt chúng, và không làm
// `scrollWidth` của thanh đổi (số dùng để chọn bậc thu gọn).
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useI18n } from '../i18n';
import { BUTTON, BUTTON_GHOST, BUTTON_PRIMARY, FOCUS_RING, INPUT } from '../ui/styles';
import { matchSuppliers, moveActive, supplierOptionLabel, type SupplierOption } from './toolbarLogic';

/** Tọa độ fixed ngay dưới nút neo; `width` để kẹp hộp trong khung nhìn. */
function below(anchor: HTMLElement, width: number) {
  const r = anchor.getBoundingClientRect();
  return { top: r.bottom + 6, left: Math.max(8, Math.min(r.left, document.documentElement.clientWidth - width - 8)) };
}

/** Hộp nổi dưới nút: đóng khi bấm ra ngoài, Esc (trả focus), đổi cỡ cửa sổ hoặc trang cuộn. */
export function Popover({ anchor, width, label, onClose, children }: { anchor: RefObject<HTMLElement | null>; width: number; label: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    if (anchor.current) setPos(below(anchor.current, width));
  }, [anchor, width]);

  useEffect(() => {
    const outside = (e: Event) => {
      const n = e.target as Node;
      if (!ref.current?.contains(n) && !anchor.current?.contains(n)) close.current();
    };
    const resized = () => close.current();
    document.addEventListener('mousedown', outside);
    window.addEventListener('scroll', outside, true);
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', resized);
    };
  }, [anchor]);

  // Không ẩn lúc chưa đặt chỗ: phần tử ẩn không nhận được autoFocus; layout effect đặt chỗ trước khi trình duyệt vẽ nên không nháy.
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        close.current();
        anchor.current?.focus();
      }}
      style={{ position: 'fixed', width, maxWidth: 'calc(100vw - 1rem)', top: pos?.top ?? 0, left: pos?.left ?? 0 }}
      className="z-40 flex max-h-[70vh] flex-col gap-2 overflow-y-auto rounded-card border border-line-strong bg-surface p-2 text-sm text-fg shadow-lift"
    >
      {children}
    </div>
  );
}

const TIP_DELAY_MS = 250;
const TIP_WIDTH = 240;

/**
 * Nút biểu tượng: `aria-label` là tên, mô tả hiện sau 250ms khi rê chuột và ngay khi focus bàn phím, nối bằng `aria-describedby`.
 * Rê chuột gắn ở khung bọc nên nút đang khóa vẫn xem được mô tả. `showText` (điện thoại): hiện cả chữ.
 */
export function IconButton({
  label,
  description,
  icon,
  badge,
  primary = false,
  text,
  showText = false,
  disabled,
  onClick,
}: {
  label: string;
  description: string;
  icon: ReactNode;
  badge?: string;
  primary?: boolean;
  /** Chữ hiện cạnh biểu tượng (nút Lưu luôn có; nút khác chỉ khi `showText`). */
  text?: string;
  showText?: boolean;
  disabled?: boolean;
  onClick(): void;
}) {
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [tip, setTip] = useState<{ top: number; left: number } | null>(null);
  const hide = () => {
    window.clearTimeout(timer.current);
    setTip(null);
  };
  const show = (delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => wrap.current && setTip(below(wrap.current, TIP_WIDTH)), delay);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const shown = text ?? (showText ? label : undefined);
  const tone = primary ? BUTTON_PRIMARY : showText ? BUTTON : `${BUTTON_GHOST} border-line-strong`;

  return (
    <span
      ref={wrap}
      className="relative inline-flex shrink-0"
      onMouseEnter={() => show(TIP_DELAY_MS)}
      onMouseLeave={hide}
      onFocus={(e) => e.target.matches(':focus-visible') && show(0)}
      onBlur={hide}
      onKeyDown={(e) => e.key === 'Escape' && hide()}
    >
      <button
        type="button"
        aria-label={badge ? `${text ?? label} · ${badge}` : (text ?? label)}
        aria-describedby={id}
        disabled={disabled}
        onClick={() => {
          hide();
          onClick();
        }}
        className={`${tone} gap-1.5 ${shown ? 'px-3!' : 'w-9 px-0! max-md:w-10'}`}
      >
        {icon}
        {shown && <span className="whitespace-nowrap">{shown}</span>}
      </button>
      {badge && (
        <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -right-1.5 rounded-chip bg-success-soft px-1 text-[10px] leading-4 font-bold text-success-soft-fg">
          {badge}
        </span>
      )}
      <span
        role="tooltip"
        id={id}
        style={{ position: 'fixed', width: TIP_WIDTH, top: tip?.top ?? 0, left: tip?.left ?? 0 }}
        className={`pointer-events-none z-50 rounded-control bg-fg px-2.5 py-2 text-left text-xs font-normal whitespace-normal text-surface shadow-card ${tip ? '' : 'invisible'}`}
      >
        <span className="block font-bold">{label}</span>
        {description}
      </span>
    </span>
  );
}

/**
 * NCC gõ để tìm: khớp tên viết tắt, tên, mã, bỏ dấu; chỉ NCC có chuyến trong tuần, kèm số chuyến; ↑ ↓ Enter Esc.
 * `inline` (nằm trong "Lọc thêm" hoặc khối lọc điện thoại): danh sách mở ngay dưới nút, không phải hộp nổi lồng nhau.
 */
export function SupplierCombo({
  options,
  value,
  valueLabel,
  inline = false,
  onChange,
  onOpenChange,
}: {
  options: SupplierOption[];
  /** supplierId đang lọc, '' = tất cả. */
  value: string;
  /** Tên NCC đang lọc (giữ được cả khi tuần này không còn chuyến của họ). */
  valueLabel: string;
  inline?: boolean;
  onChange(supplierId: string): void;
  onOpenChange?(open: boolean): void;
}) {
  const { t, fmt } = useI18n();
  const dp = t.deliveryPlans;
  const c = dp.toolbar;
  const [open, setOpenState] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const found = matchSuppliers(options, query);
  // Chưa gõ gì: mục đầu là "Tất cả NCC" (bỏ lọc).
  const rows: (SupplierOption | null)[] = query.trim() === '' ? [null, ...found] : found;
  const current = Math.min(active, rows.length - 1);

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const pick = (row: SupplierOption | null) => {
    onChange(row ? String(row.supplierId) : '');
    setOpen(false);
    button.current?.focus();
  };

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = moveActive(current, e.key, rows.length);
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (current >= 0) pick(rows[current]);
    } else if (e.key === 'Escape') {
      // Chỉ đóng ô NCC, không đóng luôn "Lọc thêm" đang chứa nó.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    }
  }

  const panel = (
    <>
      <input
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
        aria-label={c.supplierSearch}
        placeholder={c.supplierSearch}
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className={INPUT}
      />
      <ul id={listId} role="listbox" aria-label={dp.filter.supplier} className="relative max-h-64 shrink-0 overflow-y-auto">
        {rows.map((o, i) => (
          <li
            key={o?.supplierId ?? 'all'}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={value === (o ? String(o.supplierId) : '')}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={() => pick(o)}
            className={`flex cursor-pointer items-baseline justify-between gap-2 rounded-control px-2 py-1.5 aria-selected:font-semibold aria-selected:text-primary ${i === current ? 'bg-primary-tint' : ''}`}
          >
            {o === null ? (
              <span>{dp.snap.allSuppliers}</span>
            ) : (
              <>
                <span className="min-w-0">
                  <span className="block truncate">{supplierOptionLabel(o)}</span>
                  <span className="block truncate text-xs font-normal text-fg-muted">
                    {o.name} · {o.code}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-normal text-fg-muted tabular-nums">{c.trips(fmt.int(o.trips))}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {found.length === 0 && (
        <p role="status" className="px-2 py-1 text-fg-muted">
          {c.supplierNone}
        </p>
      )}
    </>
  );

  return (
    <div className={inline ? 'flex flex-col gap-2' : 'shrink-0'}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={value ? `${dp.filter.supplier}: ${valueLabel}` : dp.filter.supplier}
        title={value ? `${dp.filter.supplier}: ${valueLabel}` : dp.filter.supplier}
        onClick={() => {
          setQuery('');
          setActive(0);
          setOpen(!open);
        }}
        className={`${toolbarControl(value !== '')} ${inline ? 'w-full justify-between' : ''}`}
      >
        <span className="max-w-40 truncate">{value ? valueLabel : c.supplier}</span>
        <span aria-hidden="true" className="text-xs">
          ▾
        </span>
      </button>
      {open &&
        (inline ? (
          <div className="flex flex-col gap-1">{panel}</div>
        ) : (
          <Popover anchor={button} width={320} label={dp.filter.supplier} onClose={() => setOpen(false)}>
            {panel}
          </Popover>
        ))}
    </div>
  );
}

/** Nút lọc trên thanh: đang có giá trị thì viền và chữ màu chính. */
export const toolbarControl = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border px-2.5 text-sm max-md:min-h-10 ${on ? 'border-primary bg-primary-tint font-medium text-primary' : 'border-line-strong bg-surface text-fg hover:border-primary/60'} ${FOCUS_RING}`;
