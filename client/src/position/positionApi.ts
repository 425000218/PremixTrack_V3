// Gọi API vị thế (F04a): GET /position, /position/detail, /position/snapshot-dates. Chỉ đọc. Mọi con số do server tính một lần
// (domain/calculatePosition); giao diện không tính lại DOI hay mức (G3).
import { apiDownload, apiGet, apiGetCached, type ApiSuccess } from '../api/client';

export const LEVELS = ['CRITICAL', 'WARNING', 'OVERSTOCK', 'BALANCED', 'NO_DEMAND'] as const;
export type AlertLevel = (typeof LEVELS)[number];

export const FLAGS = [
  'MISSING_SOH',
  'MISSING_FORECAST',
  'MISSING_MOVEMENT',
  'FEW_ACTIVE_DAYS',
  'BLOCKED_EXCEEDS_SOH',
  'MISSING_PO_PENDING',
  'PO_LATE_RECEIPT',
  'PREV_MONTH_USAGE',
  'DEMAND_OVERRIDE',
  'FORECAST_NEWER_THAN_OVERRIDE',
  'UNUSED_STOCK',
  'REORDER_NEEDED',
  'USAGE_DEVIATION',
] as const;
export type PositionFlag = (typeof FLAGS)[number];

export interface Thresholds {
  criticalDays: number;
  warningDays: number;
  overstockDays: number;
  source: 'DEFAULT' | 'LOW_USAGE' | 'OVERRIDE';
}

export interface PoAge {
  months: number;
  days: number;
}

/** BR-51: chiều và % lệch của cờ USAGE_DEVIATION. */
export interface UsageDeviation {
  direction: 'UP' | 'DOWN';
  percent: number;
}

/** BR-81, BR-82: TO chờ xuất, chờ về của cặp và "sau xuất". Server tính; chỉ ở ngày chốt mới nhất. */
export interface PendingTransfer {
  outKg: number;
  outCount: number;
  inKg: number;
  inCount: number;
  afterShip: { remainingKg: number; doi: number; level: AlertLevel } | null;
}

/** Một TO chờ ở chi tiết cặp; `date` = ngày xuất dự kiến (OUT) hoặc ngày về dự kiến (IN). */
export interface PendingTransferItem {
  transferNumber: string;
  direction: 'OUT' | 'IN';
  otherFactoryCode: string;
  qtyKg: number;
  date: string;
  overdue: boolean;
}

/** Một dòng bảng vị thế (đặc tả 5.4; dự phóng 28 ngày thêm ở bước 13). */
export interface PositionRow {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  forecastMonthKg: number | null;
  forecastVersionDate: string | null;
  /** BR-55: dự báo theo file mặc định hay file chốt đã chọn; null khi không có dự báo. */
  forecastSource: 'DEFAULT' | 'SELECTED' | null;
  demandOverrideKg: number | null;
  demandMonthKg: number | null;
  stdDailyKg: number | null;
  mtdUsageKg: number | null;
  /** Tiêu hao cả tháng liền trước (BR-06b); null khi không có Movement tháng trước. */
  prevMonthUsageKg: number | null;
  /** BR-54: Tiêu hao MTD ÷ nhu cầu tháng × 100; null khi không có. */
  usageProgressPct: number | null;
  /** BR-54: tổng kế hoạch giao trong (C, C+7]. */
  delivery7dKg: number;
  activeDays: number;
  actualDailyKg: number;
  dailyKg: number;
  doi: number | null;
  stockoutDate: string | null;
  level: AlertLevel;
  thresholds: Thresholds;
  inTransitKg: number;
  poPendingKg: number;
  receivedAfterKg: number;
  coverDoi: number | null;
  /** AC-POS-01.75: ngày chốt + phần nguyên số ngày được bảo vệ, server tính (G3). */
  coverStockoutDate: string | null;
  poLateAge: PoAge | null;
  dataWarnings: PositionFlag[];
  usageDeviation: UsageDeviation | null;
  /** BR-37: Ngưỡng % so với nhịp ngày lịch; ABOVE (vượt nhịp quá 10 điểm) thì tô đỏ. Server tính, giao diện chỉ tô (G3). */
  usagePaceStatus: UsagePaceStatus | null;
  /** BR-81: null khi cặp không có TO chờ hoặc ngày chốt không phải mới nhất. */
  pendingTransfer: PendingTransfer | null;
}

