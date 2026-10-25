// Parser On Hand (Cut off 06h D), sheet "SOH" (PLAN-001 mục 2; AC-T5.01). Hàm thuần trên mảng dòng.
// - Dò dòng tiêu đề theo tên cột (dòng tổng nằm phía trên tiêu đề).
// - Dòng không có SUB INV và ITEM CODE (dòng tổng, dòng chân trang) bỏ qua.
// - Chỉ SUB INV = RAW là tồn kho; dòng TRANSIT không lưu (BR-15c, DM-11), trả riêng để kiểm chéo với TO (BR-15d).
// - Cột giá (Price Average) bỏ qua (BR-01).
import type { OnHandRow, TransitRow } from '../../domain/onHand.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type WorkbookRows } from './sheet-rows.js';

export const ON_HAND_SHEET = 'SOH';
export const ON_HAND_COLUMNS = ['ORG CODE', 'SUB INV', 'ITEM CODE', 'SOH'] as const;

export interface OnHandParseResult {
  rows: OnHandRow[];
  /** Dòng TRANSIT đọc được (bỏ qua dòng thiếu mã hoặc số). */
  transitRows: TransitRow[];
  issues: RowIssue[];
  /** Số dòng dữ liệu đọc được (RAW + TRANSIT + dòng lỗi), không tính tiêu đề, dòng tổng. */
  totalRows: number;
  /** Số dòng TRANSIT hoặc SUB INV khác RAW đã bỏ qua. */
  skippedRows: number;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = text(value);
  if (raw === null) return null;
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseOnHand(workbook: WorkbookRows): OnHandParseResult {
  const sheetKey = Object.keys(workbook).find((k) => k.trim().toUpperCase() === ON_HAND_SHEET);
  const rows = sheetKey === undefined ? undefined : workbook[sheetKey];
  const header = rows ? findHeader(rows, ON_HAND_COLUMNS) : null;
  if (!rows || !header) {
    return { rows: [], transitRows: [], issues: [missingColumnsIssue(ON_HAND_SHEET, rows, ON_HAND_COLUMNS)], totalRows: 0, skippedRows: 0 };
  }

  const out: OnHandRow[] = [];
  const transitRows: TransitRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;
  let skippedRows = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    const subInv = text(cellOf(row, header, 'SUB INV'));
    const materialCode = text(cellOf(row, header, 'ITEM CODE'));
    if (subInv === null && materialCode === null) continue; // dòng tổng, chân trang
    totalRows++;
    const rowNumber = i + 1;
    if (subInv?.toUpperCase() !== 'RAW') {
      skippedRows++;
      const org = text(cellOf(row, header, 'ORG CODE'));
      const qty = toNumber(cellOf(row, header, 'SOH'));
      if (subInv?.toUpperCase() === 'TRANSIT' && org !== null && materialCode !== null && qty !== null) {
        transitRows.push({ sheet: ON_HAND_SHEET, row: rowNumber, warehouse: org.replace(/-transit$/i, ''), materialCode, qty });
      }
      continue;
    }

    const at = { sheet: ON_HAND_SHEET, row: rowNumber };
    const orgCode = text(cellOf(row, header, 'ORG CODE'));
    const soh = toNumber(cellOf(row, header, 'SOH'));
    if (orgCode === null) issues.push({ ...at, column: 'ORG CODE', message: 'Ô bắt buộc đang trống' });
    if (materialCode === null) issues.push({ ...at, column: 'ITEM CODE', message: 'Ô bắt buộc đang trống' });
    if (soh === null) issues.push({ ...at, column: 'SOH', message: 'SOH phải là số' });
    if (orgCode === null || materialCode === null || soh === null) continue;

    out.push({ sheet: ON_HAND_SHEET, row: rowNumber, orgCode, materialCode, soh });
  }
  return { rows: out, transitRows, issues, totalRows, skippedRows };
}
