// Gọi API Đề nghị mua (F08): GET /purchase-requests/suggestions, GET /purchase-requests, POST /purchase-requests,
// PUT /purchase-requests/:id/status, POST /purchase-requests/export. Lượng gợi ý, trạng thái, mã đề nghị do server tính (G3):
// giao diện chỉ hiện và gửi lại số người dùng sửa, không tự tính BR-25.
import { apiDownload, apiGet, apiRequest, type ApiSuccess } from '../api/client';
import type { AlertLevel } from '../position/positionApi';

export const REQUEST_STATUSES = ['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type TargetStatus = Exclude<RequestStatus, 'SENT'>;

export interface Suggestion {
  snapshotDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  level: AlertLevel;
  doi: number | null;
  dailyKg: number;
  coverDays: number;
  baseKg: number;
  poPendingKg: number;
  sentKg: number;
  /** Tổng đề nghị điều chuyển SENT đến cặp, đã trừ vào gợi ý (BR-62); server tính, giao diện chỉ hiện. */
  transferInboundKg: number;
  suggestedKg: number;
  stockoutDate: string | null;
  /** "Thiếu nguồn 28 ngày" (kg nguyên, server tính, Q-132); null = không thiếu. */
  sourceShortageKg: number | null;
  supplierId: number | null;
  supplierName: string | null;
  /** Tên viết tắt NCC (Q-130); null = chưa có. */
  supplierShortName: string | null;
  needByDate: string;
}

export interface PurchaseRequest {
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
  createdAt: string;
}

export interface NewRequestLine {
  factoryId: number;
  materialId: number;
  requestedQtyKg: number;
  supplierId: number | null;
  needByDate: string | null;
}

export function listSuggestions(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<Suggestion[]>> {
  return apiGet<Suggestion[]>(`/purchase-requests/suggestions?${queryString}`, signal);
}

export function listRequests(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PurchaseRequest[]>> {
  return apiGet<PurchaseRequest[]>(`/purchase-requests?${queryString}`, signal);
}

export async function createRequests(lines: NewRequestLine[]): Promise<PurchaseRequest[]> {
  return (await apiRequest<PurchaseRequest[]>('POST', '/purchase-requests', { body: { lines } })).data;
}

export async function changeRequestStatus(requestId: number, status: TargetStatus, poNumber: string | null): Promise<PurchaseRequest> {
  return (await apiRequest<PurchaseRequest>('PUT', `/purchase-requests/${requestId}/status`, { body: { status, ...(poNumber ? { poNumber } : {}) } })).data;
}

/** Xuất Excel các đề nghị đã chọn rồi cho trình duyệt tải về; trả tên file. */
export async function exportRequests(ids: number[]): Promise<string> {
  const { blob, fileName } = await apiDownload('/purchase-requests/export', { ids }, 'de-nghi-mua.xlsx');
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
