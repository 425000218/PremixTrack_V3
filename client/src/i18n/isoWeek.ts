// Số tuần ISO 8601 của một ngày nghiệp vụ YYYY-MM-DD (tuần bắt đầu Thứ 2, tuần 1 là tuần chứa Thứ 5 đầu tiên của năm).
// Chỉ dùng để GHI NHÃN trục biểu đồ tuần (AC-RPT-00.15), không phải số nghiệp vụ. Tính bằng UTC nên không phụ thuộc múi giờ máy.
const DAY_MS = 86_400_000;

export function isoWeekNumber(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  // Dời tới Thứ 5 cùng tuần: năm của Thứ 5 là năm của tuần.
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - yearStart) / (7 * DAY_MS)) + 1;
}
