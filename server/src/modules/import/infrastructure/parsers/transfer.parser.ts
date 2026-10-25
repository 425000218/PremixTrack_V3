// Parser TransferOrderInquiryTmp (TO), sheet "Sheet1" (PLAN-001 mục 2; AC-T11.01). Hàm thuần trên mảng dòng.
// Tiêu đề ở dòng 1; dò theo tên cột đã trim. Cột tài xế, hóa đơn… bỏ qua.
import { excelSerialToIsoDate } from '../../domain/dates.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { TRANSFER_QTY_COLUMNS, type TransferQtyField, type TransferQuantities, type TransferRow } from '../../domain/transfer.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type WorkbookRows } from './sheet-rows.js';

export const TRANSFER_SHEET = 'Sheet1';
export const TRANSFER_COLUMNS = [
  'Transfer Number',
  'Item No',
  'From Warehouse',
  'To Warehouse',
  'Transfer status',
  'Shipped Date',
  'Received Date',
  ...Object.values(TRANSFER_QTY_COLUMNS),
] as const;

export interface TransferParseResult {
  rows: TransferRow[];
  issues: RowIssue[];
  totalRows: number;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = text(value);
  if (raw === null) return 0; // ô số để trống = 0
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Ô ngày: số serial Excel → ngày; trống → null; khác → undefined (lỗi). */
function toDate(value: unknown): string | null | undefined {
  if (typeof value === 'number') return excelSerialToIsoDate(value) ?? undefined;
  return text(value) === null ? null : undefined;
}

export function parseTransfer(workbook: WorkbookRows): TransferParseResult {
  const sheetKey = Object.keys(workbook).find((k) => k.trim().toLowerCase() === TRANSFER_SHEET.toLowerCase());
  const rows = sheetKey === undefined ? undefined : workbook[sheetKey];
  const header = rows ? findHeader(rows, TRANSFER_COLUMNS) : null;
  if (!rows || !header) {
    return { rows: [], issues: [missingColumnsIssue(TRANSFER_SHEET, rows, TRANSFER_COLUMNS)], totalRows: 0 };
  }

  const out: TransferRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    totalRows++;
    const at = { sheet: TRANSFER_SHEET, row: i + 1 };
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

    const transferNumber = required('Transfer Number');
    const materialCode = required('Item No');
    const fromWarehouse = required('From Warehouse');
    const toWarehouse = required('To Warehouse');
    const status = required('Transfer status');
    const shippedDate = toDate(cell('Shipped Date'));
    if (shippedDate === undefined) fail('Shipped Date', 'Ngày không hợp lệ');
    const receivedDate = toDate(cell('Received Date'));
    if (receivedDate === undefined) fail('Received Date', 'Ngày không hợp lệ');
    const qty = {} as TransferQuantities;
    for (const [field, column] of Object.entries(TRANSFER_QTY_COLUMNS) as [TransferQtyField, string][]) {
      const n = toNumber(cell(column));
      if (n === null) fail(column, 'Phải là số');
      else qty[field] = n;
    }

    if (!ok) continue;
    out.push({
      sheet: TRANSFER_SHEET,
      row: at.row,
      transferNumber: transferNumber!,
      materialCode: materialCode!,
      fromWarehouse: fromWarehouse!,
      toWarehouse: toWarehouse!,
      status: status!,
      shippedDate: shippedDate as string | null,
      receivedDate: receivedDate as string | null,
      qty,
    });
  }
  return { rows: out, issues, totalRows };
}
