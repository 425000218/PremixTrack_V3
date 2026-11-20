// Khối `chart` chung của phản hồi báo cáo (Gói M15 mục 3; AC-RPT-00.5, .9): kỳ, chuỗi, điểm và tóm tắt, tính trên TOÀN BỘ dòng sau lọc
// (không theo trang). Giao diện chỉ vẽ, không cộng, trừ, chia (AC-RPT-00.10). Hàm thuần.
import type { ReportPeriod } from './reportPeriod.js';

export interface ReportSeries {
  key: string;
  label: string;
  /** Vẽ nét đứt (đường dự báo tháng của R3, AC-RPT-03.3); bỏ trống = nét liền. */
  dashed?: boolean;
}

export interface ReportPoint {
  period: string;
  series: string;
  value: number;
}

export interface ReportChartSummary {
  /** Kỳ có tổng (mọi chuỗi) lớn nhất; null khi không có điểm nào. Bằng nhau: kỳ sớm hơn. */
  maxPeriod: string | null;
  maxValue: number | null;
  total: number;
}

export interface ReportChart {
  periods: ReportPeriod[];
  series: ReportSeries[];
  points: ReportPoint[];
  summary: ReportChartSummary;
}

/** Tóm tắt cho văn bản thay thế của biểu đồ (AC-RPT-00.9): kỳ có tổng lớn nhất, giá trị đó, tổng cả khoảng. */
export function summarizeChart(periods: readonly Pick<ReportPeriod, 'key'>[], points: readonly ReportPoint[]): ReportChartSummary {
  const byPeriod = new Map<string, number>();
  let total = 0;
  for (const p of points) {
    byPeriod.set(p.period, (byPeriod.get(p.period) ?? 0) + p.value);
    total += p.value;
  }
  let maxPeriod: string | null = null;
  let maxValue: number | null = null;
  for (const { key } of periods) {
    const v = byPeriod.get(key);
    if (v !== undefined && (maxValue === null || v > maxValue)) {
      maxPeriod = key;
      maxValue = v;
    }
  }
  return { maxPeriod, maxValue, total };
}
