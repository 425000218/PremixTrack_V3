// Cổng của module Đề nghị điều chuyển (F09, M14): Service chỉ biết giao diện này; repository gọi usp_TransferRequest_* (GV-03).
// Dữ liệu là THÔ như SP trả về. Lượng dư, thiếu, đề xuất tính ở domain/transferSuggestion.ts (G3), không ở SP.
import type { PageRequest } from '../../common/pagination/pagination.js';
import type { AuditActor } from '../auth/ports.js';
import type { ErpTransferOrder } from './domain/erpTransfer.js';
import type { MatchLineFacts } from './domain/matchCandidates.js';
import type { NewTransferRequest, TransferRequestStatus } from './domain/requestRules.js';
import type { TimelineAuditRow, TimelineTransferFacts } from './domain/timeline.js';

export interface TransferRequestRecord {
  transferRequestId: number;
  requestCode: string;
  requestDate: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  fromFactoryName: string | null;
  toFactoryId: number;
  toFactoryCode: string;
  toFactoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  requestedQtyKg: number;
  needByDate: string;
  requestStatus: TransferRequestStatus;
  matchedTransferNumber: string | null;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
  /** Ngày xuất dự kiến; có giá trị nghĩa là đề nghị đã từng gửi ERP (BR-67, Q-108). */
  plannedShipDate: string | null;
}

/** Cột sắp xếp của GET /transfer-requests (khớp CASE trong usp_TransferRequest_List). */
export const TRANSFER_REQUEST_SORT_COLUMNS = [
  'requestCode',
  'requestDate',
  'fromFactoryCode',
  'toFactoryCode',
  'materialCode',
  'materialName',
  'requestedQtyKg',
  'needByDate',
  'status',
  'matchedTransferNumber',
  'createdAt',
  'plannedShipDate',
] as const;
export type TransferRequestSortColumn = (typeof TRANSFER_REQUEST_SORT_COLUMNS)[number];

export interface TransferRequestListFilter {
  transferRequestId?: number;
  search?: string;
  status?: TransferRequestStatus;
  fromFactoryId?: number;
  toFactoryId?: number;
  /** Nhà máy là bên cho HOẶC bên nhận (mục "đang gửi" của chi tiết cặp). */
  factoryId?: number;
  materialId?: number;
  dateFrom?: string;
  dateTo?: string;
  /** Tài khoản có phạm vi ASSIGNED: chỉ đề nghị có bên cho hoặc bên nhận thuộc nhà máy gán (G5, BR-66); null = không giới hạn. */
  onlyUserId: number | null;
  sort: TransferRequestSortColumn;
  order: PageRequest['order'];
  offset: number;
  limit: number | null;
}

/** usp_TransferRequest_LoadSuggestionData, tập 1: cặp (nhà máy, NL) đang theo dõi kèm số tồn ngày chốt (null = không có dòng On Hand). */
export interface SuggestionPair {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  sohKg: number | null;
}

export interface SentTotal {
  factoryId: number;
  sentKg: number;
}

export interface SuggestionData {
  pairs: SuggestionPair[];
  /** Tổng đề nghị SENT đi từ từng nhà máy (trừ vào dư, BR-60). */
  sentOut: SentTotal[];
  /** Tổng đề nghị SENT đến từng nhà máy (BR-62; gợi ý mua đã trừ qua tập 16 của usp_Position_LoadSnapshot). */
  sentIn: SentTotal[];
}

export interface CreatedTransferRequest {
  transferRequestId: number;
  requestCode: string;
}

/** Một dòng TO thô của usp_TransferRequest_ListMatchCandidates. */
export interface MatchCandidateLine extends MatchLineFacts {
  transferId: number;
  materialCode: string;
  materialName: string;
  fromFactoryCode: string;
  toFactoryCode: string;
  transferStatus: string;
  shippedDate: string | null;
  receivedDate: string | null;
  transferQtyKg: number;
  shippedQtyKg: number;
  receivedQtyKg: number;
  batchId: number;
  batchImportedAt: string;
}

/** Dữ liệu thô của usp_TransferRequest_GetTimeline. */
export interface TransferRequestTimelineData {
  request: TransferRequestRecord;
  audit: TimelineAuditRow[];
  /** Dòng TO đã gắn đề nghị; null khi chưa có. */
  transfer: TimelineTransferFacts | null;
}

export interface ErpFailureLog {
  errorCode: string;
  erpErrorCode: string | null;
  /** Số TO khi ERP đã tạo TO mà V3 không gắn được (Q-108). */
  transferNumber: string | null;
}

/** Hai tham số tùy chọn của usp_TransferRequest_Create (Q-120). */
export interface CreateTransferRequestOptions {
  /** Tổng SENT đi từ cặp mà Service đã dùng để kiểm; SP đọc lại dưới khóa, lệch thì 50409. */
  expectedSentOutKg?: number;
  /** Đối tượng JSON ghi vào nhật ký cùng transaction. */
  auditContext?: string;
}

