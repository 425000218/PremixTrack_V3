// Refresh token (Q-012, US-ALL-03): chuỗi ngẫu nhiên 32 byte (KHÔNG phải JWT) ở cookie HttpOnly; server chỉ lưu SHA-256 của nó.
// Chuỗi này có entropy 256 bit nên băm nhanh SHA-256 là đủ (không cần bcrypt như mật khẩu) và cho phép tra theo hash ở CSDL.
// Hàm thuần: giờ hiện tại và nguồn ngẫu nhiên là tham số, không đọc đồng hồ hệ thống (G9).
import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;
/** base64url của 32 byte = 43 ký tự. Cookie sai dạng bị từ chối trước khi chạm CSDL. */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const DAY_MS = 86_400_000;

export interface NewRefreshToken {
  /** Chuỗi gốc: chỉ đặt vào cookie, không lưu, không ghi nhật ký. */
  token: string;
  /** SHA-256 dạng hex 64 ký tự: thứ duy nhất lưu ở sys_Refresh_Token. */
  hash: string;
  expiresAt: Date;
}

export function isRefreshTokenFormat(value: string): boolean {
  return TOKEN_FORMAT.test(value);
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function createRefreshToken(now: Date, ttlDays: number, random: (size: number) => Buffer = randomBytes): NewRefreshToken {
  const token = random(TOKEN_BYTES).toString('base64url');
  return { token, hash: hashRefreshToken(token), expiresAt: new Date(now.getTime() + ttlDays * DAY_MS) };
}
