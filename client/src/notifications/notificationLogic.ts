// Danh sách thông báo của chuông (cảnh báo, thông tin, việc chưa xong): hàm thuần, KHÔNG import React, không đọc đồng hồ (AC-LAY-06.22).
// Chỉ ở bộ nhớ phía client; trạng thái "đã xem" cũng chỉ ở client, không lưu CSDL.
export type NotificationLevel = 'warn' | 'info' | 'todo';

export interface NotificationItem<P = string> {
  /** Khóa nghiệp vụ (ví dụ `delivery-plan:over-po`); cùng khóa thì là một mục. */
  key: string;
  level: NotificationLevel;
  payload: P;
  /** Chữ ký nội dung: đổi chữ ký thì mục tính là mới (chưa xem); cùng chữ ký thì chỉ cập nhật nội dung. */
  signature: string;
  /** Giờ phát sinh (ms, do nơi gọi truyền). */
  at: number;
  seen: boolean;
}

export const MAX_ITEMS = 50;

/** Thêm hoặc cập nhật mục theo `key`. Cùng chữ ký: giữ trạng thái đã xem, giờ và vị trí; khác chữ ký (hoặc mục mới): lên đầu, chưa xem. */
export function upsertNotification<P>(
  list: NotificationItem<P>[],
  item: { key: string; level: NotificationLevel; payload: P; signature?: string },
  now: number,
): NotificationItem<P>[] {
  const signature = item.signature ?? '';
  const existing = list.find((x) => x.key === item.key);
  if (existing && existing.signature === signature) {
    return list.map((x) => (x.key === item.key ? { ...x, level: item.level, payload: item.payload } : x));
  }
  const next = [{ key: item.key, level: item.level, payload: item.payload, signature, at: now, seen: false }, ...list.filter((x) => x.key !== item.key)];
  return next.slice(0, MAX_ITEMS);
}

export const removeNotification = <P>(list: NotificationItem<P>[], key: string): NotificationItem<P>[] => (list.some((x) => x.key === key) ? list.filter((x) => x.key !== key) : list);
export const markSeen = <P>(list: NotificationItem<P>[], key: string): NotificationItem<P>[] => list.map((x) => (x.key === key && !x.seen ? { ...x, seen: true } : x));
export const markAllSeen = <P>(list: NotificationItem<P>[]): NotificationItem<P>[] => (list.some((x) => !x.seen) ? list.map((x) => (x.seen ? x : { ...x, seen: true })) : list);
export const unseenCount = <P>(list: NotificationItem<P>[]): number => list.filter((x) => !x.seen).length;

/** Chữ trên huy hiệu: rỗng khi 0 (ẩn huy hiệu), "9+" khi lớn hơn 9. */
export function badgeLabel(count: number): string {
  if (count <= 0) return '';
  return count > 9 ? '9+' : String(count);
}
