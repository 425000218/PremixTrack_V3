// Parser PO receipt, sheet "POR" (PLAN-001 mục 2; AC-T10.01). Hàm thuần trên mảng dòng.
// Tiêu đề ở dòng 1; tên cột có chữ Việt và khoảng trắng hai đầu (dò theo tên đã trim). Cột giá, tiền bỏ qua (BR-01).
import { excelSerialToIsoDate } from '../../domain/dates.js';
import type { PoReceiptRow } from '../../domain/poReceipt.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type WorkbookRows } from './sheet-rows.js';

export const PO_RECEIPT_SHEET = 'POR';
const QTY = 'Quantity / Số lượng';
export const PO_RECEIPT_COLUMNS = ['WH', 'Code Vendor', 'PO Number', 'POR', 'Date Delivery', 'Code RM', 'Unit', QTY, 'PAG'] as const;

export interface PoReceiptParseResult {
  rows: PoReceiptRow[];
  issues: RowIssue[];
  totalRows: number;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = text(value);
  if (raw === null) return null; // lượng nhận bắt buộc
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Cột PAG: 0 hoặc rỗng → null (không có hợp đồng khung). */
function pagOf(value: unknown): string | null {
  const s = text(value);
  return s === null || s === '0' ? null : s;
}

export function parsePoReceipt(workbook: WorkbookRows): PoReceiptParseResult {
  const sheetKey = Object.keys(workbook).find((k) => k.trim().toUpperCase() === PO_RECEIPT_SHEET);
  const rows = sheetKey === undefined ? undefined : workbook[sheetKey];
  const header = rows ? findHeader(rows, PO_RECEIPT_COLUMNS) : null;
  if (!rows || !header) {
    return { rows: [], issues: [missingColumnsIssue(PO_RECEIPT_SHEET, rows, PO_RECEIPT_COLUMNS)], totalRows: 0 };
  }

  const out: PoReceiptRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    totalRows++;
    const at = { sheet: PO_RECEIPT_SHEET, row: i + 1 };
    let ok = true;
    const cell = (column: string) => cellOf(row, header, column);
    const fail = (column: string, message: string) => {
      issues.push({ ...at, column, message });
      ok = false;
    };
    const required = (column: string) => {
      const v = text(cell(column));
      if (v === null) fail(column, 'Ô bắt buộc đang trống');
      return v;
    };

    const warehouse = required('WH');
    const vendorCode = required('Code Vendor');
    const poNumber = required('PO Number');
    const receiptNumber = required('POR');
    const materialCode = required('Code RM');
    const unit = required('Unit');
    const quantity = toNumber(cell(QTY));
    if (quantity === null) fail(QTY, 'Phải là số');
    const rawDate = cell('Date Delivery');
    const inventoryDate = typeof rawDate === 'number' ? excelSerialToIsoDate(rawDate) : null;
    if (inventoryDate === null) fail('Date Delivery', 'Ngày không hợp lệ hoặc trống');

    if (!ok) continue;
    out.push({
      sheet: PO_RECEIPT_SHEET,
      row: at.row,
      warehouse: warehouse!,
      vendorCode: vendorCode!,
      poNumber: poNumber!,
      receiptNumber: receiptNumber!,
      inventoryDate: inventoryDate!,
      materialCode: materialCode!,
      unit: unit!,
      quantity: quantity!,
      pagNumber: pagOf(cell('PAG')),
    });
  }
  return { rows: out, issues, totalRows };
}
