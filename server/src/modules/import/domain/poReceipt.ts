// Quy tắc dòng PO receipt (BR-01a, BR-18, BR-18a, BR-21, BR-22a, DM-13). Hàm thuần.
// NCC phải có sẵn trong danh mục (file không có Group để tạo mới — quyết định 3 của TASK-010).
import type { DateRange } from './dates.js';
import { roundKg } from './quantity.js';
import type { ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

const MAX_LENGTH = { number: 30 };

/** Một dòng đã đọc từ sheet POR. */
export interface PoReceiptRow {
  sheet: string;
  row: number;
  warehouse: string;
  vendorCode: string;
  poNumber: string;
  receiptNumber: string;
  /** "Date Delivery", YYYY-MM-DD. */
  inventoryDate: string;
  materialCode: string;
  unit: string;
  quantity: number;
  /** Cột PAG đã đọc thành chuỗi; 0 hoặc rỗng → null (parser). */
  pagNumber: string | null;
}

export interface PoReceiptRecord {
  receiptNumber: string;
  poNumber: string;
  pagNumber: string | null;
  factoryId: number;
  supplierCode: string;
  materialId: number;
  inventoryDate: string;
  receivedQtyKg: number;
}

/** Khóa phiếu nhập (số POR viết hoa, MaterialID), như UQ_POR_Key. */
export const receiptKey = (receiptNumber: string, materialId: number) => `${receiptNumber.toUpperCase()}|${materialId}`;

export interface PoReceiptResolution {
  records: PoReceiptRecord[];
  errors: RowIssue[];
}

/**
 * @param range khoảng ngày của tên file; null khi tên file sai (đã báo lỗi cấp file, bỏ kiểm ngày từng dòng).
 * @param existingSupplierCodes mã NCC đã có trong danh mục (viết hoa).
 * @param storedDates phiếu đã lưu: `receiptKey(số POR, MaterialID)` → ngày nhận. Phiếu đã có ở ngày ngoài khoảng của file
 *   → lỗi dòng (Q-024): BR-18 chỉ thay các ngày trong khoảng, ghi tiếp sẽ trùng khóa.
 */
export function resolvePoReceiptRows(
  rows: PoReceiptRow[],
  ref: ReferenceData,
  existingSupplierCodes: ReadonlySet<string>,
  range: DateRange | null,
  storedDates: ReadonlyMap<string, string> = new Map(),
): PoReceiptResolution {
  const records: PoReceiptRecord[] = [];
  const errors: RowIssue[] = [];
  const seen = new Map<string, number>();

  for (const r of rows) {
    const at = { sheet: r.sheet, row: r.row };
    let ok = true;
    const fail = (column: string, message: string) => {
      errors.push({ ...at, column, message });
      ok = false;
    };

    const factoryId = ref.factoryIdByWarehouse.get(r.warehouse.toUpperCase());
    if (factoryId === undefined) fail('WH', `Mã kho "${r.warehouse}" không có trong danh mục nhà máy`);
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) fail('Code RM', `Mã NL "${r.materialCode}" không có trong danh mục`);
    if (!existingSupplierCodes.has(r.vendorCode.toUpperCase())) {
      fail('Code Vendor', `NCC "${r.vendorCode}" chưa có trong danh mục (file POR không có Group để tạo mới; nạp Master hoặc PO Pending trước)`);
    }
    if (r.unit.trim().toLowerCase() !== 'kg') fail('Unit', `Đơn vị "${r.unit}" không phải Kg`);
    if (r.quantity < 0) fail('Quantity / Số lượng', `Số âm (${r.quantity}) không được nạp`);
    if (range && (r.inventoryDate < range.fromDate || r.inventoryDate > range.toDate)) {
      fail('Date Delivery', `Ngày ${r.inventoryDate} nằm ngoài khoảng ngày của tên file (${range.fromDate} – ${range.toDate})`);
    }
    for (const [column, value] of [['POR', r.receiptNumber], ['PO Number', r.poNumber], ['PAG', r.pagNumber]] as const) {
      if (value && value.length > MAX_LENGTH.number) fail(column, `Dài quá ${MAX_LENGTH.number} ký tự`);
    }
    if (!ok || factoryId === undefined || materialId === undefined) continue;

    const key = receiptKey(r.receiptNumber, materialId);
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, column: 'POR + Code RM', message: `Trùng với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);
    const stored = storedDates.get(key);
    if (range && stored && (stored < range.fromDate || stored > range.toDate)) {
      errors.push({
        ...at,
        column: 'POR + Code RM',
        message: `Phiếu ${r.receiptNumber} (NL ${r.materialCode}) đã có ở ngày ${stored}, ngoài khoảng ngày của file; không ghi đè được`,
      });
      continue;
    }

    records.push({
      receiptNumber: r.receiptNumber,
      poNumber: r.poNumber,
      pagNumber: r.pagNumber,
      factoryId,
      supplierCode: r.vendorCode,
      materialId,
      inventoryDate: r.inventoryDate,
      receivedQtyKg: roundKg(r.quantity),
    });
  }
  return { records, errors };
}
