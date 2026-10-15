// Múi giờ của ứng dụng (DEC-19): CSDL giữ UTC; "hôm nay" tính theo APP_TIMEZONE ở MỘT hàm duy nhất,
// dùng chung server và lịch gửi cảnh báo sau này (G9). `now` là tham số: chỉ AppClock (common/time/app-clock.ts) đọc giờ hệ thống.

export const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Tên múi giờ IANA mà Node nhận được (vd `Asia/Ho_Chi_Minh`, `UTC`). */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Ngày "hôm nay" tại múi giờ `timeZone` ở thời điểm `now`, dạng YYYY-MM-DD. */
export function todayIn(timeZone: string, now: Date): string {
  // Lấy năm, tháng, ngày theo múi giờ (Intl tự xử lý giờ mùa hè nếu có); không cộng cố định +7.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
