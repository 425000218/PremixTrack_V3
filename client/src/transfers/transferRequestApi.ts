// Gọi API Đề nghị điều chuyển (F09, M14): GET /transfer-requests/suggestions, GET /transfer-requests, POST /transfer-requests,
// GET /transfer-requests/:id/match-candidates, PUT /transfer-requests/:id/status, POST /transfer-requests/export.
// Kiểu dữ liệu khớp DTO ở server (server/src/modules/transfer-request/dto). Số kg dư, kg đề xuất, ngày cần mặc định, ứng viên TO khớp
// đều do server tính (G3, BR-60 → BR-65): giao diện chỉ hiện và gửi lại số người dùng nhập, không tự tính.
import { apiDownload, apiGet, apiRequest, type ApiSuccess } from '../api/client';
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

/** `factoryId` là nhà máy NHẬN (cặp đang thiếu). */
export function listTransferSources(params: { factoryId: number | string; materialId: number | string; snapshotDate?: string }, signal?: AbortSignal): Promise<ApiSuccess<TransferSource[]>> {
  const q = new URLSearchParams({ factoryId: String(params.factoryId), materialId: String(params.materialId) });
  if (params.snapshotDate) q.set('snapshotDate', params.snapshotDate);
  return apiGet<TransferSource[]>(`/transfer-requests/suggestions?${q.toString()}`, signal);
}

export function listTransferRequests(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<TransferRequest[]>> {
  return apiGet<TransferRequest[]>(`/transfer-requests?${queryString}`, signal);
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
