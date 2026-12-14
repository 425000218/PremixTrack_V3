// projectStock: dự phóng tồn 28 ngày, hai tầng hàng về và các mốc (BR-34, BR-34a; AC-T31.01, AC-T31.02). Mỗi ca ghi cách tính tay.
// Tầng 2 theo nhịp đề xuất BR-36 (TASK-035, AC-T35.08): tầng 1 + các lần giao đề xuất với E = C+1, H = C+28.
// Mặc định: C = 10/10/2026 (Thứ 7), tồn khả dụng A = 1.000 kg, d = 100 kg/ngày, số ngày an toàn 7 → mức an toàn L = 700 kg,
// U = 700 kg (d × 7, bao 25 kg).
// tồn(t) = A + về cộng dồn tới ngày t − t·d; mốc(L) = ngày ngay trước ngày đầu tiên có tồn < L.
import { describe, expect, it } from 'vitest';
import type { SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { calculatePosition, NO_SUPPLY } from '../../src/modules/position/domain/calculatePosition.js';
import { PROJECTION_DAYS, projectStock, type ProjectionInput } from '../../src/modules/position/domain/projectStock.js';

const C = '2026-10-10';
const base = (over: Partial<ProjectionInput> = {}): ProjectionInput => ({
  snapshotDate: C,
  availableKg: 1000,
  dailyKg: 100,
  inTransitKg: 0,
  purchaseOrders: [],
  deliveryPlans: [],
  safetyDays: 7,
  unit: { unitKg: 700, source: 'DEFAULT_DAYS', days: 7 },
  leadTimeDays: null,
  ...over,
});
const run = (over: Partial<ProjectionInput> = {}) => {
  const r = projectStock(base(over));
  if (r === null) throw new Error('không có dự phóng');
  return r;
};
const day = (r: ReturnType<typeof run>, date: string) => r.days.find((x) => x.date === date)!;

describe('projectStock (BR-34, BR-34a) — AC-T31.01', () => {
  it('không có hàng về: tồn = 1000 − 100t; hết hàng C+10, cần hàng về trước C+3 (= C + phần nguyên (DOI 10 − 7)); hai tầng như nhau', () => {
    const r = run();
    expect(r.horizonDays).toBe(PROJECTION_DAYS);
    expect(r.days).toHaveLength(28);
    expect(r.days[0]).toEqual({ date: '2026-10-11', plannedKg: 0, inTransitKg: 0, plannedTransferKg: 0, plannedOutKg: 0, plannedInKg: 0, suggestedKg: 0, stock1Kg: 900, stock2Kg: 900, state1: 'OK', state2: 'OK' });
    // t = 3: 700 (chưa dưới 700); t = 4: 600 < 700 → mốc C+3
    expect(day(r, '2026-10-13').state1).toBe('OK');
    expect(day(r, '2026-10-14').state1).toBe('BELOW_SAFETY');
    // t = 10: 0 (chưa âm); t = 11: −100 → mốc C+10
    expect(day(r, '2026-10-20')).toMatchObject({ stock1Kg: 0, state1: 'BELOW_SAFETY' });
    expect(day(r, '2026-10-21')).toMatchObject({ stock1Kg: -100, state1: 'NEGATIVE' });
    expect(r.safetyKg).toBe(700);
    expect(r.tier1).toEqual({ stockoutDate: '2026-10-20', needByDate: '2026-10-13' });
    expect(r.tier2).toMatchObject({ stockoutDate: '2026-10-20', needByDate: '2026-10-13' });
    expect(r.belowSafetyAtC).toBe(false);
  });

  it('tồn âm không chặn ở 0: ngày 28 = 1000 − 2800 = −1800; lô về sau khi âm cộng vào số âm (t = 20: 1000 + 500 − 2000 = −500)', () => {
    const r = run({ deliveryPlans: [{ planDate: '2026-10-30', poNumber: null, supplierId: null, plannedKg: 500 }] });
    expect(r.days[27]).toMatchObject({ date: '2026-11-07', stock1Kg: -1300 }); // 1000 + 500 − 2800
    expect(day(r, '2026-10-30')).toMatchObject({ plannedKg: 500, stock1Kg: -500, state1: 'NEGATIVE' });
    expect(run().days[27].stock1Kg).toBe(-1800);
  });

  it('một lô theo lịch giữa kỳ: 500 kg ngày 13/10 (t = 3) → tồn(t) = 1500 − 100t từ t = 3; dưới 700 ở t = 9 → C+8; âm ở t = 16 → C+15', () => {
    const r = run({ deliveryPlans: [{ planDate: '2026-10-13', poNumber: null, supplierId: null, plannedKg: 500 }] });
    expect(day(r, '2026-10-13')).toMatchObject({ plannedKg: 500, stock1Kg: 1200, stock2Kg: 1200 });
    expect(r.tier1).toEqual({ stockoutDate: '2026-10-25', needByDate: '2026-10-18' });
  });

  it('PO có kế hoạch một phần không đếm hai lần: P1 còn 800, kế hoạch P1 300 ngày 13/10 → đề xuất chỉ lấy 500 còn lại (tổng về 800, không 1100)', () => {
    // Tầng 1: 1300 − 100t từ t = 3; dưới 700 ở t = 7 (17/10) → mốc 16/10 (Thứ 6) → giao 16/10: cần 700 − 600 = 100, k = 1, PO còn 500
    const r = run({
      purchaseOrders: [{ poNumber: 'P1', remainingKg: 800, createdDate: '2026-10-01' }],
      deliveryPlans: [{ planDate: '2026-10-13', poNumber: 'P1', supplierId: null, plannedKg: 300 }],
    });
    expect(day(r, '2026-10-16').suggestedKg).toBe(500);
    expect(r.days.reduce((t, x) => t + x.suggestedKg, 0)).toBe(500);
    expect(r.days[27].stock1Kg).toBe(1000 + 300 - 2800);
    expect(r.days[27].stock2Kg).toBe(1000 + 800 - 2800);
    // Hết PO: tồn 16/10 = 1.200 → dưới 700 ở 22/10 → mốc 21/10 (Thứ 4); tồn cuối 07/11 = −1.000 → thiếu 1.700
    expect(r.tier2.sourceShortage).toEqual({ fromDate: '2026-10-21', kg: 1700 });
  });

  it('PO trễ hạn, tạo đúng C, không ghi ngày: không còn dồn về C+1; về theo nhịp đề xuất, FIFO (không ngày tạo cuối)', () => {
    const r = run({
      purchaseOrders: [
        { poNumber: 'NODATE', remainingKg: 300, createdDate: null },
        { poNumber: 'ONC', remainingKg: 200, createdDate: C },
        { poNumber: 'LATE', remainingKg: 100, createdDate: '2026-10-01' },
        { poNumber: 'DONE', remainingKg: 0, createdDate: '2026-10-12' },
      ],
    });
    expect(r.days[0]).toMatchObject({ date: '2026-10-11', suggestedKg: 0, stock1Kg: 900, stock2Kg: 900 });
    // mốc 13/10 (14/10 = 600) → giao 13/10: cần 100, k = 1 (700) nhưng PO chỉ còn 600 → giao 600
    expect(day(r, '2026-10-13')).toMatchObject({ suggestedKg: 600, stock1Kg: 700, stock2Kg: 1300 });
    expect(r.deliveries[0].lines.map((x) => [x.poNumber, x.kg])).toEqual([
      ['LATE', 100],
      ['ONC', 200],
      ['NODATE', 300],
    ]);
    expect(r.days.reduce((t, x) => t + x.suggestedKg, 0)).toBe(600);
  });

  // TASK-036 (BR-36c): kế hoạch không PO chỉ trừ vào PO cùng NCC. Test cũ "không trừ vào PO nào" giữ số liệu với NCC khác.
  it('kế hoạch không PO của NCC khác không trừ P2: không PO 400 (NCC 2) ngày 12/10 + P2 400 (NCC 1) → tầng 2 về 800', () => {
    // Tầng 1: 1400 − 100t từ t = 2; dưới 700 ở t = 8 (18/10 CN) → mốc 18/10 → giao Thứ 7 17/10, xét tới Thứ 2 19/10
    const r = run({
      purchaseOrders: [{ poNumber: 'P2', remainingKg: 400, createdDate: '2026-10-01', supplierId: 1, supplierCode: 'S1' }],
      deliveryPlans: [{ planDate: '2026-10-12', poNumber: null, supplierId: 2, plannedKg: 400 }],
    });
    expect(day(r, '2026-10-12').plannedKg).toBe(400);
    expect(day(r, '2026-10-17').suggestedKg).toBe(400);
    expect(r.days[27].stock2Kg).toBe(1000 + 800 - 2800);
  });

  it('kế hoạch không PO cùng NCC trừ vào P2 (BR-36c): không đếm trùng → tầng 2 chỉ về 400, thiếu nguồn từ 17/10', () => {
    const r = run({
      purchaseOrders: [{ poNumber: 'P2', remainingKg: 400, createdDate: '2026-10-01', supplierId: 1, supplierCode: 'S1' }],
      deliveryPlans: [{ planDate: '2026-10-12', poNumber: null, supplierId: 1, plannedKg: 400 }],
    });
    expect(r.days.reduce((t, x) => t + x.suggestedKg, 0)).toBe(0);
    expect(r.days[27].stock2Kg).toBe(1000 + 400 - 2800);
    expect(r.tier2.sourceShortage?.fromDate).toBe('2026-10-17');
  });

  it('kế hoạch sau C+28 vẫn trừ PO: P3 còn 1000, kế hoạch P3 600 ngày 20/11 → đề xuất chỉ 400; 20/11 nằm ngoài 28 ngày', () => {
    const r = run({
      purchaseOrders: [{ poNumber: 'P3', remainingKg: 1000, createdDate: '2026-10-01' }],
      deliveryPlans: [{ planDate: '2026-11-20', poNumber: 'P3', supplierId: null, plannedKg: 600 }],
    });
    expect(day(r, '2026-10-13').suggestedKg).toBe(400);
    expect(r.days.reduce((t, x) => t + x.plannedKg, 0)).toBe(0);
    expect(r.days.reduce((t, x) => t + x.suggestedKg, 0)).toBe(400);
  });

  it('PO nhiều dòng: phần đã có kế hoạch trừ dòng tạo sớm nhất trước (P4: 300 tạo 12/10, 300 tạo 20/10; kế hoạch 400 → còn 0 và 200)', () => {
    const r = run({
      purchaseOrders: [
        { poNumber: 'P4', remainingKg: 300, createdDate: '2026-10-20' },
        { poNumber: 'P4', remainingKg: 300, createdDate: '2026-10-12' },
      ],
      deliveryPlans: [{ planDate: '2026-11-25', poNumber: 'P4', supplierId: null, plannedKg: 400 }],
    });
    expect(r.deliveries[0].lines).toEqual([{ poNumber: 'P4', supplierId: null, supplierCode: null, kg: 200 }]);
  });

  it('PO đủ lượng → tầng 2 luôn ≥ mức an toàn: không có mốc, không thiếu nguồn; đặt muộn nhất BEYOND_HORIZON; kèm U và các lần giao', () => {
    const r = run({ purchaseOrders: [{ poNumber: 'BIG', remainingKg: 100000, createdDate: '2026-09-01', supplierId: 7, supplierCode: 'S7' }], leadTimeDays: 5 });
    expect(r.tier2).toEqual({ stockoutDate: null, needByDate: null, orderByDate: null, orderByMissing: 'BEYOND_HORIZON', sourceShortage: null });
    expect(r.days.every((x) => x.state2 === 'OK')).toBe(true);
    expect(r.unit).toEqual({ unitKg: 700, source: 'DEFAULT_DAYS', days: 7 });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-10-13', kg: 700, lines: [{ poNumber: 'BIG', supplierId: 7, supplierCode: 'S7', kg: 700 }] });
    // Ngày có đề xuất = tổng các lần giao cùng ngày
    for (const x of r.deliveries) expect(day(r, x.date).suggestedKg).toBe(x.kg);
  });

  it('TO đi đường về C+1 ở cả hai tầng: 250 kg → tồn C+1 = 1000 + 250 − 100 = 1150', () => {
    const r = run({ inTransitKg: 250 });
    expect(r.days[0]).toMatchObject({ inTransitKg: 250, stock1Kg: 1150, stock2Kg: 1150 });
    expect(r.days[1].inTransitKg).toBe(0);
  });

  it('tồn(C) đã dưới mức an toàn: A = 500 < 700 → cần hàng về trước = C ở cả hai tầng, kèm belowSafetyAtC; hết hàng C+5', () => {
    const r = run({ availableKg: 500 });
    expect(r.belowSafetyAtC).toBe(true);
    expect(r.tier1).toEqual({ stockoutDate: '2026-10-15', needByDate: C });
    expect(r.tier2.needByDate).toBe(C);
  });

  it('không chạm mức trong 28 ngày → null: A = 10.000 → tồn ngày 28 = 7.200 ≥ 700; đặt muộn nhất null, lý do BEYOND_HORIZON', () => {
    const r = run({ availableKg: 10000, leadTimeDays: 5 });
    expect(r.tier1).toEqual({ stockoutDate: null, needByDate: null });
    expect(r.tier2).toEqual({ stockoutDate: null, needByDate: null, orderByDate: null, orderByMissing: 'BEYOND_HORIZON', sourceShortage: null });
  });

  it('NO_DEMAND (d = 0) → không dự phóng', () => {
    expect(projectStock(base({ dailyKg: 0 }))).toBeNull();
  });

  it('đặt muộn nhất = cần hàng về trước của tầng 2 − lead time: PO P5 1000 về theo đề xuất 13/10 (700) + 20/10 (300) → hết PO, dưới 700 ở t = 14 → C+13 (23/10), âm ở t = 21 → C+20; lead 5 → 18/10', () => {
    const r = run({ purchaseOrders: [{ poNumber: 'P5', remainingKg: 1000, createdDate: '2026-10-01' }], leadTimeDays: 5 });
    expect(r.tier1.needByDate).toBe('2026-10-13');
    expect(r.deliveries.map((x) => [x.date, x.kg])).toEqual([
      ['2026-10-13', 700],
      ['2026-10-20', 300],
    ]);
    // tồn cuối 07/11 = 2.000 − 2.800 = −800 → thiếu 700 + 800 = 1.500 từ lần giao kế tiếp 23/10
    expect(r.tier2).toEqual({
      stockoutDate: '2026-10-30',
      needByDate: '2026-10-23',
      orderByDate: '2026-10-18',
      orderByMissing: null,
      sourceShortage: { fromDate: '2026-10-23', kg: 1500 },
    });
  });

  it('đặt muộn nhất có thể trước C (đã trễ): cần về trước C+3 (13/10), lead 5 → 08/10', () => {
    expect(run({ leadTimeDays: 5 }).tier2.orderByDate).toBe('2026-10-08');
  });

  it('không có NCC hoặc NCC chưa có lead time → đặt muộn nhất null kèm lý do', () => {
    expect(run().tier2).toMatchObject({ orderByDate: null, orderByMissing: 'NO_SUPPLIER' });
    expect(run({ missingLeadTime: 'NO_LEAD_TIME' }).tier2).toMatchObject({ orderByDate: null, orderByMissing: 'NO_LEAD_TIME' });
    expect(run({ leadTimeDays: 0 }).tier2).toMatchObject({ orderByDate: '2026-10-13', orderByMissing: null });
  });

  it('số ngày an toàn 0 → cần hàng về trước trùng hết hàng', () => {
    const r = run({ safetyDays: 0 });
    expect(r.tier1.needByDate).toBe(r.tier1.stockoutDate);
  });
});

describe('Không có hàng về: hết hàng tầng 1 = stockoutDate của calculatePosition khi DOI < 28 — AC-T31.02', () => {
  const config: SystemConfig = {
    standardMonthDays: 28, criticalDays: 7, warningDays: 15, overstockDays: 75,
    overstockDaysLowUsage: 90, lowUsageKgPerMonth: 1000, minActiveDays: 3, actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT' as const, deliveryDays: 7, bulkDeliveryKg: 30000,
  };
  const both = (sohKg: number, forecastMonthKg: number, standardMonthDays = 28) => {
    const cfg = { ...config, standardMonthDays };
    const p = calculatePosition({
      snapshotDate: C, today: C, sohKg, forecastMonthKg, forecastVersionDate: null, demandOverride: null, usage: { mtdUsageKg: null, activeDays: 0 }, config: cfg, override: null, supply: NO_SUPPLY,
    });
    const r = projectStock(base({ availableKg: p.availableKg, dailyKg: p.dailyKgExact }));
    return { p, r: r! };
  };

  it('DOI nguyên 9 ÷ 3 = 3: tồn C+3 = 0 (chưa âm), C+4 = −3 → C+3', () => {
    const { p, r } = both(9, 84); // 84 ÷ 28 = 3 kg/ngày
    expect(p.stockoutDate).toBe('2026-10-13');
    expect(r.tier1.stockoutDate).toBe('2026-10-13');
  });

  it('DOI lẻ 10 ÷ 3 = 3,33: tồn C+3 = 1, C+4 = −2 → C+3', () => {
    const { p, r } = both(10, 84);
    expect(p.stockoutDate).toBe('2026-10-13');
    expect(r.tier1.stockoutDate).toBe('2026-10-13');
  });

  it('biên dấu phẩy động: 1250 ÷ (5000/28) = 6,999…9 trong máy → vẫn C+7 ở cả hai', () => {
    const { p, r } = both(1250, 5000);
    expect(p.stockoutDate).toBe('2026-10-17');
    expect(r.tier1.stockoutDate).toBe('2026-10-17');
  });

  it('quét nhiều tổ hợp (d lẻ, DOI nguyên và lẻ): hai cách luôn ra cùng ngày khi DOI < 28; cần hàng về trước = C + phần nguyên (DOI − 7)', () => {
    let checked = 0;
    for (const forecast of [1000, 777, 2600, 5000, 31, 13]) {
      for (const days of [26, 28, 30, 31]) {
        const d = forecast / days;
        for (let k = 0; k <= 40; k++) {
          for (const soh of [Math.round(k * d), Math.floor(k * d), Math.ceil(k * d) + 1]) {
            const { p, r } = both(soh, forecast, days);
            if (p.doiExact === null || Number(p.doiExact.toPrecision(12)) >= 28) continue; // DOI đúng 28 có thể ra 27,999… trong máy
            expect(r.tier1.stockoutDate, `${soh}/${forecast}/${days}`).toBe(p.stockoutDate);
            const expectedNeedBy = Number(p.doiExact.toPrecision(12)) < 7 ? C : addDaysIso(C, Math.floor(Number(p.doiExact.toPrecision(12)) - 7));
            expect(r.tier1.needByDate, `needBy ${soh}/${forecast}/${days}`).toBe(expectedNeedBy);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});

function addDaysIso(iso: string, n: number): string {
  const t = new Date(`${iso}T00:00:00Z`).getTime() + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
