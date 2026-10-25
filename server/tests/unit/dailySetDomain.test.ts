// Test domain/dailySet.ts: nhận loại file theo tên, đủ 5 loại (BR-17), cùng ngày chốt (BR-15e). Đáp án tính tay.
import { describe, expect, it } from 'vitest';
import { checkDailySetFiles, checkSameSnapshot, DAILY_SET_TYPES, dailySetTypeFromFileName } from '../../src/modules/import/domain/dailySet.js';

const f = (fileName: string) => ({ fileName });
const five = [
  'On Hand (Cut off 06h 061026).xlsx',
  'Inventory Movement Report 061026.xlsx',
  'PO Pending (Cut off 06h 061026).xlsx',
  'PO receipt 051026-051026.xlsx',
  'TransferOrderInquiryTmp_20261006.xlsx',
].map(f);

describe('dailySetTypeFromFileName', () => {
  it.each([
    ['On Hand (Cut off 06h 061026).xlsx', 'ONHAND'],
    ['  on hand (cut off 06h 061026).xlsx', 'ONHAND'],
    ['Inventory Movement Report 061026.xlsx', 'MOVEMENT'],
    ['PO Pending (Cut off 06h 061026).xlsx', 'PO_PENDING'],
    ['PO receipt 051026-051026.xlsx', 'POR'],
    ['TransferOrderInquiryTmp_20261006.xlsx', 'TRANSFER'],
    ['Transfer Order Inquiry.xlsx', 'TRANSFER'],
  ])('%s → %s', (name, type) => {
    expect(dailySetTypeFromFileName(name)).toBe(type);
  });

  it.each(['Master Data.xlsx', 'Bao cao.xlsx', 'Week 41 2026 RM usages 09102026.xlsx', 'Hand On.xlsx'])('%s → không thuộc bộ (null)', (name) => {
    expect(dailySetTypeFromFileName(name)).toBeNull();
  });

  it('thứ tự ghi cố định: ONHAND → MOVEMENT → PO_PENDING → POR → TRANSFER', () => {
    expect(DAILY_SET_TYPES).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']);
  });
});

describe('checkDailySetFiles', () => {
  it('đủ 5 loại, mỗi loại một file → không lỗi, byType đủ 5', () => {
    const r = checkDailySetFiles(five);
    expect(r.errors).toEqual([]);
    expect(Object.keys(r.byType).sort()).toEqual(['MOVEMENT', 'ONHAND', 'POR', 'PO_PENDING', 'TRANSFER']);
  });

  it('AC-SUP-04.2: chỉ 4 file → nêu đúng file thiếu (BR-17)', () => {
    const r = checkDailySetFiles(five.filter((x) => !x.fileName.startsWith('PO receipt')));
    expect(r.errors).toEqual(['Thiếu file PO receipt']);
    expect(r.byType.POR).toBeUndefined();
  });

  it('thiếu cả POR và PO Pending → hai lỗi, theo thứ tự ghi', () => {
    const r = checkDailySetFiles(five.filter((x) => !x.fileName.startsWith('PO ')));
    expect(r.errors).toEqual(['Thiếu file PO Pending', 'Thiếu file PO receipt']);
  });

  it('trùng loại → lỗi liệt kê tên file, loại đó không vào byType', () => {
    const r = checkDailySetFiles([...five, f('On Hand (Cut off 06h 071026).xlsx')]);
    expect(r.errors).toEqual(['Có 2 file On Hand: On Hand (Cut off 06h 061026).xlsx, On Hand (Cut off 06h 071026).xlsx']);
    expect(r.byType.ONHAND).toBeUndefined();
  });

  it('file lạ → lỗi nêu tên file, vẫn báo loại thiếu', () => {
    const r = checkDailySetFiles([...five.slice(1), f('Bao cao.xlsx')]);
    expect(r.errors).toEqual(['File "Bao cao.xlsx" không thuộc loại nào của bộ 5 file (tên file không đúng mẫu ERP)', 'Thiếu file On Hand']);
  });
});

describe('checkSameSnapshot', () => {
  it('cùng ngày chốt → trả ngày đó, không lỗi', () => {
    expect(checkSameSnapshot({ ONHAND: '2026-10-05', MOVEMENT: '2026-10-05', PO_PENDING: '2026-10-05', POR: '2026-10-05' })).toEqual({
      snapshotDate: '2026-10-05',
      errors: [],
    });
  });

  it('lệch ngày → lỗi kèm ngày từng loại; C lấy theo On Hand (AC-T13.03)', () => {
    const r = checkSameSnapshot({ ONHAND: '2026-10-05', MOVEMENT: '2026-10-06', POR: '2026-10-05' });
    expect(r.snapshotDate).toBe('2026-10-05');
    expect(r.errors).toEqual(['Các file không cùng ngày chốt (On Hand: 2026-10-05; Inventory Movement Report: 2026-10-06; PO receipt: 2026-10-05)']);
  });

  it('không On Hand → C theo loại đầu tiên có ngày; không loại nào có ngày → null', () => {
    expect(checkSameSnapshot({ POR: '2026-10-05', MOVEMENT: '2026-10-05' })).toEqual({ snapshotDate: '2026-10-05', errors: [] });
    expect(checkSameSnapshot({})).toEqual({ snapshotDate: null, errors: [] });
  });
});
