// Phần THUẦN (không React) của bảng Vị thế sắp lại cột theo FE (AC-POS-01.39 → 01.47): tháng ghi trên tiêu đề cột, số được in đậm ở cột
// "Tiêu hao/ngày", vạch màu mép trái dòng, mã cột gộp ↔ khóa sắp xếp phụ. Tách khỏi PositionPage.tsx để server/tests/unit/positionColumns.test.ts
// nạp được mà không cần React. Không tính lại số nào (G3): chỉ chọn số nào in đậm theo đúng giá trị server đã trả.
import type { AlertLevel } from './positionApi';
import { LEVEL_ROW } from '../ui/levelStyle';

/** Tháng của ngày chốt (`YYYY-MM-DD`) và tháng liền trước; ngày chốt sai dạng → null (tiêu đề dùng chữ chung). */
export function snapshotMonths(snapshotDate: string | null | undefined): { month: number; year: number; day: number; prevMonth: number; prevYear: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(snapshotDate ?? '');
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  return month === 1 ? { month, year, day, prevMonth: 12, prevYear: year - 1 } : { month, year, day, prevMonth: month - 1, prevYear: year };
}

/**
 * Số nào ở cột "Tiêu hao/ngày" được in đậm: số bằng `dailyKg` (số server đã chọn theo BR-08). Không tự so sánh để chọn:
 * hai số bằng nhau, `dailyKg` = 0 (không nhu cầu) hoặc không khớp số nào thì không in đậm số nào.
 */
export function boldDailySource(dailyKg: number, actualDailyKg: number, stdDailyKg: number | null): 'actual' | 'plan' | null {
  if (dailyKg === 0) return null;
  if (stdDailyKg !== null && actualDailyKg === stdDailyKg) return null;
  if (dailyKg === actualDailyKg) return 'actual';
  if (stdDailyKg !== null && dailyKg === stdDailyKg) return 'plan';
  return null;
}

/**
 * AC-POS-01.121 → .123: dòng "File: …" của cột "Dự báo". Chỉ cặp có số sửa tay (kể cả 0) mới có dòng này; không có số thì undefined.
 * File không có dự báo cho cặp → dấu gạch. Chỉ định dạng số server trả, không tính (G3).
 */
export function manualFileText(demandOverrideKg: number | null, forecastMonthKg: number | null, format: (v: number) => string, dash: string): string | undefined {
  if (demandOverrideKg === null) return undefined;
  return forecastMonthKg === null ? dash : format(forecastMonthKg);
}

/** Nền dòng và rê chuột theo mức (AC-POS-01.64; không vạch mép trái, AC-POS-01.40 sửa 01/12/2026): chỉ Nguy cấp, Cảnh báo (như FE); màu theo token `mr-*` (ui/levelStyle.ts LEVEL_ROW). Mức khác: không lớp. */
export function levelStripeClass(level: AlertLevel): string {
  return LEVEL_ROW[level] ?? '';
}
