// "Thiếu nguồn 28 ngày" của tab Gợi ý (AC-SUP-07.17, Q-132): đáp án tính tay, các ca chép từ test thiếu nguồn của bản FE (TASK-045, TASK-048 C).
// C = 05/10/2026 (Thứ 2), d = 500 kg/ngày, L = 3.500, U = 3.500, E = C+1, H = C+28. tồn(C) 5.000, không thiếu PO: giao 08, 15, 22, 29/10.
import { describe, expect, it } from 'vitest';
import { sourceShortage28Kg } from '../../src/modules/position/domain/sourceShortage28.js';
import { suggestDeliveries, type SuggestDeliveriesInput } from '../../src/modules/position/domain/suggestDeliveries.js';

type Base = Omit<SuggestDeliveriesInput, 'earliestDate' | 'horizonDate'>;
const PO = { poNumber: 'PO-BIG', supplierId: 1, supplierCode: 'S1', createdDate: '2026-09-01', remainingKg: 1_000_000 };
const base = (over: Partial<Base> = {}): Base => ({
  snapshotDate: '2026-10-05',
  dailyKg: 500,
  availableKg: 5000,
  scheduled: [],
  safetyDays: 7,
  unit: { unitKg: 3500, source: 'DEFAULT_DAYS', days: 7 },
  purchaseOrders: [PO],
  deliveryPlans: [],
  ...over,
});
const shortage = (over: Partial<Base> = {}) => sourceShortage28Kg(base(over));
const poLeft = (remainingKg: number) => ({ purchaseOrders: [{ ...PO, remainingKg }] });

describe('AC-SUP-07.17: tổng phần PO không đáp ứng của mọi lần giao k × U trong 28 ngày', () => {
  it('AC-SUP-07.17: không còn PO → 4 lần giao × 3.500 = 14.000 (chẵn chuyến), kể cả cặp không có NCC', () => {
    expect(shortage({ purchaseOrders: [] })).toBe(14000);
  });

  it('AC-SUP-07.17: PO hết giữa chừng đúng sau 2 chuyến (7.000) → còn thiếu 2 chuyến = 7.000', () => {
    expect(shortage(poLeft(7000))).toBe(7000);
  });

  it('AC-SUP-07.17: PO còn lẻ 5.000 → 15/10 thiếu 2.000, 22/10 và 29/10 thiếu đủ chuyến = 9.000', () => {
    expect(shortage(poLeft(5000))).toBe(9000);
  });

  it('AC-SUP-07.17: PO còn 1.000 → 2.500 + 3 × 3.500 = 13.000', () => {
    expect(shortage(poLeft(1000))).toBe(13000);
  });

  it('AC-SUP-07.17: tồn(C) 0, PO 3.000: 06/10 giao 7.000 (thiếu 4.000), rồi 12, 19, 26/10, 02/11 thiếu đủ chuyến = 18.000', () => {
    expect(shortage({ availableKg: 0, ...poLeft(3000) })).toBe(18000);
  });

  it('AC-SUP-07.17: PO đã dùng hết cho kế hoạch đã lưu thì không đỡ được phần thiếu', () => {
    const planned = {
      ...poLeft(2000),
      deliveryPlans: [{ planDate: '2026-10-07', poNumber: 'PO-BIG', supplierId: 1, plannedKg: 2000 }],
      scheduled: [{ date: '2026-10-07', kg: 2000 }],
    };
    expect(shortage(planned)).toBe(14000);
  });

  it('AC-SUP-07.18: PO đủ, hàng đã lên lịch đủ 28 ngày, hoặc không có nhu cầu → null (giao diện hiện "—")', () => {
    expect(shortage()).toBeNull();
    expect(shortage(poLeft(14000))).toBeNull();
    expect(shortage({ purchaseOrders: [], scheduled: [{ date: '2026-10-06', kg: 100_000 }] })).toBeNull();
    expect(shortage({ dailyKg: 0, purchaseOrders: [] })).toBeNull();
  });

  it('AC-SUP-07.17: trả kg nguyên làm tròn gần nhất; thiếu dưới 0,5 kg coi như không thiếu', () => {
    expect(shortage(poLeft(13999.6))).toBeNull();
    expect(shortage(poLeft(13999.4))).toBe(1);
  });

  it('AC-SUP-07.20 (Q-025): đề xuất lịch giao giữ nguyên BR-36 (PO 5.000: giao 3.500 rồi 1.500, thiếu nguồn 7.500); tính cột không sửa đầu vào', () => {
    const input = base(poLeft(5000));
    const copy = structuredClone(input);
    sourceShortage28Kg(input);
    expect(input).toEqual(copy);
    const r = suggestDeliveries({ ...input, earliestDate: '2026-10-06', horizonDate: '2026-11-02' });
    expect(r.deliveries.map((x) => x.kg)).toEqual([3500, 1500]);
    expect(r.shortage).toEqual({ fromDate: '2026-10-17', kg: 7500 });
  });
});
