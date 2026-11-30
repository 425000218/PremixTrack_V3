// Domain của luồng Chuyển hàng (F09, US-SUP-15; BR-71 → BR-73). G4: đáp án tính tay lấy từ AC-SUP-15.3, .5 → .11.
// Số liệu mẫu D: tồn khả dụng 5.000, tiêu hao 100 kg/ngày, Cảnh báo 15 ngày (mức giữ 1.500), SENT đi 300, TO Created đi 200 → trần 4.500, dư 3.000.
import { describe, expect, it } from 'vitest';
import {
  checkManualTransfer,
  donorCapKg,
  hasNoStock,
  manualAuditContext,
  manualDonorFigures,
  needsBelowWarningConfirmation,
  parseManualBody,
  remainingAfterKg,
  warningReserveKg,
} from '../../src/modules/transfer-request/domain/manualTransfer.js';
import type { DonorFacts } from '../../src/modules/transfer-request/domain/transferSuggestion.js';

const D = (over: Partial<DonorFacts> = {}): DonorFacts => ({
  factoryId: 2,
  factoryCode: 'D',
  factoryName: 'Nhà máy D',
  hasStock: true,
  level: 'BALANCED',
  availableKg: 5000,
  dailyKgExact: 100,
  warningDays: 15,
  sentOutKg: 300,
  plannedOutKg: 200,
  ...over,
});
const plain = (availableKg: number, dailyKgExact = 100) => D({ availableKg, dailyKgExact, sentOutKg: 0, plannedOutKg: 0 });
const R = () => plain(500);
const fieldsOf = (r: ReturnType<typeof checkManualTransfer>) => (r.ok ? {} : Object.fromEntries(r.errors.map((e) => [e.field, e.message])));

describe('Trần BR-72 (AC-SUP-15.3, .5, .7, .11)', () => {
  it('AC-SUP-15.7: số liệu mẫu → trần 5.000 − 300 − 200 = 4.500', () => {
    expect(donorCapKg(D())).toBe(4500);
  });

  it.each([
    ['phần lẻ bị bỏ: 5.000,75 − 500 = 4.500,75 → 4.500', 5000.75, 300, 200, 4500],
    ['giữ chỗ hết: 400 − 300 − 100 = 0', 400, 300, 100, 0],
    ['giữ chỗ vượt tồn: 400 − 500 = −100 → 0, không âm', 400, 500, 0, 0],
  ])('AC-SUP-15.7: %s', (_name, availableKg, sentOutKg, plannedOutKg, cap) => {
    expect(donorCapKg(D({ availableKg, sentOutKg, plannedOutKg }))).toBe(cap);
  });

  it('AC-SUP-15.7: sai số dấu phẩy động không làm mất 1 kg (0,1 + 0,2 giữ chỗ trên tồn 1.000,3 → 1.000)', () => {
    expect(donorCapKg(D({ availableKg: 1000.3, sentOutKg: 0.1, plannedOutKg: 0.2 }))).toBe(1000);
  });

  it('AC-SUP-15.11: không có số tồn ở ngày chốt → trần 0 dù có số khả dụng', () => {
    expect(donorCapKg(D({ hasStock: false }))).toBe(0);
  });

  it.each([
    ['Nguy cấp', 500, 100, 500, 0],
    ['Cảnh báo', 1000, 100, 1000, 0],
    ['Cân đối', 2000, 100, 2000, 500],
    ['Tồn cao', 9000, 100, 9000, 7500],
    ['Không nhu cầu', 800, 0, 800, 800],
  ])('AC-SUP-15.3: mức %s, tồn %d, tiêu hao %d → trần %d, dư %d', (_level, available, daily, cap, surplus) => {
    expect(manualDonorFigures(plain(available, daily))).toMatchObject({ capKg: cap, surplusKg: surplus });
  });
});