/** Dòng của GET /position: dòng vị thế + hai mốc dự phóng (BR-34a, Q-065). */
export interface PositionListRow extends PositionRow {
  needByDate: string | null;
  orderByDate: string | null;
  orderByMissing: 'NO_SUPPLIER' | 'NO_LEAD_TIME' | 'BEYOND_HORIZON' | null;
}

export interface DemandOverrideInEffect {
  overrideId: number;
  periodMonth: string;
  demandKg: number;
  effectiveDate: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface PoLineDetail {
  poNumber: string;
  supplierCode: string;
  supplierName: string;
  remainingKg: number;
  createdDate: string | null;
  lineStatus: string | null;
  age: PoAge | null;
  lateReceipt: boolean;
}

export interface PositionDetail {
  snapshotDate: string;
  position: PositionRow & { demandOverride: DemandOverrideInEffect | null };
  /** Dự phóng 28 ngày (F04c); null khi không có nhu cầu. */
  projection: Projection | null;
  poAgeBasis: { reference: 'SNAPSHOT' | 'TODAY'; refDate: string; lateMonths: number };
  lines: {
    purchaseOrders: PoLineDetail[];
    inTransit: { transferNumber: string; fromFactoryCode: string; status: string; shippedDate: string | null; shippedKg: number }[];
    blocks: { blockId: number; blockedKg: number; reason: string | null; startDate: string; endDate: string | null }[];
    receiptsAfter: { receiptNumber: string; poNumber: string; inventoryDate: string; receivedKg: number }[];
    pendingTransfers: PendingTransferItem[];
  };
  /** NCC mặc định của cặp (BR-27d, mức đầu; server trả, AC-POS-01.91); null = cặp chưa có PO. Điền sẵn "PO bổ sung sau" và đề nghị mua. */
  defaultSupplier: DefaultSupplier | null;
}

export interface DefaultSupplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
}

export type UsagePaceStatus = 'ABOVE' | 'ON_PACE' | 'BELOW';

/** Hàng tổng của bảng (GET /position/summary, AC-POS-01.69 → .70): server tính trên mọi dòng khớp bộ lọc, ô tìm. */
export interface PositionSummary {
  snapshotDate: string;
  rowCount: number;
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  prevMonthUsageKg: number;
  mtdUsageKg: number;
  forecastMonthKg: number;
  /** AC-POS-01.120: Σ nhu cầu tháng đang dùng (server). */
  demandMonthKg: number;
  dailyKg: number;
  actualDailyKg: number;
  stdDailyKg: number;
  inTransitKg: number;
  delivery7dKg: number;
  poPendingKg: number;
  usagePct: number | null;
  pacePct: number;
  usagePaceStatus: UsagePaceStatus | null;
  doi: number | null;
  stockoutDate: string | null;
  coverDoi: number | null;
  /** AC-POS-01.75: ngày chốt + phần nguyên số ngày được bảo vệ, server tính (G3). */
  coverStockoutDate: string | null;
  earliestOrderByDate: string | null;
  earliestNeedByDate: string | null;
}

export async function getPositionSummary(queryString: string, signal?: AbortSignal): Promise<PositionSummary> {
  return (await apiGet<PositionSummary>(`/position/summary?${queryString}`, signal)).data;
}

