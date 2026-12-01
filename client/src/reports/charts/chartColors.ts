// Màu chuỗi biểu đồ (Q-126; AC-RPT-00.8): chỉ trỏ tới biến vai trò --chart-1 … --chart-9 trong theme/brand.css (sáng và tối),
// không mã màu ở đây. Chuỗi "Khác" (BR-77, khóa do API đặt) luôn dùng xám --chart-9.
// Biểu đồ theo NCC (R2, R5) chỉ tô màu 3 NCC lớn nhất, còn lại cùng một xám (AC-RPT-00.14, chủ dự án duyệt 30/11/2026, D4).

export const CHART_PALETTE_SIZE = 9;
/** Khóa chuỗi "Khác" do server đặt (server/src/modules/reports/domain/topSeries.ts). */
export const OTHER_SERIES_KEY = '__other__';

/** Màu của chuỗi thứ `index` (0 = đầu tiên); chuỗi "Khác" → xám. Quá 8 chuỗi thường thì quay vòng 8 màu đầu (API giữ tối đa 8 + "Khác"). */
export function seriesColor(index: number, key?: string): string {
  if (key === OTHER_SERIES_KEY) return `var(--chart-${CHART_PALETTE_SIZE})`;
  return `var(--chart-${(index % (CHART_PALETTE_SIZE - 1)) + 1})`;
}

/** Số NCC được tô màu ở biểu đồ theo NCC (D4). */
export const HIGHLIGHT_COUNT = 3;
/** Xám trung tính của NCC không được tô (cùng giá trị --line-strong, đã kiểm ≥ 3:1 với nền ở brandTokens.test.ts). */
export const CHART_MUTED = `var(--chart-${CHART_PALETTE_SIZE})`;

/**
 * Khóa các chuỗi được tô màu: `count` chuỗi đầu, không tính "Khác". API đã xếp chuỗi NCC theo tổng đang vẽ giảm dần, bằng nhau thì mã NCC
 * tăng dần (server topSeries, BR-77), nên ở đây chỉ LẤY theo thứ tự, không cộng lại điểm nào (AC-RPT-00.10, G3).
 */
export function highlightedKeys(series: readonly { key: string }[], count: number = HIGHLIGHT_COUNT): string[] {
  return series.filter((s) => s.key !== OTHER_SERIES_KEY).slice(0, count).map((s) => s.key);
}

/** Màu và tên hiển thị của từng chuỗi biểu đồ theo NCC: được tô thì --chart-1…3 kèm số hạng "1. " (không chỉ phân biệt bằng màu), còn lại xám. */
export function rankedSeriesStyles(series: readonly { key: string; label: string }[]): { color: string; name: string; muted: boolean }[] {
  const top = highlightedKeys(series);
  return series.map((s) => {
    const rank = top.indexOf(s.key);
    return rank < 0 ? { color: CHART_MUTED, name: s.label, muted: true } : { color: seriesColor(rank), name: `${rank + 1}. ${s.label}`, muted: false };
  });
}

export const CHART_GRID = 'var(--chart-grid)';
export const CHART_AXIS = 'var(--chart-axis)';
export const CHART_SURFACE = 'var(--surface-raised)';
export const CHART_LINE = 'var(--line)';
export const CHART_TEXT = 'var(--fg)';
