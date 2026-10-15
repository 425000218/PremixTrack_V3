// Quy tắc dòng điều chuyển nội bộ TO (BR-01a, BR-19a, BR-20a, BR-21, BR-22a, Q-003). Hàm thuần.
import { roundKg } from './quantity.js';
import type { ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

export type TransferStatus = 'Created' | 'Shipped' | 'Received';
const STATUSES: readonly TransferStatus[] = ['Created', 'Shipped', 'Received'];

/** Các cột số của file, theo đúng tên cột (đã trim). */
export const TRANSFER_QTY_COLUMNS = {
  transfer: 'Transfer Quantity',
  shipped: 'Shipped Qty',
  received: 'Received quantity',
  posted: 'Posted Qty to onhand',
  scrapped: 'Scrapped quantity',
} as const;

export type TransferQtyField = keyof typeof TRANSFER_QTY_COLUMNS;
export type TransferQuantities = Record<TransferQtyField, number>;

const MAX_LENGTH = { transferNumber: 30 };

/** Một dòng đã đọc từ sheet TO. */
export interface TransferRow {
  sheet: string;
  row: number;
  transferNumber: string;
  materialCode: string;
  fromWarehouse: string;
  toWarehouse: string;
  status: string;
  /** YYYY-MM-DD; null khi ô trống. */
  shippedDate: string | null;
  receivedDate: string | null;
  qty: TransferQuantities;
}

export interface TransferRecord {
  transferNumber: string;
  materialId: number;
  fromFactoryId: number;
  toFactoryId: number;
  status: TransferStatus;
  shippedDate: string | null;
  receivedDate: string | null;
  /** Đã làm tròn kg. */
  qty: TransferQuantities;
}

export interface TransferResolution {
  records: TransferRecord[];
  errors: RowIssue[];
}

export function resolveTransferRows(rows: TransferRow[], ref: ReferenceData): TransferResolution {
  const records: TransferRecord[] = [];
  const errors: RowIssue[] = [];
  const seen = new Map<string, number>();

  for (const r of rows) {
    const at = { sheet: r.sheet, row: r.row };
    let ok = true;
    const fail = (column: string, message: string) => {
      errors.push({ ...at, column, message });
      ok = false;
    };

    // Q-003: kho ngoài danh mục nhà máy → lỗi dòng
    const fromFactoryId = ref.factoryIdByWarehouse.get(r.fromWarehouse.toUpperCase());
    if (fromFactoryId === undefined) fail('From Warehouse', `Mã kho "${r.fromWarehouse}" không có trong danh mục nhà máy`);
    const toFactoryId = ref.factoryIdByWarehouse.get(r.toWarehouse.toUpperCase());
    if (toFactoryId === undefined) fail('To Warehouse', `Mã kho "${r.toWarehouse}" không có trong danh mục nhà máy`);
    if (fromFactoryId !== undefined && fromFactoryId === toFactoryId) fail('To Warehouse', 'Kho đi trùng kho đến');
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) fail('Item No', `Mã NL "${r.materialCode}" không có trong danh mục`);

    const status = STATUSES.find((s) => s.toLowerCase() === r.status.trim().toLowerCase());
    if (!status) fail('Transfer status', `Trạng thái "${r.status}" phải là Created, Shipped hoặc Received`);
    if (status === 'Received' && r.receivedDate === null) fail('Received Date', 'TO đã Received phải có ngày nhận');
    if (r.shippedDate && r.receivedDate && r.receivedDate < r.shippedDate) {
      fail('Received Date', `Ngày nhận ${r.receivedDate} trước ngày xuất ${r.shippedDate}`);
    }
    for (const field of Object.keys(TRANSFER_QTY_COLUMNS) as TransferQtyField[]) {
      if (r.qty[field] < 0) fail(TRANSFER_QTY_COLUMNS[field], `Số âm (${r.qty[field]}) không được nạp`);
    }
    if (r.transferNumber.length > MAX_LENGTH.transferNumber) fail('Transfer Number', `Dài quá ${MAX_LENGTH.transferNumber} ký tự`);
    if (!ok || fromFactoryId === undefined || toFactoryId === undefined || materialId === undefined || !status) continue;

    const key = `${r.transferNumber.toUpperCase()}|${materialId}`;
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, column: 'Transfer Number + Item No', message: `Trùng với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);

    const qty = Object.fromEntries(
      (Object.keys(r.qty) as TransferQtyField[]).map((f) => [f, roundKg(r.qty[f])]),
    ) as TransferQuantities;
    records.push({
      transferNumber: r.transferNumber,
      materialId,
      fromFactoryId,
      toFactoryId,
      status,
      shippedDate: r.shippedDate,
      receivedDate: r.receivedDate,
      qty,
    });
  }
  return { records, errors };
}
