// calculatePosition, actualUsage, resolveThresholds: các trường hợp biên của bản 1 (FEATURE-04, AC-04.05).
import { describe, expect, it } from 'vitest';
import { resolveThresholds, type SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { actualUsage } from '../../src/modules/position/domain/actualUsage.js';
import { calculatePosition, deliveryPlanned7d, NO_SUPPLY, type PositionInput, usageProgressPct } from '../../src/modules/position/domain/calculatePosition.js';

const config: SystemConfig = {
  standardMonthDays: 28,
  criticalDays: 7,
  warningDays: 15,
  overstockDays: 75,
  overstockDaysLowUsage: 90,
  lowUsageKgPerMonth: 1000,
  minActiveDays: 3,
  actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT' as const, deliveryDays: 7, bulkDeliveryKg: 30000,
};

const C = '2026-10-10';
const input = (over: Partial<PositionInput> = {}): PositionInput => ({
  snapshotDate: C,
  today: '2026-10-12',
  sohKg: 2800,
  forecastMonthKg: 2800, // 100 kg/ngày
  forecastVersionDate: null,
  demandOverride: null,
  usage: { mtdUsageKg: 500, activeDays: 5 }, // 100 kg/ngày
  config,
  override: null,
  supply: NO_SUPPLY,
  ...over,
});

describe('actualUsage (BR-06, BR-15a)', () => {
  it('đếm ngày chạy máy theo số phát sinh từng ngày; MTD là số tại C', () => {
    const r = actualUsage('2026-10-05', [
      { snapshotDate: '2026-10-01', wipIssueMtdKg: 100 },
      { snapshotDate: '2026-10-02', wipIssueMtdKg: 100 }, // không chạy máy
      { snapshotDate: '2026-10-03', wipIssueMtdKg: 250 },
      { snapshotDate: '2026-10-05', wipIssueMtdKg: 400 },
      { snapshotDate: '2026-10-06', wipIssueMtdKg: 999 }, // sau C, bỏ
    ]);
    expect(r).toEqual({ mtdUsageKg: 400, activeDays: 3, previousMonth: null });
  });

  it('ngày 1 của tháng: MTD là số của chính ngày đó; số tháng trước chỉ nằm ở previousMonth (BR-06b)', () => {
    const r = actualUsage('2026-11-01', [
      { snapshotDate: '2026-10-31', wipIssueMtdKg: 9000 },
      { snapshotDate: '2026-11-01', wipIssueMtdKg: 120 },
    ]);
    expect(r).toEqual({ mtdUsageKg: 120, activeDays: 1, previousMonth: { usageKg: 9000, activeDays: 1 } });
  });

  it('thiếu file một ngày chốt (Q-017 chốt phương án a): phần chênh gộp vào ngày kế tiếp, tính một ngày', () => {
    const r = actualUsage('2026-10-04', [
      { snapshotDate: '2026-10-01', wipIssueMtdKg: 100 },
      { snapshotDate: '2026-10-04', wipIssueMtdKg: 400 },
    ]);
    expect(r.activeDays).toBe(2);
  });

  it('Movement không có dòng tại C → mtdUsageKg null', () => {
    expect(actualUsage(C, [{ snapshotDate: '2026-10-01', wipIssueMtdKg: 50 }]).mtdUsageKg).toBeNull();
    expect(actualUsage(C, [])).toEqual({ mtdUsageKg: null, activeDays: 0, previousMonth: null });
  });
});

describe('resolveThresholds (BR-10, BR-12)', () => {
  it('mặc định; NL dùng ít (< 1.000 kg/tháng) → Overstock 90', () => {
    expect(resolveThresholds(config, null, 5000)).toEqual({ criticalDays: 7, warningDays: 15, overstockDays: 75, source: 'DEFAULT' });
    expect(resolveThresholds(config, null, 999)).toMatchObject({ overstockDays: 90, source: 'LOW_USAGE' });
    expect(resolveThresholds(config, null, 1000).overstockDays).toBe(75);
  });

  it('ghi đè theo cặp: trường null dùng mặc định; ghi đè Overstock thắng ngưỡng dùng ít', () => {
    expect(resolveThresholds(config, { warningDays: 20, overstockDays: null }, 5000)).toEqual({
      criticalDays: 7, warningDays: 20, overstockDays: 75, source: 'OVERRIDE',
    });
    expect(resolveThresholds(config, { warningDays: null, overstockDays: 60 }, 10).overstockDays).toBe(60);
  });
});

describe('calculatePosition (bản 1)', () => {
  it('đủ dữ liệu: tiêu hao = max(chuẩn, thực tế), DOI, ngày hết hàng, BALANCED', () => {
    const r = calculatePosition(input({ sohKg: 3000, usage: { mtdUsageKg: 600, activeDays: 5 } }));
    expect(r).toMatchObject({
      sohKg: 3000, blockedKg: 0, availableKg: 3000,
      stdDailyKg: 100, actualDailyKg: 120, dailyKg: 120,
      doi: 25, stockoutDate: '2026-11-04', level: 'BALANCED', dataWarnings: [],
    });
  });

  it('ranh giới mức: DOI < 7 CRITICAL, 7 WARNING, 15 BALANCED, 75 BALANCED, > 75 OVERSTOCK', () => {
    const level = (soh: number) => calculatePosition(input({ sohKg: soh })).level;
    expect(level(699)).toBe('CRITICAL');
    expect(level(700)).toBe('WARNING');
    expect(level(1500)).toBe('BALANCED');
    expect(level(7500)).toBe('BALANCED');
    expect(level(7501)).toBe('OVERSTOCK');
  });

  it('không nhu cầu (không dự báo, không tiêu hao) → NO_DEMAND, DOI null (BR-11)', () => {
    const r = calculatePosition(input({ forecastMonthKg: 0, usage: { mtdUsageKg: 0, activeDays: 0 } }));
    expect(r).toMatchObject({ dailyKg: 0, level: 'NO_DEMAND', doi: null, stockoutDate: null });
  });

  it('tồn 0 mà có nhu cầu → CRITICAL, DOI 0, hết hàng ngay C (BR-11)', () => {
    const r = calculatePosition(input({ sohKg: 0 }));
    expect(r).toMatchObject({ level: 'CRITICAL', doi: 0, stockoutDate: C });
  });

  it('dự báo 0 nhưng có tiêu hao → dùng tiêu hao thực tế', () => {
    const r = calculatePosition(input({ forecastMonthKg: 0, usage: { mtdUsageKg: 300, activeDays: 3 } }));
    expect(r).toMatchObject({ stdDailyKg: 0, actualDailyKg: 100, dailyKg: 100, doi: 28 });
  });

  it('chưa có Forecast → chỉ dùng tiêu hao thực tế, cờ MISSING_FORECAST', () => {
    const r = calculatePosition(input({ forecastMonthKg: null }));
    expect(r).toMatchObject({ stdDailyKg: null, dailyKg: 100, doi: 28 });
    expect(r.dataWarnings).toEqual(['MISSING_FORECAST']);
  });

  it('dưới 3 ngày chạy máy, không có số tháng trước (BR-07): vẫn MTD ÷ số ngày, cờ FEW_ACTIVE_DAYS', () => {
    const r = calculatePosition(input({ forecastMonthKg: null, usage: { mtdUsageKg: 400, activeDays: 2 } }));
    expect(r.actualDailyKg).toBe(200);
    expect(r.dataWarnings).toContain('FEW_ACTIVE_DAYS');
  });

  it('On Hand không có dòng → SOH 0, cờ MISSING_SOH (BR-15c); Movement không có dòng → cờ MISSING_MOVEMENT', () => {
    const r = calculatePosition(input({ sohKg: null, usage: { mtdUsageKg: null, activeDays: 0 } }));
    expect(r).toMatchObject({ sohKg: 0, actualDailyKg: 0, dailyKg: 100, level: 'CRITICAL' });
    expect(r.dataWarnings).toEqual(['MISSING_SOH', 'MISSING_MOVEMENT']);
  });

  it('NL dùng ít: DOI 80 vẫn BALANCED vì ngưỡng Overstock 90', () => {
    // 840 kg/tháng → 30 kg/ngày; SOH 2400 → DOI 80
    const r = calculatePosition(input({ sohKg: 2400, forecastMonthKg: 840, usage: { mtdUsageKg: 0, activeDays: 0 } }));
    expect(r).toMatchObject({ doi: 80, level: 'BALANCED', thresholds: { overstockDays: 90, source: 'LOW_USAGE' } });
  });

  it('ghi đè ngưỡng của cặp: Warning 20 → DOI 18 thành WARNING', () => {
    const r = calculatePosition(input({ sohKg: 1800, override: { warningDays: 20, overstockDays: null } }));
    expect(r).toMatchObject({ doi: 18, level: 'WARNING', thresholds: { warningDays: 20, source: 'OVERRIDE' } });
  });

  it('đổi CriticalDays trong cấu hình → mức đổi theo (AC-04.04, phần Domain)', () => {
    expect(calculatePosition(input({ sohKg: 1000 })).level).toBe('WARNING');
    expect(calculatePosition(input({ sohKg: 1000, config: { ...config, criticalDays: 12 } })).level).toBe('CRITICAL');
  });

  it('DOI làm tròn 1 chữ số; mức xét trên số chưa làm tròn', () => {
    const r = calculatePosition(input({ sohKg: 699.99 }));
    expect(r.doi).toBe(7);
    expect(r.level).toBe('CRITICAL');
  });
});

describe('calculatePosition bản 2 (TASK-019, AC-T19.01)', () => {
  // input mặc định: SOH 2800, tiêu hao 100 kg/ngày
  it('chặn tồn: khả dụng = SOH − chặn (BR-03, BR-04); DOI, mức xét trên khả dụng', () => {
    const r = calculatePosition(input({ supply: { ...NO_SUPPLY, blockedKg: 2200 } }));
    expect(r).toMatchObject({ sohKg: 2800, blockedKg: 2200, availableKg: 600, doi: 6, level: 'CRITICAL' });
    expect(r.dataWarnings).not.toContain('BLOCKED_EXCEEDS_SOH');
  });

  it('chặn lớn hơn tồn → khả dụng 0, cờ BLOCKED_EXCEEDS_SOH, CRITICAL khi có nhu cầu (BR-04a)', () => {
    const r = calculatePosition(input({ supply: { ...NO_SUPPLY, blockedKg: 3000 } }));
    expect(r).toMatchObject({ availableKg: 0, level: 'CRITICAL' });
    expect(r.dataWarnings).toContain('BLOCKED_EXCEEDS_SOH');
  });

  it('PO chưa giao = tổng mọi dòng (PO và PAG gộp, BR-19b); số ngày được bảo vệ = (khả dụng + đi đường + PO) ÷ tiêu hao, chỉ hiển thị (BR-16a)', () => {
    const purchaseOrders = [
      { poNumber: 'PO', remainingKg: 1000, createdDate: '2026-10-20' },
      { poNumber: 'PO', remainingKg: 700, createdDate: null },
    ];
    const r = calculatePosition(input({ sohKg: 500, supply: { ...NO_SUPPLY, inTransitKg: 300, purchaseOrders } }));
    expect(r).toMatchObject({ inTransitKg: 300, poPendingKg: 1700, doi: 5, coverDoi: 25, level: 'CRITICAL' });
    expect(r).not.toHaveProperty('pagPendingKg');
    expect(r.dataWarnings).not.toContain('PO_LATE_RECEIPT');
    expect(r.poLateAge).toBeNull();
  });

  it('PO trễ hạn nhận (BR-19c, TASK-034): tuổi ≥ 3 tháng và còn lại > 0 → cờ PO_LATE_RECEIPT kèm tuổi dòng cũ nhất; mức không đổi', () => {
    const po = (no: string, remainingKg: number, createdDate: string | null) => ({ poNumber: no, remainingKg, createdDate });
    const base = calculatePosition(input());
    const r = calculatePosition(
      input({ supply: { ...NO_SUPPLY, purchaseOrders: [po('A', 0, '2026-05-01'), po('B', 5, '2026-07-01'), po('C', 5, '2026-06-08'), po('D', 5, '2026-08-01')] } }),
    );
    expect(r.dataWarnings).toContain('PO_LATE_RECEIPT');
    expect(r.poLateAge).toEqual({ months: 4, days: 2 }); // dòng C (08/06) cũ nhất trong các dòng còn lại > 0; dòng A đã về đủ
    expect(r.poPendingKg).toBe(15);
    expect({ level: r.level, doi: r.doi, stockoutDate: r.stockoutDate }).toEqual({ level: base.level, doi: base.doi, stockoutDate: base.stockoutDate });

    // Biên: 2 tháng 29 ngày không cờ; ngày tạo sau C, không ghi ngày, còn lại 0 → không cờ
    const none = calculatePosition(
      input({ supply: { ...NO_SUPPLY, purchaseOrders: [po('E', 5, '2026-07-11'), po('F', 5, '2026-11-01'), po('G', 5, null), po('H', 0, '2026-01-01')] } }),
    );
    expect(none.dataWarnings).not.toContain('PO_LATE_RECEIPT');
    expect(none.poLateAge).toBeNull();
  });

  it('mốc tính tuổi theo cấu hình (BR-19c): SNAPSHOT tính tới C, TODAY tính tới hôm nay; ngưỡng tháng lấy từ cấu hình', () => {
    const supply = { ...NO_SUPPLY, purchaseOrders: [{ poNumber: 'P', remainingKg: 5, createdDate: '2026-07-11' }] };
    // C = 10/10: 2 tháng 29 ngày → không trễ; hôm nay 12/10: 3 tháng 1 ngày → trễ
    expect(calculatePosition(input({ supply })).poLateAge).toBeNull();
    const today = calculatePosition(input({ supply, config: { ...config, poAgeReference: 'TODAY' } }));
    expect(today.poLateAge).toEqual({ months: 3, days: 1 });
    expect(today.dataWarnings).toContain('PO_LATE_RECEIPT');
    expect(calculatePosition(input({ supply, config: { ...config, poLateMonths: 2 } })).poLateAge).toEqual({ months: 2, days: 29 });
    expect(calculatePosition(input({ supply, config: { ...config, poAgeReference: 'TODAY', poLateMonths: 4 } })).poLateAge).toBeNull();
  });

  it('phiếu nhận sau C chỉ hiển thị: không cộng vào khả dụng, không vào số ngày được bảo vệ (BR-16, chốt 09/10/2026)', () => {
    const r = calculatePosition(input({ sohKg: 500, supply: { ...NO_SUPPLY, receivedAfterKg: 900, purchaseOrders: [{ poNumber: 'PO', remainingKg: 1000, createdDate: '2026-10-15' }] } }));
    expect(r).toMatchObject({ receivedAfterKg: 900, availableKg: 500, coverDoi: 15 });
  });

  it('không nhu cầu → số ngày được bảo vệ null; chưa nạp PO Pending của C → cờ MISSING_PO_PENDING', () => {
    expect(calculatePosition(input({ forecastMonthKg: null, usage: { mtdUsageKg: 0, activeDays: 0 } })).coverDoi).toBeNull();
    expect(calculatePosition(input({ supply: { ...NO_SUPPLY, poPendingLoaded: false } })).dataWarnings).toContain('MISSING_PO_PENDING');
  });
});

describe('làm tròn thường 0,5 lên (Q-023), không bị sai số dấu phẩy động (TASK-003)', () => {
  it('DOI đúng 3,75 (500 ÷ 400/3, máy tính ra 3,7499999999999996) → 3,8 như Excel; số ngày được bảo vệ cũng vậy', () => {
    const r = calculatePosition(input({ sohKg: 500, forecastMonthKg: null, usage: { mtdUsageKg: 400, activeDays: 3 } }));
    expect(r).toMatchObject({ actualDailyKg: 133.33, dailyKg: 133.33, doi: 3.8, coverDoi: 3.8 });
  });

  it('dưới 0,5 thật vẫn làm tròn xuống; 2 chữ số: 9 ÷ 8 = 1,125 → 1,13', () => {
    expect(calculatePosition(input({ sohKg: 499, forecastMonthKg: null, usage: { mtdUsageKg: 400, activeDays: 3 } })).doi).toBe(3.7);
    expect(calculatePosition(input({ sohKg: 0, forecastMonthKg: null, usage: { mtdUsageKg: 9, activeDays: 8 } })).actualDailyKg).toBe(1.13);
  });
});

describe('BR-07 (Q-025), BR-06b (Q-031): tháng này dưới 3 ngày chạy máy → lấy thêm nhịp tháng trước', () => {
  // Tháng 9: 3 ngày chạy máy, MTD cuối tháng 300 kg → 100 kg/ngày. Tháng 10: không có dòng Movement.
  const sep = [
    { snapshotDate: '2026-09-28', wipIssueMtdKg: 100 },
    { snapshotDate: '2026-09-29', wipIssueMtdKg: 200 },
    { snapshotDate: '2026-09-30', wipIssueMtdKg: 300 },
    { snapshotDate: '2026-09-15', wipIssueMtdKg: 0 }, // trước đó trong tháng chưa dùng: không tính ngày chạy máy
  ];

  it('actualUsage trả MTD cuối tháng trước và số ngày chạy máy tháng trước; sang tháng 1 thì lấy tháng 12 năm trước', () => {
    expect(actualUsage('2026-10-05', sep)).toEqual({ mtdUsageKg: null, activeDays: 0, previousMonth: { usageKg: 300, activeDays: 3 } });
    expect(actualUsage('2027-01-03', [{ snapshotDate: '2026-12-31', wipIssueMtdKg: 70 }]).previousMonth).toEqual({ usageKg: 70, activeDays: 1 });
  });

  it('AC-POS-01.17: prevMonthUsageKg = MTD cuối tháng trước (BR-06b); null khi không có Movement tháng trước; vẫn hiện khi không dùng nhịp tháng trước', () => {
    const prev = calculatePosition(input({ usage: { mtdUsageKg: 500, activeDays: 5, previousMonth: { usageKg: 179.395, activeDays: 20 } } }));
    expect(prev.prevMonthUsageKg).toBe(179.395); // thực tế/ngày 100 > nhịp tháng trước 8,97 → không dùng nhịp đó, số tháng trước vẫn hiển thị
    expect(prev.dataWarnings).not.toContain('PREV_MONTH_USAGE');
    expect(calculatePosition(input({ usage: { mtdUsageKg: 500, activeDays: 5, previousMonth: null } })).prevMonthUsageKg).toBeNull();
    expect(calculatePosition(input({ usage: { mtdUsageKg: 500, activeDays: 5 } })).prevMonthUsageKg).toBeNull();
    expect(calculatePosition(input({ usage: { mtdUsageKg: null, activeDays: 0, previousMonth: { usageKg: 0, activeDays: 4 } } })).prevMonthUsageKg).toBe(0);
  });

  it('AC-POS-01.18: Ngưỡng % = MTD ÷ nhu cầu tháng × 100, 1 số lẻ; số sửa tay thay dự báo; null khi thiếu MTD hoặc nhu cầu ≤ 0', () => {
    // Đáp án tính tay: 132,913 ÷ 177,596 = 0,74839… → 74,8
    expect(calculatePosition(input({ forecastMonthKg: 177.596, usage: { mtdUsageKg: 132.913, activeDays: 10 } })).usageProgressPct).toBe(74.8);
    expect(usageProgressPct(132913, 177596)).toBe(74.8);
    expect(usageProgressPct(150, 100)).toBe(150); // vượt nhu cầu: không chặn ở 100
    expect(usageProgressPct(0, 100)).toBe(0);
    // Số sửa tay đang áp dụng thay dự báo (BR-05a): 500 ÷ 2000 = 25,0
    const over = calculatePosition(input({ forecastMonthKg: 100, demandOverride: { demandKg: 2000, effectiveDate: '2026-10-01' }, usage: { mtdUsageKg: 500, activeDays: 5 } }));
    expect(over.usageProgressPct).toBe(25);
    expect(calculatePosition(input({ forecastMonthKg: null, usage: { mtdUsageKg: 500, activeDays: 5 } })).usageProgressPct).toBeNull();
    expect(calculatePosition(input({ forecastMonthKg: 0, usage: { mtdUsageKg: 500, activeDays: 5 } })).usageProgressPct).toBeNull();
    expect(calculatePosition(input({ usage: { mtdUsageKg: null, activeDays: 0 } })).usageProgressPct).toBeNull();
  });

  it('AC-POS-01.19: Lịch giao 7N = Σ kế hoạch giao trong (C, C+7], kể cả không PO; không tính C, C+8, không cộng TO; không có → 0', () => {
    const plan = (planDate: string, plannedKg: number, poNumber: string | null = 'PO1') => ({ planDate, plannedKg, poNumber, supplierId: null });
    // C = 2026-10-10: C+7 = 2026-10-17
    const plans = [plan('2026-10-10', 999), plan('2026-10-11', 1000), plan('2026-10-17', 2500, null), plan('2026-10-18', 4000), plan('2026-10-12', 0.1), plan('2026-10-13', 0.2)];
    expect(deliveryPlanned7d(C, plans)).toBe(3500.3);
    const r = calculatePosition(input({ supply: { ...NO_SUPPLY, inTransitKg: 8000, deliveryPlans: plans } }));
    expect(r.delivery7dKg).toBe(3500.3); // TO đi đường 8000 không cộng
    expect(calculatePosition(input()).delivery7dKg).toBe(0);
    expect(deliveryPlanned7d('2026-12-28', [plan('2027-01-04', 70)])).toBe(70); // qua năm: C+7 = 2027-01-04
  });

  it('SOH 0, không dự báo, tháng này không Movement → CRITICAL theo nhịp tháng trước, cờ PREV_MONTH_USAGE (thay vì NO_DEMAND)', () => {
    const r = calculatePosition(input({ sohKg: null, forecastMonthKg: null, usage: actualUsage('2026-10-05', sep) }));
    expect(r).toMatchObject({ actualDailyKg: 100, dailyKg: 100, doi: 0, level: 'CRITICAL' });
    expect(r.dataWarnings).toEqual(expect.arrayContaining(['MISSING_SOH', 'MISSING_FORECAST', 'MISSING_MOVEMENT', 'PREV_MONTH_USAGE']));
  });

  it('PO chưa giao tính vào số ngày được bảo vệ theo nhịp tháng trước', () => {
    const supply = { ...NO_SUPPLY, purchaseOrders: [{ poNumber: 'PO', remainingKg: 2000, createdDate: '2026-10-27' }] };
    const r = calculatePosition(input({ sohKg: 0, forecastMonthKg: null, usage: actualUsage('2026-10-05', sep), supply }));
    expect(r.coverDoi).toBe(20);
  });

  it('có dự báo nhưng tháng này chưa chạy máy: thực tế = nhịp tháng trước, tiêu hao dùng = max(chuẩn, thực tế)', () => {
    const low = calculatePosition(input({ sohKg: 0, forecastMonthKg: 1400, usage: actualUsage('2026-10-05', sep) })); // chuẩn 50
    expect(low).toMatchObject({ stdDailyKg: 50, actualDailyKg: 100, dailyKg: 100 });
    expect(low.dataWarnings).toContain('PREV_MONTH_USAGE');
    const high = calculatePosition(input({ sohKg: 0, forecastMonthKg: 4200, usage: actualUsage('2026-10-05', sep) })); // chuẩn 150
    expect(high).toMatchObject({ actualDailyKg: 100, dailyKg: 150 });
  });

  it('1–2 ngày chạy máy: lấy nhịp lớn hơn giữa tháng này và tháng trước', () => {
    const slow = calculatePosition(input({ forecastMonthKg: null, usage: actualUsage('2026-10-05', [...sep, { snapshotDate: '2026-10-05', wipIssueMtdKg: 50 }]) }));
    expect(slow.actualDailyKg).toBe(100); // tháng này 50/ngày < tháng trước 100/ngày
    expect(slow.dataWarnings).toEqual(expect.arrayContaining(['FEW_ACTIVE_DAYS', 'PREV_MONTH_USAGE']));
    const fast = calculatePosition(input({ forecastMonthKg: null, usage: actualUsage('2026-10-05', [...sep, { snapshotDate: '2026-10-05', wipIssueMtdKg: 150 }]) }));
    expect(fast.actualDailyKg).toBe(150);
    expect(fast.dataWarnings).not.toContain('PREV_MONTH_USAGE');
  });

  it('từ 3 ngày chạy máy trở lên: chỉ nhịp tháng này, kể cả khi thấp hơn tháng trước', () => {
    const oct = [1, 2, 3].map((d) => ({ snapshotDate: '2026-10-0' + d, wipIssueMtdKg: 10 * d }));
    const r = calculatePosition(input({ forecastMonthKg: null, snapshotDate: '2026-10-03', usage: actualUsage('2026-10-03', [...sep, ...oct]) }));
    expect(r).toMatchObject({ activeDays: 3, actualDailyKg: 10 });
    expect(r.dataWarnings).not.toContain('PREV_MONTH_USAGE');
  });

  it('tháng trước cũng không dùng → vẫn NO_DEMAND (tồn chết)', () => {
    const dead = calculatePosition(input({ sohKg: 500, forecastMonthKg: null, usage: actualUsage('2026-10-05', [{ snapshotDate: '2026-09-30', wipIssueMtdKg: 0 }]) }));
    expect(dead).toMatchObject({ dailyKg: 0, level: 'NO_DEMAND' });
    expect(dead.dataWarnings).not.toContain('PREV_MONTH_USAGE');
  });

});

// BR-09a (Q-135): so ngưỡng trên DOI gom 12 chữ số có nghĩa. Mỗi ca khẳng định cả số máy chia ra (doiExact) để chắc ca còn chạm đúng sai số.
describe('Biên DOI khi xếp mức (BR-09a, BR-10)', () => {
  // Không dự báo → tiêu hao/ngày = MTD ÷ số ngày chạy máy; DOI = khả dụng ÷ tiêu hao/ngày.
  const byActual = (sohKg: number, mtdUsageKg: number, activeDays: number) =>
    calculatePosition(input({ sohKg, forecastMonthKg: null, usage: { mtdUsageKg, activeDays } }));

  it('AC-POS-01.93: 1.250 kg, dự báo 5.000 kg/tháng, 28 ngày → máy ra 6,999…9 → WARNING, DOI 7,0, hết hàng C+7', () => {
    const r = calculatePosition(input({ sohKg: 1250, forecastMonthKg: 5000, usage: { mtdUsageKg: 0, activeDays: 0 } }));
    expect(r.doiExact).toBe(6.999999999999999);
    expect(r).toMatchObject({ level: 'WARNING', doi: 7, stockoutDate: '2026-10-17' });
  });

  it('AC-POS-01.93: DOI 6,99 thật (699 ÷ 100) vẫn CRITICAL', () => {
    expect(calculatePosition(input({ sohKg: 699 }))).toMatchObject({ doiExact: 6.99, level: 'CRITICAL' });
  });

  it('AC-POS-01.93: mốc 15 — máy ra 14,999…8 (250 ÷ 50/3) và 15,000…2 (550 ÷ 110/3) đều BALANCED', () => {
    const lo = byActual(250, 50, 3);
    expect(lo.doiExact).toBe(14.999999999999998);
    expect(lo.level).toBe('BALANCED');
    const hi = byActual(550, 110, 3);
    expect(hi.doiExact).toBe(15.000000000000002);
    expect(hi.level).toBe('BALANCED');
  });

  it('AC-POS-01.93: mốc 15 — lệch thật vẫn tách hai phía: 14,99 WARNING, 15,01 BALANCED', () => {
    expect(calculatePosition(input({ sohKg: 1499 })).level).toBe('WARNING');
    expect(calculatePosition(input({ sohKg: 1501 })).level).toBe('BALANCED');
  });

  it('AC-POS-01.93: mốc 75 — máy ra 74,999…9 (4.810 ÷ 962/15) và 75,000…1 (4.865 ÷ 973/15) đều BALANCED', () => {
    // Nhu cầu quy tháng 962/15 × 28 ≈ 1.796 kg ≥ 1.000 → ngưỡng Overstock 75, không phải 90.
    const lo = byActual(4810, 962, 15);
    expect(lo.doiExact).toBe(74.99999999999999);
    expect(lo.level).toBe('BALANCED');
    const hi = byActual(4865, 973, 15);
    expect(hi.doiExact).toBe(75.00000000000001);
    expect(hi.thresholds.overstockDays).toBe(75);
    expect(hi.level).toBe('BALANCED');
  });

  it('AC-POS-01.93: mốc 75 — lệch thật vẫn tách hai phía: 74,99 BALANCED, 75,01 OVERSTOCK', () => {
    expect(calculatePosition(input({ sohKg: 7499 })).level).toBe('BALANCED');
    expect(calculatePosition(input({ sohKg: 7501 })).level).toBe('OVERSTOCK');
  });
});
