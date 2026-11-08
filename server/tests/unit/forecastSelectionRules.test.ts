// Domain quy tắc chọn file chốt dự báo (BR-55, BR-57; Q-070, Q-074): đáp án tính tay. Ngày chốt mới nhất C = 2026-10-25.
import { describe, expect, it } from 'vitest';
import { checkNewSelection, isSelectable, usageOfVersion, usageReferenceDate } from '../../src/modules/import/domain/forecastSelectionRules.js';

const C = '2026-10-25';

describe('AC-SUP-11.1: ngày tham chiếu để hiện cột "Đang dùng"', () => {
  it.each([
    ['2026-10-01', '2026-10-25'], // tháng của ngày chốt mới nhất: chính C
    ['2026-09-01', '2026-09-30'], // tháng đã qua: ngày cuối tháng
    ['2026-11-01', '2026-11-01'], // tháng sau: ngày đầu tháng
    ['2026-02-01', '2026-02-28'],
  ])('tháng %s → %s', (month, expected) => {
    expect(usageReferenceDate(month, C)).toBe(expected);
  });
});

describe('AC-SUP-11.1: cột "Đang dùng" (usageOfVersion) dùng đúng hàm chọn dự báo của vị thế', () => {
  const versions = [
    { periodMonth: '2026-10-01', factoryId: 2, versionDate: '2026-10-02' },
    { periodMonth: '2026-10-01', factoryId: 2, versionDate: '2026-10-16' },
    { periodMonth: '2026-10-01', factoryId: 2, versionDate: '2026-10-20' },
    { periodMonth: '2026-11-01', factoryId: 2, versionDate: '2026-11-06' },
  ];
  const row = (versionDate: string, periodMonth = '2026-10-01') => ({ periodMonth, factoryId: 2, versionDate });

  it('mặc định: chỉ version lớn nhất ≤ C là DEFAULT', () => {
    expect(usageOfVersion(row('2026-10-20'), C, versions, [])).toBe('DEFAULT');
    expect(usageOfVersion(row('2026-10-16'), C, versions, [])).toBeNull();
    expect(usageOfVersion(row('2026-10-02'), C, versions, [])).toBeNull();
  });

  it('đã chọn: version được chọn là SELECTED, mặc định hết đang dùng', () => {
    const selections = [{ periodMonth: '2026-10-01', selectionId: 1, factoryId: 2, versionDate: '2026-10-02', effectiveDate: '2026-10-22' }];
    expect(usageOfVersion(row('2026-10-02'), C, versions, selections)).toBe('SELECTED');
    expect(usageOfVersion(row('2026-10-20'), C, versions, selections)).toBeNull();
  });

  it('lựa chọn của tháng khác hoặc nhà máy khác không ảnh hưởng', () => {
    const selections = [{ periodMonth: '2026-11-01', selectionId: 1, factoryId: 2, versionDate: '2026-11-06', effectiveDate: '2026-11-01' }];
    expect(usageOfVersion(row('2026-10-20'), C, versions, selections)).toBe('DEFAULT');
    expect(usageOfVersion({ periodMonth: '2026-10-01', factoryId: 1, versionDate: '2026-10-20' }, C, versions, [])).toBeNull();
  });

  it('tháng sau: version ngày 06/11 chưa tới ngày 1 của tháng thì tính ở ngày đầu tháng (06/11 > 01/11 nên chưa dùng)', () => {
    expect(usageOfVersion(row('2026-11-06', '2026-11-01'), C, versions, [])).toBeNull();
  });

  it('chưa nạp ngày chốt nào → null', () => {
    expect(usageOfVersion(row('2026-10-20'), null, versions, [])).toBeNull();
  });
});

