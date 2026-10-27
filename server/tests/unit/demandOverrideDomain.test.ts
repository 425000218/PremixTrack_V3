// Domain nhu cầu tháng sửa tay (F04b, US-LOC-03; BR-05a, BR-05b): chọn dòng áp dụng (position/domain/demandOverride.ts) và quy tắc
// thêm dòng (demand-override/domain/overrideRules.ts). Hai file chép từ FE nên trước đây chưa có test riêng (G4): đáp án TÍNH TAY.
// Ngày chốt mới nhất L = 2026-10-23 (thứ Sáu), nên tháng sửa được là 10/2026 và 11/2026.
import { describe, expect, it } from 'vitest';
import {
  checkNewOverride,
  defaultEffectiveDate,
  editableMonths,
  parseMonth,
  parseNewOverride,
  type NewOverrideInput,
} from '../../src/modules/demand-override/domain/overrideRules.js';
import { isForecastNewer, latestOverride, monthOf, pickDemandOverride, type DemandOverrideLine } from '../../src/modules/position/domain/demandOverride.js';

const L = '2026-10-23';
const line = (overrideId: number, periodMonth: string, effectiveDate: string, demandKg: number | null): DemandOverrideLine => ({ overrideId, periodMonth, effectiveDate, demandKg });
const body = (extra: Record<string, unknown> = {}) => ({ factoryId: 4, materialId: 9, periodMonth: '2026-10', effectiveDate: null, demandKg: 5000, reason: 'Tăng ca đột xuất', ...extra });
const input = (extra: Partial<NewOverrideInput> = {}): NewOverrideInput => ({ factoryId: 4, materialId: 9, periodMonth: '2026-10-01', effectiveDate: null, demandKg: 5000, reason: 'Tăng ca', ...extra });
const fields = (r: { errors: { field?: string }[] }) => r.errors.map((e) => e.field);

describe('AC-LOC-03.4: pickDemandOverride — mỗi lần sửa hoặc bỏ là một dòng, dòng mới nhất tại C áp dụng (BR-05b)', () => {
  const rows = [line(1, '2026-10-01', '2026-10-02', 5000), line(2, '2026-10-01', '2026-10-10', 7000), line(3, '2026-10-01', '2026-10-23', null)];

  it('C = 05/10: chỉ dòng #1 (ngày áp dụng ≤ C) → 5.000 kg', () => expect(pickDemandOverride(rows, '2026-10-05')?.demandKg).toBe(5000));
  it('C = 15/10: dòng #2 (10/10) mới hơn #1 → 7.000 kg; dòng #3 (23/10) chưa tới', () => expect(pickDemandOverride(rows, '2026-10-15')?.demandKg).toBe(7000));
  it('C = 23/10: dòng #3 "bỏ sửa tay" mới nhất → không còn số sửa tay (dùng Forecast)', () => expect(pickDemandOverride(rows, '2026-10-23')).toBeNull());
  it('C = 01/10: chưa có dòng nào ≤ C → null', () => expect(pickDemandOverride(rows, '2026-10-01')).toBeNull());
  it('chỉ xét dòng của tháng chứa C: dòng tháng 11 không ảnh hưởng C = 23/10', () => {
    expect(pickDemandOverride([...rows.slice(0, 2), line(9, '2026-11-01', '2026-11-01', 100)], '2026-10-23')?.demandKg).toBe(7000);
  });
  it('cùng ngày áp dụng: dòng thêm sau (id lớn hơn) thắng — sửa hai lần trong một ngày', () => {
    const sameDay = [line(5, '2026-10-01', '2026-10-12', 3000), line(6, '2026-10-01', '2026-10-12', 4000)];
    expect(pickDemandOverride(sameDay, '2026-10-12')?.demandKg).toBe(4000);
    expect(latestOverride(sameDay)?.overrideId).toBe(6);
  });
  it('latestOverride: danh sách rỗng → null; một dòng → chính nó', () => {
    expect(latestOverride([])).toBeNull();
    expect(latestOverride([line(1, '2026-10-01', '2026-10-02', 5000)])?.overrideId).toBe(1);
  });
  it('monthOf: ngày 1 của tháng chứa ngày', () => expect(monthOf('2026-10-23')).toBe('2026-10-01'));
});