describe('Nhãn chưa có tồn của nhà máy nhận (BR-71, AC-SUP-15.26)', () => {
  it.each([
    ['không có số tồn ở ngày chốt', D({ hasStock: false, availableKg: 0 }), true],
    ['có dòng tồn nhưng tồn khả dụng 0', D({ availableKg: 0 }), true],
    ['tồn khả dụng âm (bị chặn quá tồn)', D({ availableKg: -20 }), true],
    ['còn 1 kg', D({ availableKg: 1 }), false],
    ['số liệu mẫu 5.000 kg', D(), false],
  ])('AC-SUP-15.26: %s → noStock = %s', (_name, donor, expected) => {
    expect(hasNoStock(donor)).toBe(expected);
    expect(manualDonorFigures(donor).noStock).toBe(expected);
  });
});

describe('Mức giữ và xác nhận BR-73 (AC-SUP-15.5, .6, .8, .9, .10)', () => {
  it('AC-SUP-15.10: 3.000 kg còn 1.500 = mức giữ → không phải xác nhận', () => {
    expect(warningReserveKg(D())).toBe(1500);
    expect(remainingAfterKg(D(), 3000)).toBe(1500);
    expect(needsBelowWarningConfirmation(D(), 3000)).toBe(false);
    expect(checkManualTransfer(D(), 3000, false)).toMatchObject({ ok: true, impact: { remainingKg: 1500, belowWarning: false } });
  });

  it('AC-SUP-15.8: 3.001 kg thiếu cờ → từ chối kèm số kg 3.001, còn lại 1.499, mức giữ 1.500, trần 4.500', () => {
    const result = checkManualTransfer(D(), 3001, false);
    expect(result.ok).toBe(false);
    expect(fieldsOf(result)).toMatchObject({ requestedQtyKg: '3001', remainingKg: '1499', warningReserveKg: '1500', capKg: '4500' });
    expect(fieldsOf(result)).toHaveProperty('confirmBelowWarning');
  });

  it('AC-SUP-15.9: 3.001 kg có cờ → hợp lệ, ghi nhận đã xác nhận', () => {
    expect(checkManualTransfer(D(), 3001, true)).toEqual({ ok: true, impact: { requestedQtyKg: 3001, remainingKg: 1499, warningReserveKg: 1500, capKg: 4500, belowWarning: true } });
  });

  it('AC-SUP-15.5: đúng trần 4.500 kg có cờ → hợp lệ, còn lại 0; thiếu cờ → phải xác nhận', () => {
    expect(checkManualTransfer(D(), 4500, true)).toMatchObject({ ok: true, impact: { remainingKg: 0 } });
    expect(fieldsOf(checkManualTransfer(D(), 4500, false))).toHaveProperty('confirmBelowWarning');
  });

  it('AC-SUP-15.5: 1 kg tạo được, không phải xác nhận', () => {
    expect(checkManualTransfer(D(), 1, false)).toMatchObject({ ok: true, impact: { remainingKg: 4499, belowWarning: false } });
  });

  it('AC-SUP-15.6: 4.501 kg bị từ chối kể cả có cờ, nêu tối đa 4.500 kg', () => {
    for (const confirmed of [false, true]) {
      const fields = fieldsOf(checkManualTransfer(D(), 4501, confirmed));
      expect(fields.maxKg).toBe('4500');
      expect(fields.requestedQtyKg).toContain('tối đa 4500 kg');
      expect(fields).not.toHaveProperty('confirmBelowWarning');
    }
  });

  it('AC-SUP-15.10: tồn 5.000,75: 3.000 kg còn 1.500,75 không phải xác nhận; 3.001 kg còn 1.499,75 phải xác nhận', () => {
    const d = D({ availableKg: 5000.75 });
    expect(remainingAfterKg(d, 3000)).toBe(1500.75);
    expect(needsBelowWarningConfirmation(d, 3000)).toBe(false);
    expect(remainingAfterKg(d, 3001)).toBe(1499.75);
    expect(needsBelowWarningConfirmation(d, 3001)).toBe(true);
  });

  it('AC-SUP-15.10: nhà máy cho đã dưới mức giữ: chuyển 1 kg còn 499 < 1.500 → phải xác nhận', () => {
    expect(remainingAfterKg(R(), 1)).toBe(499);
    expect(needsBelowWarningConfirmation(R(), 1)).toBe(true);
  });

  it('AC-SUP-15.10: Không nhu cầu tồn 800: chuyển 800 kg còn 0, mức giữ 0 → không phải xác nhận; 801 kg vượt trần', () => {
    const noDemand = D({ level: 'NO_DEMAND', availableKg: 800, dailyKgExact: 0, sentOutKg: 0, plannedOutKg: 0 });
    expect(warningReserveKg(noDemand)).toBe(0);
    expect(checkManualTransfer(noDemand, 800, false)).toMatchObject({ ok: true, impact: { remainingKg: 0, warningReserveKg: 0, belowWarning: false } });
    expect(fieldsOf(checkManualTransfer(noDemand, 801, true)).maxKg).toBe('800');
  });

  it('AC-SUP-15.11: trần 0 → 1 kg bị từ chối, tối đa 0 kg', () => {
    expect(fieldsOf(checkManualTransfer(D({ hasStock: false }), 1, true)).maxKg).toBe('0');
  });

  it('AC-SUP-15.9: ngữ cảnh nhật ký là JSON, dưới 400 ký tự kể cả số lớn nhất', () => {
    const text = manualAuditContext('OUT', 2_000_000_000, { requestedQtyKg: 999_999_999, remainingKg: 999_999_999.99, warningReserveKg: 999_999_999.99, capKg: 999_999_999, belowWarning: true });
    expect(text.length).toBeLessThan(400);
    expect(JSON.parse(text)).toMatchObject({ flow: 'MANUAL', direction: 'OUT', belowWarningConfirmed: true });
  });
});

