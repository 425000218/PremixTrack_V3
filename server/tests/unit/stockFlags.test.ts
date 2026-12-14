// Ba cờ bản 3 của vị thế (US-POS-02 AC-POS-02.4; BR-49 tồn không sử dụng, BR-50 cần đặt hàng, BR-51 tiêu hao lệch dự báo).
// Mọi đáp án TÍNH TAY (G4), ngày chốt C = 2026-10-23 trừ khi nói khác. Cờ không đổi mức (BR-10): kiểm qua buildPosition ở cuối file.
import { describe, expect, it } from 'vitest';
import { activeDaysInWindow, hasMovementCoverage, isReorderNeeded, isUnusedStock, usageDeviation } from '../../src/modules/position/domain/stockFlags.js';
import { buildPosition } from '../../src/modules/position/services/position-row.js';
import { FAKE_C, FAKE_CONFIG, FAKE_STOCK_FLAGS, fixturePairs } from '../support/positionFakes.js';

const C = '2026-10-23';
const row = (snapshotDate: string, wipIssueMtdKg: number) => ({ snapshotDate, wipIssueMtdKg });

describe('AC-POS-02.4: BR-49 — hasMovementCoverage (đủ dữ liệu Movement cho N ngày)', () => {
  // C − 60 ngày = 2026-08-24 (Thg 8 còn 7 ngày từ 24 → 31, Thg 9 đủ 30, Thg 10 có 23: 7 + 30 + 23 = 60).
  it('file Movement sớm nhất đúng ngày C − N (24/08/2026) → đủ', () => expect(hasMovementCoverage('2026-08-24', C, 60)).toBe(true));
  it('file sớm nhất sau C − N một ngày (25/08/2026) → chưa đủ', () => expect(hasMovementCoverage('2026-08-25', C, 60)).toBe(false));
  it('chưa nạp file Movement nào → chưa đủ', () => expect(hasMovementCoverage(null, C, 60)).toBe(false));
  it('N = 30: C − 30 = 23/09/2026', () => {
    expect(hasMovementCoverage('2026-09-23', C, 30)).toBe(true);
    expect(hasMovementCoverage('2026-09-24', C, 30)).toBe(false);
  });
});

describe('AC-POS-02.4: BR-49 — activeDaysInWindow (số ngày có Wip Issue phát sinh trong (C − N, C])', () => {
  it('không dòng nào → 0 ngày', () => expect(activeDaysInWindow([], C, 60)).toBe(0));

  it('MTD đứng yên trong cửa sổ → 0 ngày; phát sinh chỉ trước cửa sổ không tính', () => {
    const history = [row('2026-08-20', 300), row('2026-08-21', 300), row('2026-09-30', 0), row('2026-10-22', 0), row(C, 0)];
    expect(activeDaysInWindow(history, C, 60)).toBe(0);
  });

  it('phát sinh đúng ngày C − N (24/08, ngoài cửa sổ) không tính; ngày kế tiếp 25/08 (trong cửa sổ) tính', () => {
    expect(activeDaysInWindow([row('2026-08-23', 0), row('2026-08-24', 50), row('2026-08-25', 50), row(C, 0)], C, 60)).toBe(0); // 24/08: +50 ngoài; 25/08: +0
    expect(activeDaysInWindow([row('2026-08-23', 0), row('2026-08-24', 50), row('2026-08-25', 150), row(C, 0)], C, 60)).toBe(1); // 25/08: +100 trong
  });

  it('ngày chốt đầu tháng lấy nguyên MTD: 01/10 MTD 70 → có phát sinh 70', () => {
    // N = 30: cửa sổ (23/09, 23/10]. 22/09 ngoài cửa sổ; 30/09: +0; 01/10 là ngày chốt đầu tháng → lấy nguyên MTD 70; 23/10: +0.
    expect(activeDaysInWindow([row('2026-09-22', 900), row('2026-09-30', 900), row('2026-10-01', 70), row(C, 70)], C, 30)).toBe(1);
  });

  it('đếm từng ngày có phát sinh > 0: cửa sổ 5 ngày (18/10, 23/10], MTD 100 → 110 → 110 → 115 → 115 → 135 = +10, 0, +5, 0, +20 → 3 ngày', () => {
    const history = [row('2026-10-18', 100), row('2026-10-19', 110), row('2026-10-20', 110), row('2026-10-21', 115), row('2026-10-22', 115), row(C, 135)];
    expect(activeDaysInWindow(history, C, 5)).toBe(3);
  });
});