export interface TransferRequestRepository {
  /** usp_TransferRequest_LoadSuggestionData: 404 không có nguyên liệu. */
  loadSuggestionData(snapshotDate: string, materialId: number): Promise<SuggestionData>;
  /** usp_TransferRequest_List. */
  list(filter: TransferRequestListFilter): Promise<{ items: TransferRequestRecord[]; totalItems: number }>;
  /** usp_TransferRequest_List với một TransferRequestID, không lọc phạm vi; null khi không có. */
  findById(transferRequestId: number): Promise<TransferRequestRecord | null>;
  /** usp_TransferRequest_GetForExport: đề nghị theo danh sách id, mã tăng dần; onlyUserId lọc phạm vi (G5). */
  getByIds(ids: readonly number[], onlyUserId: number | null): Promise<TransferRequestRecord[]>;
  /** usp_TransferRequest_Create: sinh mã dưới khóa, ghi đề nghị và nhật ký cùng transaction; sai dữ liệu → 50400, tổng SENT đã đổi → 50409, trùng mã → 2627. */
  create(input: NewTransferRequest, requestDate: string, actor: AuditActor, options?: CreateTransferRequestOptions): Promise<CreatedTransferRequest>;
  /** usp_TransferRequest_ChangeStatus: 50404 không có, 50409 trạng thái cuối hoặc số TO đã gắn, 50400 sai dữ liệu; nhật ký cùng transaction. */
  changeStatus(transferRequestId: number, status: string, transferNumber: string | null, actor: AuditActor): Promise<void>;
  /** usp_TransferRequest_ListMatchCandidates: dòng TO thô theo BR-65; 404 không có đề nghị. */
  listMatchCandidates(transferRequestId: number): Promise<MatchCandidateLine[]>;
  /** usp_TransferRequest_BeginApprove: khóa dòng, lưu ngày xuất dự kiến, ghi nhật ký rồi COMMIT; 50404 không có, 50409 không còn SENT. */
  beginApprove(transferRequestId: number, plannedShipDate: string, actor: AuditActor): Promise<TransferRequestRecord>;
  /** usp_TransferRequest_ConfirmErpTransfer: một transaction ghi TO, đề nghị MATCHED, nhật ký SUCCESS; 50409 khi đề nghị không còn SENT hoặc số TO trùng. */
  confirmErpTransfer(transferRequestId: number, receipt: ErpTransferReceipt, actor: AuditActor): Promise<void>;
  /** usp_TransferRequest_LogErpFailure: ghi FAILURE, không đổi trạng thái. */
  logErpFailure(transferRequestId: number, failure: ErpFailureLog, actor: AuditActor): Promise<void>;
  /** usp_TransferRequest_GetTimeline: 50404 không có đề nghị. */
  getTimeline(transferRequestId: number): Promise<TransferRequestTimelineData>;
}

export const TRANSFER_REQUEST_REPOSITORY = Symbol('TransferRequestRepository');

/** Lệnh tạo TO gửi sang ERP; số kg và hai ngày đã được domain chuẩn bị. */
export interface ErpTransferCommand {
  requestCode: string;
  fromFactoryCode: string;
  toFactoryCode: string;
  materialCode: string;
  qtyKg: number;
  plannedShipDate: string;
  plannedReceiveDate: string;
}

/** TO do ERP trả về kèm ngày giao dịch (BR-70) và cờ gửi lại (BR-68). */
export interface ErpTransferReceipt {
  order: ErpTransferOrder;
  transactionDate: string;
  idempotentReplay: boolean;
}

/** Cổng ghi sang ERP giả lập (Q-107, Q-116). Lỗi ném ra là FailedDependencyError (424) với mã ổn định. */
export interface ErpTransferGateway {
  /** false khi ERP_WRITE_SOURCE trống hoặc không khớp nguồn hợp lệ (AC-SUP-14.14). */
  isConfigured(): boolean;
  /** POST /transfer-orders, chống trùng theo requestCode. */
  createTransferOrder(command: ErpTransferCommand): Promise<ErpTransferReceipt>;
  /** GET /requests/{mã}: null khi ERP chưa có chứng từ (Q-108). */
  findByRequestCode(requestCode: string): Promise<ErpTransferReceipt | null>;
  /** Như trên nhưng không bao giờ ném lỗi: dùng cho thông tin phụ ở dòng thời gian. */
  findOrderHint(requestCode: string): Promise<ErpTransferOrder | null>;
}

export const ERP_TRANSFER_GATEWAY = Symbol('ErpTransferGateway');

/** Dựng file Excel đề nghị điều chuyển (đặc tả E.2: xuất Excel ở ứng dụng, cài đặt dùng xlsx ở infrastructure/). */
export interface TransferWorkbookBuilder {
  build(requests: readonly TransferRequestRecord[]): Buffer;
}

export const TRANSFER_WORKBOOK_BUILDER = Symbol('TransferWorkbookBuilder');
