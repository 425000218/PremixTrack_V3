// Ngày trong file ERP (hàm thuần, không đọc thời gian hệ thống). Mọi ngày dạng chuỗi YYYY-MM-DD.

const MS_PER_DAY = 86_400_000;
/** Ngày 0 của Excel (hệ 1900, đã tính lỗi năm nhuận 1900 của Excel): 1899-12-30. */
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

function toIso(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

/** Số serial Excel (có thể kèm phần giờ) → ngày. Ví dụ 46300 → 2026-10-05 (AC-03.06). */
export function excelSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  return toIso(EXCEL_EPOCH_UTC + Math.floor(serial) * MS_PER_DAY);
}

/** Kiểm và chuẩn hóa ngày YYYY-MM-DD; ngày không có thật (31/02) → null. */
export function isoDate(year: number, month: number, day: number): string | null {
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return toIso(ms);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return toIso(Date.UTC(y, m - 1, d) + days * MS_PER_DAY);
}

export interface CutoffDates {
  /** Ngày cut-off D ghi trên tên file. */
  cutoffDate: string;
  /** Ngày chốt C = D − 1 (BR-15e). */
  snapshotDate: string;
}

/**
 * Đọc ngày cut-off từ tên file dạng "... (Cut off 06h DDMMYY).xlsx" (On Hand, PO Pending).
 * Không tìm thấy hoặc ngày sai → null.
 */
export function cutoffFromFileName(fileName: string): CutoffDates | null {
  return fromDdmmyy(/cut\s*-?\s*off\s+\d{1,2}\s*h\s+(\d{2})(\d{2})(\d{2})(?!\d)/i.exec(fileName));
}

/**
 * Đọc ngày D từ tên file "Inventory Movement Report DDMMYY.xlsx". File là số lũy kế đến hết ngày D − 1
 * (README bộ mock), nên ngày chốt C = D − 1 như file "Cut off" (BR-15e).
 */
export function movementReportDates(fileName: string): CutoffDates | null {
  return fromDdmmyy(/movement\s+report\s+(\d{2})(\d{2})(\d{2})(?!\d)/i.exec(fileName));
}

function fromDdmmyy(m: RegExpExecArray | null): CutoffDates | null {
  if (!m) return null;
  const cutoffDate = isoDate(2000 + Number(m[3]), Number(m[2]), Number(m[1]));
  if (!cutoffDate) return null;
  return { cutoffDate, snapshotDate: addDays(cutoffDate, -1) };
}

export interface DateRange {
  fromDate: string;
  toDate: string;
}

/**
 * Đọc khoảng ngày từ tên file "PO receipt DDMMYY-DDMMYY.xlsx" (BR-18). Ngày sai hoặc từ ngày sau đến ngày → null.
 * Khác On Hand: ngày trong tên là chính ngày nhận hàng, không trừ một ngày.
 */
export function receiptRangeFromFileName(fileName: string): DateRange | null {
  const m = /receipt\s+(\d{2})(\d{2})(\d{2})\s*-\s*(\d{2})(\d{2})(\d{2})(?!\d)/i.exec(fileName);
  if (!m) return null;
  const fromDate = isoDate(2000 + Number(m[3]), Number(m[2]), Number(m[1]));
  const toDate = isoDate(2000 + Number(m[6]), Number(m[5]), Number(m[4]));
  if (!fromDate || !toDate || fromDate > toDate) return null;
  return { fromDate, toDate };
}

/** Chuỗi "YYYY-MM-DD" do người dùng nhập → ngày đã chuẩn hóa; sai dạng hoặc ngày không có thật → null. */
export function parseIsoDate(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  return m ? isoDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}