describe('AC-POS-02.4: BR-49 — isUnusedStock', () => {
  const quiet = [row('2026-08-20', 300), row('2026-08-21', 300), row('2026-09-30', 0), row('2026-10-22', 0), row(C, 0)];
  const base = { sohKg: 1000, history: quiet, snapshotDate: C, movementFirstDate: '2026-08-01', unusedStockDays: 60 };

  it('SOH > 0, đủ dữ liệu, không phát sinh trong 60 ngày → gắn cờ', () => expect(isUnusedStock(base)).toBe(true));
  it('có phát sinh trong cửa sổ (23/10 MTD 80, +80) → không gắn cờ', () => {
    expect(isUnusedStock({ ...base, history: [...quiet.slice(0, 4), row(C, 80)] })).toBe(false);
  });
  it('chưa đủ dữ liệu Movement (file sớm nhất 25/08) → không gắn cờ dù không phát sinh', () => {
    expect(isUnusedStock({ ...base, movementFirstDate: '2026-08-25' })).toBe(false);
    expect(isUnusedStock({ ...base, movementFirstDate: null })).toBe(false);
  });
  it('biên đủ dữ liệu: file sớm nhất đúng 24/08 → gắn cờ', () => expect(isUnusedStock({ ...base, movementFirstDate: '2026-08-24' })).toBe(true));
  it('SOH = 0 hoặc không có dòng On Hand → không gắn cờ', () => {
    expect(isUnusedStock({ ...base, sohKg: 0 })).toBe(false);
    expect(isUnusedStock({ ...base, sohKg: null })).toBe(false);
  });
  it('cặp không có dòng Movement nào nhưng hệ thống đủ dữ liệu → gắn cờ (không phát sinh)', () => {
    expect(isUnusedStock({ ...base, history: [] })).toBe(true);
  });
});

describe('AC-POS-02.4: BR-50 — isReorderNeeded (số ngày được bảo vệ < ngưỡng, có nhu cầu)', () => {
  it('có nhu cầu, được bảo vệ 19,9 ngày < 20 → gắn cờ', () => expect(isReorderNeeded('CRITICAL', 19.9, 20)).toBe(true));
  it('bằng ngưỡng 20,0 → chưa gắn cờ', () => expect(isReorderNeeded('BALANCED', 20, 20)).toBe(false));
  it('không phụ thuộc mức: mức cân đối vẫn gắn cờ khi được bảo vệ 15 ngày', () => expect(isReorderNeeded('BALANCED', 15, 20)).toBe(true));
  it('không nhu cầu (NO_DEMAND, coverDoi null) → không gắn cờ', () => {
    expect(isReorderNeeded('NO_DEMAND', null, 20)).toBe(false);
    expect(isReorderNeeded('NO_DEMAND', 0, 20)).toBe(false);
  });
  it('đổi ngưỡng cấu hình: 35 ngày với ngưỡng 45 → gắn cờ, với 20 → không', () => {
    expect(isReorderNeeded('WARNING', 35, 45)).toBe(true);
    expect(isReorderNeeded('WARNING', 35, 20)).toBe(false);
  });
});

