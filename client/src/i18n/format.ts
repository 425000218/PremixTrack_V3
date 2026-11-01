// Định dạng số, ngày giờ hiển thị (AC-ALL-04.5): MỘT quy ước cho cả VI và EN, đi qua `fmt`; chỉ đổi cách hiển thị, không đổi công thức (G3).
// Số: 1,234.5 (dấu phẩy nhóm nghìn, dấu chấm thập phân). Ngày giờ: dd/MM/yyyy HH:mm theo múi giờ TRUYỀN VÀO (user.timeZone = APP_TIMEZONE
// do server trả); không đọc múi giờ máy, không viết cứng múi giờ nào. Hàm thuần, không chạm DOM.

export const NUMBER_LOCALE = 'en-US';
const EMPTY = '—';

export interface Formatters {
  /** Số nguyên kg; null → "—". */
  kg(v: number | null | undefined): string;
  /** Số có tối đa `max` chữ số lẻ (mặc định 2). */
  dec(v: number | null | undefined, max?: number): string;
  /** Số luôn đúng 1 chữ số lẻ (DOI, số ngày được bảo vệ). */
  day1(v: number | null | undefined): string;
  /** Số đếm nguyên (số dòng, số lần nạp). */
  int(v: number | null | undefined): string;
  /** dd/MM/yyyy HH:mm theo múi giờ `timeZone`; nhận chuỗi ISO hoặc Date; rỗng hoặc không đọc được → "—". */
  dateTime(value: string | Date | null | undefined, timeZone: string): string;
  /** dd/MM/yyyy theo múi giờ `timeZone`; chuỗi chỉ-ngày YYYY-MM-DD (ngày nghiệp vụ) giữ nguyên ngày, không đổi múi giờ. */
  date(value: string | Date | null | undefined, timeZone: string): string;
}

function number(v: number | null | undefined, min: number, max: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return EMPTY;
  const text = v.toLocaleString(NUMBER_LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max });
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text; // -0 và số âm làm tròn về 0 không hiện dấu trừ
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Các thành phần ngày giờ của một thời điểm tại múi giờ cho trước (hourCycle h23: nửa đêm là 00, không phải 24). */
function parts(value: string | Date, timeZone: string): { dd: string; MM: string; yyyy: string; HH: string; mm: string } | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const out: Record<string, string> = {};
  try {
    for (const p of new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)) {
      out[p.type] = p.value;
    }
  } catch {
    return null; // múi giờ lạ (RangeError): hiện "—" thay vì làm sập màn hình
  }
  return { dd: out.day, MM: out.month, yyyy: out.year, HH: out.hour, mm: out.minute };
}

export function createFormatters(): Formatters {
  return {
    kg: (v) => number(v, 0, 0),
    dec: (v, max = 2) => number(v, 0, max),
    day1: (v) => number(v, 1, 1),
    int: (v) => number(v, 0, 0),
    dateTime(value, timeZone) {
      if (value === null || value === undefined || value === '') return EMPTY;
      const p = parts(value, timeZone);
      return p ? `${p.dd}/${p.MM}/${p.yyyy} ${p.HH}:${p.mm}` : EMPTY;
    },
    date(value, timeZone) {
      if (value === null || value === undefined || value === '') return EMPTY;
      if (typeof value === 'string') {
        const m = DATE_ONLY.exec(value);
        if (m) return `${m[3]}/${m[2]}/${m[1]}`;
      }
      const p = parts(value, timeZone);
      return p ? `${p.dd}/${p.MM}/${p.yyyy}` : EMPTY;
    },
  };
}
