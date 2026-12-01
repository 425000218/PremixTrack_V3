// Gập/mở hàng tổng Σ của DataTable (AC-ALL-07.24, chủ dự án yêu cầu 01/12/2026). Mở (mặc định): như cũ. Thu gọn: mỗi ô còn dòng số chính,
// dòng phụ (bọc bằng `SummarySub`) co về cao 0. Context chỉ có ở hàng tổng, nên cùng một ô (SohCell, ForecastCell…) dùng cho dòng dữ liệu
// không đổi gì. Dòng phụ đã thu gọn dùng `visibility: hidden` (không `hidden`): ra khỏi cây trợ năng nhưng vẫn giữ bề rộng, cột không nhảy.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { Icon } from '../../layout/navIcons';
import { FOCUS_RING } from '../styles';
import { useCollapseMotion } from '../useCollapseMotion';
import { browserSummaryStore, readSummaryCollapsed, writeSummaryCollapsed } from './summaryState';

export interface SummaryRowState {
  collapsed: boolean;
  /** Đang chuyển động (200ms): dòng phụ còn thấy trong lúc co lại. */
  moving: boolean;
}

export const SummaryRowContext = createContext<SummaryRowState | null>(null);

/** Trạng thái gập của hàng tổng một bảng, nhớ theo mã bảng. */
export function useSummaryCollapse(tableId: string): SummaryRowState & { toggle(): void } {
  const [collapsed, setCollapsed] = useState(() => readSummaryCollapsed(browserSummaryStore(), tableId));
  const moving = useCollapseMotion(!collapsed);
  const toggle = () => {
    writeSummaryCollapsed(browserSummaryStore(), tableId, !collapsed);
    setCollapsed(!collapsed);
  };
  return { collapsed, moving, toggle };
}

/** Dòng phụ của một ô: ngoài hàng tổng trả nguyên nội dung; trong hàng tổng bọc `.collapse-grid` để co/giãn theo nút. */
export function SummarySub({ children }: { children: ReactNode }) {
  const row = useContext(SummaryRowContext);
  if (!row) return <>{children}</>;
  return (
    <span className="collapse-grid summary-sub" data-collapsed={row.collapsed || undefined} data-moving={row.moving || undefined}>
      <span className={`flow-root ${row.collapsed && !row.moving ? 'invisible' : ''}`}>{children}</span>
    </span>
  );
}

/**
 * Nút ở ô đầu của hàng tổng. Cao đúng một dòng chữ trong luồng (lề âm) nên không làm hàng thu gọn cao thêm; dưới 768px nút 40×40px,
 * nằm trọn trong ô (đệm 6px mỗi phía) để ô ghim `overflow-hidden` không cắt vùng chạm. Vòng focus vẽ vào trong vì lý do đó.
 */
export function SummaryToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle(): void }) {
  const { t } = useI18n();
  const label = collapsed ? t.common.table.summaryExpand : t.common.table.summaryCollapse;
  return (
    <button
      type="button"
      data-summary-toggle
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={`-my-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface text-fg hover:bg-primary-tint hover:text-primary max-md:-my-1.5 max-md:size-10 ${FOCUS_RING} focus-visible:-outline-offset-2!`}
    >
      <Icon name="chevronDown" className={`size-4 transition-transform duration-200 ease-out ${collapsed ? '-rotate-90' : ''}`} />
    </button>
  );
}
