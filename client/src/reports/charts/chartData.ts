// Kiểu khối `chart` của phản hồi báo cáo (khớp server/src/modules/reports/domain/reportChart.ts, Gói M15 mục 3) và hàm đổi dạng
// sang hàng của Recharts. Chỉ ĐỔI DẠNG, không cộng, trừ, chia (AC-RPT-00.10): tổng, chênh, %, nhãn kỳ, chuỗi "Khác", tóm tắt đến từ API.
// Hàm thuần, không import React hay Recharts.

export type ReportGranularity = 'day' | 'week' | 'month';

export interface ChartPeriod {
  key: string;
  label: string;
  /** Nhãn ngắn của trục (tuần: ngày đầu kỳ, tháng: MM/yyyy) do API tính; nhãn đầy đủ `label` ở chú thích và văn bản thay thế. */
  shortLabel: string;
  start: string;
  end: string;
  partial: boolean;
}

export interface ChartSeries {
  key: string;
  label: string;
  /** Vẽ nét đứt (đường dự báo tháng của R3); do API đặt. */
  dashed?: boolean;
}

export interface ChartPoint {
  period: string;
  series: string;
  value: number;
}

export interface ChartSummary {
  maxPeriod: string | null;
  maxValue: number | null;
  total: number;
}

export interface ReportChartData {
  periods: ChartPeriod[];
  series: ChartSeries[];
  points: ChartPoint[];
  summary: ChartSummary;
}

/** Một hàng của Recharts: một kỳ, mỗi chuỗi một cột `s<i>` (khóa an toàn, không phụ thuộc mã NCC có ký tự lạ). */
export type ChartRow = { period: string; label: string; short: string; partial: boolean } & Record<string, number | string | boolean | undefined>;

/** Khóa dữ liệu của chuỗi thứ `index` trong hàng Recharts. */
export const seriesDataKey = (index: number) => `s${index}`;

/**
 * Hàng theo kỳ (thứ tự `periods`), mỗi điểm đặt vào ô (kỳ, chuỗi) của nó. Kỳ không có điểm vẫn có hàng (trục liên tục);
 * ô không có điểm để trống (đường không nối qua, không nội suy — AC-RPT-05.4).
 */
export function toChartRows(chart: Pick<ReportChartData, 'periods' | 'series' | 'points'>): ChartRow[] {
  const index = new Map(chart.series.map((s, i) => [s.key, i]));
  const rows = new Map<string, ChartRow>(chart.periods.map((p) => [p.key, { period: p.key, label: p.label, short: p.shortLabel, partial: p.partial }]));
  for (const point of chart.points) {
    const row = rows.get(point.period);
    const i = index.get(point.series);
    if (row && i !== undefined) row[seriesDataKey(i)] = point.value;
  }
  return [...rows.values()];
}

/**
 * Nhãn trục của kỳ TUẦN (AC-RPT-00.15): thay nhãn ngắn bằng chữ do giao diện ghép (số tuần + nhãn ngắn của API, ví dụ "T45 · 02/11").
 * Chỉ đổi cách hiển thị trục: chú thích khi rê vẫn dùng nhãn đầy đủ `label`, dữ liệu giữ nguyên.
 */
export const withWeekTicks = (rows: readonly ChartRow[], tick: (weekStart: string, short: string) => string): ChartRow[] =>
  rows.map((r) => ({ ...r, short: tick(r.period, r.short) }));

/** Có điểm nào để vẽ không: không có thì trang hiện trạng thái rỗng, không vẽ khung biểu đồ trống (AC-RPT-00.6). */
export const hasChartData = (chart: Pick<ReportChartData, 'points'> | null | undefined): boolean => (chart?.points.length ?? 0) > 0;
