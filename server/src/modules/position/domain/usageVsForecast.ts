// Ngưỡng % so với nhịp (BR-37): tiêu hao MTD so với nhu cầu tháng hiệu lực, đặt cạnh nhịp ngày lịch của tháng C.
// Chép từ bản FE (`server/src/modules/position/domain/usageVsForecast.ts`, TASK-041) kèm test; khác duy nhất: nhu cầu tháng ≤ 0 → null
// cho khớp `usageProgressPct` của bản 3 (BR-54). Chỉ hiển thị: không đổi mức cảnh báo, DOI, ngày hết hàng. Hàm thuần; nhịp tính theo
// ngày chốt C, không theo giờ máy.
import { round } from './calculatePosition.js';

/** Dải lệch so với nhịp (điểm %): lệch quá dải mới là ABOVE / BELOW; đúng bằng dải vẫn ON_PACE (AG1). */
export const PACE_BAND_PCT = 10;

export const USAGE_PACE_STATUSES = ['ABOVE', 'ON_PACE', 'BELOW'] as const;
export type UsagePaceStatus = (typeof USAGE_PACE_STATUSES)[number];

export interface UsageVsForecast {
  /** MTD ÷ nhu cầu tháng × 100, 1 chữ số lẻ; null khi thiếu MTD hoặc nhu cầu tháng null / ≤ 0. */
  pct: number | null;
  /** Ngày của C ÷ số ngày của tháng C × 100, 1 chữ số lẻ. */
  pacePct: number;
  status: UsagePaceStatus | null;
}

/** Số ngày của tháng chứa ngày ISO (28–31). */
export function daysInMonth(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function usageVsForecast(mtdKg: number | null, demandMonthKg: number | null, snapshotDate: string): UsageVsForecast {
  const day = Number(snapshotDate.slice(8, 10));
  const pacePct = round((day / daysInMonth(snapshotDate)) * 100, 1);
  if (mtdKg === null || demandMonthKg === null || !(demandMonthKg > 0)) return { pct: null, pacePct, status: null };

  const pct = round((mtdKg / demandMonthKg) * 100, 1);
  // So trên số đã làm tròn như người dùng thấy: 110 − 100 phải đúng bằng 10 (dấu phẩy động ra 10,000000000000014).
  const gap = round(pct - pacePct, 1);
  const status: UsagePaceStatus = gap > PACE_BAND_PCT ? 'ABOVE' : gap < -PACE_BAND_PCT ? 'BELOW' : 'ON_PACE';
  return { pct, pacePct, status };
}
