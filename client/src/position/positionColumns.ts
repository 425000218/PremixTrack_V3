// Phần THUẦN (không React) của bảng Vị thế sắp lại cột theo FE (AC-POS-01.39 → 01.47): tháng ghi trên tiêu đề cột, số được in đậm ở cột
// "Tiêu hao/ngày", vạch màu mép trái dòng, mã cột gộp ↔ khóa sắp xếp phụ. Tách khỏi PositionPage.tsx để server/tests/unit/positionColumns.test.ts
// nạp được mà không cần React. Không tính lại số nào (G3): chỉ chọn số nào in đậm theo đúng giá trị server đã trả.
import type { AlertLevel } from './positionApi';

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

/** Vạch màu mép trái dòng (AC-POS-01.40): chỉ Nguy cấp, Cảnh báo; màu theo vai `level-*` của thương hiệu. Mức khác: không vạch. */
export function levelStripeClass(level: AlertLevel): string {
  if (level === 'CRITICAL') return 'border-l-4 border-l-level-critical';
  if (level === 'WARNING') return 'border-l-4 border-l-level-warning';
  return '';
}
