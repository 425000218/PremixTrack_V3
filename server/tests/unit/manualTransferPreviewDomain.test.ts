// Domain xem trước khi chuyển hàng (US-SUP-15, BR-83), đáp án tính tay theo "Số liệu mẫu" của US-SUP-15: ngày chốt 20/11/2026, ngưỡng 7 / 15 / 75 ngày;
// D: khả dụng 5.000 kg, 100 kg/ngày, đề nghị SENT đi 300, TO Created đi 200. R: khả dụng 500 kg, 100 kg/ngày.
import { describe, expect, it } from 'vitest';
import { previewTransfer, type PreviewFacts } from '../../src/modules/transfer-request/domain/manualPreview.js';
import { checkManualTransfer, needsBelowWarningConfirmation } from '../../src/modules/transfer-request/domain/manualTransfer.js';

const C = '2026-11-20';
const facts = (over: Partial<PreviewFacts> = {}): PreviewFacts => ({
  factoryId: 1,
  factoryCode: 'D',
  factoryName: 'Nhà máy D',
  hasStock: true,
  level: 'BALANCED',
  availableKg: 5000,
  dailyKgExact: 100,
  warningDays: 15,
  thresholds: { criticalDays: 7, warningDays: 15, overstockDays: 75 } as PreviewFacts['thresholds'],
  sentOutKg: 300,
  plannedOutKg: 200,
  ...over,
});
const D = facts();
const R = facts({ factoryId: 2, factoryCode: 'R', factoryName: null, availableKg: 500, sentOutKg: 0, plannedOutKg: 0 });

describe('Xem trước khi chuyển (BR-83)', () => {
  it('AC-SUP-15.30: chuyển 600 kg: D 5.000 → 3.900 kg, R 500 → 1.100 kg, đủ số ngày, ngày hết hàng, mức; đã hứa 500 kg', () => {
    const { donor, receiver } = previewTransfer(C, D, R, 600);
    expect(donor.current).toEqual({ kg: 5000, doi: 50, stockoutDate: '2027-01-09', level: 'BALANCED' });
    expect(donor.after).toEqual({ kg: 3900, doi: 39, stockoutDate: '2026-12-29', level: 'BALANCED' });
    expect(receiver.current).toEqual({ kg: 500, doi: 5, stockoutDate: '2026-11-25', level: 'CRITICAL' });
    expect(receiver.after).toEqual({ kg: 1100, doi: 11, stockoutDate: '2026-12-01', level: 'WARNING' });
    expect([donor.sentOutKg, donor.plannedOutKg, donor.committedKg]).toEqual([300, 200, 500]);
  });

  it.each([
    [3000, { kg: 1500, doi: 15, stockoutDate: '2026-12-05', level: 'BALANCED' }, false],
    [3001, { kg: 1499, doi: 15, stockoutDate: '2026-12-04', level: 'WARNING' }, true],
    [4500, { kg: 0, doi: 0, stockoutDate: '2026-11-20', level: 'CRITICAL' }, true],
  ])('AC-SUP-15.31: biên mức giữ, chuyển %i kg', (kg, after, confirm) => {
    expect(previewTransfer(C, D, R, kg).donor.after).toEqual(after);
    expect(needsBelowWarningConfirmation(D, kg)).toBe(confirm);
  });

  it('AC-SUP-15.34: kho NO_DEMAND vẫn có kg, không có số ngày và ngày hết hàng (BR-11)', () => {
    const { donor } = previewTransfer(C, facts({ dailyKgExact: 0 }), R, 600);
    expect(donor.current).toEqual({ kg: 5000, doi: null, stockoutDate: null, level: 'NO_DEMAND' });
    expect(donor.after).toEqual({ kg: 3900, doi: null, stockoutDate: null, level: 'NO_DEMAND' });
  });

  it('AC-SUP-15.34: kho nhận chưa có số tồn: hiện tại trống, sau khi chuyển tính từ 600 kg = 6,0 ngày', () => {
    const { receiver } = previewTransfer(C, D, facts({ ...R, hasStock: false, availableKg: 0 }), 600);
    expect(receiver.current).toBeNull();
    expect(receiver.after).toEqual({ kg: 600, doi: 6, stockoutDate: '2026-11-26', level: 'CRITICAL' });
  });

  it('AC-SUP-15.37: "còn lại" của D bằng đúng số ở bước xác nhận BR-73, kể cả số lẻ', () => {
    for (const donor of [D, facts({ availableKg: 5000.557, sentOutKg: 300.001 })]) {
      const check = checkManualTransfer(donor, 3001, true);
      expect(check.ok && previewTransfer(C, donor, R, 3001).donor.after.kg).toBe(check.ok && check.impact.remainingKg);
    }
  });

  it('AC-SUP-15.30: mức xếp theo tiêu hao/ngày chưa làm tròn và BR-09a: 1.250 ÷ (5.000/28) = 7 ngày, không thành Nguy cấp', () => {
    const receiver = facts({ ...R, availableKg: 650, dailyKgExact: 5000 / 28 });
    expect(previewTransfer(C, D, receiver, 600).receiver.after).toMatchObject({ kg: 1250, doi: 7, level: 'WARNING' });
  });
});
