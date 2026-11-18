// Dựng đầu vào dự phóng và đề xuất lịch giao của MỘT cặp từ dữ liệu thô + dòng vị thế đã tính (F04c, BR-34 → BR-36c).
// Chỉ ráp tham số (số ngày an toàn BR-35, lượng một chuyến BR-36a, hàng về tầng 1 BR-34, lead time BR-34a) rồi giao cho domain
// (projectStock, suggestDeliveries). Không công thức mới: chi tiết cặp, bảng vị thế và lưới Kế hoạch giao cùng một đường tính (G3).
import { resolveDeliveryUnit, resolveSafetyDays, type SystemConfig } from '../../master-data/domain/thresholds.js';
import { tier1Arrivals, type OrderByMissing, type ProjectionInput, type ProjectionResult } from '../domain/projectStock.js';
import type { SuggestDeliveriesInput } from '../domain/suggestDeliveries.js';
import type { PositionPairData } from '../ports.js';
import type { PositionRow } from './position-row.js';

type PairFacts = Pick<PositionRow, 'availableKg' | 'dailyKgExact' | 'inTransitKg'>;

export function projectionInputOf(snapshotDate: string, config: SystemConfig, pair: PositionPairData, row: PairFacts): ProjectionInput {
  const lead = pair.lastSupplier?.leadTimeDays ?? null;
  return {
    snapshotDate,
    availableKg: row.availableKg,
    dailyKg: row.dailyKgExact,
    inTransitKg: row.inTransitKg,
    purchaseOrders: pair.purchaseOrders,
    deliveryPlans: pair.deliveryPlans,
    plannedTransfers: pair.plannedTransfers,
    safetyDays: resolveSafetyDays(config, pair.safetyDays).safetyDays,
    unit: resolveDeliveryUnit(config, pair.delivery, pair.bagKg, row.dailyKgExact),
    leadTimeDays: lead,
    missingLeadTime: pair.lastSupplier === null ? 'NO_SUPPLIER' : 'NO_LEAD_TIME',
  };
}

/** Hai mốc dự phóng hiện ở bảng vị thế (BR-34a). Chọn tầng ở MỘT nơi này (Q-065): cần hàng về trước = tầng 1, đặt muộn nhất = tầng 2 (đúng BR-34a). */
export interface PositionSchedule {
  needByDate: string | null;
  orderByDate: string | null;
  orderByMissing: OrderByMissing | null;
}

/** NO_DEMAND (không có dự phóng) → không có mốc nào và cũng không có "lý do thiếu". */
export function scheduleOf(projection: ProjectionResult | null): PositionSchedule {
  if (!projection) return { needByDate: null, orderByDate: null, orderByMissing: null };
  return { needByDate: projection.tier1.needByDate, orderByDate: projection.tier2.orderByDate, orderByMissing: projection.tier2.orderByMissing };
}

/** Đầu vào của suggestDeliveries trừ E và H (lưới: E = max(C+1, hôm nay), H = Chủ nhật của tuần; nơi gọi điền). */
export type SuggestionBase = Omit<SuggestDeliveriesInput, 'earliestDate' | 'horizonDate'>;

export function suggestionBaseOf(snapshotDate: string, config: SystemConfig, pair: PositionPairData, row: PairFacts): SuggestionBase {
  const p = projectionInputOf(snapshotDate, config, pair, row);
  return {
    snapshotDate,
    dailyKg: p.dailyKg,
    availableKg: p.availableKg,
    // Cùng hàm dựng hàng về tầng 1 với dự phóng: lưới và tầng 2 không lệch nhau
    scheduled: tier1Arrivals(snapshotDate, p.deliveryPlans, p.inTransitKg, p.plannedTransfers),
    safetyDays: p.safetyDays,
    unit: p.unit,
    purchaseOrders: p.purchaseOrders,
    deliveryPlans: p.deliveryPlans,
  };
}
