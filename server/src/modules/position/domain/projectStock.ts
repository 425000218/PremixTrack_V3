// Dự phóng tồn theo ngày C+1 … C+28, hai tầng hàng về (BR-34) và các mốc (BR-34a) — TASK-031; tầng 2 theo nhịp đề xuất (BR-36) — TASK-035.
// Hàm thuần, ngày C là tham số. Nơi duy nhất tính tồn dự phóng và mốc (DEC-04); frontend và SQL không tính lại.
// Chỉ hiển thị, không dùng để xếp mức (BR-10).
import { addDays } from '../../import/domain/dates.js';
import type { DeliveryUnit } from '../../master-data/domain/thresholds.js';
import { round, type PurchaseOrderLine } from './calculatePosition.js';
import { suggestDeliveries, type SourceShortage, type SuggestedDelivery } from './suggestDeliveries.js';

/** Số ngày dự phóng (PLAN-002). */
export const PROJECTION_DAYS = 28;

export interface ProjectionPlanLine {
  /** YYYY-MM-DD, sau C (nơi gọi đã lọc PlanDate > C). */
  planDate: string;
  /** null: kế hoạch không PO. */
  poNumber: string | null;
  /** NCC của dòng (kế hoạch không PO trừ vào PO cùng NCC, BR-36c). */
  supplierId: number | null;
  plannedKg: number;
}

/** Một dòng TO Created có ngày xuất dự kiến của cặp (BR-69, tập 17 của usp_Position_LoadSnapshot). OUT: cặp là nhà máy cho; IN: cặp là nhà máy nhận. */
export interface PlannedTransferLine {
  transferNumber: string;
  direction: 'OUT' | 'IN';
  /** Ngày xuất dự kiến P. */
  plannedShipDate: string;
  qtyKg: number;
  /** L = TransferLeadDays hiện hành (Q-117 c). */
  leadDays: number;
}

/**
 * Luồng BR-69 của một cặp trong khung C+1 … C+28, kg có dấu: nhà máy cho trừ ở P, nhà máy nhận cộng ở P + L.
 * Biên Q-117: ngày đã qua dồn về C+1; ngày ngoài C+28 bỏ qua. Không lọc theo ngày chốt đang xem (Q-117 d).
 */
export function plannedTransferFlows(snapshotDate: string, lines: readonly PlannedTransferLine[] = []): { date: string; kg: number }[] {
  const firstDay = addDays(snapshotDate, 1);
  const lastDay = addDays(snapshotDate, PROJECTION_DAYS);
  const flows: { date: string; kg: number }[] = [];
  for (const l of lines) {
    const due = l.direction === 'OUT' ? l.plannedShipDate : addDays(l.plannedShipDate, l.leadDays);
    const date = due < firstDay ? firstDay : due;
    if (date > lastDay) continue;
    flows.push({ date, kg: l.direction === 'OUT' ? -l.qtyKg : l.qtyKg });
  }
  return flows;
}

/** Tổng kg TO Created theo một chiều (BR-60 trừ chiều đi, BR-25a trừ chiều đến); không giới hạn theo khung 28 ngày. */
export function plannedTransferTotalKg(lines: readonly PlannedTransferLine[] = [], direction: PlannedTransferLine['direction']): number {
  return lines.filter((l) => l.direction === direction).reduce((total, l) => total + l.qtyKg, 0);
}

/**
 * Hàng về tầng 1 sau C (BR-34): kế hoạch giao gộp theo ngày + TO đi đường ở C+1 + luồng TO Created (BR-69, kg có thể âm ở nhà máy cho).
 * Dùng chung cho dự phóng và lưới Kế hoạch giao (TASK-036) để hai nơi đưa cùng một dãy vào suggestDeliveries (Q-111, G3).
 */
export function tier1Arrivals(
  snapshotDate: string,
  deliveryPlans: ProjectionPlanLine[],
  inTransitKg: number,
  plannedTransfers: readonly PlannedTransferLine[] = [],
): { date: string; kg: number }[] {
  const byDate = new Map<string, number>();
  for (const p of deliveryPlans) byDate.set(p.planDate, (byDate.get(p.planDate) ?? 0) + p.plannedKg);
  const scheduled = [...byDate].map(([date, kg]) => ({ date, kg }));
  if (inTransitKg > 0) scheduled.push({ date: addDays(snapshotDate, 1), kg: inTransitKg });
  scheduled.push(...plannedTransferFlows(snapshotDate, plannedTransfers));
  return scheduled;
}

