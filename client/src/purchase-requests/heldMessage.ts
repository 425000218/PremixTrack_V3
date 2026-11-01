// Thông báo do client sinh (lỗi mặc định, kết quả "Đã lưu…") cất trong state dưới dạng hàm `(t) => chữ` và dịch lúc vẽ, để đổi ngôn ngữ khi
// thông báo hoặc hộp thoại đang mở vẫn hiện đúng ngôn ngữ mới (AC-ALL-04.2). Thông báo do server trả được bọc nguyên văn, không dịch (AC-ALL-04.4).
import { ApiError, localizeApiMessage } from '../api/client';
import type { Messages } from '../i18n';

export type Msg = (t: Messages) => string;

/** Bọc trong object khi cất vào state để React không tưởng là hàm cập nhật. */
export interface Held {
  msg: Msg;
}

export const held = (msg: Msg): Held => ({ msg });

/** Lỗi API → thông báo hiện cho người dùng; 401 trả null (AuthProvider đưa về trang đăng nhập). Lỗi không phải của server dùng chữ `fallback` của client. */
export function heldError(err: unknown, fallback: Msg): Held | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null;
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    const text = details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
    return held(() => localizeApiMessage(text));
  }
  return held(fallback);
}

/** Lỗi tải danh sách: nguyên văn server nếu có, ngược lại chữ `fallback` của client. */
export function heldLoadError(err: unknown, fallback: Msg): Held {
  return held(err instanceof ApiError ? () => localizeApiMessage(err.message) : fallback);
}
