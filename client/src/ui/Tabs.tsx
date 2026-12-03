// Tab dùng chung (US-ALL-06, M4b): một kiểu tab theo token cho Danh mục, Nạp dữ liệu, Đề nghị mua.
// Aria: role=tablist/tab/tabpanel; chỉ tab đang chọn nằm trong thứ tự Tab (roving tabindex), mũi tên ← → chuyển và chọn tab, Home/End về đầu/cuối.
// Vùng chạm ≥ 40px ở màn hẹp (max-md:min-h-10). Màu chỉ qua tên vai trò.
// Kiểu nút gộp (B10, AC-ALL-06.33): khung nền nhạt bo góc ôm các tab; tab đang chọn nổi lên (nền bề mặt, viền mảnh, bóng token, chữ đậm),
// nên phân biệt bằng hình khối + độ đậm chữ, không chỉ bằng màu. Không đổi aria, phím, id: các màn dùng Tabs giữ nguyên.
// Thanh trượt (UI-1, AC-ALL-06.37): khối nổi của tab chọn là MỘT thanh chỉ báo riêng (aria-hidden) trượt tới tab mới trong 200ms.
// Vị trí đo bằng offsetLeft/offsetTop/offsetWidth/offsetHeight của nút (khung có `relative`), đo lại khi đổi tab, khi khung hoặc nút đổi cỡ
// (ResizeObserver, gồm cả đổi cỡ cửa sổ và tab bọc xuống dòng) và sau khi font tải xong (document.fonts.ready). Chưa đo được (lần vẽ đầu,
// trình duyệt thiếu ResizeObserver) thì nút tự tô nền như cũ, nên tab chọn không bao giờ mất dấu.
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { nextTabIndex } from './tabKeys';
import { FOCUS_RING } from './styles';

export interface TabItem<K extends string> {
  id: K;
  label: ReactNode;
  /** Tên đọc cho trình đọc màn hình khi nhãn có ký hiệu (ví dụ số bước); nên chứa chữ đang hiện. */
  ariaLabel?: string;
  /** Mô tả khi rê chuột (vd. tên tab khi nhãn chỉ còn biểu tượng). */
  title?: string;
}

export const tabDomId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelDomId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

interface IndicatorBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function Tabs<K extends string>({ label, tabs, active, onChange, idPrefix, tone = 'soft' }: { label: string; tabs: readonly TabItem<K>[]; active: K; onChange(id: K): void; idPrefix: string; /** `solid`: tab chọn nền màu chính (Kế hoạch giao, AC-DEL-03.31). */ tone?: 'soft' | 'solid' }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<IndicatorBox | null>(null);
  // Lần đo đầu đặt thanh đúng chỗ không trượt; từ lần sau mới bật chuyển động (data-ready).
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const btn = refs.current[active];
    if (!btn || btn.offsetWidth === 0) return; // khung đang ẩn (tab cha chưa mở): giữ số cũ, đo lại khi hiện
    const next = { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight };
    setBox((prev) => (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next));
  }, [active]);

  useLayoutEffect(() => {
    measure();
  }, [measure, tabs]);

  useLayoutEffect(() => {
    if (box && !ready) {
      const frame = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(frame);
    }
  }, [box, ready]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(list);
    for (const btn of Object.values(refs.current)) if (btn) observer.observe(btn);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [measure, tabs]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = nextTabIndex(e.key, tabs.findIndex((tab) => tab.id === active), tabs.length);
    if (next === null) return;
    e.preventDefault();
    const target = tabs[next].id;
    onChange(target);
    refs.current[target]?.focus();
  }

  const measured = box !== null;
  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative inline-flex w-fit max-w-full flex-wrap gap-1 rounded-control border border-line bg-surface-muted p-1">
      {measured && (
        <span
          aria-hidden="true"
          data-tab-indicator
          data-ready={ready || undefined}
          className={`tab-indicator pointer-events-none absolute top-0 left-0 rounded-chip border shadow-card ${tone === 'solid' ? 'border-primary bg-primary' : 'border-line bg-surface'}`}
          style={{ width: box.w, height: box.h, transform: `translate(${box.x}px, ${box.y}px)` }}
        />
      )}
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={tabDomId(idPrefix, tab.id)}
            aria-selected={selected}
            aria-label={tab.ariaLabel}
            title={tab.title}
            aria-controls={panelDomId(idPrefix, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center rounded-chip border px-3 py-1.5 text-sm transition-colors duration-200 ease-out max-md:min-h-10 ${FOCUS_RING} ${tone === 'solid' && selected ? solidTone(measured) : tabTone(selected, measured)}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** Kiểu chữ, nền của một nút tab. Đã có thanh chỉ báo thì tab chọn chỉ đổi chữ (thanh vẽ khối nổi); chưa đo được thì nút tự tô khối nổi. */
function tabTone(selected: boolean, measured: boolean): string {
  if (!selected) return 'border-transparent text-fg-muted hover:bg-primary-tint hover:text-primary';
  return measured ? 'border-transparent font-semibold text-primary' : 'border-line bg-surface font-semibold text-primary shadow-card';
}

/** Tab chọn kiểu `solid`: chữ trên nền màu chính; chưa đo được thanh thì nút tự tô nền. */
function solidTone(measured: boolean): string {
  return measured ? 'border-transparent font-semibold text-primary-fg' : 'border-primary bg-primary font-semibold text-primary-fg';
}

/** Vùng nội dung của một tab, nối aria với nút tab tương ứng. */
export function TabPanel({ idPrefix, id, children }: { idPrefix: string; id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelDomId(idPrefix, id)} aria-labelledby={tabDomId(idPrefix, id)}>
      {children}
    </div>
  );
}
