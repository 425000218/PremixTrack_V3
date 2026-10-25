// Test domain/transfer.ts: kiểm dòng TO khi nạp (BR-01a, BR-19a, BR-21, BR-22a, Q-003). Đáp án tính tay.
// (Tra cứu TO và trạng thái hiển thị là module `transfer`, test ở transferStatus.test.ts.)
import { describe, expect, it } from 'vitest';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';
import { resolveTransferRows, type TransferRow } from '../../src/modules/import/domain/transfer.js';

const ref: ReferenceData = {
  factoryIdByCode: new Map(),
  factoryIdByWarehouse: new Map([['BD1', 5], ['DN', 1]]),
  materialIdByCode: new Map([['3300150', 10], ['2300138', 11]]),
  plantItemPairs: new Set(),
};

const row = (r: number, over: Partial<TransferRow> = {}): TransferRow => ({
  sheet: 'Sheet1',
  row: r,
  transferNumber: 'TO-1',
  materialCode: '3300150',
  fromWarehouse: 'DN',
  toWarehouse: 'BD1',
  status: 'Shipped',
  shippedDate: '2026-10-01',
  receivedDate: null,
  qty: { transfer: 1000.4, shipped: 1000.4, received: 0, posted: 0, scrapped: 0.5 },
  ...over,
});

describe('resolveTransferRows', () => {
  it('dòng Shipped hợp lệ → bản ghi: tra kho đi/đến, NL; làm tròn kg (0,5 lên); chuẩn hóa chữ hoa/thường của trạng thái', () => {
    const r = resolveTransferRows([row(2, { status: 'shipped', fromWarehouse: 'dn' })], ref);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([
      {
        transferNumber: 'TO-1',
        materialId: 10,
        fromFactoryId: 1,
        toFactoryId: 5,
        status: 'Shipped',
        shippedDate: '2026-10-01',
        receivedDate: null,
        qty: { transfer: 1000, shipped: 1000, received: 0, posted: 0, scrapped: 1 },
      },
    ]);
  });

  it('dòng Received có ngày nhận ≥ ngày xuất → hợp lệ; Received thiếu ngày nhận → lỗi', () => {
    const ok = resolveTransferRows([row(2, { status: 'Received', receivedDate: '2026-10-03' })], ref);
    expect(ok.errors).toEqual([]);
    const bad = resolveTransferRows([row(2, { status: 'Received', receivedDate: null })], ref);
    expect(bad.errors).toEqual([{ sheet: 'Sheet1', row: 2, column: 'Received Date', message: 'TO đã Received phải có ngày nhận' }]);
  });

  it('ngày nhận trước ngày xuất → lỗi', () => {
    const r = resolveTransferRows([row(2, { status: 'Received', shippedDate: '2026-10-05', receivedDate: '2026-10-04' })], ref);
    expect(r.errors[0]).toMatchObject({ column: 'Received Date', message: 'Ngày nhận 2026-10-04 trước ngày xuất 2026-10-05' });
  });

  it('Q-003: kho ngoài danh mục nhà máy → lỗi dòng; kho đi trùng kho đến → lỗi', () => {
    const r = resolveTransferRows([row(2, { fromWarehouse: 'ZZ' }), row(3, { toWarehouse: 'XX' }), row(4, { toWarehouse: 'DN' })], ref);
    expect(r.records).toEqual([]);
    expect(r.errors.map((e) => `${e.row}|${e.column}|${e.message}`)).toEqual([
      '2|From Warehouse|Mã kho "ZZ" không có trong danh mục nhà máy',
      '3|To Warehouse|Mã kho "XX" không có trong danh mục nhà máy',
      '4|To Warehouse|Kho đi trùng kho đến',
    ]);
  });

  it('BR-21: mã NL lạ → lỗi dòng', () => {
    const r = resolveTransferRows([row(2, { materialCode: '999' })], ref);
    expect(r.errors).toEqual([{ sheet: 'Sheet1', row: 2, column: 'Item No', message: 'Mã NL "999" không có trong danh mục' }]);
  });

  it('trạng thái ngoài Created / Shipped / Received → lỗi; lượng âm → lỗi nêu tên cột', () => {
    const r = resolveTransferRows([row(2, { status: 'Posted' }), row(3, { qty: { transfer: 1, shipped: -2, received: 0, posted: 0, scrapped: 0 } })], ref);
    expect(r.errors.map((e) => `${e.row}|${e.column}|${e.message}`)).toEqual([
      '2|Transfer status|Trạng thái "Posted" phải là Created, Shipped hoặc Received',
      '3|Shipped Qty|Số âm (-2) không được nạp',
    ]);
  });

  it('BR-22a: trùng (số TO, NL) → lỗi nêu dòng đầu; cùng số TO khác NL không trùng', () => {
    const r = resolveTransferRows([row(2), row(3), row(4, { materialCode: '2300138' })], ref);
    expect(r.errors).toEqual([{ sheet: 'Sheet1', row: 3, column: 'Transfer Number + Item No', message: 'Trùng với dòng 2' }]);
    expect(r.records.map((x) => x.materialId)).toEqual([10, 11]);
  });

  it('số TO dài quá 30 ký tự → lỗi', () => {
    const r = resolveTransferRows([row(2, { transferNumber: 'T'.repeat(31) })], ref);
    expect(r.errors).toEqual([{ sheet: 'Sheet1', row: 2, column: 'Transfer Number', message: 'Dài quá 30 ký tự' }]);
  });
});