describe('AC-LOC-03.1: isForecastNewer — nhắc xem lại khi Forecast mới hơn số sửa tay (BR-05a)', () => {
  it('Forecast lập 20/10, số sửa tay áp dụng từ 15/10 → nhắc', () => expect(isForecastNewer('2026-10-15', '2026-10-20')).toBe(true));
  it('Forecast lập đúng ngày áp dụng → chưa nhắc (không mới hơn)', () => expect(isForecastNewer('2026-10-15', '2026-10-15')).toBe(false));
  it('chưa có Forecast → không nhắc', () => expect(isForecastNewer('2026-10-15', null)).toBe(false));
});

describe('AC-LOC-03.1: tháng sửa được và ngày áp dụng mặc định (BR-05b)', () => {
  it('ngày chốt mới nhất 23/10/2026 → sửa được 10/2026 và 11/2026', () => expect(editableMonths(L)).toEqual(['2026-10-01', '2026-11-01']));
  it('tháng 12 sang tháng 1 năm sau: ngày chốt 15/12/2026 → 12/2026 và 01/2027', () => expect(editableMonths('2026-12-15')).toEqual(['2026-12-01', '2027-01-01']));
  it('ngày áp dụng mặc định tháng của ngày chốt = ngày chốt mới nhất (23/10); tháng sau = ngày 1 (01/11)', () => {
    expect(defaultEffectiveDate(L, '2026-10-01')).toBe('2026-10-23');
    expect(defaultEffectiveDate(L, '2026-11-01')).toBe('2026-11-01');
  });
  it('parseMonth: YYYY-MM và YYYY-MM-01 hợp lệ; ngày khác 01, tháng 13, chữ → null', () => {
    expect(parseMonth('2026-10')).toBe('2026-10-01');
    expect(parseMonth('2026-10-01')).toBe('2026-10-01');
    expect(parseMonth('2026-10-05')).toBeNull();
    expect(parseMonth('2026-13')).toBeNull();
    expect(parseMonth('tháng 10')).toBeNull();
    expect(parseMonth(202610)).toBeNull();
  });
});

describe('parseNewOverride — kiểm body (US-LOC-03)', () => {
  it('AC-LOC-03.1: body hợp lệ → dữ liệu chuẩn hóa; lý do được cắt khoảng trắng; ngày áp dụng rỗng = mặc định', () => {
    const r = parseNewOverride(body({ reason: '  Tăng ca đột xuất  ' }));
    expect(r).toEqual({ input: { factoryId: 4, materialId: 9, periodMonth: '2026-10-01', effectiveDate: null, demandKg: 5000, reason: 'Tăng ca đột xuất' } });
  });
  it('AC-LOC-03.1: kg = 0 hợp lệ (nhu cầu 0 là một số sửa tay, khác "bỏ")', () => {
    expect('input' in parseNewOverride(body({ demandKg: 0 }))).toBe(true);
  });
  it('AC-LOC-03.1: demandKg null = bỏ sửa tay hợp lệ', () => {
    expect(parseNewOverride(body({ demandKg: null }))).toMatchObject({ input: { demandKg: null } });
  });
  it('AC-LOC-03.2: kg âm → lỗi trên demandKg', () => expect(fields(parseNewOverride(body({ demandKg: -1 })) as never)).toEqual(['demandKg']));
  it('AC-LOC-03.2: kg lẻ, chữ hoặc vượt trần → lỗi trên demandKg', () => {
    for (const demandKg of [10.5, '5000', 1_000_000_000]) expect(fields(parseNewOverride(body({ demandKg })) as never)).toEqual(['demandKg']);
  });
  it('AC-LOC-03.2: thiếu hẳn demandKg → lỗi (phải gửi null mới là bỏ)', () => {
    const { demandKg: _omit, ...rest } = body();
    expect(fields(parseNewOverride(rest) as never)).toEqual(['demandKg']);
  });
  it('AC-LOC-03.3: thiếu lý do, lý do rỗng hoặc toàn khoảng trắng → lỗi trên reason', () => {
    for (const reason of [undefined, '', '   ']) expect(fields(parseNewOverride(body({ reason })) as never)).toEqual(['reason']);
  });
  it('AC-LOC-03.3: lý do 250 ký tự hợp lệ, 251 ký tự lỗi', () => {
    expect('input' in parseNewOverride(body({ reason: 'a'.repeat(250) }))).toBe(true);
    expect(fields(parseNewOverride(body({ reason: 'a'.repeat(251) })) as never)).toEqual(['reason']);
  });
  it('tháng sai dạng, ngày áp dụng sai dạng, id không phải số nguyên dương, trường lạ → lỗi đúng trường', () => {
    const r = parseNewOverride(body({ periodMonth: '10/2026', effectiveDate: '23-10-2026', factoryId: 0, materialId: 1.5, thua: 1 })) as { errors: { field: string }[] };
    expect(r.errors.map((e) => e.field).sort()).toEqual(['effectiveDate', 'factoryId', 'materialId', 'periodMonth', 'thua']);
  });
});

