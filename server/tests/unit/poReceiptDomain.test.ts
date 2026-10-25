// Test domain/poReceipt.ts: kiểm dòng PO receipt (BR-18, BR-18a, BR-21, BR-22a, Q-024). Đáp án tính tay.
import { describe, expect, it } from 'vitest';
import { receiptRangeFromFileName } from '../../src/modules/import/domain/dates.js';
import { receiptKey, resolvePoReceiptRows, type PoReceiptRow } from '../../src/modules/import/domain/poReceipt.js';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';

const ref: ReferenceData = {
  factoryIdByCode: new Map(),
  factoryIdByWarehouse: new Map([['BD1', 5], ['DN', 1]]),
  materialIdByCode: new Map([['3300150', 10], ['2300138', 11]]),
  plantItemPairs: new Set(),
};
const suppliers = new Set(['V001', 'V002']);
const range = receiptRangeFromFileName('PO receipt 041026-051026.xlsx')!; // 2026-10-04 → 2026-10-05

const row = (r: number, over: Partial<PoReceiptRow> = {}): PoReceiptRow => ({
  sheet: 'POR',
  row: r,
  warehouse: 'BD1',
  vendorCode: 'v001',
  poNumber: 'BD/PO/1',
  receiptNumber: 'POR-1',
  inventoryDate: '2026-10-05',
  materialCode: '3300150',
  unit: 'Kg',
  quantity: 1000.4,
  pagNumber: null,
  ...over,
});

describe('resolvePoReceiptRows', () => {
  it('dòng hợp lệ → bản ghi: tra kho, NL, làm tròn kg; NCC tra theo mã (không phân biệt hoa thường)', () => {
    const r = resolvePoReceiptRows([row(2), row(3, { receiptNumber: 'POR-2', materialCode: '2300138', quantity: 24.5, pagNumber: 'PAG-9' })], ref, suppliers, range);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([
      { receiptNumber: 'POR-1', poNumber: 'BD/PO/1', pagNumber: null, factoryId: 5, supplierCode: 'v001', materialId: 10, inventoryDate: '2026-10-05', receivedQtyKg: 1000 },
      { receiptNumber: 'POR-2', poNumber: 'BD/PO/1', pagNumber: 'PAG-9', factoryId: 5, supplierCode: 'v001', materialId: 11, inventoryDate: '2026-10-05', receivedQtyKg: 25 },
    ]);
  });

  it('mã kho lạ, mã NL lạ → lỗi dòng (BR-21)', () => {
    const r = resolvePoReceiptRows([row(2, { warehouse: 'ZZ' }), row(3, { materialCode: '999' })], ref, suppliers, range);
    expect(r.records).toEqual([]);
    expect(r.errors.map((e) => `${e.row}|${e.column}`)).toEqual(['2|WH', '3|Code RM']);
  });

  it('NCC chưa có trong danh mục → lỗi (file POR không có Group để tạo mới)', () => {
    const r = resolvePoReceiptRows([row(2, { vendorCode: 'V999' })], ref, suppliers, range);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ row: 2, column: 'Code Vendor' });
    expect(r.errors[0].message).toContain('NCC "V999" chưa có trong danh mục');
  });

  it('BR-18a: đơn vị khác Kg, lượng âm → lỗi dòng', () => {
    const r = resolvePoReceiptRows([row(2, { unit: 'Bao' }), row(3, { quantity: -1 })], ref, suppliers, range);
    expect(r.errors.map((e) => `${e.row}|${e.column}|${e.message}`)).toEqual([
      '2|Unit|Đơn vị "Bao" không phải Kg',
      '3|Quantity / Số lượng|Số âm (-1) không được nạp',
    ]);
  });

  it('BR-18: ngày nhận ngoài khoảng ngày của tên file → lỗi dòng', () => {
    const r = resolvePoReceiptRows([row(2, { inventoryDate: '2026-10-06' }), row(3, { inventoryDate: '2026-10-03' })], ref, suppliers, range);
    expect(r.errors.map((e) => e.message)).toEqual([
      'Ngày 2026-10-06 nằm ngoài khoảng ngày của tên file (2026-10-04 – 2026-10-05)',
      'Ngày 2026-10-03 nằm ngoài khoảng ngày của tên file (2026-10-04 – 2026-10-05)',
    ]);
  });

  it('tên file sai (range null) → bỏ kiểm ngày từng dòng (lỗi tên file báo riêng ở Service)', () => {
    const r = resolvePoReceiptRows([row(2, { inventoryDate: '2030-01-01' })], ref, suppliers, null);
    expect(r.errors).toEqual([]);
    expect(r.records).toHaveLength(1);
  });

  it('BR-22a: trùng (số POR, NL) trong file → lỗi nêu dòng đầu; cùng POR khác NL không trùng', () => {
    const r = resolvePoReceiptRows([row(2), row(5), row(6, { materialCode: '2300138' })], ref, suppliers, range);
    expect(r.errors).toEqual([{ sheet: 'POR', row: 5, column: 'POR + Code RM', message: 'Trùng với dòng 2' }]);
    expect(r.records).toHaveLength(2);
  });

  it('Q-024: phiếu đã lưu ở ngày NGOÀI khoảng của file → lỗi, không ghi đè; ở ngày trong khoảng → được thay', () => {
    const stored = new Map([[receiptKey('POR-1', 10), '2026-09-30'], [receiptKey('POR-2', 10), '2026-10-04']]);
    const r = resolvePoReceiptRows([row(2), row(3, { receiptNumber: 'POR-2' })], ref, suppliers, range, stored);
    expect(r.records.map((x) => x.receiptNumber)).toEqual(['POR-2']);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].message).toBe('Phiếu POR-1 (NL 3300150) đã có ở ngày 2026-09-30, ngoài khoảng ngày của file; không ghi đè được');
  });

  it('số POR dài quá 30 ký tự → lỗi (độ dài cột)', () => {
    const r = resolvePoReceiptRows([row(2, { receiptNumber: 'P'.repeat(31) })], ref, suppliers, range);
    expect(r.errors).toEqual([{ sheet: 'POR', row: 2, column: 'POR', message: 'Dài quá 30 ký tự' }]);
  });
});

describe('receiptKey', () => {
  it('số POR viết hoa + MaterialID (như UQ_POR_Key)', () => {
    expect(receiptKey('por-1', 10)).toBe('POR-1|10');
  });
});
