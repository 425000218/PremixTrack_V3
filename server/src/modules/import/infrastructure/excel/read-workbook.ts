// Đọc file xlsx thành mảng dòng thô cho từng sheet (giá trị gốc, ô rỗng = null).
import * as XLSX from 'xlsx';
import type { WorkbookRows } from '../parsers/sheet-rows.js';

export function readWorkbook(content: Uint8Array): WorkbookRows {
  const workbook = XLSX.read(content, { type: 'array', cellDates: false });
  const result: WorkbookRows = {};
  for (const name of workbook.SheetNames) {
    result[name] = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });
  }
  return result;
}
