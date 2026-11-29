// Đề xuất lịch giao của một cặp (BR-36) với lượng một chuyến U (BR-36a) — TASK-035. Hàm thuần: C, E, H là tham số.
// Nơi duy nhất quyết định "giao ngày nào, bao nhiêu, từ PO nào" (DEC-04): dự phóng tầng 2 (BR-34) và lưới Kế hoạch giao
// (TASK-036) cùng gọi; TASK-036: kế hoạch không PO trừ vào PO cùng NCC (BR-36c, fifoSlots). Đặt ở position/domain (không ở delivery-plan) vì projectStock gọi hàm này; delivery-plan import một chiều.
import { addDays } from '../../import/domain/dates.js';
import type { DeliveryUnit, DeliveryUnitSource } from '../../master-data/domain/thresholds.js';
import { round, type DeliveryPlanLine, type PurchaseOrderLine } from './calculatePosition.js';

export interface SuggestDeliveriesInput {
  snapshotDate: string;
  /** Ngày sớm nhất được giao E (tầng 2: C+1; lưới: max(C+1, hôm nay)). */
  earliestDate: string;
  /** Ngày cuối xét H (tầng 2: C+28; lưới: Chủ nhật tuần đang xem). */
  horizonDate: string;
  /** Tiêu hao/ngày d của C, số chưa làm tròn (BR-08). */
  dailyKg: number;
  /** Tồn khả dụng tại C (BR-03). */
  availableKg: number;
  /** Hàng về tầng 1 sau C (kế hoạch giao + TO đi đường + luồng TO Created BR-69, BR-34), kể cả sau H; kg âm = hàng xuất đi ở nhà máy cho. */
  scheduled: { date: string; kg: number }[];
  /** Số ngày an toàn hiệu lực (BR-35): L = d × số này. */
  safetyDays: number;
  unit: DeliveryUnit;
  /** Dòng PO Pending bản C (BR-19, BR-19b). */
  purchaseOrders: PurchaseOrderLine[];
  /** Kế hoạch giao của cặp (chỉ xét ngày > C): gắn PO trừ vào chính PO đó, không PO trừ vào PO cùng NCC (BR-36c). */
  deliveryPlans: DeliveryPlanLine[];
}

export interface SuggestedLine {
  poNumber: string;
  supplierId: number | null;
  supplierCode: string | null;
  kg: number;
}

export interface SuggestedDelivery {
  date: string;
  /** Tổng các dòng PO của lần giao. */
  kg: number;
  /** Mỗi PO một dòng, theo FIFO. */
  lines: SuggestedLine[];
  /** Mốc cần hàng về trước M (BR-34a) trên dãy tồn có các lần đề xuất trước. */
  milestoneDate: string;
  /** G > M: không có ngày Thứ 2–7 trong [E, M]. */
  late: boolean;
  /** Tồn cuối ngày trước G (gồm hàng về tầng 1 và các lần đề xuất trước). */
  stockBeforeKg: number;
  /** Lượng tối thiểu để tồn ≥ L từ G tới hết ngày Thứ 2–7 kế tiếp. */
  needKg: number;
  dailyKg: number;
  unitKg: number;
  unitSource: DeliveryUnitSource;
  /** Số chuyến: k × U ≥ needKg; lượng thực có thể nhỏ hơn k × U khi PO còn lại không đủ. */
  k: number;
  /** Tổng PO còn lại sau lần giao. */
  poRemainingAfterKg: number;
  /** Tồn cuối ngày G sau giao. */
  stockAfterKg: number;
  /** DOI sau giao = tồn cuối ngày G / d, 1 chữ số lẻ (không chặn OVERSTOCK, Q-044). */
  doiAfter: number;
}

export interface SourceShortage {
  /** Ngày giao G mà PO còn lại không đủ lượng tối thiểu. */
  fromDate: string;
  /** L − tồn cuối ngày H (không nhỏ hơn phần còn thiếu ở G). */
  kg: number;
}

export interface SuggestionResult {
  deliveries: SuggestedDelivery[];
  shortage: SourceShortage | null;
}

// Kg gom 6 chữ số trước khi so (như projectStock): tránh lệch một ngày ở biên do dấu phẩy động.
const kg6 = (v: number) => round(v, 6);

const DAY_MS = 86_400_000;
const dayIndex = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

interface PoSlot {
  poNumber: string;
  supplierId: number | null;
  supplierCode: string | null;
  kg: number;
}

