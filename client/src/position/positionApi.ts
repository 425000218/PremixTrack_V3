// Gọi API vị thế (F04a): GET /position, /position/detail, /position/snapshot-dates. Chỉ đọc. Mọi con số do server tính một lần
// (domain/calculatePosition); giao diện không tính lại DOI hay mức (G3).
import { apiGet, type ApiSuccess } from '../api/client';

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
  poLateAge: PoAge | null;
  dataWarnings: PositionFlag[];
  usageDeviation: UsageDeviation | null;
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
  };
}

export function listPosition(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PositionListRow[]>> {
  return apiGet<PositionListRow[]>(`/position?${queryString}`, signal);
}

export async function listSnapshotDates(signal?: AbortSignal): Promise<string[]> {
  return (await apiGet<string[]>('/position/snapshot-dates', signal)).data;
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