describe('AC-POS-02.4: BR-51 — usageDeviation (tiêu hao thực tế lệch nhu cầu tháng)', () => {
  // Nhu cầu tháng 3.000 kg, 30 ngày chuẩn → chuẩn 100 kg/ngày. Ngưỡng 30 %, tối thiểu 3 ngày chạy máy.
  const base = { demandMonthKg: 3000, standardMonthDays: 30, mtdUsageKg: 1300, activeDays: 10, minActiveDays: 3, usageDeviationPct: 30 };

  it('thực tế 130 kg/ngày = +30,0 % đúng bằng ngưỡng → chưa gắn cờ', () => expect(usageDeviation(base)).toBeNull());
  it('thực tế 131 kg/ngày = +31 % → tăng 31', () => expect(usageDeviation({ ...base, mtdUsageKg: 1310 })).toEqual({ direction: 'UP', percent: 31 }));
  it('thực tế 70 kg/ngày = −30,0 % đúng bằng ngưỡng → chưa gắn cờ', () => expect(usageDeviation({ ...base, mtdUsageKg: 700 })).toBeNull());
  it('thực tế 69 kg/ngày = −31 % → giảm 31', () => expect(usageDeviation({ ...base, mtdUsageKg: 690 })).toEqual({ direction: 'DOWN', percent: 31 }));
  it('thực tế 133,3 kg/ngày → tăng 33,3 % (làm tròn 1 chữ số)', () => expect(usageDeviation({ ...base, mtdUsageKg: 1333 })).toEqual({ direction: 'UP', percent: 33.3 }));
  it('dưới số ngày chạy máy tối thiểu (2 < 3) → không gắn cờ dù lệch rất lớn', () => {
    expect(usageDeviation({ ...base, mtdUsageKg: 900, activeDays: 2 })).toBeNull();
  });
  it('đúng số ngày chạy máy tối thiểu (3) → xét', () => expect(usageDeviation({ ...base, mtdUsageKg: 600, activeDays: 3 })).toEqual({ direction: 'UP', percent: 100 }));
  it('không có nhu cầu tháng, nhu cầu 0 hoặc không có Movement tại C → không gắn cờ', () => {
    expect(usageDeviation({ ...base, demandMonthKg: null })).toBeNull();
    expect(usageDeviation({ ...base, demandMonthKg: 0 })).toBeNull();
    expect(usageDeviation({ ...base, mtdUsageKg: null })).toBeNull();
  });
  it('ngưỡng cấu hình thiếu (NaN) → không gắn cờ cho cặp nào', () => {
    expect(usageDeviation({ ...base, mtdUsageKg: 5000, usageDeviationPct: Number.NaN })).toBeNull();
  });
  it('đổi ngưỡng cấu hình 50 %: +47 % không gắn cờ, +53 % gắn cờ', () => {
    expect(usageDeviation({ ...base, mtdUsageKg: 1470, usageDeviationPct: 50 })).toBeNull();
    expect(usageDeviation({ ...base, mtdUsageKg: 1530, usageDeviationPct: 50 })).toEqual({ direction: 'UP', percent: 53 });
  });
  it('ngày chuẩn của tháng là tham số: 28 ngày → chuẩn 3000 ÷ 28 = 107,14; thực tế 140 → +30,67 % → tăng 30,7', () => {
    expect(usageDeviation({ ...base, standardMonthDays: 28, mtdUsageKg: 1400 })).toEqual({ direction: 'UP', percent: 30.7 });
  });
});

