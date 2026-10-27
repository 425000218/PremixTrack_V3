// Gọi API nhu cầu tháng sửa tay (F04b): GET /demand-overrides/history, POST /demand-overrides. Quy tắc BR-05a, BR-05b (tháng sửa được,
// ngày áp dụng, bỏ sửa tay) do server kiểm và trả sẵn trong `editableMonths`; giao diện chỉ hiện và gửi lại, không tự tính (G3).
import { apiGet, apiRequest } from '../api/client';

export interface DemandOverrideItem {
  overrideId: number;
  factoryId: number;
  materialId: number;
  /** Ngày 1 của tháng. */
  periodMonth: string;
  effectiveDate: string;
  /** null = bỏ sửa tay từ ngày áp dụng. */
  demandKg: number | null;
  reason: string;
  createdByName: string;
  createdAt: string;
  isLatestOfMonth: boolean;
}

export interface EditableMonth {
  periodMonth: string;
  /** Ngày áp dụng mặc định, cũng là ngày muộn nhất được chọn. */
  defaultEffectiveDate: string;
  /** Ngày sớm nhất được chọn. */
  minEffectiveDate: string;
  current: DemandOverrideItem | null;
  /** Đang có số sửa tay hiệu lực: chỉ khi đó mới bỏ sửa tay được. */
  hasActiveOverride: boolean;
}

export interface DemandOverrideHistory {
  factoryId: number;
  materialId: number;
  latestSnapshotDate: string | null;
  editableMonths: EditableMonth[];
  items: DemandOverrideItem[];
}

export interface SaveOverrideInput {
  factoryId: number;
  materialId: number;
  /** YYYY-MM-01 hoặc YYYY-MM. */
  periodMonth: string;
  effectiveDate: string;
  /** null = bỏ sửa tay / dùng Forecast. */
  demandKg: number | null;
  reason: string;
}

export async function getDemandOverrideHistory(factoryId: number, materialId: number, signal?: AbortSignal): Promise<DemandOverrideHistory> {
  return (await apiGet<DemandOverrideHistory>(`/demand-overrides/history?factoryId=${factoryId}&materialId=${materialId}`, signal)).data;
}

export async function saveDemandOverride(input: SaveOverrideInput): Promise<DemandOverrideItem> {
  return (await apiRequest<DemandOverrideItem>('POST', '/demand-overrides', { body: input })).data;
}
