// Gọi API Đề nghị điều chuyển (F09, M14): GET /transfer-requests/suggestions, GET /transfer-requests, POST /transfer-requests,
// GET /transfer-requests/:id/match-candidates, PUT /transfer-requests/:id/status, POST /transfer-requests/export,
// POST /transfer-requests/:id/approve, GET /transfer-requests/:id/timeline (US-SUP-14),
// GET /transfer-requests/manual-options, GET /transfer-requests/manual-preview, POST /transfer-requests/manual (US-SUP-15).
// Kiểu dữ liệu khớp DTO ở server (server/src/modules/transfer-request/dto). Số kg dư, kg đề xuất, ngày cần mặc định, ứng viên TO khớp
// đều do server tính (G3, BR-60 → BR-65): giao diện chỉ hiện và gửi lại số người dùng nhập, không tự tính.
import { apiDownload, apiGet, apiRequest, type ApiSuccess, type PageMeta } from '../api/client';
import type { AlertLevel } from '../position/positionApi';

export const TRANSFER_REQUEST_STATUSES = ['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type TransferRequestStatus = (typeof TRANSFER_REQUEST_STATUSES)[number];
export type TransferTargetStatus = Exclude<TransferRequestStatus, 'SENT'>;

/** Một đề nghị điều chuyển (TransferRequestView). */
export interface TransferRequest {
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
  createdAt: string;
  /** Ngày xuất dự kiến đã gửi ERP; khác null nghĩa là đề nghị đã từng gửi ERP (BR-67, Q-108). */
  plannedShipDate: string | null;
  /** Chỉ dòng SENT ở danh sách: ngày điền sẵn của hộp Đồng ý, server tính (Q-117 e, G3). */
  defaultPlannedShipDate?: string | null;
}

/** meta của danh sách đề nghị: thêm cờ đã cấu hình nguồn ghi ERP (AC-SUP-14.14). */
export interface TransferRequestListMeta extends PageMeta {
  erpWriteConfigured?: boolean;
}

/** Kết quả Đồng ý (ApprovedTransferRequestView). */
export interface ApprovedTransferRequest extends TransferRequest {
  idempotentReplay: boolean;
  requestedPlannedShipDate: string;
  plannedShipDateChanged: boolean;
}

export type TimelineState = 'DONE' | 'FAILED' | 'IN_PROGRESS' | 'WAITING' | 'SKIPPED';
export type TimelineStepKey = 'CREATED' | 'APPROVED' | 'ERP_SEND' | 'TO_RECEIVED' | 'SHIPPED' | 'RECEIVED';

export interface LocalizedText {
  vi: string;
  en: string;
}

/** Một mục của dòng thời gian (TimelineStepView): API chỉ trả các trường được phép (Q-114). */
export interface TimelineStep {
  step: TimelineStepKey;
  state: TimelineState;
  actor: string | null;
  occurredAt: string | null;
  /** Theo APP_TIMEZONE, dạng YYYY-MM-DD HH:mm:ss. */
  occurredAtLocal: string | null;
  date: string | null;
  attempt: number | null;
  transferNumber: string | null;
  idempotentReplay: boolean | null;
  errorCode: string | null;
  erpErrorCode: string | null;
  errorMessage: LocalizedText | null;
}

export interface TransferRequestTimeline {
  transferRequestId: number;
  requestCode: string;
  requestStatus: TransferRequestStatus;
  matchedTransferNumber: string | null;
  plannedShipDate: string | null;
  steps: TimelineStep[];
  autoIssue: { kind: string; message: LocalizedText } | null;
}

/** Một dòng đề xuất nguồn (TransferSourceView): nhà máy cho, dư, thiếu, đề xuất, ngày cần mặc định. */
export interface TransferSource {
  snapshotDate: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  fromFactoryName: string | null;
  toFactoryId: number;
  materialId: number;
  surplusKg: number;
  shortageKg: number;
  suggestedKg: number;
  level: AlertLevel;
  availableKg: number;
  dailyKg: number;
  warningDays: number;
  needByDate: string;
}

/** Một TO gợi ý khớp (MatchCandidateView, BR-65). Chỉ là gợi ý: người dùng xác nhận. */
export interface MatchCandidate {
  transferId: number;
  transferNumber: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  toFactoryId: number;
  toFactoryCode: string;
  transferStatus: string;
  shippedDate: string | null;
  receivedDate: string | null;
  transferQtyKg: number;
  shippedQtyKg: number;
  receivedQtyKg: number;
  batchId: number;
  batchSnapshotDate: string;
  batchImportedAt: string;
}

export interface NewTransferRequest {
  fromFactoryId: number;
  toFactoryId: number;
  materialId: number;
  requestedQtyKg: number;
  needByDate: string | null;
}

export type ManualDirection = 'OUT' | 'IN';

/** Bộ số của một nhà máy ở hộp Chuyển hàng (ManualTransferFactoryView); server tính sẵn (G3, AC-SUP-15.24). */
export interface ManualTransferFactory {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  level: AlertLevel;
  hasStock: boolean;
  availableKg: number;
  sentOutKg: number;
  plannedOutKg: number;
  capKg: number;
  surplusKg: number;
  warningReserveKg: number;
  /** Server trả: chưa có tồn (không có số tồn ở ngày chốt hoặc tồn khả dụng ≤ 0); chỉ để gắn nhãn (AC-SUP-15.26). */
  noStock: boolean;
}

export interface ManualTransferOptions {
  snapshotDate: string;
  factoryId: number;
  materialId: number;
  needByDate: string;
  viewed: ManualTransferFactory;
  partners: ManualTransferFactory[];
}

export interface NewManualTransferRequest {
  factoryId: number;
  partnerFactoryId: number;
  direction: ManualDirection;
  materialId: number;
  requestedQtyKg: number;
  needByDate: string | null;
  confirmBelowWarning?: true;
}

export async function getManualTransferOptions(params: { factoryId: number; materialId: number }, signal?: AbortSignal): Promise<ManualTransferOptions> {
  const q = new URLSearchParams({ factoryId: String(params.factoryId), materialId: String(params.materialId) });
  return (await apiGet<ManualTransferOptions>(`/transfer-requests/manual-options?${q.toString()}`, signal)).data;
}

/** Tham số xem trước khi chuyển (GET /transfer-requests/manual-preview, BR-83). */
export interface ManualPreviewParams {
  factoryId: number;
  partnerFactoryId: number;
  direction: ManualDirection;
  materialId: number;
  requestedQtyKg: number;
}

/** Một trạng thái tồn do server tính; doi, stockoutDate null khi không nhu cầu. */
export interface ManualPreviewStock {
  kg: number;
  doi: number | null;
  stockoutDate: string | null;
  level: AlertLevel;
}

export interface ManualPreviewFactory {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  /** null: chưa có số tồn ở ngày chốt. */
  current: ManualPreviewStock | null;
  after: ManualPreviewStock;
}

export interface ManualPreviewDonor extends ManualPreviewFactory {
  sentOutKg: number;
  plannedOutKg: number;
  committedKg: number;
}

export interface ManualTransferPreview extends ManualPreviewParams {
  snapshotDate: string;
  donor: ManualPreviewDonor;
  receiver: ManualPreviewFactory;
}

export async function getManualTransferPreview(params: ManualPreviewParams, signal?: AbortSignal): Promise<ManualTransferPreview> {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return (await apiGet<ManualTransferPreview>(`/transfer-requests/manual-preview?${q.toString()}`, signal)).data;
}

export async function createManualTransferRequest(body: NewManualTransferRequest): Promise<TransferRequest> {
  return (await apiRequest<TransferRequest>('POST', '/transfer-requests/manual', { body })).data;
}

/** `factoryId` là nhà máy NHẬN (cặp đang thiếu). */
export function listTransferSources(params: { factoryId: number | string; materialId: number | string; snapshotDate?: string }, signal?: AbortSignal): Promise<ApiSuccess<TransferSource[]>> {
  const q = new URLSearchParams({ factoryId: String(params.factoryId), materialId: String(params.materialId) });
  if (params.snapshotDate) q.set('snapshotDate', params.snapshotDate);
  return apiGet<TransferSource[]>(`/transfer-requests/suggestions?${q.toString()}`, signal);
}

export function listTransferRequests(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<TransferRequest[]> & { meta?: TransferRequestListMeta }> {
  return apiGet<TransferRequest[]>(`/transfer-requests?${queryString}`, signal);
}

/** Đồng ý: server gọi ERP và trả đề nghị MATCHED kèm số TO; ERP lỗi trả 424, đề nghị giữ SENT (BR-67, BR-68). */
export async function approveTransferRequest(transferRequestId: number, plannedShipDate: string): Promise<ApprovedTransferRequest> {
  return (await apiRequest<ApprovedTransferRequest>('POST', `/transfer-requests/${transferRequestId}/approve`, { body: { plannedShipDate } })).data;
}

export async function getTransferRequestTimeline(transferRequestId: number, signal?: AbortSignal): Promise<TransferRequestTimeline> {
  return (await apiGet<TransferRequestTimeline>(`/transfer-requests/${transferRequestId}/timeline`, signal)).data;
}

export async function createTransferRequest(body: NewTransferRequest): Promise<TransferRequest> {
  return (await apiRequest<TransferRequest>('POST', '/transfer-requests', { body })).data;
}

export async function listMatchCandidates(transferRequestId: number, signal?: AbortSignal): Promise<MatchCandidate[]> {
  return (await apiGet<MatchCandidate[]>(`/transfer-requests/${transferRequestId}/match-candidates`, signal)).data;
}

export async function changeTransferRequestStatus(transferRequestId: number, status: TransferTargetStatus, transferNumber: string | null): Promise<TransferRequest> {
  return (await apiRequest<TransferRequest>('PUT', `/transfer-requests/${transferRequestId}/status`, { body: { status, ...(transferNumber ? { transferNumber } : {}) } })).data;
}

/** Xuất Excel các đề nghị đã chọn rồi cho trình duyệt tải về; trả tên file. */
export async function exportTransferRequests(ids: number[]): Promise<string> {
  const { blob, fileName } = await apiDownload('/transfer-requests/export', { ids }, 'de-nghi-dieu-chuyen.xlsx');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return fileName;
}
