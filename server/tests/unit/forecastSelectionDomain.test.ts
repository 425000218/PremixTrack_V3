// Domain chọn dự báo cho cặp (BR-55, BR-56, BR-57): đáp án tính tay theo ví dụ ở docs/plans/TASK-du-bao-chot-plan.md mục 3.5.
// Tháng 10/2026: cả DN và BD có version 02/10 và 16/10 (toàn hệ thống); BD có thêm file riêng ngày 20/10 (NL 2 vắng trong file đó).
import { describe, expect, it } from 'vitest';
import { pickForecastVersion, selectForecast, type ForecastRowRaw, type ForecastSelectionRaw, type ForecastVersionRef } from '../../src/modules/position/domain/forecastSelection.js';

const DN = 1;
const BD = 2;
const versions: ForecastVersionRef[] = [
  { factoryId: DN, versionDate: '2026-10-02' },
  { factoryId: DN, versionDate: '2026-10-16' },
  { factoryId: BD, versionDate: '2026-10-02' },
  { factoryId: BD, versionDate: '2026-10-16' },
  { factoryId: BD, versionDate: '2026-10-20' },
];
const row = (factoryId: number, materialId: number, versionDate: string, qtyKg: number): ForecastRowRaw => ({ factoryId, materialId, versionDate, qtyKg });
const rows: ForecastRowRaw[] = [
  row(DN, 1, '2026-10-02', 100), row(DN, 1, '2026-10-16', 110),
  row(BD, 1, '2026-10-02', 200), row(BD, 1, '2026-10-16', 210), row(BD, 1, '2026-10-20', 250),
  row(BD, 2, '2026-10-02', 300), row(BD, 2, '2026-10-16', 310), // NL 2 vắng ở file riêng 20/10
];
const sel = (selectionId: number, factoryId: number, versionDate: string | null, effectiveDate: string): ForecastSelectionRaw => ({ selectionId, factoryId, versionDate, effectiveDate });

describe('AC-POS-01.20: mặc định = version lớn nhất ≤ C trong các version có dòng của nhà máy (BR-55)', () => {
  it.each([
    ['2026-10-01', DN, null],
    ['2026-10-10', DN, '2026-10-02'],
    ['2026-10-16', DN, '2026-10-16'], // VersionDate = C vẫn được (≤ C)
    ['2026-10-25', DN, '2026-10-16'],
    ['2026-10-18', BD, '2026-10-16'], // file riêng 20/10 chưa tới: giữ giới hạn ≤ C
    ['2026-10-25', BD, '2026-10-20'],
  ])('C = %s, nhà máy %i → %s', (c, factory, expected) => {
    expect(pickForecastVersion(factory, c, versions, [])?.versionDate ?? null).toBe(expected);
  });

  it('không có version nào ≤ C → không có dự báo (Thiếu dự báo như hôm nay)', () => {
    expect(selectForecast(DN, 1, '2026-10-01', versions, rows, [])).toEqual({ qtyKg: null, versionDate: null, source: null });
  });

  it('nhà máy khác giữ bản của họ khi một nhà máy có file riêng', () => {
    expect(selectForecast(DN, 1, '2026-10-25', versions, rows, [])).toEqual({ qtyKg: 110, versionDate: '2026-10-16', source: 'DEFAULT' });
    expect(selectForecast(BD, 1, '2026-10-25', versions, rows, [])).toEqual({ qtyKg: 250, versionDate: '2026-10-20', source: 'DEFAULT' });
  });
});

describe('AC-SUP-03.3: file riêng thay cả nhà máy, NL vắng = không có dự báo (BR-56)', () => {
  it('BD ngày chốt 25/10: NL 2 vắng ở file 20/10 nên không lấy 310 của bản 16/10', () => {
    expect(selectForecast(BD, 2, '2026-10-25', versions, rows, [])).toEqual({ qtyKg: null, versionDate: null, source: null });
    expect(selectForecast(BD, 2, '2026-10-18', versions, rows, [])).toMatchObject({ qtyKg: 310, versionDate: '2026-10-16' });
  });
});

describe('AC-SUP-11.2: file chốt do người dùng chọn (BR-55, BR-57)', () => {
  it('chọn file cũ thay mặc định; chỉ nhà máy được chọn đổi', () => {
    const s = [sel(1, BD, '2026-10-02', '2026-10-22')];
    expect(selectForecast(BD, 1, '2026-10-25', versions, rows, s)).toEqual({ qtyKg: 200, versionDate: '2026-10-02', source: 'SELECTED' });
    expect(selectForecast(DN, 1, '2026-10-25', versions, rows, s)).toMatchObject({ qtyKg: 110, source: 'DEFAULT' });
  });

  it('ngày chốt trước ngày hiệu lực không đổi số', () => {
    const s = [sel(1, BD, '2026-10-02', '2026-10-22')];
    expect(selectForecast(BD, 1, '2026-10-21', versions, rows, s)).toMatchObject({ qtyKg: 250, source: 'DEFAULT' });
    expect(selectForecast(BD, 1, '2026-10-22', versions, rows, s)).toMatchObject({ qtyKg: 200, source: 'SELECTED' });
  });

  it('dòng ngày hiệu lực lớn nhất thắng; cùng ngày thì SelectionID lớn nhất thắng', () => {
    const s = [sel(1, BD, '2026-10-02', '2026-10-21'), sel(2, BD, '2026-10-16', '2026-10-21'), sel(3, BD, '2026-10-02', '2026-10-20')];
    expect(pickForecastVersion(BD, '2026-10-25', versions, s)).toEqual({ versionDate: '2026-10-16', source: 'SELECTED' });
  });

  it('AC-SUP-11.3: dòng "về mặc định" (versionDate rỗng) mới nhất đưa về mặc định', () => {
    const s = [sel(1, BD, '2026-10-02', '2026-10-21'), sel(2, BD, null, '2026-10-23')];
    expect(pickForecastVersion(BD, '2026-10-25', versions, s)).toEqual({ versionDate: '2026-10-20', source: 'DEFAULT' });
    expect(pickForecastVersion(BD, '2026-10-22', versions, s)).toEqual({ versionDate: '2026-10-02', source: 'SELECTED' });
  });

  it('AC-SUP-11.6: file chọn có ngày bản sau C bị bỏ qua (giữ giới hạn ≤ C, Q-074)', () => {
    const s = [sel(1, BD, '2026-10-20', '2026-10-15')];
    expect(pickForecastVersion(BD, '2026-10-18', versions, s)).toEqual({ versionDate: '2026-10-16', source: 'DEFAULT' });
  });

  it('lựa chọn trỏ version không còn dòng của nhà máy (đã bị thay) → rơi về mặc định', () => {
    const s = [sel(1, DN, '2026-10-09', '2026-10-12')];
    expect(pickForecastVersion(DN, '2026-10-25', versions, s)).toEqual({ versionDate: '2026-10-16', source: 'DEFAULT' });
  });

  it('lựa chọn của nhà máy khác không ảnh hưởng', () => {
    expect(pickForecastVersion(DN, '2026-10-25', versions, [sel(1, BD, '2026-10-02', '2026-10-12')])?.source).toBe('DEFAULT');
  });
});
