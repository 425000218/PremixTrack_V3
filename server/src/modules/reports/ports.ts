// Cổng của module Báo cáo (F10, M15). Mỗi báo cáo (B2 → B6) thêm interface repository gọi `dbo.usp_Report_<Tên>` và token ở đây;
// service chỉ biết interface (Controller → Service ← Repository).
import type { InboundPlanRow, InboundReceiptRow, InboundRequestRow, InboundSourceType, InboundTransferRow } from './domain/inboundSchedule.js';

/** Phạm vi nhà máy đã kiểm (BR-75, G5), truyền xuống repository để SP lọc bằng `@OnlyUserID` (mẫu `usp_Transfer_List`). */
export interface ReportScope {
  /** null = phạm vi ALL (không giới hạn); ngược lại SP chỉ trả dòng của nhà máy gán cho tài khoản này. */
  onlyUserId: number | null;
  /** Nhà máy người dùng chọn ở ô lọc (đã kiểm nằm trong phạm vi); null = mọi nhà máy trong phạm vi. */
  factoryId: number | null;
}

// ---- R1 Lịch nhập (B2) ----
/** Bộ lọc gửi `usp_Report_InboundSchedule` (khoảng đã kiểm ở domain, phạm vi đã kiểm ở service). */
export interface InboundScheduleFilter extends ReportScope {
  from: string;
  to: string;
  materialId: number | null;
  supplierId: number | null;
  sourceType: InboundSourceType | null;
  search: string | null;
}

/** Dữ liệu thô của R1: sáu tập kết quả của SP, đã đổi sang tên trường của domain. */
export interface InboundScheduleData {
  snapshotDate: string | null;
  plans: InboundPlanRow[];
  receipts: InboundReceiptRow[];
  transfers: InboundTransferRow[];
  requests: InboundRequestRow[];
  /** Tổng PO còn lại bản C của các nhà máy trong phạm vi và bộ lọc (tập 6, đã cộng thô ở SP). */
  poRemainingKg: number;
}

export interface InboundScheduleRepository {
  /** `usp_Report_InboundSchedule`. */
  load(filter: InboundScheduleFilter): Promise<InboundScheduleData>;
  /** Ngày chốt mới nhất (`usp_DataFreshness_Get`), dùng đặt khoảng mặc định trước khi gọi SP; null = chưa nạp gì. */
  latestSnapshotDate(): Promise<string | null>;
  /** `TransferLeadDays` hiện hành (`usp_Config_Get`). */
  transferLeadDays(): Promise<number>;
}

export const INBOUND_SCHEDULE_REPOSITORY = Symbol('InboundScheduleRepository');