describe('Dữ liệu vào (AC-SUP-15.1, .2, .14)', () => {
  const TODAY = '2026-11-21';
  const NEED = '2026-11-23';
  const body = (over: Record<string, unknown> = {}) => ({ factoryId: 1, partnerFactoryId: 2, direction: 'OUT', materialId: 9, requestedQtyKg: 600, ...over });
  const parse = (over: Record<string, unknown> = {}) => parseManualBody(body(over), TODAY, NEED);
  const fields = (over: Record<string, unknown>) => {
    const r = parse(over);
    return 'errors' in r ? r.errors.map((e) => e.field) : [];
  };

  it('AC-SUP-15.1: chiều OUT: nhà máy đang xem là bên cho, ngày cần mặc định', () => {
    expect(parse()).toMatchObject({ direction: 'OUT', confirmBelowWarning: false, request: { fromFactoryId: 1, toFactoryId: 2, materialId: 9, requestedQtyKg: 600, needByDate: NEED } });
  });

  it('AC-SUP-15.2: chiều IN: nhà máy đang xem là bên nhận', () => {
    expect(parse({ direction: 'IN' })).toMatchObject({ request: { fromFactoryId: 2, toFactoryId: 1 } });
  });

  it.each([
    ['nhà máy còn lại trùng nhà máy đang xem', { partnerFactoryId: 1 }, 'partnerFactoryId'],
    ['chiều sai', { direction: 'SIDE' }, 'direction'],
    ['kg không nguyên', { requestedQtyKg: 10.5 }, 'requestedQtyKg'],
    ['kg bằng 0', { requestedQtyKg: 0 }, 'requestedQtyKg'],
    ['kg âm', { requestedQtyKg: -1 }, 'requestedQtyKg'],
    ['ngày cần trước hôm nay', { needByDate: '2026-11-20' }, 'needByDate'],
    ['cờ xác nhận là chuỗi', { confirmBelowWarning: 'true' }, 'confirmBelowWarning'],
    ['cờ xác nhận là số', { confirmBelowWarning: 1 }, 'confirmBelowWarning'],
    ['trường lạ', { capKg: 99999 }, 'capKg'],
  ])('AC-SUP-15.14: %s → lỗi đúng trường', (_name, over, field) => {
    expect(fields(over)).toContain(field);
  });

  it('AC-SUP-15.14: ngày cần đúng hôm nay hợp lệ', () => {
    expect(parse({ needByDate: TODAY })).toMatchObject({ request: { needByDate: TODAY } });
  });
});
