// Hàng đợi thông báo nổi (toast): hàm thuần, KHÔNG import React và không đọc đồng hồ (giờ do nơi gọi truyền vào) để kiểm bằng số (AC-LAY-06.22).
// success, info tự tắt sau TTL_MS; warn, error ở lại tới khi người dùng đóng. Cùng `key` thì thay thông báo cũ. Chuyển từ bản FE (shared/toastQueue.ts), viết lại cho V3:
// nội dung (`payload`) là kiểu tùy chọn để nơi hiển thị cất chữ dạng hàm dịch lúc vẽ, đổi ngôn ngữ vẫn đúng.
export type ToastKind = 'success' | 'info' | 'warn' | 'error';

export interface ToastItem<P = string> {
  id: number;
  /** Cùng khóa → thay thông báo cũ (không chồng nhiều thông báo giống nhau). */
  key?: string;
  kind: ToastKind;
  payload: P;
  /** Mốc hết hạn (ms); null = không tự tắt. */
  expiresAt: number | null;
}

export const MAX_VISIBLE = 4;
export const TTL_MS: Record<ToastKind, number | null> = { success: 5000, info: 5000, warn: null, error: null };

export function addToast<P>(list: ToastItem<P>[], item: { key?: string; kind: ToastKind; payload: P }, now: number, id: number): ToastItem<P>[] {
  const ttl = TTL_MS[item.kind];
  const next = [
    ...list.filter((x) => item.key === undefined || x.key !== item.key),
    { id, key: item.key, kind: item.kind, payload: item.payload, expiresAt: ttl === null ? null : now + ttl },
  ];
  // Đầy → bỏ thông báo cũ nhất ưu tiên loại tự tắt; còn toàn loại không tự tắt thì bỏ cũ nhất (thông báo mới luôn được giữ).
  while (next.length > MAX_VISIBLE) {
    const i = next.findIndex((x, idx) => idx < next.length - 1 && x.expiresAt !== null);
    next.splice(i >= 0 ? i : 0, 1);
  }
  return next;
}

export const dismissToast = <P>(list: ToastItem<P>[], id: number): ToastItem<P>[] => list.filter((x) => x.id !== id);
export const dismissKey = <P>(list: ToastItem<P>[], key: string): ToastItem<P>[] => list.filter((x) => x.key !== key);

/** Bỏ thông báo hết hạn; thông báo đang được rê chuột / focus (`held`) thì gia hạn đủ thời gian ban đầu. */
export function expireToasts<P>(list: ToastItem<P>[], now: number, held: ReadonlySet<number>): ToastItem<P>[] {
  return list
    .map((x) => (held.has(x.id) && x.expiresAt !== null ? { ...x, expiresAt: now + (TTL_MS[x.kind] ?? 0) } : x))
    .filter((x) => x.expiresAt === null || x.expiresAt > now);
}
