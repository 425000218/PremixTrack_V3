// Tab dùng chung (US-ALL-06, M4b): một kiểu tab theo token cho Danh mục, Nạp dữ liệu, Đề nghị mua.
// Aria: role=tablist/tab/tabpanel; chỉ tab đang chọn nằm trong thứ tự Tab (roving tabindex), mũi tên ← → chuyển và chọn tab, Home/End về đầu/cuối.
// Vùng chạm ≥ 40px ở màn hẹp (max-md:min-h-10). Màu chỉ qua tên vai trò.
// Kiểu nút gộp (B10, AC-ALL-06.33): khung nền nhạt bo góc ôm các tab; tab đang chọn nổi lên (nền bề mặt, viền mảnh, bóng token, chữ đậm),
// nên phân biệt bằng hình khối + độ đậm chữ, không chỉ bằng màu. Không đổi aria, phím, id: các màn dùng Tabs giữ nguyên.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { nextTabIndex } from './tabKeys';
import { FOCUS_RING } from './styles';

export interface TabItem<K extends string> {
  id: K;
  label: ReactNode;
  /** Tên đọc cho trình đọc màn hình khi nhãn có ký hiệu (ví dụ số bước); nên chứa chữ đang hiện. */
  ariaLabel?: string;
}

export const tabDomId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelDomId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

export function Tabs<K extends string>({ label, tabs, active, onChange, idPrefix }: { label: string; tabs: readonly TabItem<K>[]; active: K; onChange(id: K): void; idPrefix: string }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = nextTabIndex(e.key, tabs.findIndex((tab) => tab.id === active), tabs.length);
    if (next === null) return;
    e.preventDefault();
    const target = tabs[next].id;
    onChange(target);
    refs.current[target]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-control border border-line bg-surface-muted p-1">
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
            aria-controls={panelDomId(idPrefix, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center rounded-chip border px-3 py-1.5 text-sm max-md:min-h-10 ${FOCUS_RING} ${selected ? 'border-line bg-surface font-semibold text-primary shadow-card' : 'border-transparent text-fg-muted hover:bg-primary-tint hover:text-primary'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** Vùng nội dung của một tab, nối aria với nút tab tương ứng. */
export function TabPanel({ idPrefix, id, children }: { idPrefix: string; id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelDomId(idPrefix, id)} aria-labelledby={tabDomId(idPrefix, id)}>
      {children}
    </div>
  );
}