describe('AC-SUP-11.6: selectable (Q-070, Q-074)', () => {
  it.each([
    ['2026-10-01', '2026-10-20', true],
    ['2026-11-01', '2026-10-25', true], // tháng sau, ngày bản = C
    ['2026-11-01', '2026-11-06', false], // ngày bản sau ngày chốt mới nhất
    ['2026-09-01', '2026-09-09', false], // tháng đã qua
    ['2026-12-01', '2026-10-25', false], // quá tháng sau
  ])('tháng %s, ngày bản %s → %s', (month, version, expected) => {
    expect(isSelectable(month, version, C)).toBe(expected);
  });
  it('chưa nạp ngày chốt nào → false', () => expect(isSelectable('2026-10-01', '2026-10-02', null)).toBe(false));
});

describe('AC-SUP-11.2 và AC-SUP-11.5: checkNewSelection (BR-57)', () => {
  const sel = (over: Partial<{ periodMonth: string; versionDate: string | null; effectiveDate: string | null }> = {}) => ({
    periodMonth: '2026-10-01',
    versionDate: '2026-10-02' as string | null,
    effectiveDate: null as string | null,
    ...over,
  });

  it('ngày hiệu lực mặc định = max(ngày chốt mới nhất, ngày 1 của tháng)', () => {
    expect(checkNewSelection(sel(), C, null)).toEqual({ ok: { effectiveDate: '2026-10-25' } });
    expect(checkNewSelection(sel({ periodMonth: '2026-11-01' }), C, null)).toEqual({ ok: { effectiveDate: '2026-11-01' } });
  });

  it('ngày hiệu lực tự đặt: hợp lệ trong [lần chọn trước, ngày chốt mới nhất]', () => {
    expect(checkNewSelection(sel({ effectiveDate: '2026-10-20' }), C, { versionDate: null, effectiveDate: '2026-10-10' })).toEqual({ ok: { effectiveDate: '2026-10-20' } });
  });

  it('ngày hiệu lực sau ngày chốt mới nhất → lỗi (chặn ngày gõ nhầm về sau)', () => {
    const r = checkNewSelection(sel({ effectiveDate: '2026-10-28' }), C, null);
    expect(r).toMatchObject({ errors: [{ field: 'effectiveDate' }] });
  });

  it('ngày hiệu lực sớm hơn lần chọn trước → lỗi; ngoài tháng → lỗi', () => {
    expect(checkNewSelection(sel({ effectiveDate: '2026-10-05' }), C, { versionDate: '2026-10-16', effectiveDate: '2026-10-12' })).toMatchObject({ errors: [{ field: 'effectiveDate' }] });
    expect(checkNewSelection(sel({ effectiveDate: '2026-09-30' }), C, null)).toMatchObject({ errors: [{ field: 'effectiveDate' }] });
  });

  it('chỉ chọn tháng của ngày chốt mới nhất và tháng sau (Q-070)', () => {
    expect(checkNewSelection(sel({ periodMonth: '2026-09-01' }), C, null)).toMatchObject({ errors: [{ field: 'periodMonth' }] });
    expect(checkNewSelection(sel({ periodMonth: '2026-12-01' }), C, null)).toMatchObject({ errors: [{ field: 'periodMonth' }] });
  });

  it('chưa nạp ngày chốt nào → lỗi', () => {
    expect(checkNewSelection(sel(), null, null)).toMatchObject({ errors: [{ field: 'periodMonth' }] });
  });

  it('file có ngày bản sau ngày chốt mới nhất → conflict (Q-074)', () => {
    expect(checkNewSelection(sel({ periodMonth: '2026-11-01', versionDate: '2026-11-06' }), C, null)).toHaveProperty('conflict');
  });

  it('về mặc định: được khi đang có lựa chọn; conflict khi đang mặc định hoặc lần trước đã là "về mặc định"', () => {
    expect(checkNewSelection(sel({ versionDate: null }), C, { versionDate: '2026-10-02', effectiveDate: '2026-10-20' })).toEqual({ ok: { effectiveDate: '2026-10-25' } });
    expect(checkNewSelection(sel({ versionDate: null }), C, null)).toHaveProperty('conflict');
    expect(checkNewSelection(sel({ versionDate: null }), C, { versionDate: null, effectiveDate: '2026-10-20' })).toHaveProperty('conflict');
  });
});
