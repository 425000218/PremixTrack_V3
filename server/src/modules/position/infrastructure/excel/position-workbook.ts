// Ghi bảng xuất vị thế thành .xlsx (US-POS-03; xlsx đã được duyệt). Hàng 1: ngày chốt + thời điểm xuất; hàng 2: tiêu đề; từ hàng 3: dữ liệu.
// Kiểu ô ghi tường minh: số là ô số; ngày là ô số có định dạng ngày (số ngày kể từ 1899-12-30, không phụ thuộc múi giờ máy mở file);
// chữ luôn là ô chữ `t: 's'` nên chuỗi bắt đầu `=`, `+`, `-`, `@` không thể thành công thức (AC-POS-03.4).
import * as XLSX from 'xlsx';
import { Injectable } from '@nestjs/common';
import type { ExportCell, PositionSheet } from '../../domain/positionExport.js';
import type { PositionWorkbookBuilder } from '../../ports.js';

export const DATE_FORMAT = 'dd/mm/yyyy';
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;

/** `YYYY-MM-DD` → số ngày Excel (nguyên). */
export function excelSerial(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EXCEL_EPOCH_MS) / MS_PER_DAY);
}

function toCell(cell: ExportCell): XLSX.CellObject | null {
  switch (cell.kind) {
    case 'empty':
      return null;
    case 'number':
      return { t: 'n', v: cell.value };
    case 'date':
      return { t: 'n', v: excelSerial(cell.value), z: DATE_FORMAT };
    case 'text':
      return { t: 's', v: cell.value };
  }
}

export function buildPositionWorkbook(sheet: PositionSheet): Buffer {
  const ws: XLSX.WorkSheet = {};
  const put = (r: number, c: number, cell: XLSX.CellObject | null) => {
    if (cell) ws[XLSX.utils.encode_cell({ r, c })] = cell;
  };
  sheet.info.forEach((cell, c) => put(0, c, toCell(cell)));
  sheet.header.forEach((h, c) => put(1, c, { t: 's', v: h }));
  sheet.body.forEach((row, r) => row.forEach((cell, c) => put(r + 2, c, toCell(cell))));

  const width = Math.max(sheet.info.length, sheet.header.length);
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: sheet.body.length + 1, c: width - 1 } });
  ws['!cols'] = sheet.header.map((h) => ({ wch: Math.max(12, Math.min(40, h.length + 4)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

@Injectable()
export class XlsxPositionWorkbookBuilder implements PositionWorkbookBuilder {
  build(sheet: PositionSheet): Buffer {
    return buildPositionWorkbook(sheet);
  }
}
