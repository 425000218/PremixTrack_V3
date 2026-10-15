// Tuổi PO và "PO trễ hạn nhận" (BR-19c bản TASK-034, Q-047): tháng dương lịch đủ rồi số ngày lẻ (AC-T34.01, 02, 04).
import { describe, expect, it } from 'vitest';
import { addMonths, isPoLateReceipt, oldestLateAge, poAge, poAgeRefDate } from '../../src/modules/position/domain/poAge.js';

describe('poAge (BR-19c)', () => {
  it('tròn tháng và ngày lẻ', () => {
    expect(poAge('2026-07-03', '2026-10-03')).toEqual({ months: 3, days: 0 });
    expect(poAge('2026-07-03', '2026-10-05')).toEqual({ months: 3, days: 2 });
    expect(poAge('2026-07-05', '2026-10-05')).toEqual({ months: 3, days: 0 }); // AC-T34.01
    expect(poAge('2026-07-06', '2026-10-05')).toEqual({ months: 2, days: 29 });
    expect(poAge('2025-12-20', '2026-01-10')).toEqual({ months: 0, days: 21 }); // qua năm
    expect(poAge('2025-10-05', '2026-10-05')).toEqual({ months: 12, days: 0 });
  });

  it('cuối tháng: cộng tháng vào ngày không có ở tháng đích → ngày cuối tháng đích', () => {
    expect(addMonths('2026-05-31', 1)).toBe('2026-06-30');
    expect(addMonths('2025-11-30', 3)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29'); // năm nhuận
    expect(poAge('2026-05-31', '2026-08-30')).toEqual({ months: 2, days: 30 });
    expect(poAge('2026-05-31', '2026-08-31')).toEqual({ months: 3, days: 0 });
    expect(poAge('2025-11-30', '2026-02-28')).toEqual({ months: 3, days: 0 });
    expect(poAge('2026-06-30', '2026-07-30')).toEqual({ months: 1, days: 0 });
  });

  it('ngày tạo = mốc → 0 tháng 0 ngày; ngày tạo sau mốc → null', () => {
    expect(poAge('2026-10-05', '2026-10-05')).toEqual({ months: 0, days: 0 });
    expect(poAge('2026-10-06', '2026-10-05')).toBeNull();
  });
});

describe('PO trễ hạn nhận (BR-19c)', () => {
  const C = '2026-10-05';
  const line = (remainingKg: number, createdDate: string | null) => ({ remainingKg, createdDate });

  it('ngưỡng biên: 2 tháng 29 ngày không trễ, 3 tháng 0 ngày trễ', () => {
    expect(isPoLateReceipt(line(10, '2026-07-06'), C, 3)).toBe(false);
    expect(isPoLateReceipt(line(10, '2026-07-05'), C, 3)).toBe(true);
  });

  it('còn lại 0, không có ngày tạo, ngày tạo sau mốc → không trễ (AC-T34.04)', () => {
    expect(isPoLateReceipt(line(0, '2026-01-01'), C, 3)).toBe(false);
    expect(isPoLateReceipt(line(10, null), C, 3)).toBe(false);
    expect(isPoLateReceipt(line(10, '2026-11-01'), C, 3)).toBe(false);
  });

  it('tuổi của cặp = dòng trễ cũ nhất; không có dòng trễ → null (AC-T34.01)', () => {
    expect(oldestLateAge([line(10, '2026-07-06'), line(10, '2026-07-05')], C, 3)).toEqual({ months: 3, days: 0 });
    expect(oldestLateAge([line(10, '2026-06-01'), line(0, '2026-01-01'), line(10, '2026-07-05')], C, 3)).toEqual({ months: 4, days: 4 });
    expect(oldestLateAge([line(10, '2026-07-06'), line(10, null)], C, 3)).toBeNull();
  });

  it('mốc tính tuổi: SNAPSHOT → ngày chốt C, TODAY → hôm nay (AC-T34.03)', () => {
    expect(poAgeRefDate({ poAgeReference: 'SNAPSHOT' }, C, '2026-10-12')).toBe(C);
    expect(poAgeRefDate({ poAgeReference: 'TODAY' }, C, '2026-10-12')).toBe('2026-10-12');
    // Cùng dòng: tới C chưa trễ, tới hôm nay đã trễ
    expect(isPoLateReceipt(line(10, '2026-07-10'), poAgeRefDate({ poAgeReference: 'SNAPSHOT' }, C, '2026-10-12'), 3)).toBe(false);
    expect(isPoLateReceipt(line(10, '2026-07-10'), poAgeRefDate({ poAgeReference: 'TODAY' }, C, '2026-10-12'), 3)).toBe(true);
  });
});
