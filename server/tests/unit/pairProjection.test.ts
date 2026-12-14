// pair-projection.ts (F04c): ráp đầu vào dự phóng và đề xuất của một cặp từ dữ liệu thô + dòng vị thế.
// G3: lưới Kế hoạch giao và dự phóng tầng 2 cùng một đường tính, nên với E = C+1, H = C+28 hai bên ra CÙNG lần giao.
import { describe, expect, it } from 'vitest';
import { projectStock } from '../../src/modules/position/domain/projectStock.js';
import { suggestDeliveries } from '../../src/modules/position/domain/suggestDeliveries.js';
import { projectionInputOf, suggestionBaseOf } from '../../src/modules/position/services/pair-projection.js';
import { buildPosition } from '../../src/modules/position/services/position-row.js';
import { FAKE_C, FAKE_CONFIG, FAKE_STOCK_FLAGS, fixturePairs } from '../support/positionFakes.js';
import { addDays } from '../../src/modules/import/domain/dates.js';

const context = { config: FAKE_CONFIG, poPendingLoaded: true, stockFlags: FAKE_STOCK_FLAGS };
const critical = fixturePairs().find((p) => p.factoryCode === 'BD2' && p.materialCode === '3300801')!;
const rowOf = (pair: typeof critical) => buildPosition(FAKE_C, FAKE_C, context, pair, true).row;

describe('projectionInputOf (BR-35, BR-36a, BR-34a)', () => {
  it('số ngày an toàn: để trống → CriticalDays chung; có số riêng → dùng số riêng', () => {
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, critical, rowOf(critical)).safetyDays).toBe(FAKE_CONFIG.criticalDays);
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, { ...critical, safetyDays: 3.5 }, rowOf(critical)).safetyDays).toBe(3.5);
  });

  it('lượng một chuyến: định mức của cặp thắng N chung (AC-T35.04)', () => {
    const pair = { ...critical, delivery: { deliveryDays: null, deliveryQtyKg: 12_345 } };
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, pair, rowOf(pair)).unit).toEqual({ unitKg: 12_345, source: 'PAIR_QTY', days: null });
  });

  it('lead time: lấy của NCC dòng PO gần nhất; không NCC → NO_SUPPLIER; NCC chưa có lead time → NO_LEAD_TIME (G3: không tự điền 7)', () => {
    const row = rowOf(critical);
    const supplier = { supplierId: 7, supplierCode: 'S7', supplierName: 'NCC 7', leadTimeDays: 12 };
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, { ...critical, lastSupplier: supplier }, row)).toMatchObject({ leadTimeDays: 12 });
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, { ...critical, lastSupplier: null }, row)).toMatchObject({ leadTimeDays: null, missingLeadTime: 'NO_SUPPLIER' });
    expect(projectionInputOf(FAKE_C, FAKE_CONFIG, { ...critical, lastSupplier: { ...supplier, leadTimeDays: null } }, row)).toMatchObject({ leadTimeDays: null, missingLeadTime: 'NO_LEAD_TIME' });
  });

  it('dùng tiêu hao chưa làm tròn (dailyKgExact) và tồn khả dụng của dòng vị thế', () => {
    const row = rowOf(critical);
    const input = projectionInputOf(FAKE_C, FAKE_CONFIG, critical, row);
    expect(input.dailyKg).toBe(row.dailyKgExact);
    expect(input.availableKg).toBe(row.availableKg);
    expect(input.inTransitKg).toBe(row.inTransitKg);
  });
});

describe('G3: lưới Kế hoạch giao và dự phóng tầng 2 cùng một kết quả', () => {
  it('E = C+1, H = C+28: suggestDeliveries(suggestionBaseOf) trùng deliveries của projectStock(projectionInputOf)', () => {
    for (const pair of fixturePairs()) {
      const row = rowOf(pair);
      const projection = projectStock(projectionInputOf(FAKE_C, FAKE_CONFIG, pair, row));
      if (projection === null) continue;
      const grid = suggestDeliveries({ ...suggestionBaseOf(FAKE_C, FAKE_CONFIG, pair, row), earliestDate: addDays(FAKE_C, 1), horizonDate: addDays(FAKE_C, 28) });
      expect(grid.deliveries.map((d) => [d.date, d.kg])).toEqual(projection.deliveries.map((d) => [d.date, d.kg]));
      expect(grid.shortage).toEqual(projection.tier2.sourceShortage);
    }
  });
});

describe('AC-LOC-01.1, AC-SUP-06.1: lưu kế hoạch giao thì đường dự phóng cập nhật', () => {
  it('kế hoạch đã lưu sau C cộng vào tồn tầng 1 từ ngày giao trở đi (đáp án tính tay: +5.000 kg ngày C+3)', () => {
    const noPlan = projectStock(projectionInputOf(FAKE_C, FAKE_CONFIG, critical, rowOf(critical)))!;
    const withPair = { ...critical, deliveryPlans: [{ planDate: addDays(FAKE_C, 3), poNumber: null, supplierId: 7, plannedKg: 5000 }] };
    const withPlan = projectStock(projectionInputOf(FAKE_C, FAKE_CONFIG, withPair, rowOf(withPair)))!;
    expect(withPlan.days[1].stock1Kg).toBe(noPlan.days[1].stock1Kg); // trước ngày giao: không đổi
    expect(withPlan.days[2].plannedKg).toBe(5000);
    expect(withPlan.days[2].stock1Kg - noPlan.days[2].stock1Kg).toBe(5000);
    expect(withPlan.days[27].stock1Kg - noPlan.days[27].stock1Kg).toBe(5000);
  });
});
