// Test domain/forecast.ts: tên file → version và tuần, tháng nhu cầu, tra mã và kiểm dòng (BR-14, BR-15b, BR-21). Đáp án tính tay.
import { describe, expect, it } from 'vitest';
import {
  forecastPeriodMonth,
  forecastVersionFromFileName,
  resolveForecastRows,
  type ForecastRow,
} from '../../src/modules/import/domain/forecast.js';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';

const ref: ReferenceData = {
  factoryIdByCode: new Map([['BD1', 5], ['DN', 1]]),
  factoryIdByWarehouse: new Map(),
  materialIdByCode: new Map([['2300138', 11], ['3300150', 10]]),
  plantItemPairs: new Set(['5|11', '1|10']),
};
const cell = (row: number, factoryCode: string, materialCode: string, qty: number): ForecastRow => ({
  sheet: 'RM Usage',
  row,
  column: `${factoryCode} Tên`,
  factoryCode,
  materialCode,
  qty,
});

describe('forecastVersionFromFileName', () => {
  it('"Week 40 2026 … usages 02102026" → ngày lập 2026-10-02, tuần 40', () => {
    expect(forecastVersionFromFileName('Week 40 2026 Logistic constraints & RM usages 02102026.xlsx')).toEqual({ versionDate: '2026-10-02', week: 40 });
  });

  it('chữ hoa thường, số tuần một chữ số', () => {
    expect(forecastVersionFromFileName('WEEK 5 2026 rm usages 30012026.xlsx')).toEqual({ versionDate: '2026-01-30', week: 5 });
  });

  it.each([
    ['Forecast.xlsx'],
    ['Week 54 2026 RM usages 02102026.xlsx'], // tuần > 53
    ['Week 0 2026 RM usages 02102026.xlsx'], // tuần 0
    ['Week 40 2026 RM usages 31022026.xlsx'], // ngày không có thật
    ['Week 40 2026 RM usages 0210.xlsx'],
  ])('%s → null', (name) => {
    expect(forecastVersionFromFileName(name)).toBeNull();
  });
});

describe('forecastPeriodMonth', () => {
  it('mặc định = tháng chứa ngày lập (BR-15b)', () => {
    expect(forecastPeriodMonth('2026-10-02', null)).toBe('2026-10-01');
    expect(forecastPeriodMonth('2026-10-30', '')).toBe('2026-10-01');
    expect(forecastPeriodMonth('2026-10-30', '  ')).toBe('2026-10-01');
  });

  it('người nạp đổi được: YYYY-MM hoặc YYYY-MM-01 (file cuối tháng là nhu cầu tháng sau)', () => {
    expect(forecastPeriodMonth('2026-10-30', '2026-11')).toBe('2026-11-01');
    expect(forecastPeriodMonth('2026-12-30', '2027-01-01')).toBe('2027-01-01');
  });

  it.each(['2026-13', '2026-00', 'abc', '2026-11-15', '11/2026'])('%s → null', (input) => {
    expect(forecastPeriodMonth('2026-10-02', input)).toBeNull();
  });
});

describe('resolveForecastRows', () => {
  it('tra mã nhà máy theo Mã nhà máy, NL theo Item code; làm tròn kg thường (BR-01a)', () => {
    const r = resolveForecastRows([cell(6, 'bd1', '2300138', 1234.56), cell(6, 'DN', '3300150', 0.4), cell(7, 'DN', '2300138', 2.5)], ref);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([
      { factoryId: 5, materialId: 11, qtyKg: 1235 },
      { factoryId: 1, materialId: 10, qtyKg: 0 },
      { factoryId: 1, materialId: 11, qtyKg: 3 }, // 2,5 làm tròn ra xa 0
    ]);
  });

  it('mã nhà máy lạ → báo MỘT lần cho cả cột, không lặp ở từng dòng (BR-21)', () => {
    const r = resolveForecastRows([cell(6, 'ZZ', '2300138', 1), cell(7, 'ZZ', '3300150', 1)], ref);
    expect(r.records).toEqual([]);
    expect(r.errors).toEqual([{ sheet: 'RM Usage', column: 'ZZ Tên', message: 'Mã nhà máy "ZZ" không có trong danh mục' }]);
  });

  it('mã NL lạ → lỗi từng dòng, có vị trí dòng và cột', () => {
    const r = resolveForecastRows([cell(6, 'BD1', '9999999', 1)], ref);
    expect(r.errors).toEqual([{ sheet: 'RM Usage', row: 6, column: 'BD1 Tên', message: 'Mã NL "9999999" không có trong danh mục' }]);
  });

  it('nhu cầu âm → lỗi; trùng cặp trong file → lỗi nêu dòng đầu', () => {
    const r = resolveForecastRows([cell(6, 'BD1', '2300138', -1), cell(7, 'BD1', '2300138', 5), cell(9, 'BD1', '2300138', 6)], ref);
    expect(r.records).toEqual([{ factoryId: 5, materialId: 11, qtyKg: 5 }]);
    expect(r.errors.map((e) => `${e.row}|${e.message}`)).toEqual(['6|Nhu cầu âm (-1) không được nạp', '9|Trùng NL "2300138" với dòng 7']);
  });

  it('cặp có trong Master nhưng ngoài Plant Items → cảnh báo, vẫn nạp (BR-21a)', () => {
    const r = resolveForecastRows([cell(6, 'DN', '2300138', 7)], ref);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([{ factoryId: 1, materialId: 11, qtyKg: 7 }]);
    expect(r.warnings).toEqual([{ sheet: 'RM Usage', row: 6, column: 'DN Tên', message: 'Cặp DN–2300138 không có trong Plant Items (vẫn nạp)' }]);
  });
});