export interface ProjectionInput {
  snapshotDate: string;
  /** Tồn khả dụng tại C (BR-03). */
  availableKg: number;
  /** Tiêu hao/ngày d của C, số chưa làm tròn (cùng số đã chia ra DOI, BR-08). */
  dailyKg: number;
  /** TO đang đi đường tại C (BR-20): về ở C+1. */
  inTransitKg: number;
  /** Dòng PO Pending bản C (BR-19, BR-19b): nguồn của các lần giao đề xuất ở tầng 2 (BR-36). */
  purchaseOrders: PurchaseOrderLine[];
  /** Kế hoạch giao của cặp có PlanDate > C, kể cả sau C+28 (để trừ PO). */
  deliveryPlans: ProjectionPlanLine[];
  /** TO Created có ngày xuất dự kiến của cặp (BR-69); bỏ trống = không có. */
  plannedTransfers?: readonly PlannedTransferLine[];
  /** Số ngày an toàn hiệu lực (BR-35). */
  safetyDays: number;
  /** Lượng một chuyến U (BR-36a). */
  unit: DeliveryUnit;
  /** Lead time của NCC ở dòng PO Pending gần nhất; null khi không có NCC hoặc chưa nhập lead time. */
  leadTimeDays: number | null;
  /** Lý do khi `leadTimeDays` null. */
  missingLeadTime?: 'NO_SUPPLIER' | 'NO_LEAD_TIME';
}

/** OK; BELOW_SAFETY: dưới mức an toàn (≥ 0); NEGATIVE: tồn âm (thiếu cộng dồn). */
export type ProjectionCellState = 'OK' | 'BELOW_SAFETY' | 'NEGATIVE';

export interface ProjectionDay {
  date: string;
  /** Kế hoạch giao ngày này (có PO và không PO). */
  plannedKg: number;
  /** TO đi đường (chỉ ở C+1). */
  inTransitKg: number;
  /** Luồng TO Created ngày này (BR-69), kg có dấu: âm ở nhà máy cho, dương ở nhà máy nhận. */
  plannedTransferKg: number;
  /** Hai chiều tách riêng, kg không dấu, để bảng ghi "Chờ xuất" và "Chờ về" không bù trừ nhau (AC-POS-01.106, BR-81). */
  plannedOutKg: number;
  plannedInKg: number;
  /** Lượng giao đề xuất ngày này (chỉ tầng 2, BR-36). */
  suggestedKg: number;
  /** Tồn cuối ngày tầng 1 (lịch giao + TO); không chặn ở 0. */
  stock1Kg: number;
  /** Tồn cuối ngày tầng 2 (tầng 1 + các lần giao đề xuất). */
  stock2Kg: number;
  state1: ProjectionCellState;
  state2: ProjectionCellState;
}

export interface TierMilestones {
  /** Mốc hết hàng (L = 0); null = không chạm trong 28 ngày. */
  stockoutDate: string | null;
  /** Mốc cần hàng về trước (L = d × số ngày an toàn); null = không chạm trong 28 ngày. */
  needByDate: string | null;
}

export type OrderByMissing = 'NO_SUPPLIER' | 'NO_LEAD_TIME' | 'BEYOND_HORIZON';

export interface ProjectionResult {
  horizonDays: number;
  safetyKg: number;
  days: ProjectionDay[];
  tier1: TierMilestones;
  tier2: TierMilestones & {
    /** Đặt muộn nhất = needByDate tầng 2 − lead time; có thể trước C (đã trễ). */
    orderByDate: string | null;
    /** Lý do khi orderByDate null. */
    orderByMissing: OrderByMissing | null;
    /** PO còn lại không đủ cho đề xuất (BR-36); null khi đủ. */
    sourceShortage: SourceShortage | null;
  };
  /** Các lần giao đề xuất của tầng 2 kèm giải thích (E = C+1, H = C+28). */
  deliveries: SuggestedDelivery[];
  unit: DeliveryUnit;
  /** Tồn khả dụng tại C đã dưới mức an toàn: mốc cần hàng về trước là C. */
  belowSafetyAtC: boolean;
}

// Kg làm tròn 6 chữ số trước khi so mốc: tránh lệch một ngày ở biên do dấu phẩy động (vd d = 1000/26).
const kg6 = (v: number) => round(v, 6);

/** BR-34a: mốc(L) = ngày ngay trước ngày đầu tiên có tồn cuối ngày < L, không sớm hơn C. */
function milestone(snapshotDate: string, stockAtC: number, stocks: number[], level: number): string | null {
  if (stockAtC < level) return snapshotDate;
  const i = stocks.findIndex((s) => s < level);
  return i < 0 ? null : addDays(snapshotDate, i); // ngày C+(i+1) dưới mức → mốc là C+i
}

