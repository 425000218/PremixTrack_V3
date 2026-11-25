// Test domain F02b (đáp án tính tay, G4): systemConfigRules, thresholdRules, catalogRules, fullSystemConfig, thresholdWarnings và
// resolveThresholds. Các file chép từ FE (systemConfigRules, thresholdRules, catalogRules, thresholds) không sửa; hai file mới
// (fullSystemConfig, thresholdWarnings) có đáp án riêng. Dữ liệu ảo (BR-30).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLeadTime, checkMaterialAttributes, checkShortName, rejectUnknownFields, requireFields } from '../../src/modules/master-data/domain/catalogRules.js';
import {
  checkExtraConfig,
  checkFullSystemConfig,
  EXTRA_CONFIG_DEFAULTS,
  EXTRA_CONFIG_FIELDS,
  FULL_CONFIG_FIELDS,
} from '../../src/modules/master-data/domain/fullSystemConfig.js';
import { checkSystemConfig, SYSTEM_CONFIG_FIELDS } from '../../src/modules/master-data/domain/systemConfigRules.js';
import { checkThresholdOverride, findThresholdConflicts, type PairOverride } from '../../src/modules/master-data/domain/thresholdRules.js';
import { resolveSafetyDays, resolveThresholds, type SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { warnDeliveryQtyOverDemand } from '../../src/modules/master-data/domain/thresholdWarnings.js';

/** Mặc định của schema: Critical 7 < Warning 15 < Overstock 75 ≤ Overstock NL dùng ít 90. */
const BASE: SystemConfig = {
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
const FULL = { ...BASE, ...EXTRA_CONFIG_DEFAULTS };
const fields = (details: { field?: string }[]) => details.map((d) => d.field);

describe('checkSystemConfig — thứ tự ngưỡng BR-12', () => {
  it('AC-ADM-05.1: mặc định hợp lệ (7 < 15 < 75 ≤ 90) → không lỗi', () => {
    expect(checkSystemConfig({ ...BASE })).toEqual([]);
  });

  it('AC-ADM-05.1: Overstock bằng Overstock NL dùng ít (75 = 75) vẫn hợp lệ (≤)', () => {
    expect(checkSystemConfig({ ...BASE, overstockDaysLowUsage: 75 })).toEqual([]);
  });

  it.each([
    ['Warning = Critical (7 = 7)', { warningDays: 7 }, 'warningDays'],
    ['Warning < Critical (5 < 7)', { warningDays: 5 }, 'warningDays'],
    ['Overstock = Warning (15 = 15)', { overstockDays: 15 }, 'overstockDays'],
    ['Overstock < Warning (10 < 15)', { overstockDays: 10 }, 'overstockDays'],
    ['Overstock NL dùng ít < Overstock (70 < 75)', { overstockDaysLowUsage: 70 }, 'overstockDaysLowUsage'],
  ])('AC-ADM-05.2: %s → báo lỗi đúng trường', (_name, change, field) => {
    expect(fields(checkSystemConfig({ ...BASE, ...change }))).toEqual([field]);
  });

  it('AC-ADM-05.2: Critical = 0 hoặc có 2 chữ số lẻ → lỗi dải (không xét thứ tự khi dải đã sai)', () => {
    expect(fields(checkSystemConfig({ ...BASE, criticalDays: 0 }))).toEqual(['criticalDays']);
    expect(fields(checkSystemConfig({ ...BASE, warningDays: 15.55 }))).toEqual(['warningDays']);
  });

  it.each([
    ['standardMonthDays 19', { standardMonthDays: 19 }, 'standardMonthDays'],
    ['standardMonthDays 32', { standardMonthDays: 32 }, 'standardMonthDays'],
    ['standardMonthDays 28,5', { standardMonthDays: 28.5 }, 'standardMonthDays'],
    ['lowUsageKgPerMonth -1', { lowUsageKgPerMonth: -1 }, 'lowUsageKgPerMonth'],
    ['minActiveDays 0', { minActiveDays: 0 }, 'minActiveDays'],
    ['actualWindowDays 2 < minActiveDays 3', { actualWindowDays: 2 }, 'actualWindowDays'],
    ['poLateMonths 25', { poLateMonths: 25 }, 'poLateMonths'],
    ['poAgeReference lạ', { poAgeReference: 'NGAY_KHAC' }, 'poAgeReference'],
    ['deliveryDays 0,5', { deliveryDays: 0.5 }, 'deliveryDays'],
    ['bulkDeliveryKg 0', { bulkDeliveryKg: 0 }, 'bulkDeliveryKg'],
  ])('AC-ADM-05.2: %s → lỗi', (_name, change, field) => {
    expect(fields(checkSystemConfig({ ...BASE, ...change }))).toEqual([field]);
  });

  it('SYSTEM_CONFIG_FIELDS đủ 12 tham số; FULL_CONFIG_FIELDS thêm 6 tham số bản 3', () => {
    expect(SYSTEM_CONFIG_FIELDS).toHaveLength(12);
    expect(FULL_CONFIG_FIELDS).toHaveLength(18);
    expect(FULL_CONFIG_FIELDS.slice(12)).toEqual([...EXTRA_CONFIG_FIELDS]);
  });
});

describe('fullSystemConfig — 5 tham số BR-49 → BR-51, BR-48, BR-44', () => {
  it('AC-ADM-05.4: mặc định đã chốt 60 ngày, 20 ngày, 30 %, 2 ngày, 7 ngày; đủ 17 tham số hợp lệ', () => {
    expect(EXTRA_CONFIG_DEFAULTS).toEqual({ unusedStockDays: 60, reorderCoverDays: 20, usageDeviationPct: 30, staleDataDays: 2, transitAlertDays: 7, transferLeadDays: 2 });
    expect(checkFullSystemConfig(FULL)).toEqual([]);
  });

  it.each([
    ['0 (biên dưới)', 0, []],
    ['30 (biên trên)', 30, []],
    ['vắng (giữ giá trị hiện tại)', undefined, []],
    ['31', 31, ['transferLeadDays']],
    ['-1', -1, ['transferLeadDays']],
    ['2,5', 2.5, ['transferLeadDays']],
  ])('AC-SUP-13.11 (BR-64): transferLeadDays %s', (_name, value, expected) => {
    const { transferLeadDays: _omit, ...rest } = FULL;
    expect(fields(checkFullSystemConfig(value === undefined ? rest : { ...rest, transferLeadDays: value }))).toEqual(expected);
  });

  it('mặc định khớp DEFAULT của schema A.11 (không lệch giữa code và SQL)', () => {
    const schema = readFileSync(path.resolve(__dirname, '../../../database/schema/PremixTrack_V3_Schema.sql'), 'utf8');
    const def = (col: string) => Number(new RegExp(`\\b${col}\\s+\\w+(?:\\(\\d+,\\d+\\))?\\s+NOT NULL\\s+CONSTRAINT\\s+\\w+\\s+DEFAULT\\s+(\\d+)`).exec(schema)?.[1]);
    expect(def('UnusedStockDays')).toBe(EXTRA_CONFIG_DEFAULTS.unusedStockDays);
    expect(def('ReorderCoverDays')).toBe(EXTRA_CONFIG_DEFAULTS.reorderCoverDays);
    expect(def('UsageDeviationPct')).toBe(EXTRA_CONFIG_DEFAULTS.usageDeviationPct);
    expect(def('StaleDataDays')).toBe(EXTRA_CONFIG_DEFAULTS.staleDataDays);
    expect(def('TransitAlertDays')).toBe(EXTRA_CONFIG_DEFAULTS.transitAlertDays);
  });

  it.each([
    ['unusedStockDays 0', { unusedStockDays: 0 }, 'unusedStockDays'],
    ['unusedStockDays 32768 (tràn SMALLINT)', { unusedStockDays: 32768 }, 'unusedStockDays'],
    ['unusedStockDays 60,5', { unusedStockDays: 60.5 }, 'unusedStockDays'],
    ['reorderCoverDays 0', { reorderCoverDays: 0 }, 'reorderCoverDays'],
    ['reorderCoverDays 20,55', { reorderCoverDays: 20.55 }, 'reorderCoverDays'],
    ['usageDeviationPct 0', { usageDeviationPct: 0 }, 'usageDeviationPct'],
    ['usageDeviationPct 10000 (tràn DECIMAL(5,1))', { usageDeviationPct: 10000 }, 'usageDeviationPct'],
    ['staleDataDays 0', { staleDataDays: 0 }, 'staleDataDays'],
    ['transitAlertDays 366', { transitAlertDays: 366 }, 'transitAlertDays'],
    ['transitAlertDays chuỗi', { transitAlertDays: '7' }, 'transitAlertDays'],
  ])('AC-ADM-05.4: %s → lỗi', (_name, change, field) => {
    expect(fields(checkExtraConfig({ ...FULL, ...change }))).toEqual([field]);
  });

  it('AC-ADM-05.4: biên hợp lệ — unusedStockDays 1 và 32767, usageDeviationPct 0,1 và 9999,9, transitAlertDays 1 và 365', () => {
    expect(checkExtraConfig({ ...FULL, unusedStockDays: 1, usageDeviationPct: 0.1, transitAlertDays: 1 })).toEqual([]);
    expect(checkExtraConfig({ ...FULL, unusedStockDays: 32767, usageDeviationPct: 9999.9, transitAlertDays: 365, staleDataDays: 32767 })).toEqual([]);
  });

  it('checkFullSystemConfig gộp lỗi của 12 tham số cũ và 5 tham số thêm', () => {
    expect(fields(checkFullSystemConfig({ ...FULL, warningDays: 7, staleDataDays: 0 }))).toEqual(['warningDays', 'staleDataDays']);
  });
});

describe('checkThresholdOverride — BR-12a, BR-35, BR-36a', () => {
  const none = { safetyDays: null, deliveryDays: null, deliveryQtyKg: null };
  const ov = (warningDays: number | null, overstockDays: number | null) => ({ warningDays, overstockDays });

  it('AC-SUP-09.1: chỉ ghi đè Overstock = 60 (Warning mặc định 15 < 60) → hợp lệ', () => {
    expect(checkThresholdOverride(BASE, ov(null, 60), none)).toEqual([]);
  });

  it('BR-12a: Warning 20, Overstock 60 → 7 < 20 < 60 hợp lệ', () => {
    expect(checkThresholdOverride(BASE, ov(20, 60), none)).toEqual([]);
  });

  it('AC-SUP-09.2: Warning = Critical chung (7) → lỗi trên warningDays', () => {
    expect(fields(checkThresholdOverride(BASE, ov(7, null), none))).toEqual(['warningDays']);
  });

  it('AC-SUP-09.2: chỉ Warning 80 → vượt Overstock mặc định 75 → lỗi ghi trên warningDays', () => {
    expect(fields(checkThresholdOverride(BASE, ov(80, null), none))).toEqual(['warningDays']);
  });

  it('AC-SUP-09.2: chỉ Overstock 10 → thấp hơn Warning mặc định 15 → lỗi ghi trên overstockDays', () => {
    expect(fields(checkThresholdOverride(BASE, ov(null, 10), none))).toEqual(['overstockDays']);
  });

  it('AC-SUP-09.2: Warning 30 và Overstock 30 (bằng nhau) → lỗi', () => {
    expect(fields(checkThresholdOverride(BASE, ov(30, 30), none))).toEqual(['overstockDays']);
  });

  it('AC-SUP-09.2: không có giá trị nào → lỗi "cần ít nhất một giá trị"', () => {
    expect(checkThresholdOverride(BASE, ov(null, null), none)).toEqual([expect.objectContaining({ message: expect.stringContaining('ít nhất một giá trị') })]);
  });

  it.each([
    ['safetyDays 0 (biên dưới) hợp lệ', { safetyDays: 0 }, []],
    ['safetyDays 365 (biên trên) hợp lệ', { safetyDays: 365 }, []],
    ['safetyDays 366', { safetyDays: 366 }, ['safetyDays']],
    ['safetyDays -1', { safetyDays: -1 }, ['safetyDays']],
    ['safetyDays 3,55 (2 chữ số lẻ)', { safetyDays: 3.55 }, ['safetyDays']],
    ['deliveryDays 1 (biên dưới) hợp lệ', { deliveryDays: 1 }, []],
    ['deliveryDays 365 (biên trên) hợp lệ', { deliveryDays: 365 }, []],
    ['deliveryDays 0,5', { deliveryDays: 0.5 }, ['deliveryDays']],
    ['deliveryDays 366', { deliveryDays: 366 }, ['deliveryDays']],
    ['deliveryQtyKg 1 hợp lệ', { deliveryQtyKg: 1 }, []],
    ['deliveryQtyKg 0', { deliveryQtyKg: 0 }, ['deliveryQtyKg']],
    ['deliveryQtyKg 1,5 (không nguyên)', { deliveryQtyKg: 1.5 }, ['deliveryQtyKg']],
    ['deliveryQtyKg 1 tỷ (vượt trần)', { deliveryQtyKg: 1_000_000_000 }, ['deliveryQtyKg']],
  ])('AC-SUP-09.2: %s', (_name, extra, expected) => {
    expect(fields(checkThresholdOverride(BASE, ov(null, null), { ...none, ...extra }))).toEqual(expected);
  });

  it('BR-35: dòng chỉ có số ngày an toàn không xét thứ tự ngưỡng (kể cả khi cấu hình đang sai thứ tự)', () => {
    const odd: SystemConfig = { ...BASE, warningDays: 5 };
    expect(checkThresholdOverride(odd, ov(null, null), { ...none, safetyDays: 3 })).toEqual([]);
  });
});

describe('findThresholdConflicts — BR-12b', () => {
  const pair = (materialCode: string, warningDays: number | null, overstockDays: number | null, safetyDays: number | null = null): PairOverride => ({
    factoryCode: 'BD',
    materialCode,
    warningDays,
    overstockDays,
    safetyDays,
    deliveryDays: null,
    deliveryQtyKg: null,
  });

  // Cấu hình mới: Critical 10, Warning 20, Overstock 70.
  const next: SystemConfig = { ...BASE, criticalDays: 10, warningDays: 20, overstockDays: 70 };

  it('AC-ADM-05.3: B (Warning 9 ≤ Critical 10) và C (Overstock 19 ≤ Warning mặc định 20) sai thứ tự; A, D, E giữ nguyên', () => {
    const rows = [
      pair('A', 12, null), // 10 < 12 < 70
      pair('B', 9, null), // 9 ≤ 10 → sai
      pair('C', null, 19), // Warning mặc định 20 ≥ 19 → sai
      pair('D', null, null, 3), // chỉ số ngày an toàn
      pair('E', 25, 60), // 10 < 25 < 60
    ];
    expect(findThresholdConflicts(next, rows).map((r) => r.materialCode)).toEqual(['B', 'C']);
  });

  it('AC-ADM-05.3: cấu hình mới không làm sai ghi đè nào → danh sách rỗng (được lưu)', () => {
    expect(findThresholdConflicts(BASE, [pair('A', 20, 60), pair('B', null, 40)])).toEqual([]);
  });

  it('AC-ADM-05.3: không có ghi đè nào → rỗng', () => {
    expect(findThresholdConflicts(next, [])).toEqual([]);
  });
});

describe('resolveThresholds, resolveSafetyDays — mức của cặp đổi theo ngưỡng', () => {
  it('AC-SUP-09.1: ghi đè Overstock = 60 → vị thế dùng 60 (OVERRIDE); xóa ghi đè → về 75 mặc định (DEFAULT)', () => {
    expect(resolveThresholds(BASE, { warningDays: null, overstockDays: 60 }, 5000)).toEqual({ criticalDays: 7, warningDays: 15, overstockDays: 60, source: 'OVERRIDE' });
    expect(resolveThresholds(BASE, null, 5000)).toEqual({ criticalDays: 7, warningDays: 15, overstockDays: 75, source: 'DEFAULT' });
  });

  it('AC-ADM-05.1: đổi cấu hình chung (Warning 15 → 20) thì mức của cặp không ghi đè đổi theo', () => {
    expect(resolveThresholds({ ...BASE, warningDays: 20 }, null, 5000).warningDays).toBe(20);
  });

  it('AC-SUP-09.1: NL dùng ít (500 < 1000 kg/tháng) lấy Overstock NL dùng ít 90, trừ khi cặp ghi đè Overstock', () => {
    expect(resolveThresholds(BASE, null, 500)).toMatchObject({ overstockDays: 90, source: 'LOW_USAGE' });
    expect(resolveThresholds(BASE, { warningDays: null, overstockDays: 60 }, 500)).toMatchObject({ overstockDays: 60, source: 'OVERRIDE' });
  });

  it('BR-35: số ngày an toàn để trống → Critical (7); có giá trị → dùng giá trị của cặp', () => {
    expect(resolveSafetyDays(BASE, null)).toEqual({ safetyDays: 7, source: 'DEFAULT' });
    expect(resolveSafetyDays(BASE, 12)).toEqual({ safetyDays: 12, source: 'PAIR' });
  });
});

describe('thresholdWarnings — cảnh báo mềm BR-12c', () => {
  it('AC-SUP-09.3: định mức 20.000 kg > nhu cầu tháng 14.400 kg → cảnh báo kèm số tấn/tháng và nguồn Forecast', () => {
    const w = warnDeliveryQtyOverDemand(20000, 14400, 'FORECAST');
    expect(w).toMatchObject({ code: 'DELIVERY_QTY_OVER_MONTHLY_DEMAND', deliveryQtyKg: 20000, monthlyDemandKg: 14400, source: 'FORECAST' });
    expect(w!.message).toContain('20 tấn');
    expect(w!.message).toContain('14,4 tấn/tháng');
    expect(w!.message).toContain('Forecast');
    expect(w!.message).toContain('Vẫn lưu được');
  });

  it('AC-SUP-09.3: nguồn số sửa tay hiện nhãn "số sửa tay"', () => {
    expect(warnDeliveryQtyOverDemand(5000, 4000, 'DEMAND_OVERRIDE')!.message).toContain('số sửa tay');
  });

  it('AC-SUP-09.3: định mức bằng nhu cầu tháng (14.400 = 14.400) → không cảnh báo (chỉ khi LỚN HƠN)', () => {
    expect(warnDeliveryQtyOverDemand(14400, 14400, 'FORECAST')).toBeNull();
    expect(warnDeliveryQtyOverDemand(14399, 14400, 'FORECAST')).toBeNull();
    expect(warnDeliveryQtyOverDemand(14401, 14400, 'FORECAST')).not.toBeNull();
  });

  it('AC-SUP-09.3: cặp không có nhu cầu tháng (null hoặc 0) hoặc không nhập định mức → không cảnh báo', () => {
    expect(warnDeliveryQtyOverDemand(20000, null, null)).toBeNull();
    expect(warnDeliveryQtyOverDemand(20000, 0, 'FORECAST')).toBeNull();
    expect(warnDeliveryQtyOverDemand(null, 14400, 'FORECAST')).toBeNull();
  });
});

describe('catalogRules — chỉ PIC, số lẻ, lead time được sửa (BR-31)', () => {
  it('AC-ADM-05.5: PIC cắt khoảng trắng, rỗng → null; số lẻ 0–3 hợp lệ', () => {
    expect(checkMaterialAttributes({ pic: '  Lan  ', displayDecimals: 2 }).value).toEqual({ pic: 'Lan', displayDecimals: 2 });
    expect(checkMaterialAttributes({ pic: '   ', displayDecimals: 0 }).value).toEqual({ pic: null, displayDecimals: 0 });
    expect(checkMaterialAttributes({ displayDecimals: 3 }).value).toEqual({ pic: null, displayDecimals: 3 });
  });

  it.each([
    ['số lẻ 4', { pic: 'A', displayDecimals: 4 }, 'displayDecimals'],
    ['số lẻ -1', { pic: 'A', displayDecimals: -1 }, 'displayDecimals'],
    ['số lẻ 1,5', { pic: 'A', displayDecimals: 1.5 }, 'displayDecimals'],
    ['số lẻ là chuỗi', { pic: 'A', displayDecimals: '2' }, 'displayDecimals'],
    ['PIC 101 ký tự', { pic: 'x'.repeat(101), displayDecimals: 1 }, 'pic'],
    ['PIC là số', { pic: 5, displayDecimals: 1 }, 'pic'],
  ])('AC-ADM-05.5: %s → lỗi', (_name, body, field) => {
    const r = checkMaterialAttributes(body);
    expect(r.value).toBeUndefined();
    expect(fields(r.details)).toEqual([field]);
  });

  it('AC-ADM-05.5: PIC đúng 100 ký tự hợp lệ', () => {
    expect(checkMaterialAttributes({ pic: 'x'.repeat(100), displayDecimals: 1 }).details).toEqual([]);
  });

  it('AC-ADM-05.5: lead time 0, 365, null hợp lệ; -1, 366, 7,5, chuỗi lỗi', () => {
    expect(checkLeadTime(0).value).toBe(0);
    expect(checkLeadTime(365).value).toBe(365);
    expect(checkLeadTime(null).value).toBeNull();
    for (const bad of [-1, 366, 7.5, '7', undefined]) expect(fields(checkLeadTime(bad).details)).toEqual(['leadTimeDays']);
  });

  it('AC-ADM-05.7: tên viết tắt: cắt khoảng trắng, rỗng và null = xóa, đúng 30 ký tự hợp lệ; 31 ký tự và không phải chuỗi lỗi', () => {
    expect(checkShortName('  Hóa chất VN ').value).toBe('Hóa chất VN');
    expect(checkShortName('   ').value).toBeNull();
    expect(checkShortName(null).value).toBeNull();
    expect(checkShortName('x'.repeat(30)).value).toBe('x'.repeat(30));
    expect(checkShortName(' ' + 'x'.repeat(30) + ' ').value).toBe('x'.repeat(30));
    for (const bad of ['x'.repeat(31), 5, undefined, true]) expect(fields(checkShortName(bad).details)).toEqual(['shortName']);
  });

  it('AC-02.01: trường mã, tên, Category, Nhóm bị từ chối từng trường; trường được phép thì qua', () => {
    const body = { pic: 'A', displayDecimals: 1, materialCode: 'X', materialName: 'Y', category: 'Z', materialGroup: 'Premix' };
    expect(fields(rejectUnknownFields(body, ['pic', 'displayDecimals']))).toEqual(['materialCode', 'materialName', 'category', 'materialGroup']);
    expect(rejectUnknownFields({ pic: 'A', displayDecimals: 1 }, ['pic', 'displayDecimals'])).toEqual([]);
  });

  it('requireFields: thiếu trường → báo "Bắt buộc"; giá trị null vẫn tính là có', () => {
    expect(requireFields({ a: null }, ['a', 'b'])).toEqual([{ field: 'b', message: 'Bắt buộc' }]);
  });
});
