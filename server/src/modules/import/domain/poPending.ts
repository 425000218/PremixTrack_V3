// Quy tắc dòng PO Pending (BR-01a, BR-19, BR-19b, BR-21, BR-22a, Q-013, DM-08, DM-12). Hàm thuần.
// Dòng tham chiếu NCC bằng mã; ID của NCC (kể cả NCC mới tạo) do tầng ghi tra trong transaction.
import { supplierTypeFromGroup, type SupplierType } from './masterData.js';
import { roundKg } from './quantity.js';
import type { ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

/** Loại chứng từ chỉ để lưu theo file ERP; vị thế gộp PO và PAG (BR-19b, TASK-024). */
export type DocType = 'PO' | 'PAG';

/** Độ dài tối đa theo cột của fact_PO_Pending, dim_Supplier. */
const MAX_LENGTH = { poNumber: 30, lineStatus: 20, supplierCode: 20, supplierName: 250, vendorGroup: 20, poNote: 1000 };

/** Một dòng đã đọc từ sheet FINISH PENDING. */
export interface PoPendingRow {
  sheet: string;
  row: number;
  warehouse: string;
  vendorCode: string;
  vendorName: string | null;
  vendorGroup: string | null;
  poNumber: string;
  materialCode: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  /** YYYY-MM-DD; null khi ô trống. */
  deliveryDate: string | null;
  lineStatus: string | null;
  notePoHd: string | null;
  poNotes: string | null;
}

export interface PoPendingRecord {
  factoryId: number;
  supplierCode: string;
  docType: DocType;
  poNumber: string;
  materialId: number;
  orderedQtyKg: number;
  receivedQtyKg: number;
  remainingQtyKg: number;
  deliveryDate: string | null;
  lineStatus: string | null;
  poNote: string | null;
}

/** NCC có trong file mà chưa có trong danh mục: được tự tạo (BR-21). */
export interface NewSupplier {
  supplierCode: string;
  supplierName: string;
  vendorGroup: string;
  supplierType: SupplierType;
}

export interface PoPendingResolution {
  records: PoPendingRecord[];
  newSuppliers: NewSupplier[];
  errors: RowIssue[];
}

/** Số chứng từ chứa "/PAG/" → hợp đồng khung, còn lại → PO (quyết định 1 của TASK-009). */
export function docTypeFromNumber(poNumber: string): DocType {
  return poNumber.toUpperCase().includes('/PAG/') ? 'PAG' : 'PO';
}

/** Ghép Note(PO-HD) và PO Notes, cắt ở 1000 ký tự. */
export function joinPoNote(notePoHd: string | null, poNotes: string | null): string | null {
  const joined = [notePoHd, poNotes].filter((s): s is string => !!s).join('\n');
  return joined === '' ? null : joined.slice(0, MAX_LENGTH.poNote);
}

/**
 * @param existingSupplierCodes mã NCC đã có trong danh mục (viết hoa).
 */
export function resolvePoPendingRows(
  rows: PoPendingRow[],
  ref: ReferenceData,
  existingSupplierCodes: ReadonlySet<string>,
): PoPendingResolution {
  const records: PoPendingRecord[] = [];
  const newSuppliers = new Map<string, NewSupplier>();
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
    if (factoryId === undefined) fail('Warehouse', `Mã kho "${r.warehouse}" không có trong danh mục nhà máy`);
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) fail('Item number', `Mã NL "${r.materialCode}" không có trong danh mục`);
    if (r.unit.trim().toLowerCase() !== 'kg') fail('Unit', `Đơn vị "${r.unit}" không phải Kg`);
    if (r.orderedQty < 0) fail('Quantity', `Số âm (${r.orderedQty}) không được nạp`);
    if (r.receivedQty < 0) fail('Received/Release', `Số âm (${r.receivedQty}) không được nạp`);
    if (r.remainingQty < 0) fail('Deliver remainder', `Số âm (${r.remainingQty}) không được nạp`);
    if (r.poNumber.length > MAX_LENGTH.poNumber) fail('Purchase order/PAG', `Dài quá ${MAX_LENGTH.poNumber} ký tự`);
    if (r.lineStatus && r.lineStatus.length > MAX_LENGTH.lineStatus) fail('Line status', `Dài quá ${MAX_LENGTH.lineStatus} ký tự`);

    const supplierKey = r.vendorCode.toUpperCase();
    if (!existingSupplierCodes.has(supplierKey) && !newSuppliers.has(supplierKey)) {
      const created = newSupplierFrom(r, fail);
      if (created) newSuppliers.set(supplierKey, created);
    }
    if (!ok || factoryId === undefined || materialId === undefined) continue;

    const key = `${r.poNumber.toUpperCase()}|${materialId}|${r.deliveryDate ?? ''}`;
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, column: 'Purchase order/PAG + Item number + Delivery date', message: `Trùng với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);

    records.push({
      factoryId,
      supplierCode: r.vendorCode,
      docType: docTypeFromNumber(r.poNumber),
      poNumber: r.poNumber,
      materialId,
      orderedQtyKg: roundKg(r.orderedQty),
      receivedQtyKg: roundKg(r.receivedQty),
      remainingQtyKg: roundKg(r.remainingQty), // nguyên cột Deliver remainder (BR-19)
      deliveryDate: r.deliveryDate,
      lineStatus: r.lineStatus,
      poNote: joinPoNote(r.notePoHd, r.poNotes),
    });
  }
  return { records, newSuppliers: [...newSuppliers.values()], errors };
}

/** NCC mới từ Vendor account, VENDOR_NAME, Group; thiếu hoặc sai → lỗi dòng, trả null. */
function newSupplierFrom(r: PoPendingRow, fail: (column: string, message: string) => void): NewSupplier | null {
  const { vendorCode, vendorName, vendorGroup } = r;
  const supplierType = vendorGroup ? supplierTypeFromGroup(vendorGroup) : null;
  const problems: [string, string][] = [];
  if (vendorCode.length > MAX_LENGTH.supplierCode) problems.push(['Vendor account', `Dài quá ${MAX_LENGTH.supplierCode} ký tự`]);
  if (!vendorName) problems.push(['VENDOR_NAME', `NCC "${vendorCode}" chưa có trong danh mục, cần tên để tạo mới`]);
  else if (vendorName.length > MAX_LENGTH.supplierName) problems.push(['VENDOR_NAME', `Dài quá ${MAX_LENGTH.supplierName} ký tự`]);
  if (!vendorGroup || supplierType === null || vendorGroup.length > MAX_LENGTH.vendorGroup) {
    problems.push(['Group', `NCC "${vendorCode}" chưa có trong danh mục: Group "${vendorGroup ?? ''}" phải bắt đầu bằng LOC_ hoặc FOR_`]);
  }
  problems.forEach(([column, message]) => fail(column, message));
  if (problems.length > 0) return null;
  return { supplierCode: vendorCode, supplierName: vendorName!, vendorGroup: vendorGroup!, supplierType: supplierType! };
}
