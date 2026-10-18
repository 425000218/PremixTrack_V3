// Công cụ dùng chung cho mọi parser (hàm thuần trên mảng dòng của một sheet).
// Dò dòng tiêu đề theo tên cột (không gán cứng), trim tên cột (BR-22; FEATURE-03).
import type { RowIssue } from '../../domain/rowIssue.js';

/** Một sheet: mảng dòng, mỗi dòng là mảng ô (giá trị thô của xlsx). */
export type SheetRows = unknown[][];
/** Workbook: tên sheet → các dòng. */
export type WorkbookRows = Record<string, SheetRows>;

export interface HeaderMatch {
  /** Chỉ số dòng tiêu đề (0-based). */
  headerIndex: number;
  /** Tên cột (đã trim) → chỉ số cột. */
  columns: Map<string, number>;
}

const norm = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

/** Tìm dòng đầu tiên (trong `scanRows` dòng đầu) chứa đủ cột bắt buộc. */
export function findHeader(rows: SheetRows, required: readonly string[], scanRows = 30): HeaderMatch | null {
  const wanted = required.map((c) => c.toLowerCase());
  for (let i = 0; i < Math.min(rows.length, scanRows); i++) {
    const cells = (rows[i] ?? []).map(norm);
    const lower = cells.map((c) => c.toLowerCase());
    if (wanted.every((w) => lower.includes(w))) {
      const columns = new Map<string, number>();
      cells.forEach((name, idx) => {
        if (name && !columns.has(name.toLowerCase())) columns.set(name.toLowerCase(), idx);
      });
      return { headerIndex: i, columns };
    }
  }
  return null;
}

/** Lỗi thiếu sheet / thiếu cột: liệt kê đúng tên cột thiếu (AC-03.04). */
export function missingColumnsIssue(sheet: string, rows: SheetRows | undefined, required: readonly string[]): RowIssue {
  if (!rows) return { sheet, message: `Thiếu sheet "${sheet}"` };
  const present = new Set(rows.slice(0, 30).flatMap((r) => (r ?? []).map((c) => norm(c).toLowerCase())));
  const missing = required.filter((c) => !present.has(c.toLowerCase()));
  return { sheet, message: `Thiếu cột bắt buộc: ${missing.join(', ')}` };
}

/** Đọc ô theo tên cột của một dòng. */
export function cellOf(row: unknown[], header: HeaderMatch, column: string): unknown {
  const idx = header.columns.get(column.toLowerCase());
  return idx === undefined ? undefined : row[idx];
}

/** Chuỗi đã trim; ô rỗng → null. Số → chuỗi (mã dạng số trong Excel). */
export function text(value: unknown): string | null {
  const s = norm(value);
  return s === '' ? null : s;
}

/** Dòng trống hoàn toàn thì bỏ qua. */
export function isBlankRow(row: unknown[] | undefined): boolean {
  return !row || row.every((c) => norm(c) === '');
}
