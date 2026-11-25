// Gọi API sửa của màn hình Danh mục (F02b): thuộc tính NL, lead time NCC, bật/tắt theo dõi cặp (BR-52), cấu hình chung, ngưỡng
// theo cặp. Giao diện chỉ gửi và hiện kết quả; mọi luật (BR-12, BR-12a, BR-12b, BR-12c, BR-52) do server kiểm, mức cảnh báo của cặp
// do vị thế tính (không tính lại ở đây).
import { apiGet, apiRequest, type ApiSuccess } from '../api/client';

/** 17 tham số cfg_System (đặc tả 8.5). */
export interface SystemConfigInput {
  standardMonthDays: number;
  criticalDays: number;
  warningDays: number;
  overstockDays: number;
  overstockDaysLowUsage: number;
  lowUsageKgPerMonth: number;
  minActiveDays: number;
  actualWindowDays: number;
  poLateMonths: number;
  poAgeReference: string;
  deliveryDays: number;
  bulkDeliveryKg: number;
  unusedStockDays: number;
  reorderCoverDays: number;
  usageDeviationPct: number;
  staleDataDays: number;
  transitAlertDays: number;
  /** Số ngày vận chuyển điều chuyển 0 → 30 (BR-64): ngày cần mặc định của đề nghị điều chuyển = hôm nay + số này. */
  transferLeadDays: number;
}

export interface SystemConfig extends SystemConfigInput {
  updatedByName: string | null;
  updatedAt: string | null;
}

export interface Threshold {
  thresholdId: number;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  warningDays: number | null;
  overstockDays: number | null;
  safetyDays: number | null;
  deliveryDays: number | null;
  deliveryQtyKg: number | null;
  note: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
}

export interface ThresholdValues {
  warningDays: number | null;
  overstockDays: number | null;
  safetyDays: number | null;
  deliveryDays: number | null;
  deliveryQtyKg: number | null;
  note: string | null;
}

/** Cảnh báo mềm BR-12c: định mức một chuyến lớn hơn nhu cầu tháng hiệu lực; vẫn lưu. */
export interface DeliveryQtyWarning {
  code: string;
  deliveryQtyKg: number;
  monthlyDemandKg: number;
  source: 'DEMAND_OVERRIDE' | 'FORECAST';
  message: string;
}

export interface SaveThresholdResult {
  factoryId: number;
  materialId: number;
  values: ThresholdValues;
  warnings: DeliveryQtyWarning[];
}

export async function getSystemConfig(): Promise<SystemConfig> {
  return (await apiGet<SystemConfig>('/config/system')).data;
}

export async function saveSystemConfig(input: SystemConfigInput): Promise<SystemConfig> {
  return (await apiRequest<SystemConfig>('PUT', '/config/system', { body: input })).data;
}

export function listThresholds(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<Threshold[]>> {
  return apiGet<Threshold[]>(`/config/thresholds?${queryString}`, signal);
}

export async function saveThreshold(factoryId: number, materialId: number, values: ThresholdValues): Promise<SaveThresholdResult> {
  return (await apiRequest<SaveThresholdResult>('PUT', `/config/thresholds/${factoryId}/${materialId}`, { body: values })).data;
}

export async function deleteThreshold(factoryId: number, materialId: number): Promise<void> {
  await apiRequest<null>('DELETE', `/config/thresholds/${factoryId}/${materialId}`);
}

export async function updateMaterial(materialId: number, input: { pic: string | null; displayDecimals: number }): Promise<void> {
  await apiRequest('PUT', `/materials/${materialId}`, { body: input });
}

export async function updateSupplierLeadTime(supplierId: number, leadTimeDays: number | null): Promise<void> {
  await apiRequest('PUT', `/suppliers/${supplierId}`, { body: { leadTimeDays } });
}

/** Tên viết tắt NCC (Q-130): rỗng hoặc null = xóa; trùng NCC khác → 409. */
export async function updateSupplierShortName(supplierId: number, shortName: string | null): Promise<void> {
  await apiRequest('PATCH', `/suppliers/${supplierId}/short-name`, { body: { shortName } });
}

/** Tắt cặp còn PO Pending: lần đầu không kèm `confirmDeactivate` → 409 (BR-52); hỏi lần hai rồi gửi lại với confirmDeactivate = true. */
export async function setTracking(factoryId: number, materialId: number, isTracked: boolean, confirmDeactivate = false): Promise<void> {
  await apiRequest('PUT', `/factory-materials/${factoryId}/${materialId}/tracking`, {
    body: confirmDeactivate ? { isTracked, confirmDeactivate: true } : { isTracked },
  });
}
