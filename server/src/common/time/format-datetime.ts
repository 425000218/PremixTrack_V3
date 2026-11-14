// Định dạng thời điểm theo múi giờ ứng dụng cho nhãn hiển thị (ô "xuất lúc" trong file Excel). `now` là tham số: chỉ AppClock đọc giờ hệ thống (G9).

/** `dd/MM/yyyy HH:mm` tại múi giờ `timeZone`. */
export function formatDateTimeIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
