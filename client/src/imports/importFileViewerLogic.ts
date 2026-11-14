// Hàm thuần của hộp xem nội dung file nạp (US-SUP-12), tách khỏi component để test không cần trình duyệt.
import type { SheetCell, SheetRow } from './importsApi';

/** Tên cột kiểu Excel: 0 → A, 25 → Z, 26 → AA. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Nhãn cột: chữ ở dòng tiêu đề, trống thì dùng tên cột Excel. */
export function headerLabel(header: SheetRow | null, index: number): string {
  const v = header?.cells[index];
  return v === null || v === undefined || String(v).trim() === '' ? columnLetter(index) : String(v);
}

/** Ô hiển thị đúng giá trị thô: số giữ nguyên (không định dạng), true/false, rỗng = trống. */
export function cellText(v: SheetCell): string {
  return v === null ? '' : String(v);
}
