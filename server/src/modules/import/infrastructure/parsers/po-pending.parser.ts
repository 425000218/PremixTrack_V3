// Parser PO Pending, sheet "FINISH PENDING" (PLAN-001 mục 2; AC-T9.01). Hàm thuần trên mảng dòng.
// Tiêu đề ở dòng 1; tên cột ghi chú có khoảng trắng hai đầu (dò theo tên đã trim). Cột giá, tiền bỏ qua (BR-01).
import { excelSerialToIsoDate } from '../../domain/dates.js';
import type { PoPendingRow } from '../../domain/poPending.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type WorkbookRows } from './sheet-rows.js';

export const PO_PENDING_SHEET = 'FINISH PENDING';
export const PO_PENDING_COLUMNS = [
  'Warehouse',
  'Vendor account',
  'VENDOR_NAME',
  'Group',
  'Purchase order/PAG',
  'Item number',
  'Unit',
  'Quantity',
  'Received/Release',
  'Deliver remainder',
  'Delivery date',
  'Line status',
  'Note(PO-HD)',
  'PO Notes',
] as const;

const QTY_COLUMNS = { orderedQty: 'Quantity', receivedQty: 'Received/Release', remainingQty: 'Deliver remainder' } as const;

export interface PoPendingParseResult {
  rows: PoPendingRow[];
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

/** Ô ngày: số serial Excel (có thể kèm giờ) → ngày; trống → null; khác → undefined (lỗi). */
function toDate(value: unknown): string | null | undefined {
  if (typeof value === 'number') return excelSerialToIsoDate(value) ?? undefined;
  return text(value) === null ? null : undefined;
}

export function parsePoPending(workbook: WorkbookRows): PoPendingParseResult {
  const sheetKey = Object.keys(workbook).find((k) => k.trim().toUpperCase() === PO_PENDING_SHEET);
  const rows = sheetKey === undefined ? undefined : workbook[sheetKey];
  const header = rows ? findHeader(rows, PO_PENDING_COLUMNS) : null;
  if (!rows || !header) {
    return { rows: [], issues: [missingColumnsIssue(PO_PENDING_SHEET, rows, PO_PENDING_COLUMNS)], totalRows: 0 };
  }

  const out: PoPendingRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    totalRows++;
    const rowNumber = i + 1;
    const at = { sheet: PO_PENDING_SHEET, row: rowNumber };
    let ok = true;
    const cell = (column: string) => cellOf(row, header, column);
    const required = (column: string) => {
      const v = text(cell(column));
      if (v === null) {
        issues.push({ ...at, column, message: 'Ô bắt buộc đang trống' });
        ok = false;
      }
      return v;
    };

    const warehouse = required('Warehouse');
    const vendorCode = required('Vendor account');
    const poNumber = required('Purchase order/PAG');
    const materialCode = required('Item number');
    const unit = required('Unit');

    const qty = {} as Record<keyof typeof QTY_COLUMNS, number>;
    for (const [field, column] of Object.entries(QTY_COLUMNS) as [keyof typeof QTY_COLUMNS, string][]) {
      const n = toNumber(cell(column));
      if (n === null) {
        issues.push({ ...at, column, message: 'Phải là số' });
        ok = false;
      } else qty[field] = n;
    }
    const deliveryDate = toDate(cell('Delivery date'));
    if (deliveryDate === undefined) {
      issues.push({ ...at, column: 'Delivery date', message: 'Ngày không hợp lệ' });
      ok = false;
    }

    if (!ok) continue;
    out.push({
      sheet: PO_PENDING_SHEET,
      row: rowNumber,
      warehouse: warehouse!,
      vendorCode: vendorCode!,
      vendorName: text(cell('VENDOR_NAME')),
      vendorGroup: text(cell('Group')),
      poNumber: poNumber!,
      materialCode: materialCode!,
      unit: unit!,
      ...qty,
      deliveryDate: deliveryDate as string | null,
      lineStatus: text(cell('Line status')),
      notePoHd: text(cell('Note(PO-HD)')),
      poNotes: text(cell('PO Notes')),
    });
  }
  return { rows: out, issues, totalRows };
}