describe('AC-POS-02.4: ba cờ gắn vào bảng vị thế (buildPosition), không đổi mức (BR-10)', () => {
  const pairs = fixturePairs();
  const pairOf = (factory: string, material: string) => pairs.find((p) => p.factoryCode === factory && p.materialCode === material)!;
  const ctx = (flags = FAKE_STOCK_FLAGS) => ({ config: FAKE_CONFIG, poPendingLoaded: true, stockFlags: flags });
  const build = (factory: string, material: string, flags = FAKE_STOCK_FLAGS) => buildPosition(FAKE_C, FAKE_C, ctx(flags), pairOf(factory, material), true).row;

  it('HG/3400225: thực tế 123,2 so với chuẩn 83,71 kg/ngày → tăng 47,2 %; bảo vệ 28,4 ngày ≥ 20 → không cần đặt hàng', () => {
    const r = build('HG', '3400225');
    expect(r.dataWarnings).toContain('USAGE_DEVIATION');
    expect(r.usageDeviation).toEqual({ direction: 'UP', percent: 47.2 });
    expect(r.dataWarnings).not.toContain('REORDER_NEEDED');
  });

  it('VL2/2300138: được bảo vệ 0,4 ngày < 20 → REORDER_NEEDED; 7.212 ÷ 5 = 1.442,4 so với 1.475,54 (−2,2 %) → không lệch', () => {
    const r = build('VL2', '2300138');
    expect(r.dataWarnings).toContain('REORDER_NEEDED');
    expect(r.dataWarnings).not.toContain('USAGE_DEVIATION');
    expect(r.usageDeviation).toBeNull();
  });

  it('ngưỡng cấu hình đổi được: BD/3400701 được bảo vệ 90,4 ngày — ngưỡng 100 → REORDER_NEEDED, ngưỡng 20 → không', () => {
    expect(build('BD', '3400701', { ...FAKE_STOCK_FLAGS, config: { ...FAKE_STOCK_FLAGS.config, reorderCoverDays: 100 } }).dataWarnings).toContain('REORDER_NEEDED');
    expect(build('BD', '3400701').dataWarnings).not.toContain('REORDER_NEEDED');
  });

  it('BD/3800208: SOH 2.142, Movement toàn 0 từ 01/09 — N = 30, file Movement sớm nhất 01/09 → UNUSED_STOCK; N = 60 chưa đủ dữ liệu → không', () => {
    const enough = { config: { ...FAKE_STOCK_FLAGS.config, unusedStockDays: 30 }, movementFirstDate: '2026-09-01' };
    expect(build('BD', '3800208', enough).dataWarnings).toContain('UNUSED_STOCK');
    expect(build('BD', '3800208', { ...FAKE_STOCK_FLAGS, movementFirstDate: '2026-09-01' }).dataWarnings).not.toContain('UNUSED_STOCK');
    expect(build('BD', '3800208', FAKE_STOCK_FLAGS).dataWarnings).not.toContain('UNUSED_STOCK'); // chưa nạp Movement
  });

  it('cặp đang chạy máy không bao giờ UNUSED_STOCK (BD2/3300801 có phát sinh mỗi ngày)', () => {
    const enough = { config: { ...FAKE_STOCK_FLAGS.config, unusedStockDays: 30 }, movementFirstDate: '2026-09-01' };
    expect(build('BD2', '3300801', enough).dataWarnings).not.toContain('UNUSED_STOCK');
  });

  it('BR-10: cờ mới không đổi mức, DOI, tồn khả dụng — so với cùng cặp khi ba cờ không thể xảy ra', () => {
    const everything = { config: { unusedStockDays: 30, reorderCoverDays: 1000, usageDeviationPct: 0.1 }, movementFirstDate: '2026-09-01' };
    const nothing = { config: { unusedStockDays: 30, reorderCoverDays: 0.1, usageDeviationPct: 9999.9 }, movementFirstDate: null };
    let flagged = 0;
    for (const p of pairs) {
      const withFlags = buildPosition(FAKE_C, FAKE_C, ctx(everything), p, true).row;
      const without = buildPosition(FAKE_C, FAKE_C, ctx(nothing), p, true).row;
      flagged += withFlags.dataWarnings.length - without.dataWarnings.length;
      expect({ level: withFlags.level, doi: withFlags.doi, availableKg: withFlags.availableKg, dailyKg: withFlags.dailyKg }).toEqual({
        level: without.level,
        doi: without.doi,
        availableKg: without.availableKg,
        dailyKg: without.dailyKg,
      });
    }
    expect(flagged).toBeGreaterThan(0); // có cờ thật sự được gắn, nên phép so sánh trên có ý nghĩa
  });
});
