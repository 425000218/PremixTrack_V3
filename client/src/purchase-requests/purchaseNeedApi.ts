// Gọi API Danh sách cần mua (F08b, US-SUP-10): GET /purchase-needs, POST /purchase-needs, PUT /purchase-needs/:id/status.
// Lượng thiếu do server tính (Q-027 a: tới hết 28 ngày dự phóng + mức an toàn, G3): giao diện chỉ gửi cặp, không gửi số kg.
import { apiGet, apiRequest, type ApiSuccess } from '../api/client';

export const NEED_STATUSES = ['WAITING', 'CONVERTED', 'DROPPED'] as const;
export type NeedStatus = (typeof NEED_STATUSES)[number];
export type NeedTargetStatus = Exclude<NeedStatus, 'WAITING'>;

/** Nhãn theo đặc tả 5.9: CHỜ / ĐÃ CHUYỂN / BỎ. */
export const NEED_STATUS_LABEL: Record<NeedStatus, string> = { WAITING: 'Chờ', CONVERTED: 'Đã chuyển', DROPPED: 'Bỏ' };

export interface PurchaseNeed {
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
  createdAt: string;
}

export function listNeeds(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PurchaseNeed[]>> {
  return apiGet<PurchaseNeed[]>(`/purchase-needs?${queryString}`, signal);
}

/** Đưa một cặp vào danh sách; `created` = true khi thêm dòng mới (201), false khi cập nhật dòng CHỜ có sẵn (200). */
export async function addNeed(factoryId: number, materialId: number): Promise<{ need: PurchaseNeed; created: boolean }> {
  const res = await apiRequest<PurchaseNeed>('POST', '/purchase-needs', { body: { factoryId, materialId } });
  return { need: res.data, created: res.httpStatus === 201 };
}

export async function changeNeedStatus(needId: number, status: NeedTargetStatus): Promise<PurchaseNeed> {
  return (await apiRequest<PurchaseNeed>('PUT', `/purchase-needs/${needId}/status`, { body: { status } })).data;
}