/**
 * PO còn lại xếp FIFO (ngày tạo tăng dần, không ngày tạo cuối, rồi số PO), đã trừ kế hoạch có ngày > C:
 * trước hết kế hoạch gắn PO vào chính PO đó, rồi kế hoạch không PO vào các PO cùng NCC theo thứ tự FIFO (BR-36c);
 * phần vượt bỏ qua (không trừ sang PO khác hay NCC khác).
 */
function fifoSlots(snapshotDate: string, purchaseOrders: PurchaseOrderLine[], deliveryPlans: DeliveryPlanLine[]): PoSlot[] {
  const plannedByPo = new Map<string, number>();
  const noPoBySupplier = new Map<number, number>();
  for (const p of deliveryPlans) {
    if (p.planDate <= snapshotDate) continue;
    if (p.poNumber !== null) plannedByPo.set(p.poNumber, (plannedByPo.get(p.poNumber) ?? 0) + p.plannedKg);
    else if (p.supplierId !== null) noPoBySupplier.set(p.supplierId, (noPoBySupplier.get(p.supplierId) ?? 0) + p.plannedKg);
  }
  const lines = purchaseOrders
    .filter((l) => l.remainingKg > 0)
    .sort((a, b) => {
      if (a.createdDate !== b.createdDate) {
        if (a.createdDate === null) return 1;
        if (b.createdDate === null) return -1;
        return a.createdDate < b.createdDate ? -1 : 1;
      }
      return a.poNumber.localeCompare(b.poNumber);
    });
  const slots: PoSlot[] = [];
  for (const l of lines) {
    const planned = plannedByPo.get(l.poNumber) ?? 0;
    const used = Math.min(planned, l.remainingKg);
    if (used > 0) plannedByPo.set(l.poNumber, planned - used);
    slots.push({ poNumber: l.poNumber, supplierId: l.supplierId ?? null, supplierCode: l.supplierCode ?? null, kg: l.remainingKg - used });
  }
  // Lượt hai (sau khi đã trừ hết kế hoạch gắn PO): kế hoạch không PO theo NCC, PO cũ trước
  for (const s of slots) {
    if (s.supplierId === null) continue;
    const left = noPoBySupplier.get(s.supplierId) ?? 0;
    const used = Math.min(left, s.kg);
    if (used <= 0) continue;
    s.kg -= used;
    noPoBySupplier.set(s.supplierId, left - used);
  }
  return slots.filter((s) => s.kg > 0);
}

/** Lấy `kg` từ các PO theo thứ tự; dòng cùng số PO gộp một (PO nhiều dòng khác ngày tạo). */
function takeFifo(slots: PoSlot[], kg: number): SuggestedLine[] {
  const lines: SuggestedLine[] = [];
  let left = kg;
  for (const s of slots) {
    if (left <= 0) break;
    const take = Math.min(s.kg, left);
    if (take <= 0) continue;
    s.kg -= take;
    left -= take;
    const same = lines.find((x) => x.poNumber === s.poNumber);
    if (same) same.kg += take;
    else lines.push({ poNumber: s.poNumber, supplierId: s.supplierId, supplierCode: s.supplierCode, kg: take });
  }
  return lines;
}

/** BR-36: các lần giao đề xuất trong [E, H]; d = 0 → không đề xuất. */
export function suggestDeliveries(input: SuggestDeliveriesInput): SuggestionResult {
  return walkSchedule(input);
}

/**
 * Cùng nhịp mốc M, ngày G, số chuyến k của BR-36 nhưng mỗi lần giao luôn đủ k × U (PO còn lại lấy FIFO tới đâu hay tới đó), đi hết [E, H];
 * trả tổng phần PO không đáp ứng (kg). CHỈ cho số "Thiếu nguồn 28 ngày" ở Gợi ý mua (Q-132, domain/sourceShortage28),
 * không phải đề xuất lịch giao: lưới Kế hoạch giao, dự phóng tầng 2, Danh sách cần mua vẫn theo suggestDeliveries (Q-025).
 */
export function unmetFullLotKg(input: SuggestDeliveriesInput): number {
  let total = 0;
  walkSchedule(input, (kg) => {
    total += kg;
  });
  return kg6(total);
}

