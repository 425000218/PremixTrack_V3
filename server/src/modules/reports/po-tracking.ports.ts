// Cổng của báo cáo R5 "Theo dõi PO" (M15 bước B4): Service chỉ biết giao diện này; repository gọi `usp_Report_PoTracking`.
import type { PoLine, PoPlannedAfter, PoTrendPoint } from './domain/poTracking.js';

export const PO_TRACKING_REPOSITORY = Symbol('PO_TRACKING_REPOSITORY');

/** Bộ lọc đã kiểm phạm vi (BR-75): `onlyUserId` null = phạm vi ALL. Ngày YYYY-MM-DD. */
export interface PoTrackingFilter {
  /** Ngày chốt S; null = để SP lấy bản PO Pending mới nhất (chỉ khi chưa nạp ngày nào). */
  snapshotDate: string | null;
  /** Khoảng xu hướng; cùng null = không lấy xu hướng. */
  trendFrom: string | null;
  trendTo: string | null;
  factoryId: number | null;
  supplierId: number | null;
  materialId: number | null;
  search: string | null;
  onlyUserId: number | null;
}

/** Dữ liệu thô của R5: bốn tập kết quả của SP, đã đổi sang tên trường của domain. */
export interface PoTrackingData {
  snapshotDate: string | null;
  lines: PoLine[];
  planned: PoPlannedAfter[];
  trend: PoTrendPoint[];
}

/** Cấu hình tuổi PO (BR-19c) đọc từ `cfg_System` qua `usp_Config_Get`. */
export interface PoAgeConfig {
  poLateMonths: number;
  poAgeReference: 'SNAPSHOT' | 'TODAY';
}

export interface PoTrackingRepository {
  /** usp_Report_PoTracking; ngày S không có bản PO Pending → SP ném 50404 (404). */
  load(filter: PoTrackingFilter): Promise<PoTrackingData>;
  /** Ngày chốt mới nhất C (usp_DataFreshness_Get, cùng nguồn với R1, R2); null = chưa nạp ngày nào. */
  latestSnapshotDate(): Promise<string | null>;
  /** `PoLateMonths`, `PoAgeReference` hiện hành (usp_Config_Get). */
  poAgeConfig(): Promise<PoAgeConfig>;
}
