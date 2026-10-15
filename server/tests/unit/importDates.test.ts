import { describe, expect, it } from 'vitest';
import { addDays, cutoffFromFileName, excelSerialToIsoDate } from '../../src/modules/import/domain/dates.js';
import { roundKg } from '../../src/modules/import/domain/quantity.js';

describe('ngày Excel (AC-03.06)', () => {
  it('46300 → 2026-10-05; phần giờ bị bỏ', () => {
    expect(excelSerialToIsoDate(46300)).toBe('2026-10-05');
    expect(excelSerialToIsoDate(46300.75)).toBe('2026-10-05');
    expect(excelSerialToIsoDate(45658)).toBe('2025-01-01');
  });

  it('giá trị sai → null', () => {
    expect(excelSerialToIsoDate(0)).toBeNull();
    expect(excelSerialToIsoDate(Number.NaN)).toBeNull();
  });

  it('cộng trừ ngày qua tháng, năm', () => {
    expect(addDays('2026-10-01', -1)).toBe('2026-09-30');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('ngày cut-off từ tên file (BR-15e, AC-03.06)', () => {
  it('"On Hand (Cut off 06h 061026)" → D 2026-10-06, C 2026-10-05', () => {
    expect(cutoffFromFileName('On Hand (Cut off 06h 061026).xlsx')).toEqual({
      cutoffDate: '2026-10-06',
      snapshotDate: '2026-10-05',
    });
  });

  it('ngày đầu tháng → ngày chốt là cuối tháng trước', () => {
    expect(cutoffFromFileName('PO Pending (Cut off 06h 011026).xlsx')?.snapshotDate).toBe('2026-09-30');
  });

  it('không có ngày, ngày không có thật → null', () => {
    expect(cutoffFromFileName('On Hand.xlsx')).toBeNull();
    expect(cutoffFromFileName('On Hand (Cut off 06h 310226).xlsx')).toBeNull();
    expect(cutoffFromFileName('On Hand (Cut off 06h 0610261).xlsx')).toBeNull();
  });
});

describe('roundKg (Q-023: làm tròn thường)', () => {
  it('0,5 trở lên làm tròn lên', () => {
    expect(roundKg(646.431)).toBe(646);
    expect(roundKg(90003.5)).toBe(90004);
    expect(roundKg(0.499)).toBe(0);
    expect(roundKg(-2.5)).toBe(-3);
    expect(Object.is(roundKg(-0.2), 0)).toBe(true);
  });
});
