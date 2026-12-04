// Gợi ý mua BR-25, BR-25a (TASK-029): AC-08.01, AC-08.02, AC-T29.01, AC-T29.02 (phần hàm thuần).
import { describe, expect, it } from 'vitest';
import { suggestPurchaseQty, type SuggestPurchaseInput } from '../../src/modules/position/domain/suggestPurchaseQty.js';
import { calculatePosition, NO_SUPPLY } from '../../src/modules/position/domain/calculatePosition.js';

const base: SuggestPurchaseInput = { doiExact: 6.9, dailyKg: 100, criticalDays: 7, warningDays: 15, poPendingKg: 0, sentKg: 0, transferInboundKg: 0, plannedTransferInKg: 0, inTransitKg: 0 };
const suggest = (over: Partial<SuggestPurchaseInput>) => suggestPurchaseQty({ ...base, ...over });

describe('suggestPurchaseQty (BR-25)', () => {
  it('AC-08.01: DOI 6,9, 100 kg/ngày, không PO, không SENT → 10 ngày, 1.000 kg', () => {
    expect(suggest({})).toEqual({ coverDays: 10, baseKg: 1000, suggestedKg: 1000 });
  });

  it('AC-08.02, AC-T29.02: biên < 7, = 7, 14,9, = 15 → 8 ngày; > 15 → 0', () => {
    expect(suggest({ doiExact: 6.999 }).coverDays).toBe(10);
    expect(suggest({ doiExact: 7 })).toEqual({ coverDays: 8, baseKg: 800, suggestedKg: 800 });
    expect(suggest({ doiExact: 14.9 }).suggestedKg).toBe(800);
    expect(suggest({ doiExact: 15 }).suggestedKg).toBe(800);
    expect(suggest({ doiExact: 15.1 })).toEqual({ coverDays: 0, baseKg: 0, suggestedKg: 0 });
    // DOI hiện 15,0 nhưng thật là 15,04 → không gợi ý (so trên số chưa làm tròn)
    expect(suggest({ doiExact: 15.04 }).suggestedKg).toBe(0);
  });

  it('AC-T29.02: mốc theo cfg_System — WarningDays 20 → DOI 17 gợi ý 8 ngày', () => {
    expect(suggest({ doiExact: 17, warningDays: 20 })).toEqual({ coverDays: 8, baseKg: 800, suggestedKg: 800 });
    expect(suggest({ doiExact: 17 }).coverDays).toBe(0);
  });

  it('AC-T29.02: NO_DEMAND (DOI null, tiêu hao 0) → không gợi ý', () => {
    expect(suggest({ doiExact: null, dailyKg: 0 })).toEqual({ coverDays: 0, baseKg: 0, suggestedKg: 0 });
    expect(suggest({ doiExact: null }).suggestedKg).toBe(0);
  });

  it('AC-T29.01 (BR-25a): 1.000 − PO 300 − SENT 500 → 200; PO 2.000 → 0', () => {
    expect(suggest({ poPendingKg: 300, sentKg: 500 }).suggestedKg).toBe(200);
    expect(suggest({ poPendingKg: 2000 })).toEqual({ coverDays: 10, baseKg: 1000, suggestedKg: 0 });
  });

  it('AC-SUP-13.5 (BR-62): gợi ý 1.000, điều chuyển SENT đến 600 → 400; hủy (0) → 1.000; trừ cả PO, SENT mua và điều chuyển', () => {
    expect(suggest({ transferInboundKg: 600 })).toEqual({ coverDays: 10, baseKg: 1000, suggestedKg: 400 });
    expect(suggest({ transferInboundKg: 0 }).suggestedKg).toBe(1000);
    // 1.000 − PO 300 − mua SENT 200 − điều chuyển 400 = 100
    expect(suggest({ poPendingKg: 300, sentKg: 200, transferInboundKg: 400 }).suggestedKg).toBe(100);
  });

  it('AC-SUP-13.5 (BR-62): điều chuyển SENT vượt phần còn thiếu → 0, không âm; cặp không gợi ý vẫn 0', () => {
    expect(suggest({ transferInboundKg: 1000 }).suggestedKg).toBe(0);
    expect(suggest({ transferInboundKg: 1500 }).suggestedKg).toBe(0);
    expect(suggest({ doiExact: 20, transferInboundKg: 300 }).suggestedKg).toBe(0);
  });

  it('AC-08.03: đã SENT 500 → 500', () => {
    expect(suggest({ sentKg: 500 }).suggestedKg).toBe(500);
  });

  it('kg làm tròn nguyên, 0,5 lên (BR-01a)', () => {
    expect(suggest({ doiExact: 10, dailyKg: 33.33 }).baseKg).toBe(267); // 266,64
    expect(suggest({ doiExact: 10, dailyKg: 0.0625 }).baseKg).toBe(1); // 0,5 → 1
  });

  it('DOI tồn khả dụng 0 có nhu cầu → DOI 0 < 7 → 10 ngày; doiExact của calculatePosition chưa làm tròn', () => {
    const config = {
      standardMonthDays: 28, criticalDays: 7, warningDays: 15, overstockDays: 75, overstockDaysLowUsage: 90,
      lowUsageKgPerMonth: 1000, minActiveDays: 3, actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT' as const, deliveryDays: 7, bulkDeliveryKg: 30000,
    };
    const r = calculatePosition({
      snapshotDate: '2026-10-05', today: '2026-10-05', sohKg: 1504, forecastMonthKg: 2800, forecastVersionDate: null, demandOverride: null, config, override: null, supply: NO_SUPPLY,
      usage: { mtdUsageKg: 0, activeDays: 0, previousMonth: null },
    });
    expect(r.doi).toBe(15);
    expect(r.doiExact).toBeCloseTo(15.04, 10);
    expect(suggest({ doiExact: r.doiExact, dailyKg: r.dailyKg }).suggestedKg).toBe(0);
    expect(suggest({ doiExact: 0 }).coverDays).toBe(10);
  });
});

// BR-09a (Q-135): gợi ý mua so mốc trên DOI gom 12 chữ số có nghĩa, cùng cách với xếp mức.
describe('Biên DOI của gợi ý mua (BR-09a, BR-25)', () => {
  it('AC-SUP-07.39: 1.250 kg, dự báo 5.000 kg/tháng, 28 ngày → máy ra 6,999…9 → 8 ngày (không phải 10)', () => {
    const doiExact = 1250 / (5000 / 28);
    expect(doiExact).toBe(6.999999999999999);
    // 8 × 5.000/28 = 1.428,57 → 1.429 kg
    expect(suggest({ doiExact, dailyKg: 5000 / 28 })).toEqual({ coverDays: 8, baseKg: 1429, suggestedKg: 1429 });
  });

  it('AC-SUP-07.39: máy ra 15,000…2 (550 ÷ 110/3) → vẫn 8 ngày (Q-038)', () => {
    const doiExact = 550 / (110 / 3);
    expect(doiExact).toBe(15.000000000000002);
    expect(suggest({ doiExact }).coverDays).toBe(8);
  });

  it('AC-SUP-07.39: DOI 6,99 thật → 10 ngày; 15,01 thật → 0', () => {
    expect(suggest({ doiExact: 699 / 100 }).coverDays).toBe(10);
    expect(suggest({ doiExact: 1501 / 100 }).coverDays).toBe(0);
  });
});
