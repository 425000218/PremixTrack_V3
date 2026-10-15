import { describe, expect, it } from 'vitest';
import { resolveOnHandRows, type OnHandRow } from '../../src/modules/import/domain/onHand.js';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';

const ref: ReferenceData = {
  factoryIdByCode: new Map(), factoryIdByWarehouse: new Map([['BD1', 5], ['DN', 1]]),
  materialIdByCode: new Map([['3300150', 10], ['2300138', 11]]),
  plantItemPairs: new Set(['5|10', '1|11']),
};

const row = (r: number, orgCode: string, materialCode: string, soh: number): OnHandRow => ({ sheet: 'SOH', row: r, orgCode, materialCode, soh });

describe('resolveOnHandRows', () => {
  it('tra mã theo mã kho (không phân biệt hoa thường), làm tròn kg', () => {
    const r = resolveOnHandRows([row(3, 'bd1', '3300150', 646.431), row(4, 'DN', '2300138', 0.5)], ref);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.records).toEqual([
      { factoryId: 5, materialId: 10, sohKg: 646 },
      { factoryId: 1, materialId: 11, sohKg: 1 },
    ]);
  });

  it('mã kho lạ, mã NL lạ → lỗi dòng (BR-21); SOH âm → lỗi (Q-005)', () => {
    const r = resolveOnHandRows([row(3, 'ZZ', '3300150', 1), row(4, 'BD1', '999', 1), row(5, 'BD1', '3300150', -1)], ref);
    expect(r.records).toEqual([]);
    expect(r.errors.map((e) => `${e.row}|${e.column}`)).toEqual(['3|ORG CODE', '4|ITEM CODE', '5|SOH']);
  });

  it('trùng cặp trong file → lỗi (BR-22a)', () => {
    const r = resolveOnHandRows([row(3, 'BD1', '3300150', 1), row(9, 'BD1', '3300150', 2)], ref);
    expect(r.errors).toEqual([{ sheet: 'SOH', row: 9, column: 'ORG CODE + ITEM CODE', message: 'Trùng với dòng 3' }]);
    expect(r.records).toHaveLength(1);
  });

  it('cặp không có trong Plant Items → cảnh báo, vẫn nạp (BR-21a)', () => {
    const r = resolveOnHandRows([row(3, 'DN', '3300150', 7)], ref);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([{ factoryId: 1, materialId: 10, sohKg: 7 }]);
    expect(r.warnings).toHaveLength(1);
  });
});