/** Vòng duyệt dùng chung. Có onUnmet → giao đủ k × U, báo phần PO không đáp ứng ở từng lần giao, không dừng khi hết PO. */
function walkSchedule(input: SuggestDeliveriesInput, onUnmet?: (kg: number) => void): SuggestionResult {
  const d = input.dailyKg;
  const unitKg = input.unit.unitKg;
  const none: SuggestionResult = { deliveries: [], shortage: null };
  if (!(d > 0) || !(unitKg > 0)) return none;

  const c = input.snapshotDate;
  const hIdx = dayIndex(c, input.horizonDate);
  const eIdx = Math.max(1, dayIndex(c, input.earliestDate));
  if (hIdx < 1 || eIdx > hIdx) return none;
  // Cửa sổ xét k có thể vượt H tới ngày Thứ 2–7 kế tiếp (tối đa H + 2)
  const last = hIdx + 2;
  const L = kg6(d * input.safetyDays);

  const arrivals = new Array<number>(last + 1).fill(0);
  for (const s of input.scheduled) {
    const i = dayIndex(c, s.date);
    if (i >= 1 && i <= last) arrivals[i] += s.kg;
  }
  const suggested = new Array<number>(last + 1).fill(0);
  // tồn(t) = tồn(C) + về cộng dồn tới t − t·d (BR-34), không chặn ở 0
  const stocks = () => {
    const out: number[] = [kg6(input.availableKg)];
    let cum = 0;
    for (let i = 1; i <= last; i++) {
      cum += arrivals[i] + suggested[i];
      out.push(kg6(input.availableKg + cum - i * d));
    }
    return out;
  };
  const nextWorkday = (i: number) => (isSunday(addDays(c, i + 1)) ? i + 2 : i + 1);

  const slots = fifoSlots(c, input.purchaseOrders, input.deliveryPlans);
  const remaining = () => slots.reduce((t, s) => t + s.kg, 0);
  const deliveries: SuggestedDelivery[] = [];
  let searchFrom = 0;

  while (true) {
    let stock = stocks();
    // Mốc M (BR-34a): ngày ngay trước ngày đầu tiên có tồn < L; tồn(C) < L → C. Sau mỗi lần xét G, tìm tiếp từ G + 1.
    // Xét tồn tới H + 1 để mốc được trùng H (vd lưới tuần: Thứ 2 tuần sau dưới L → giao Thứ 7 tuần này).
    let first = -1;
    for (let i = searchFrom; i <= hIdx + 1; i++) {
      if (stock[i] < L) {
        first = i;
        break;
      }
    }
    if (first < 0) break;
    const m = first === 0 ? 0 : first - 1;

    // G: ngày Thứ 2–7 muộn nhất trong [E, M]; không có → ngày Thứ 2–7 đầu tiên ≥ E (trễ so với mốc)
    const low = Math.max(eIdx, searchFrom);
    let g = -1;
    for (let i = m; i >= low; i--) {
      if (!isSunday(addDays(c, i))) {
        g = i;
        break;
      }
    }
    if (g < 0) {
      g = low;
      while (isSunday(addDays(c, g))) g++;
    }
    if (g > hIdx) break;

    const nw = nextWorkday(g);
    let minStock = Infinity;
    for (let i = g; i <= nw; i++) minStock = Math.min(minStock, stock[i]);
    const needKg = kg6(L - minStock);
    searchFrom = g + 1;
    // Hàng tầng 1 đã bù đủ từ G (mốc trễ trong quá khứ): k = 0, không đề xuất, tìm mốc tiếp
    if (needKg <= 0) continue;

    const k = Math.ceil(kg6(needKg / unitKg));
    const available = remaining();
    if (onUnmet) {
      const fullKg = k * unitKg;
      const fromPo = Math.min(available, fullKg);
      takeFifo(slots, fromPo);
      onUnmet(kg6(fullKg - fromPo));
      suggested[g] += fullKg;
      continue;
    }
    const shortageAt = (missingAtG: number): SourceShortage => {
      const after = stocks();
      return { fromDate: addDays(c, g), kg: kg6(Math.max(L - after[hIdx], missingAtG)) };
    };
    if (available <= 0) return { deliveries, shortage: shortageAt(needKg) };

    const kg = Math.min(k * unitKg, available);
    const lines = takeFifo(slots, kg);
    suggested[g] += kg;
    stock = stocks();
    deliveries.push({
      date: addDays(c, g),
      kg,
      lines,
      milestoneDate: addDays(c, m),
      late: g > m,
      stockBeforeKg: stock[g - 1],
      needKg,
      dailyKg: kg6(d),
      unitKg,
      unitSource: input.unit.source,
      k,
      poRemainingAfterKg: available - kg,
      stockAfterKg: stock[g],
      doiAfter: round(stock[g] / d, 1),
    });
    // Hết PO mà vẫn chưa đủ lượng tối thiểu ở G → thiếu nguồn, ngừng đề xuất cho cặp
    if (kg < needKg) return { deliveries, shortage: shortageAt(kg6(needKg - kg)) };
  }
  return { deliveries, shortage: null };
}