export function listPosition(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PositionListRow[]>> {
  return apiGet<PositionListRow[]>(`/position?${queryString}`, signal);
}

export async function listSnapshotDates(signal?: AbortSignal): Promise<string[]> {
  return (await apiGetCached<string[]>('/position/snapshot-dates', signal)).data;
}

export async function getPositionDetail(
  params: { factoryId: string; materialId: string; snapshotDate?: string },
  signal?: AbortSignal,
): Promise<PositionDetail> {
  const q = new URLSearchParams({ factoryId: params.factoryId, materialId: params.materialId });
  if (params.snapshotDate) q.set('snapshotDate', params.snapshotDate);
  return (await apiGet<PositionDetail>(`/position/detail?${q.toString()}`, signal)).data;
}

export type ProjectionCellState = 'OK' | 'BELOW_SAFETY' | 'NEGATIVE';

export interface ProjectionDay {
  date: string;
  plannedKg: number;
  inTransitKg: number;
  /** TO chờ xuất / chờ về ngày này (BR-69), kg không dấu, tách hai chiều. */
  plannedOutKg: number;
  plannedInKg: number;
  suggestedKg: number;
  stock1Kg: number;
  stock2Kg: number;
  state1: ProjectionCellState;
  state2: ProjectionCellState;
}

/** Dự phóng tồn 28 ngày hai tầng (BR-34, BR-34a). Chỉ hiển thị, không xếp mức (BR-10). */
export interface Projection {
  horizonDays: number;
  safetyKg: number;
  days: ProjectionDay[];
  tier1: { stockoutDate: string | null; needByDate: string | null };
  tier2: {
    stockoutDate: string | null;
    needByDate: string | null;
    orderByDate: string | null;
    orderByMissing: 'NO_SUPPLIER' | 'NO_LEAD_TIME' | 'BEYOND_HORIZON' | null;
    sourceShortage: { fromDate: string; kg: number } | null;
  };
  deliveries: {
    date: string;
    kg: number;
    lines: { poNumber: string; supplierCode: string | null; kg: number }[];
    milestoneDate: string;
    late: boolean;
    k: number;
    unitKg: number;
    doiAfter: number;
  }[];
  belowSafetyAtC: boolean;
}

/** Khóa cột xuất của server (GET /position/export) ứng với khóa cột của bảng; cột gộp (Mã NL + tên + nhà máy, SOH + khóa) xuất thành nhiều cột. */
const EXPORT_KEYS_OF_COLUMN: Record<string, string[]> = {
  materialCode: ['factoryCode', 'materialCode', 'materialName'],
  sohKg: ['sohKg', 'blockedKg', 'availableKg'],
  // AC-POS-01.54: cột gộp mới vẫn xuất từng trường riêng (file Excel có đủ các cột này).
  forecastMonthKg: ['forecastMonthKg', 'demandMonthKg', 'usageProgressPct'],
  orderByDate: ['orderByDate', 'needByDate'],
  // AC-POS-01.45: cột gộp xuất từng trường riêng mà file Excel có (server chưa xuất actualDailyKg, stdDailyKg, activeDays: không thêm ở bước này).
  doi: ['doi', 'stockoutDate'],
  // AC-POS-01.75: cột "Ngày được bảo vệ" có dòng phụ "Hết hàng (tính cả PO)", file Excel ghi hai cột.
  coverDoi: ['coverDoi', 'coverStockoutDate'],
  level: ['level', 'dataWarnings'],
};

/** Các cột đang hiện của bảng (theo thứ tự) → danh sách khóa cột gửi cho API xuất; cột không có dữ liệu để xuất thì bỏ. */
export function exportColumnsOf(visibleKeys: readonly string[]): string[] {
  const out: string[] = [];
  for (const key of visibleKeys) for (const k of EXPORT_KEYS_OF_COLUMN[key] ?? [key]) if (EXPORT_COLUMN_KEYS.has(k) && !out.includes(k)) out.push(k);
  return out;
}
const EXPORT_COLUMN_KEYS = new Set([
  'factoryCode', 'materialCode', 'materialName', 'level', 'doi', 'stockoutDate', 'coverDoi', 'coverStockoutDate', 'needByDate', 'orderByDate', 'sohKg', 'blockedKg', 'availableKg',
  'dailyKg', 'inTransitKg', 'poPendingKg', 'usageProgressPct', 'delivery7dKg', 'prevMonthUsageKg', 'mtdUsageKg', 'forecastMonthKg', 'demandMonthKg', 'dataWarnings',
]);

/**
 * Xuất Excel bảng vị thế: server dựng file từ CÙNG bộ lọc, ô tìm, cách sắp xếp (bỏ page, pageSize) và trả mọi dòng khớp (US-POS-03).
 * `queryString` là chuỗi của bảng; hàm tự bỏ page, pageSize rồi thêm cột và ngôn ngữ. Lỗi thì ném ApiError trước khi tạo file nên không tải file dở.
 */
export async function exportPosition(queryString: string, columns: readonly string[], lang: string): Promise<string> {
  const params = new URLSearchParams(queryString);
  params.delete('page');
  params.delete('pageSize');
  if (columns.length > 0) params.set('columns', columns.join(','));
  params.set('lang', lang);
  const { blob, fileName } = await apiDownload(`/position/export?${params.toString()}`, undefined, 'vi-the.xlsx', false, 'GET');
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
