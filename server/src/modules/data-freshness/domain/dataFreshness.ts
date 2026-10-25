// "Dữ liệu cũ" (BR-48). Hàm thuần: không đọc CSDL, không đọc đồng hồ hệ thống; "hôm nay" là tham số (G9).
// Ngày dạng 'YYYY-MM-DD'. Chỉ hiển thị cảnh báo, không đổi mức tồn kho (BR-10).
import { daysBetween } from '../../transfer/domain/transferStatus.js';

export interface DataFreshnessInput {
  /** Hôm nay theo APP_TIMEZONE. */
  today: string;
  /** Ngày chốt mới nhất đã nạp; null khi chưa có lần nạp nào. */
  latestSnapshotDate: string | null;
  /** cfg_System.StaleDataDays (≥ 1). */
  staleDataDays: number;
}

export interface DataFreshness {
  /** false khi chưa nạp ngày chốt nào: không báo cũ, màn hình tự có trạng thái trống riêng. */
  hasData: boolean;
  /** Số ngày từ ngày chốt mới nhất đến hôm nay; null khi chưa có dữ liệu. Âm nếu ngày chốt ở tương lai. */
  ageDays: number | null;
  /** BR-48: hôm nay − ngày chốt mới nhất > StaleDataDays. */
  isStale: boolean;
}

export function evaluateDataFreshness(input: DataFreshnessInput): DataFreshness {
  if (input.latestSnapshotDate === null) return { hasData: false, ageDays: null, isStale: false };
  const ageDays = daysBetween(input.latestSnapshotDate, input.today);
  return { hasData: true, ageDays, isStale: ageDays > input.staleDataDays };
}
