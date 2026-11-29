// Cổng của module Đề nghị mua (F08, M08): Service chỉ biết giao diện này; repository gọi usp_PurchaseRequest_* (GV-03).
// Dữ liệu là THÔ như SP trả về. Lượng gợi ý tính ở position/domain/suggestPurchaseQty từ kết quả vị thế (G3, DEC-04), không ở SP.
import type { PageRequest } from '../../common/pagination/pagination.js';
import type { AuditActor } from '../auth/ports.js';
import type { ErpPurchaseRequest, ErpPurchaseRequestBody } from './domain/erpPurchaseRequest.js';
import type { NeedStatus } from './domain/needRules.js';
import type { NewRequestLine, RequestStatus } from './domain/requestRules.js';

export interface PurchaseRequestRecord {
  requestId: number;
  requestCode: string;
  requestDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number | null;
  supplierCode: string | null;
  supplierName: string | null;
  supplierShortName: string | null;
  requestedQtyKg: number;
  needByDate: string | null;
  requestStatus: RequestStatus;
  matchedPoNumber: string | null;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
}

/** Cột sắp xếp của GET /purchase-requests (SP chỉ nhận đúng các tên này). */
export const REQUEST_SORT_COLUMNS = [
  'requestCode',
  'requestDate',
  'factoryCode',
  'materialCode',
  'materialName',
  'supplierName',
  'requestedQtyKg',
  'needByDate',
  'status',
  'createdAt',
] as const;
export type RequestSortColumn = (typeof REQUEST_SORT_COLUMNS)[number];

export interface RequestListFilter {
  requestId?: number;
  search?: string;
  status?: RequestStatus;
  factoryId?: number;
  materialId?: number;
  dateFrom?: string;
  dateTo?: string;
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
  sort: RequestSortColumn;
  order: PageRequest['order'];
  offset: number;
  limit: number | null;
}

export interface CreatedRequest {
  requestId: number;
  requestCode: string;
}

export interface PurchaseRequestRepository {
  /** usp_PurchaseRequest_List. */
  list(filter: RequestListFilter): Promise<{ items: PurchaseRequestRecord[]; totalItems: number }>;
  /** usp_PurchaseRequest_List với một RequestID; null khi không có. */
  findById(requestId: number): Promise<PurchaseRequestRecord | null>;
  /** usp_PurchaseRequest_GetForExport: đề nghị theo danh sách id, mã tăng dần; onlyUserId lọc phạm vi (G5). */
  getByIds(ids: readonly number[], onlyUserId: number | null): Promise<PurchaseRequestRecord[]>;
  /** usp_PurchaseRequest_Create: sinh mã có khóa, ghi các dòng và nhật ký cùng transaction; một dòng lỗi (50400) → không ghi gì. */
  create(lines: readonly NewRequestLine[], requestDate: string, actor: AuditActor): Promise<CreatedRequest[]>;
  /** usp_PurchaseRequest_ChangeStatus: 50404 không có, 50409 đã ở trạng thái cuối, 50400 sai dữ liệu; nhật ký cùng transaction. */
  changeStatus(requestId: number, status: string, poNumber: string | null, actor: AuditActor): Promise<void>;
}

export const PURCHASE_REQUEST_REPOSITORY = Symbol('PurchaseRequestRepository');

/** Dựng file Excel đề nghị mua (đặc tả E.2: xuất Excel ở ứng dụng, cài đặt dùng xlsx ở infrastructure/). */
export interface RequestWorkbookBuilder {
  build(requests: readonly PurchaseRequestRecord[]): Buffer;
}

export const REQUEST_WORKBOOK_BUILDER = Symbol('RequestWorkbookBuilder');

// ---- F08b Danh sách cần mua (M08, US-SUP-10): repository gọi usp_PurchaseNeed_* ----

export interface PurchaseNeedRecord {
  needId: number;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Ngày chốt đã dùng để tính lượng thiếu. */
  snapshotDate: string;
  shortageKg: number;
  needStatus: NeedStatus;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
}

/** Cột sắp xếp của GET /purchase-needs (SP chỉ nhận đúng các tên này). */
export const NEED_SORT_COLUMNS = ['factoryCode', 'materialCode', 'materialName', 'snapshotDate', 'shortageKg', 'status', 'createdAt'] as const;
export type NeedSortColumn = (typeof NEED_SORT_COLUMNS)[number];

export interface NeedListFilter {
  needId?: number;
  search?: string;
  status?: NeedStatus;
  factoryId?: number;
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
  sort: NeedSortColumn;
  order: PageRequest['order'];
  offset: number;
  limit: number | null;
}

export interface UpsertedNeed {
  needId: number;
  /** true = thêm dòng WAITING mới; false = cập nhật dòng WAITING có sẵn của cặp (AC-SUP-10.2). */
  created: boolean;
}

export interface PurchaseNeedRepository {
  /** usp_PurchaseNeed_List. */
  list(filter: NeedListFilter): Promise<{ items: PurchaseNeedRecord[]; totalItems: number }>;
  /** usp_PurchaseNeed_List với một NeedID; null khi không có. */
  findById(needId: number): Promise<PurchaseNeedRecord | null>;
  /** usp_PurchaseNeed_Upsert: thêm hoặc cập nhật dòng WAITING của cặp + nhật ký cùng transaction; 50400 sai dữ liệu. */
  upsert(factoryId: number, materialId: number, snapshotDate: string, shortageKg: number, actor: AuditActor): Promise<UpsertedNeed>;
  /** usp_PurchaseNeed_ChangeStatus: 50404 không có, 50409 đã ở trạng thái cuối, 50400 trạng thái đích sai; nhật ký cùng transaction. */
  changeStatus(needId: number, status: string, actor: AuditActor): Promise<void>;
}

export const PURCHASE_NEED_REPOSITORY = Symbol('PurchaseNeedRepository');

// ---- Gửi đề nghị mua sang ERP giả lập MOCK_SV (AC-SUP-07.21 → .30): best-effort, không lưu trạng thái gửi trong CSDL ----

/** Kết quả một lời gọi ERP; cổng không ném lỗi, mọi lỗi thành `ok: false` với mã chung (không kèm URL, khóa, thân phản hồi). */
export type ErpPurchaseCall<T> =
  | { ok: true; value: T; correlationId: string }
  /** correlationId null khi không gọi (chưa cấu hình, mã sai dạng). erpErrorCode: mã lỗi của ERP khi ERP từ chối 4xx. */
  | { ok: false; code: string; erpErrorCode: string | null; correlationId: string | null };

export interface ErpPurchaseGateway {
  /** Có nguồn ghi ERP_WRITE_SOURCE hợp lệ không. */
  isConfigured(): boolean;
  /** POST /purchase-requests: 201 → replay=false, 200 idempotentReplay → replay=true; 409 → REQUEST_CODE_REUSED. */
  send(body: ErpPurchaseRequestBody, timeoutMs?: number): Promise<ErpPurchaseCall<{ request: ErpPurchaseRequest; replay: boolean }>>;
  /** GET /requests/{mã} với timeout ngắn: null = ERP chưa có (404). */
  find(requestCode: string): Promise<ErpPurchaseCall<ErpPurchaseRequest | null>>;
}

export const ERP_PURCHASE_GATEWAY = Symbol('ErpPurchaseGateway');
