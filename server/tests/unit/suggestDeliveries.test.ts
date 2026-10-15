// suggestDeliveries (BR-36) và resolveDeliveryUnit (BR-36a) — AC-T35.02 → AC-T35.07 và các biên của TASK-035.
// Mặc định (như AC): C = 05/10/2026 (Thứ 2), d = 500 kg/ngày, số ngày an toàn 7 → L = 3.500 kg, hàng bao 25 kg, N = 7 → U = 3.500 kg,
// một PO đủ lượng, không kế hoạch, không TO. E = C+1 = 06/10, H = C+28 = 02/11.
// tồn(t) = tồn(C) + về cộng dồn − t·d; mốc M = ngày ngay trước ngày đầu tiên có tồn < L.
import { describe, expect, it } from 'vitest';
import { resolveDeliveryUnit, type SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { suggestDeliveries, type SuggestDeliveriesInput } from '../../src/modules/position/domain/suggestDeliveries.js';

const C = '2026-10-05';
const BIG_PO = { poNumber: 'PO-BIG', supplierId: 1, supplierCode: 'S1', createdDate: '2026-09-01', remainingKg: 1_000_000 };
const base = (over: Partial<SuggestDeliveriesInput> = {}): SuggestDeliveriesInput => ({
  snapshotDate: C,
  earliestDate: '2026-10-06',
  horizonDate: '2026-11-02',
  dailyKg: 500,
  availableKg: 5000,
  scheduled: [],
  safetyDays: 7,
  unit: { unitKg: 3500, source: 'DEFAULT_DAYS', days: 7 },
  purchaseOrders: [BIG_PO],
  deliveryPlans: [],
  ...over,
});
const run = (over: Partial<SuggestDeliveriesInput> = {}) => suggestDeliveries(base(over));
const brief = (over: Partial<SuggestDeliveriesInput> = {}) => run(over).deliveries.map((x) => [x.date, x.kg]);

describe('suggestDeliveries — nhịp cơ bản (AC-T35.02)', () => {
  it('tồn(C) 5.000: tồn 08/10 = 3.500, 09/10 = 3.000 < L → mốc 08/10 (Thứ 5) → giao 08/10 3.500; rồi 15/10, 22/10, 29/10', () => {
    const r = run();
    expect(r.deliveries.map((x) => [x.date, x.kg])).toEqual([
      ['2026-10-08', 3500],
      ['2026-10-15', 3500],
      ['2026-10-22', 3500],
      ['2026-10-29', 3500],
    ]);
    expect(r.shortage).toBeNull();
    // Giải thích lần đầu: tồn cuối 07/10 = 4.000; cần = L − min(3.500, 3.000) = 500 → k = 1; tồn cuối 08/10 = 7.000 → DOI 14
    expect(r.deliveries[0]).toMatchObject({
      milestoneDate: '2026-10-08',
      late: false,
      stockBeforeKg: 4000,
      needKg: 500,
      dailyKg: 500,
      unitKg: 3500,
      unitSource: 'DEFAULT_DAYS',
      k: 1,
      stockAfterKg: 7000,
      doiAfter: 14,
      poRemainingAfterKg: 1_000_000 - 3500,
      lines: [{ poNumber: 'PO-BIG', supplierId: 1, supplierCode: 'S1', kg: 3500 }],
    });
  });
});

describe('suggestDeliveries — Chủ nhật, dưới an toàn, bội số (AC-T35.03)', () => {
  it('tồn(C) 6.500 → mốc 11/10 (CN) → giao 10/10 (Thứ 7), k = 1; xét tới hết Thứ 2 12/10: 4.000 − 1.000 + 3.500 = 6.500 ≥ L', () => {
    const r = run({ availableKg: 6500 });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-10', milestoneDate: '2026-10-11', late: false, k: 1, kg: 3500, stockAfterKg: 7500 });
  });

  it('tồn(C) 0 → mốc là C, giao 06/10 trễ so với mốc 05/10; cần = 3.500 − (−1.000) = 4.500 → k = 2 (7.000 kg), tồn cuối 06/10 = 6.500', () => {
    const r = run({ availableKg: 0 });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-06', milestoneDate: C, late: true, needKg: 4500, k: 2, kg: 7000, stockAfterKg: 6500 });
  });

  it('định mức cặp 30.000, d = 5.000, L = 35.000, tồn(C) 0 → giao 06/10 60.000 (cần bù 35.000 − (−10.000) = 45.000)', () => {
    const r = run({ availableKg: 0, dailyKg: 5000, unit: { unitKg: 30000, source: 'PAIR_QTY', days: null } });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-06', needKg: 45000, k: 2, kg: 60000, unitSource: 'PAIR_QTY' });
  });

  it('H là Chủ nhật 11/10 (lưới): G = Thứ 7 10/10 vẫn xét tới Thứ 2 12/10 ngoài H (U = 500: cần 3.500 − 3.000 = 500 → k = 1)', () => {
    const r = run({ availableKg: 6500, horizonDate: '2026-10-11', unit: { unitKg: 500, source: 'PAIR_QTY', days: null } });
    expect(r.deliveries).toHaveLength(1);
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-10', needKg: 500, k: 1, kg: 500 });
  });
});

describe('resolveDeliveryUnit — nguồn U (AC-T35.04, BR-36a)', () => {
  const config: SystemConfig = {
    standardMonthDays: 28,
    criticalDays: 7,
    warningDays: 15,
    overstockDays: 75,
    overstockDaysLowUsage: 90,
    lowUsageKgPerMonth: 1000,
    minActiveDays: 3,
    actualWindowDays: 14,
    poLateMonths: 3,
    poAgeReference: 'SNAPSHOT',
    deliveryDays: 7,
    bulkDeliveryKg: 30000,
  };

  it('định mức cặp → dùng nguyên, không làm tròn (kể cả khi có N riêng)', () => {
    expect(resolveDeliveryUnit(config, { deliveryQtyKg: 12345, deliveryDays: 10 }, 25, 500)).toEqual({ unitKg: 12345, source: 'PAIR_QTY', days: null });
  });

  it('hàng bao, N riêng 10, d = 500 → 5.000 kg', () => {
    expect(resolveDeliveryUnit(config, { deliveryQtyKg: null, deliveryDays: 10 }, 25, 500)).toEqual({ unitKg: 5000, source: 'PAIR_DAYS', days: 10 });
  });

  it('hàng xá, không định mức, không N riêng → 30.000 kg (cả khi cặp không có dòng ngưỡng)', () => {
    expect(resolveDeliveryUnit(config, null, null, 130)).toEqual({ unitKg: 30000, source: 'BULK_DEFAULT', days: null });
    expect(resolveDeliveryUnit(config, { deliveryQtyKg: null, deliveryDays: null }, null, 130).unitKg).toBe(30000);
  });

  it('hàng xá có N riêng 7, d = 130 → 910 → làm tròn lên 1.000 kg', () => {
    expect(resolveDeliveryUnit(config, { deliveryQtyKg: null, deliveryDays: 7 }, null, 130)).toEqual({ unitKg: 1000, source: 'PAIR_DAYS', days: 7 });
  });

  it('hàng bao 20 kg, d = 51, N chung 7 → 357 → 360 kg; bao 25 kg, d = 500 → 3.500 (vừa đúng bội số)', () => {
    expect(resolveDeliveryUnit(config, null, 20, 51)).toEqual({ unitKg: 360, source: 'DEFAULT_DAYS', days: 7 });
    expect(resolveDeliveryUnit(config, null, 25, 500).unitKg).toBe(3500);
  });

  it('biên dấu phẩy động: d = 360/7, N = 7 → d × N = 359,99…9 trong máy → vẫn 360 (không 380)', () => {
    expect(resolveDeliveryUnit(config, null, 20, 360 / 7).unitKg).toBe(360);
  });

  it('d rất nhỏ → một bao (25 kg); hàng xá theo N riêng → 1.000 kg', () => {
    expect(resolveDeliveryUnit(config, null, 25, 0.01).unitKg).toBe(25);
    expect(resolveDeliveryUnit(config, { deliveryQtyKg: null, deliveryDays: 7 }, null, 0.01).unitKg).toBe(1000);
  });

  it('không chặn OVERSTOCK: hàng xá d = 50, U = 30.000 → vẫn giao 30.000; DOI sau giao ≈ 600 ngày', () => {
    const r = run({ dailyKg: 50, availableKg: 400, unit: resolveDeliveryUnit(config, null, null, 50) });
    // L = 350: tồn 06/10 = 350, 07/10 = 300 → mốc 06/10; tồn cuối 06/10 = 30.350 → DOI 607
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-06', kg: 30000, unitSource: 'BULK_DEFAULT', stockAfterKg: 30350, doiAfter: 607 });
  });
});

describe('suggestDeliveries — PO FIFO, nhiều PO cùng ngày (AC-T35.05)', () => {
  const A = { poNumber: 'PO-A', supplierId: 1, supplierCode: 'S1', createdDate: '2026-08-16', remainingKg: 2000 };
  const B = { poNumber: 'PO-B', supplierId: 2, supplierCode: 'S2', createdDate: '2026-09-30', remainingKg: 10000 };

  it('kế hoạch 07/10 PO A 1.000 (tầng 1) → mốc 10/10 → giao 10/10 hai dòng PO A 1.000 + PO B 2.500; lần sau chỉ từ PO B', () => {
    const r = run({
      purchaseOrders: [B, A],
      deliveryPlans: [{ planDate: '2026-10-07', poNumber: 'PO-A', supplierId: 1, plannedKg: 1000 }],
      scheduled: [{ date: '2026-10-07', kg: 1000 }],
    });
    expect(r.deliveries[0]).toMatchObject({
      date: '2026-10-10',
      milestoneDate: '2026-10-10',
      kg: 3500,
      lines: [
        { poNumber: 'PO-A', supplierId: 1, supplierCode: 'S1', kg: 1000 },
        { poNumber: 'PO-B', supplierId: 2, supplierCode: 'S2', kg: 2500 },
      ],
      poRemainingAfterKg: 7500,
    });
    expect(r.deliveries[1].lines).toEqual([{ poNumber: 'PO-B', supplierId: 2, supplierCode: 'S2', kg: 3500 }]);
  });

  it('PO không có ngày tạo xếp sau cùng; cùng ngày tạo thì theo số PO', () => {
    const noDate = { poNumber: 'PO-0', supplierId: 3, supplierCode: 'S3', createdDate: null, remainingKg: 5000 };
    const d1 = { poNumber: 'PO-Z', supplierId: 1, supplierCode: 'S1', createdDate: '2026-10-01', remainingKg: 1000 };
    const d2 = { poNumber: 'PO-Y', supplierId: 1, supplierCode: 'S1', createdDate: '2026-10-01', remainingKg: 1000 };
    const r = run({ purchaseOrders: [noDate, d1, d2] });
    expect(r.deliveries[0].lines.map((x) => [x.poNumber, x.kg])).toEqual([
      ['PO-Y', 1000],
      ['PO-Z', 1000],
      ['PO-0', 1500],
    ]);
  });

  it('PO nhiều dòng cùng số (khác ngày tạo) gộp một dòng đề xuất', () => {
    const p1 = { poNumber: 'PO-M', supplierId: 1, supplierCode: 'S1', createdDate: '2026-09-01', remainingKg: 2000 };
    const p2 = { ...p1, createdDate: '2026-09-15', remainingKg: 5000 };
    expect(run({ purchaseOrders: [p2, p1] }).deliveries[0].lines).toEqual([{ poNumber: 'PO-M', supplierId: 1, supplierCode: 'S1', kg: 3500 }]);
  });

  it('kế hoạch đã lưu dùng hết PO → không còn nguồn: mốc 12/10 (tồn 07/10 = 6.000 nhờ kế hoạch) → thiếu nguồn từ 12/10', () => {
    const r = run({
      purchaseOrders: [{ ...A, remainingKg: 2000 }],
      deliveryPlans: [{ planDate: '2026-10-07', poNumber: 'PO-A', supplierId: 1, plannedKg: 2000 }],
      scheduled: [{ date: '2026-10-07', kg: 2000 }],
    });
    expect(r.deliveries).toEqual([]);
    // tồn cuối 02/11 = 5.000 + 2.000 − 28 × 500 = −7.000 → thiếu 3.500 + 7.000 = 10.500
    expect(r.shortage).toEqual({ fromDate: '2026-10-12', kg: 10500 });
  });

  // TASK-036 đổi quy tắc (BR-36c): trước đây kế hoạch không PO không trừ vào PO nào; nay chỉ trừ PO cùng NCC,
  // nên test cũ giữ số liệu nhưng cho kế hoạch không PO thuộc NCC khác (S2) với PO A (S1).
  it('kế hoạch không PO của NCC khác không trừ vào PO A: PO A còn 2.000 vẫn lấy đủ 2.000', () => {
    const r = run({
      purchaseOrders: [A],
      deliveryPlans: [{ planDate: '2026-10-07', poNumber: null, supplierId: 2, plannedKg: 1000 }],
      scheduled: [{ date: '2026-10-07', kg: 1000 }],
    });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-10', kg: 2000, lines: [{ poNumber: 'PO-A', kg: 2000 }] });
  });

  it('cùng số liệu, kế hoạch không PO cùng NCC S1 → trừ 1.000 khỏi PO A: còn 1.000, lấy hết rồi thiếu nguồn', () => {
    const r = run({
      purchaseOrders: [A],
      deliveryPlans: [{ planDate: '2026-10-07', poNumber: null, supplierId: 1, plannedKg: 1000 }],
      scheduled: [{ date: '2026-10-07', kg: 1000 }],
    });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-10', kg: 1000, lines: [{ poNumber: 'PO-A', kg: 1000 }], poRemainingAfterKg: 0 });
  });
});

// AC-T36.09 (BR-36c): đọc nguồn PO còn lại qua dòng của lần giao đầu: tồn(C) 0, U = 1.000.000 kg → lần đầu lấy hết PO
// còn lại theo FIFO. PO A (NCC X, tạo 01/09) 10.000; PO B (X, 15/09) 8.000; PO C (Y, 10/09) 5.000 → thứ tự FIFO A, C, B.
describe('suggestDeliveries — kế hoạch không PO trừ vào PO cùng NCC (AC-T36.09, BR-36c)', () => {
  const X = 10;
  const Y = 20;
  const Z = 30;
  const poA = { poNumber: 'PO-A', supplierId: X, supplierCode: 'X', createdDate: '2026-09-01', remainingKg: 10000 };
  const poB = { poNumber: 'PO-B', supplierId: X, supplierCode: 'X', createdDate: '2026-09-15', remainingKg: 8000 };
  const poC = { poNumber: 'PO-C', supplierId: Y, supplierCode: 'Y', createdDate: '2026-09-10', remainingKg: 5000 };
  const plan = (supplierId: number, plannedKg: number, poNumber: string | null = null, planDate = '2026-10-08') => ({ planDate, poNumber, supplierId, plannedKg });
  const sources = (deliveryPlans: SuggestDeliveriesInput['deliveryPlans']) => {
    const r = run({
      availableKg: 0,
      unit: { unitKg: 1_000_000, source: 'PAIR_QTY', days: null },
      purchaseOrders: [poB, poC, poA],
      deliveryPlans,
    });
    const lines = r.deliveries[0]?.lines ?? [];
    return { lines: lines.map((x) => [x.poNumber, x.kg]), total: lines.reduce((t, x) => t + x.kg, 0) };
  };

  it('không có kế hoạch: nguồn A 10.000, C 5.000, B 8.000 (23.000)', () => {
    expect(sources([])).toEqual({ lines: [['PO-A', 10000], ['PO-C', 5000], ['PO-B', 8000]], total: 23000 });
  });

  it('(a) không PO NCC X 12.000 → A còn 0, B còn 6.000, C còn 5.000; nguồn C 5.000 rồi B 6.000 (11.000)', () => {
    expect(sources([plan(X, 12000)])).toEqual({ lines: [['PO-C', 5000], ['PO-B', 6000]], total: 11000 });
  });

  it('(b) không PO NCC Z (không có PO nào) 3.000 → không trừ; nguồn A 10.000, C 5.000, B 8.000', () => {
    expect(sources([plan(Z, 3000)])).toEqual({ lines: [['PO-A', 10000], ['PO-C', 5000], ['PO-B', 8000]], total: 23000 });
  });

  it('(c) không PO NCC X 20.000 → A, B còn 0; phần vượt 2.000 không trừ sang C; C còn 5.000', () => {
    expect(sources([plan(X, 20000)])).toEqual({ lines: [['PO-C', 5000]], total: 5000 });
  });

  it('(d) gắn PO A 4.000 + không PO NCC X 7.000 → A còn 10.000 − 4.000 − 6.000 = 0, B còn 8.000 − 1.000 = 7.000', () => {
    expect(sources([plan(X, 7000), plan(X, 4000, 'PO-A')])).toEqual({ lines: [['PO-C', 5000], ['PO-B', 7000]], total: 12000 });
  });

  it('(e) kế hoạch không PO có ngày ≤ C → không trừ', () => {
    expect(sources([plan(X, 12000, null, C), plan(X, 12000, null, '2026-10-01')])).toEqual({
      lines: [['PO-A', 10000], ['PO-C', 5000], ['PO-B', 8000]],
      total: 23000,
    });
  });

  it('nhiều dòng không PO cùng NCC cộng dồn (5.000 + 7.000 = 12.000, như a); NCC null không trừ', () => {
    expect(sources([plan(X, 5000), plan(X, 7000, null, '2026-10-20')])).toEqual({ lines: [['PO-C', 5000], ['PO-B', 6000]], total: 11000 });
    expect(sources([{ planDate: '2026-10-08', poNumber: null, supplierId: null, plannedKg: 12000 }]).total).toBe(23000);
  });
});

describe('suggestDeliveries — thiếu nguồn (AC-T35.06)', () => {
  it('tổng PO còn lại 5.000: 08/10 giao 3.500; 15/10 giao 1.500 (hết PO, tồn vẫn đủ tới 16/10); 17/10 thiếu nguồn 7.500', () => {
    const r = run({ purchaseOrders: [{ ...BIG_PO, remainingKg: 5000 }] });
    expect(brief({ purchaseOrders: [{ ...BIG_PO, remainingKg: 5000 }] })).toEqual([
      ['2026-10-08', 3500],
      ['2026-10-15', 1500],
    ]);
    expect(r.deliveries[1]).toMatchObject({ needKg: 500, k: 1, poRemainingAfterKg: 0 });
    // 17/10 (Thứ 7, mốc 18/10 CN) không còn PO; tồn cuối 02/11 = 5.000 − 18 × 500 = −4.000 → 3.500 − (−4.000) = 7.500
    expect(r.shortage).toEqual({ fromDate: '2026-10-17', kg: 7500 });
  });

  it('U lớn hơn PO còn lại: PO 1.000, U 3.500 → 08/10 giao 1.000 (đủ phần cần 500); 10/10 thiếu nguồn', () => {
    const r = run({ purchaseOrders: [{ ...BIG_PO, remainingKg: 1000 }] });
    expect(r.deliveries.map((x) => [x.date, x.kg, x.k])).toEqual([['2026-10-08', 1000, 1]]);
    // tồn 10/10 = 5.000 + 1.000 − 2.500 = 3.500, 11/10 = 3.000 → mốc 10/10 (Thứ 7); tồn cuối 02/11 = 6.000 − 14.000 = −8.000
    expect(r.shortage).toEqual({ fromDate: '2026-10-10', kg: 11500 });
  });

  it('PO còn lại nhỏ hơn phần cần ở G → giao hết rồi ghi thiếu nguồn từ G (tồn C 0: cần 4.500, PO 3.000)', () => {
    const r = run({ availableKg: 0, purchaseOrders: [{ ...BIG_PO, remainingKg: 3000 }] });
    expect(r.deliveries.map((x) => [x.date, x.kg])).toEqual([['2026-10-06', 3000]]);
    // tồn cuối 02/11 = 3.000 − 14.000 = −11.000 → 14.500
    expect(r.shortage).toEqual({ fromDate: '2026-10-06', kg: 14500 });
  });

  it('không có PO nào → thiếu nguồn ngay ở lần đầu', () => {
    expect(run({ purchaseOrders: [] })).toEqual({ deliveries: [], shortage: { fromDate: '2026-10-08', kg: 3500 - (5000 - 14000) } });
  });
});

describe('suggestDeliveries — E theo hôm nay (AC-T35.07)', () => {
  it('tồn(C) 4.000: E = C+1 → giao 06/10', () => {
    expect(run({ availableKg: 4000 }).deliveries[0]).toMatchObject({ date: '2026-10-06', milestoneDate: '2026-10-06', late: false });
  });

  it('E = hôm nay 12/10 → giao 12/10 trễ so với mốc 06/10, 3.500 kg; tồn cuối 12/10 = 4.000, 13/10 = 3.500', () => {
    const r = run({ availableKg: 4000, earliestDate: '2026-10-12' });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-12', milestoneDate: '2026-10-06', late: true, kg: 3500, stockBeforeKg: 1000, stockAfterKg: 4000 });
    expect(r.deliveries[1].date).toBe('2026-10-13');
  });

  it('mốc trễ nhưng hàng tầng 1 đã bù đủ từ G (k = 0) → không đề xuất ở G, tìm mốc tiếp', () => {
    // tồn C 3.000 < L → mốc C; TO 2.000 về 06/10 → tồn 06/10 = 4.500, 07/10 = 4.000 ≥ L → không giao 06/10;
    // mốc tiếp 08/10 (tồn 3.500, 09/10 = 3.000)
    const r = run({ availableKg: 3000, scheduled: [{ date: '2026-10-06', kg: 2000 }] });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-08', milestoneDate: '2026-10-08', late: false });
  });
});

describe('suggestDeliveries — biên', () => {
  it('d = 0 → không đề xuất; d rất nhỏ không chạm mức trong 28 ngày → không đề xuất', () => {
    expect(run({ dailyKg: 0 })).toEqual({ deliveries: [], shortage: null });
    expect(run({ dailyKg: 0.01, availableKg: 100 })).toEqual({ deliveries: [], shortage: null });
  });

  it('mốc ở H − 1: tồn(C) 17.000 → 01/11 (CN) = 3.500, 02/11 = 3.000 → mốc 01/11 → giao Thứ 7 31/10', () => {
    expect(brief({ availableKg: 17000 })).toEqual([['2026-10-31', 3500]]);
  });

  it('mốc trùng H: tồn(C) 17.500 → 02/11 = 3.500, 03/11 = 3.000 → mốc 02/11 (Thứ 2) → giao 02/11', () => {
    expect(brief({ availableKg: 17500 })).toEqual([['2026-11-02', 3500]]);
  });

  it('ngày đầu tiên dưới L sau H + 1 (tồn(C) 18.000 → 03/11 = 3.500) → không có mốc trong khoảng, không đề xuất', () => {
    expect(run({ availableKg: 18000 })).toEqual({ deliveries: [], shortage: null });
  });

  it('E sau H, hoặc chỉ còn Chủ nhật trong khoảng → không đề xuất', () => {
    expect(run({ earliestDate: '2026-11-03' }).deliveries).toEqual([]);
    expect(run({ availableKg: 0, earliestDate: '2026-10-11', horizonDate: '2026-10-11' }).deliveries).toEqual([]);
  });

  it('so kg sau khi gom 6 chữ số: d = 1000/26, tồn(C) = 10d → tồn 08/10 = 7d = L (không dưới) → mốc 08/10', () => {
    const d = 1000 / 26;
    const r = run({ dailyKg: d, availableKg: 10 * d, unit: { unitKg: 275, source: 'DEFAULT_DAYS', days: 7 } });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-08', milestoneDate: '2026-10-08' });
  });
});