/** null khi không có nhu cầu (d = 0, NO_DEMAND). */
export function projectStock(input: ProjectionInput): ProjectionResult | null {
  const d = input.dailyKg;
  if (!(d > 0)) return null;
  const c = input.snapshotDate;
  const firstDay = addDays(c, 1);
  const safetyKg = kg6(d * input.safetyDays);
  const stockAtC = kg6(input.availableKg);

  const plannedByDate = new Map<string, number>();
  for (const p of input.deliveryPlans) plannedByDate.set(p.planDate, (plannedByDate.get(p.planDate) ?? 0) + p.plannedKg);
  // Tầng 2 = tầng 1 + các lần giao đề xuất theo BR-36 với E = C+1, H = C+28 (không phụ thuộc hôm nay — Q-048)
  const suggestion = suggestDeliveries({
    snapshotDate: c,
    earliestDate: firstDay,
    horizonDate: addDays(c, PROJECTION_DAYS),
    dailyKg: d,
    availableKg: input.availableKg,
    scheduled: tier1Arrivals(c, input.deliveryPlans, input.inTransitKg, input.plannedTransfers),
    safetyDays: input.safetyDays,
    unit: input.unit,
    purchaseOrders: input.purchaseOrders,
    deliveryPlans: input.deliveryPlans,
  });
  const outByDate = new Map<string, number>();
  const inByDate = new Map<string, number>();
  for (const f of plannedTransferFlows(c, input.plannedTransfers)) {
    const side = f.kg < 0 ? outByDate : inByDate;
    side.set(f.date, (side.get(f.date) ?? 0) + Math.abs(f.kg));
  }
  const suggestedByDate = new Map<string, number>();
  for (const x of suggestion.deliveries) suggestedByDate.set(x.date, (suggestedByDate.get(x.date) ?? 0) + x.kg);

  const state = (stock: number): ProjectionCellState => (stock < 0 ? 'NEGATIVE' : stock < safetyKg ? 'BELOW_SAFETY' : 'OK');
  const days: ProjectionDay[] = [];
  let in1 = 0;
  let in2 = 0;
  for (let t = 1; t <= PROJECTION_DAYS; t++) {
    const date = addDays(c, t);
    const plannedKg = plannedByDate.get(date) ?? 0;
    const inTransitKg = date === firstDay ? input.inTransitKg : 0;
    const plannedOutKg = outByDate.get(date) ?? 0;
    const plannedInKg = inByDate.get(date) ?? 0;
    const plannedTransferKg = plannedInKg - plannedOutKg;
    const suggestedKg = suggestedByDate.get(date) ?? 0;
    in1 += plannedKg + inTransitKg + plannedTransferKg;
    in2 += plannedKg + inTransitKg + plannedTransferKg + suggestedKg;
    // tồn(t) = tồn(C) + về cộng dồn − t·d (BR-34), không chặn ở 0
    const stock1Kg = kg6(input.availableKg + in1 - t * d);
    const stock2Kg = kg6(input.availableKg + in2 - t * d);
    days.push({ date, plannedKg, inTransitKg, plannedTransferKg, plannedOutKg, plannedInKg, suggestedKg, stock1Kg, stock2Kg, state1: state(stock1Kg), state2: state(stock2Kg) });
  }

  const tier = (stocks: number[]): TierMilestones => ({
    stockoutDate: milestone(c, stockAtC, stocks, 0),
    needByDate: milestone(c, stockAtC, stocks, safetyKg),
  });
  const tier1 = tier(days.map((x) => x.stock1Kg));
  const tier2 = tier(days.map((x) => x.stock2Kg));

  let orderByDate: string | null = null;
  let orderByMissing: OrderByMissing | null = null;
  if (input.leadTimeDays === null) orderByMissing = input.missingLeadTime ?? 'NO_SUPPLIER';
  else if (tier2.needByDate === null) orderByMissing = 'BEYOND_HORIZON';
  else orderByDate = addDays(tier2.needByDate, -input.leadTimeDays);

  return {
    horizonDays: PROJECTION_DAYS,
    safetyKg,
    days,
    tier1,
    tier2: { ...tier2, orderByDate, orderByMissing, sourceShortage: suggestion.shortage },
    deliveries: suggestion.deliveries,
    unit: input.unit,
    belowSafetyAtC: stockAtC < safetyKg,
  };
}
