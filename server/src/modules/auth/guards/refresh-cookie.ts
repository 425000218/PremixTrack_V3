// Cookie refresh token (Q-012, US-ALL-03): HttpOnly (JavaScript trên trang không đọc được), SameSite=Strict, Secure ở production,
// Path=/api/v1/auth (giữ nguyên Path này vì /auth/logout cũng phải đọc cookie để thu hồi hash ở CSDL).
// Cùng origin (Vite proxy ở dev, reverse proxy ở production) nên không bật CORS, không dùng `credentials`.
// Không dùng cookie-parser: chỉ cần đọc đúng một cookie, hàm nhỏ bên dưới đủ (không thêm thư viện, rules.md).
import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../../../app.setup.js';

export const REFRESH_COOKIE_NAME = 'pt_refresh';
export const REFRESH_COOKIE_PATH = `/${API_PREFIX}/auth`;

/** Giá trị cookie `pt_refresh` trong header Cookie; không có → null. Cookie sai dạng do hashRefreshToken từ chối sau. */
export function refreshTokenOf(req: Request): string | null {
  const header = req.headers.cookie;
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== REFRESH_COOKIE_NAME) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }
  return null;
}

function baseOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: REFRESH_COOKIE_PATH };
}

export function setRefreshCookie(res: Response, token: string, expiresAt: Date, secure: boolean): void {
  res.cookie(REFRESH_COOKIE_NAME, token, { ...baseOptions(secure), expires: expiresAt });
}

/** clearCookie phải dùng đúng path (và cờ) đã đặt, nếu không trình duyệt giữ nguyên cookie cũ. */
export function clearRefreshCookie(res: Response, secure: boolean): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions(secure));
}
