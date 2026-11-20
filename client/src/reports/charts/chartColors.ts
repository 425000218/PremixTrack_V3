// Màu chuỗi biểu đồ (Q-126; AC-RPT-00.8): chỉ trỏ tới biến vai trò --chart-1 … --chart-9 trong theme/brand.css (sáng và tối),
// không mã màu ở đây. Chuỗi "Khác" (BR-77, khóa do API đặt) luôn dùng xám --chart-9.

export const CHART_PALETTE_SIZE = 9;
/** Khóa chuỗi "Khác" do server đặt (server/src/modules/reports/domain/topSeries.ts). */
export const OTHER_SERIES_KEY = '__other__';

/** Màu của chuỗi thứ `index` (0 = đầu tiên); chuỗi "Khác" → xám. Quá 8 chuỗi thường thì quay vòng 8 màu đầu (API giữ tối đa 8 + "Khác"). */
export function seriesColor(index: number, key?: string): string {
  if (key === OTHER_SERIES_KEY) return `var(--chart-${CHART_PALETTE_SIZE})`;
  return `var(--chart-${(index % (CHART_PALETTE_SIZE - 1)) + 1})`;
}

export const CHART_GRID = 'var(--chart-grid)';
export const CHART_AXIS = 'var(--chart-axis)';
export const CHART_SURFACE = 'var(--surface-raised)';
export const CHART_LINE = 'var(--line)';
export const CHART_TEXT = 'var(--fg)';
