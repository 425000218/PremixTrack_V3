// Parser Inventory Movement Report, sheet "INV46" (PLAN-001 mục 2; AC-T8.01). Hàm thuần trên mảng dòng.
// Dòng 1 là dòng tổng, tiêu đề ở dòng 2; tên cột có khoảng trắng hai đầu (dò theo tên đã trim).
import { MOVEMENT_QTY_COLUMNS, type MovementQtyField, type MovementQuantities, type MovementRow } from '../../domain/movement.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type WorkbookRows } from './sheet-rows.js';

export const MOVEMENT_SHEET = 'INV46';
export const MOVEMENT_COLUMNS = ['Org Code', 'Item code', 'UOM', ...Object.values(MOVEMENT_QTY_COLUMNS)] as const;

export interface MovementParseResult {
  rows: MovementRow[];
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

export function parseMovement(workbook: WorkbookRows): MovementParseResult {
  const sheetKey = Object.keys(workbook).find((k) => k.trim().toUpperCase() === MOVEMENT_SHEET);
  const rows = sheetKey === undefined ? undefined : workbook[sheetKey];
  const header = rows ? findHeader(rows, MOVEMENT_COLUMNS) : null;
  if (!rows || !header) {
    return { rows: [], issues: [missingColumnsIssue(MOVEMENT_SHEET, rows, MOVEMENT_COLUMNS)], totalRows: 0 };
  }

  const out: MovementRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    const orgCode = text(cellOf(row, header, 'Org Code'));
    const materialCode = text(cellOf(row, header, 'Item code'));
    if (orgCode === null && materialCode === null) continue; // dòng tổng, chân trang
    totalRows++;

    const rowNumber = i + 1;
    const at = { sheet: MOVEMENT_SHEET, row: rowNumber };
    let ok = true;
    if (orgCode === null) {
      issues.push({ ...at, column: 'Org Code', message: 'Ô bắt buộc đang trống' });
      ok = false;
    }
    if (materialCode === null) {
      issues.push({ ...at, column: 'Item code', message: 'Ô bắt buộc đang trống' });
      ok = false;
    }
    const uom = text(cellOf(row, header, 'UOM'));
    if (uom === null) {
      issues.push({ ...at, column: 'UOM', message: 'Ô bắt buộc đang trống' });
      ok = false;
    }
    const qty = {} as MovementQuantities;
    for (const [field, column] of Object.entries(MOVEMENT_QTY_COLUMNS) as [MovementQtyField, string][]) {
      const n = toNumber(cellOf(row, header, column));
      if (n === null) {
        issues.push({ ...at, column, message: 'Phải là số' });
        ok = false;
      } else qty[field] = n;
    }
    if (ok) out.push({ sheet: MOVEMENT_SHEET, row: rowNumber, orgCode: orgCode!, materialCode: materialCode!, uom: uom!, qty });
  }
  return { rows: out, issues, totalRows };
}
