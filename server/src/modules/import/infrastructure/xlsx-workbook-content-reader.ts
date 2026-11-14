// Lớp 3: đọc một sheet của file đã nạp để xem trên trang (US-SUP-12). Dùng thư viện xlsx đã có; lấy giá trị đã lưu của ô
// (raw: true đọc trường v), không trả công thức. Ô ngày Excel giữ số serial như khi nạp (giá trị thô).
import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import type { SheetCell, WorkbookContent, WorkbookContentReader } from '../ports.js';

const toCell = (v: unknown): SheetCell => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  return s === '' ? null : s;
};

@Injectable()
export class XlsxWorkbookContentReader implements WorkbookContentReader {
  readSheet(content: Uint8Array, sheet?: string): WorkbookContent | null {
    let workbook: XLSX.WorkBook;
    try {
      // cellFormula: false → không giữ công thức; bookVBA mặc định false (không đọc macro).
      workbook = XLSX.read(content, { type: 'array', cellDates: false, cellFormula: false, cellHTML: false });
    } catch {
      return null;
    }
    const sheets = [...workbook.SheetNames];
    if (sheets.length === 0) return { sheets, activeSheet: null, firstRow: 1, rows: [] };
    const activeSheet = sheet !== undefined && sheets.includes(sheet) ? sheet : sheets[0];
    const ws = workbook.Sheets[activeSheet];
    // sheet_to_json bắt đầu từ ô đầu của vùng dữ liệu (!ref), không phải A1: ghi lại số dòng Excel đầu tiên để hiện đúng số dòng.
    const ref = ws?.['!ref'];
    const firstRow = ref ? XLSX.utils.decode_range(ref).s.r + 1 : 1;
    const raw = ws ? XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true }) : [];
    return { sheets, activeSheet, firstRow, rows: raw.map((r) => (Array.isArray(r) ? r.map(toCell) : [])) };
  }
}
