// Liên kết vào trang Kế hoạch giao theo nhà máy và tuần (AC-VIE-01.8): `/delivery-plans?factoryId=…&weekStart=<thứ 2>`, dùng khi bấm một chuyến
// ở thẻ "Lịch NCC giao" của Bảng điều khiển. Hàm thuần, không gọi API, không đọc đồng hồ, không tính số nghiệp vụ (G3).
// Tham số URL là dữ liệu không tin cậy: sai định dạng thì bỏ qua (không báo lỗi). Phạm vi nhà máy do server kiểm (G5).
import { idOrEmpty } from '../position/pairLinks';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Cộng `n` ngày vào ngày ISO 'YYYY-MM-DD' (tính theo UTC nên không lệch giờ mùa hè). */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Thứ 2 … 6 = CN. */
export const weekdayIndex = (iso: string): number => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

/** Thứ 2 của tuần chứa ngày `iso`. */
export const mondayOf = (iso: string): string => addDays(iso, -weekdayIndex(iso));

/** Ngày ISO có thật (loại 2026-02-30) và đúng thứ 2, hoặc ''. */
export function mondayOrEmpty(v: string | null | undefined): string {
  if (!v || !ISO_DATE.test(v)) return '';
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return '';
  return weekdayIndex(v) === 0 ? v : '';
}

export interface WeekLink {
  /** '' = không lọc nhà máy. */
  factoryId: string;
  /** '' = tuần mặc định (tuần chứa hôm nay, server tính). */
  weekStart: string;
}

/** Đọc `factoryId` và `weekStart` từ URL; mỗi tham số sai thì bỏ riêng nó. */
export function parseWeekLink(params: URLSearchParams): WeekLink {
  return { factoryId: idOrEmpty(params.get('factoryId')), weekStart: mondayOrEmpty(params.get('weekStart')) };
}

/** Đường dẫn của một chuyến giao ở ngày `dayIso`: mở Kế hoạch giao đúng nhà máy và tuần chứa ngày đó (AC-VIE-01.8). */
export function weekLinkPath(factoryId: number | string, dayIso: string): string {
  const q = new URLSearchParams();
  q.set('factoryId', String(factoryId));
  q.set('weekStart', mondayOf(dayIso));
  return `/delivery-plans?${q.toString()}`;
}
