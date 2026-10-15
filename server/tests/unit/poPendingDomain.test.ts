// Quy tắc dòng PO Pending: tra mã, NCC mới (AC-T9.02), làm tròn, ngày giao (AC-T9.03), trùng khóa, cảnh báo DocType.
import { describe, expect, it } from 'vitest';
import { docTypeFromNumber, joinPoNote, resolvePoPendingRows, type PoPendingRow } from '../../src/modules/import/domain/poPending.js';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';

const ref: ReferenceData = {
  factoryIdByCode: new Map(), factoryIdByWarehouse: new Map([['BD', 2]]),
  materialIdByCode: new Map([['2300138', 11], ['3300150', 12]]),
  plantItemPairs: new Set(['2|11']),
};
const existing = new Set(['VL00007']);

const row = (over: Partial<PoPendingRow> = {}): PoPendingRow => ({
  sheet: 'FINISH PENDING',
  row: 2,
  warehouse: 'BD',
  vendorCode: 'VL00007',
  vendorName: 'Công ty A',
  vendorGroup: 'LOC_RM',
  poNumber: 'BD/PO/000014245',
  materialCode: '2300138',
  unit: 'Kg',
  orderedQty: 200000,
  receivedQty: 143913.4,
  remainingQty: 56086.5,
  deliveryDate: '2026-09-20',
  lineStatus: 'Open Order',
  notePoHd: 'HĐ 18',
  poNotes: null,
  ...over,
});

describe('docTypeFromNumber, joinPoNote', () => {
  it('/PAG/ → PAG, còn lại → PO', () => {
    expect(docTypeFromNumber('HQ/PAG/00012821')).toBe('PAG');
    expect(docTypeFromNumber('hq/pag/1')).toBe('PAG');
    expect(docTypeFromNumber('BD/PO/000014245')).toBe('PO');
  });

  it('ghép hai ghi chú, cắt 1000 ký tự; cả hai trống → null', () => {
    expect(joinPoNote('a', 'b')).toBe('a\nb');
    expect(joinPoNote(null, null)).toBeNull();
    expect(joinPoNote('x'.repeat(1200), null)).toHaveLength(1000);
  });
});

describe('resolvePoPendingRows', () => {
  it('dòng hợp lệ: làm tròn kg, RemainingQtyKg lấy Deliver remainder (AC-T9.03), không tạo NCC đã có', () => {
    const r = resolvePoPendingRows([row()], ref, existing);
    expect(r.errors).toEqual([]);
    expect(r.newSuppliers).toEqual([]);
    expect(r.records).toEqual([
      {
        factoryId: 2,
        supplierCode: 'VL00007',
        docType: 'PO',
        poNumber: 'BD/PO/000014245',
        materialId: 11,
        orderedQtyKg: 200000,
        receivedQtyKg: 143913,
        remainingQtyKg: 56087,
        deliveryDate: '2026-09-20',
        lineStatus: 'Open Order',
        poNote: 'HĐ 18',
      },
    ]);
  });

  it('NCC chưa có → tạo một lần, SupplierType theo tiền tố Group (AC-T9.02)', () => {
    const r = resolvePoPendingRows(
      [
        row({ vendorCode: 'VF00099', vendorName: 'Nhà NK', vendorGroup: 'FOR_NRM' }),
        row({ row: 3, vendorCode: 'vf00099', vendorName: 'Nhà NK', vendorGroup: 'FOR_NRM', materialCode: '3300150' }),
        row({ row: 4, vendorCode: 'VL00099', vendorName: 'Nhà nội', vendorGroup: 'LOC_NRM', deliveryDate: '2026-09-21' }),
      ],
      ref,
      existing,
    );
    expect(r.errors).toEqual([]);
    expect(r.newSuppliers).toEqual([
      { supplierCode: 'VF00099', supplierName: 'Nhà NK', vendorGroup: 'FOR_NRM', supplierType: 'IMPORT' },
      { supplierCode: 'VL00099', supplierName: 'Nhà nội', vendorGroup: 'LOC_NRM', supplierType: 'LOCAL' },
    ]);
    expect(r.records).toHaveLength(3);
  });

  it('NCC chưa có mà Group sai hoặc thiếu tên → lỗi dòng', () => {
    const r = resolvePoPendingRows([row({ vendorCode: 'VX1', vendorName: null, vendorGroup: 'ABC' })], ref, existing);
    expect(r.errors.map((e) => e.column)).toEqual(['VENDOR_NAME', 'Group']);
    expect(r.newSuppliers).toEqual([]);
  });

  it('mã kho, mã NL lạ, Unit khác Kg, số âm → lỗi dòng, không ghi dòng (BR-21, BR-22a)', () => {
    const r = resolvePoPendingRows(
      [row({ warehouse: 'XX', materialCode: '999', unit: 'Bao', receivedQty: -1, remainingQty: -2 })],
      ref,
      existing,
    );
    expect(r.errors.map((e) => e.column)).toEqual(['Warehouse', 'Item number', 'Unit', 'Received/Release', 'Deliver remainder']);
    expect(r.records).toEqual([]);
  });

  it('trùng (số chứng từ, NL, ngày giao) → lỗi; khác ngày giao → hợp lệ (Q-013)', () => {
    const r = resolvePoPendingRows([row(), row({ row: 3 }), row({ row: 4, deliveryDate: '2026-09-30' })], ref, existing);
    expect(r.errors).toEqual([
      { sheet: 'FINISH PENDING', row: 3, column: 'Purchase order/PAG + Item number + Delivery date', message: 'Trùng với dòng 2' },
    ]);
    expect(r.records).toHaveLength(2);
  });

  it('DocType theo số chứng từ (chỉ để lưu); Line status lệch không cảnh báo, vẫn nạp (BR-19b, TASK-024)', () => {
    const r = resolvePoPendingRows(
      [
        row({ poNumber: 'HQ/PAG/1', lineStatus: 'Effective' }),
        row({ row: 3, poNumber: 'HQ/PAG/2', lineStatus: 'Open Order' }),
        row({ row: 4, poNumber: 'BD/PO/3', lineStatus: 'Effective' }),
      ],
      ref,
      existing,
    );
    expect(r.errors).toEqual([]);
    expect(r.records.map((x) => x.docType)).toEqual(['PAG', 'PAG', 'PO']);
    expect(r).not.toHaveProperty('warnings');
  });
});
