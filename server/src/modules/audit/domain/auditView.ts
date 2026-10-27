// Hàm thuần cho màn hình Nhật ký: đổi "từ ngày, đến ngày" theo múi giờ ứng dụng sang khoảng UTC (G9) và che giá trị bí mật
// trong chi tiết trước khi trả ra API (phòng thủ thêm: usp_Audit_Write và các module đã không ghi mật khẩu, token, hash).

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` có phải ngày lịch hợp lệ (loại 2026-02-30). */
export function isCalendarDate(value: string): boolean {
  const m = DATE_PATTERN.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** Ngày kế tiếp của `YYYY-MM-DD` (đã qua isCalendarDate). */
export function nextDay(date: string): string {
  const m = DATE_PATTERN.exec(date)!;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1)).toISOString().slice(0, 10);
}

/** Độ lệch (ms) của múi giờ so với UTC tại thời điểm `at`: giờ địa phương coi như UTC trừ đi `at` (làm tròn giây). */
function offsetMs(timeZone: string, at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Thời điểm UTC của 00:00 ngày `date` (YYYY-MM-DD) tại múi giờ `timeZone`. */
export function startOfDayUtc(date: string, timeZone: string): Date {
  const m = DATE_PATTERN.exec(date)!;
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  // Hai lượt để đúng cả khi độ lệch đổi trong ngày (giờ mùa hè).
  let guess = wall - offsetMs(timeZone, new Date(wall));
  guess = wall - offsetMs(timeZone, new Date(guess));
  return new Date(guess);
}

const SECRET_JSON = /("(?:password|passwordHash|newPassword|currentPassword|token|accessToken|secret|jwt)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi;
const SECRET_TEXT = /\b(mật khẩu|password|token|secret)\b(\s*[:=]\s*)\S+/gi;

/** Thay giá trị của khóa bí mật bằng `***` (JSON hoặc dạng `khóa: giá trị`). */
export function maskSecrets(detail: string | null): string | null {
  if (detail === null) return null;
  return detail.replace(SECRET_JSON, '$1"***"').replace(SECRET_TEXT, '$1$2***');
}