describe('checkNewOverride — tháng, ngày áp dụng, thứ tự, bỏ sửa tay (BR-05b)', () => {
  it('AC-LOC-03.1: tháng của ngày chốt, bỏ trống ngày → ngày áp dụng = 23/10', () => {
    expect(checkNewOverride(input(), L, null)).toEqual({ ok: { effectiveDate: '2026-10-23' } });
  });
  it('AC-LOC-03.1: tháng sau, bỏ trống ngày → 01/11', () => {
    expect(checkNewOverride(input({ periodMonth: '2026-11-01' }), L, null)).toEqual({ ok: { effectiveDate: '2026-11-01' } });
  });
  it('AC-LOC-03.1: ngày áp dụng chọn trong khoảng (10/10 ≤ 23/10) hợp lệ', () => {
    expect(checkNewOverride(input({ effectiveDate: '2026-10-10' }), L, null)).toEqual({ ok: { effectiveDate: '2026-10-10' } });
  });
  it('tháng cũ (09/2026) chỉ xem, tháng sau nữa (12/2026) chưa sửa → lỗi periodMonth', () => {
    for (const periodMonth of ['2026-09-01', '2026-12-01']) {
      expect(fields(checkNewOverride(input({ periodMonth }), L, null) as never)).toEqual(['periodMonth']);
    }
  });
  it('chưa nạp ngày chốt nào → lỗi, không sửa được', () => expect(fields(checkNewOverride(input(), null, null) as never)).toEqual(['periodMonth']));
  it('ngày áp dụng ngoài tháng được sửa → lỗi effectiveDate', () => {
    expect(fields(checkNewOverride(input({ effectiveDate: '2026-11-01' }), L, null) as never)).toEqual(['effectiveDate']);
  });
  it('ngày áp dụng sau ngày chốt mới nhất (24/10) → lỗi; tháng sau chỉ được ngày 1 (02/11 lỗi)', () => {
    expect(fields(checkNewOverride(input({ effectiveDate: '2026-10-24' }), L, null) as never)).toEqual(['effectiveDate']);
    expect(fields(checkNewOverride(input({ periodMonth: '2026-11-01', effectiveDate: '2026-11-02' }), L, null) as never)).toEqual(['effectiveDate']);
  });
  it('AC-LOC-03.4: ngày áp dụng sớm hơn lần sửa gần nhất (12/10 < 15/10) → lỗi; bằng ngày đó thì hợp lệ (sửa lại cùng ngày)', () => {
    const latest = line(7, '2026-10-01', '2026-10-15', 6000);
    expect(fields(checkNewOverride(input({ effectiveDate: '2026-10-12' }), L, latest) as never)).toEqual(['effectiveDate']);
    expect(checkNewOverride(input({ effectiveDate: '2026-10-15' }), L, latest)).toEqual({ ok: { effectiveDate: '2026-10-15' } });
  });
  it('AC-LOC-03.4: bỏ sửa tay khi tháng có số sửa tay → hợp lệ (thành một dòng mới)', () => {
    expect(checkNewOverride(input({ demandKg: null }), L, line(7, '2026-10-01', '2026-10-15', 6000))).toEqual({ ok: { effectiveDate: '2026-10-23' } });
  });
  it('bỏ sửa tay khi tháng chưa có dòng nào hoặc dòng mới nhất đã là "bỏ" → 409 (không có gì để bỏ)', () => {
    expect(checkNewOverride(input({ demandKg: null }), L, null)).toHaveProperty('conflict');
    expect(checkNewOverride(input({ demandKg: null }), L, line(8, '2026-10-01', '2026-10-16', null))).toHaveProperty('conflict');
  });
});
