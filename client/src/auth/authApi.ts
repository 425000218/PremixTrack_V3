// Gọi API /auth (F01a). Giao diện chỉ hiển thị kết quả; mọi kiểm tra quyền thật nằm ở server.
import { ApiError, apiRequest, setAccessToken } from '../api/client';
import { setCacheOwner } from '../api/dataSync';
import { singleFlight, withCrossTabLock } from '../api/sessionRefresh';

export interface CurrentUser {
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: string;
  roleName: string;
  factoryScope: 'ALL' | 'ASSIGNED';
  isActive: boolean;
  factoryIds: number[];
  permissions: string[];
  timeZone: string;
}

interface TokenResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export async function login(username: string, password: string): Promise<CurrentUser> {
  const res = await apiRequest<TokenResult & { user: CurrentUser }>('POST', '/auth/login', {
    body: { username, password },
    sessionRequired: false,
  });
  setAccessToken(res.data.accessToken);
  setCacheOwner(res.data.user); // trước khi màn hình nào được dựng cho người này (G5, AC-ALL-10.3)
  return res.data.user;
}

/**
 * Làm mới phiên bằng cookie refresh HttpOnly (Q-012): server xoay vòng token và trả access token mới + người dùng.
 * Trả null khi không có phiên để làm mới (không cookie, hết hạn, đã thu hồi, tài khoản khóa); lỗi khác (mất mạng, 500) vẫn ném.
 * LUÔN dùng chung một lần gọi đang chạy (singleFlight): hai lần song song cùng cookie bị server coi là dùng lại token cũ và đá ra.
 * Giữa các TAB: bọc khóa Web Locks bên trong singleFlight (AC-ALL-03.7); không hỗ trợ hoặc chờ quá 10 giây thì chạy thẳng (AC-ALL-03.8).
 */
export const refreshSession: () => Promise<CurrentUser | null> = singleFlight(() =>
  withCrossTabLock(typeof navigator !== 'undefined' ? navigator.locks : undefined, async () => {
    try {
      const res = await apiRequest<TokenResult & { user: CurrentUser }>('POST', '/auth/refresh', { sessionRequired: false });
      setAccessToken(res.data.accessToken);
      setCacheOwner(res.data.user);
      return res.data.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAccessToken(null);
        setCacheOwner(null);
        return null;
      }
      throw err;
    }
  }),
);

export async function fetchMe(): Promise<CurrentUser> {
  const user = (await apiRequest<CurrentUser>('GET', '/auth/me')).data;
  setCacheOwner(user); // quyền hoặc nhà máy được gán đổi thì bỏ dữ liệu đang giữ (A6)
  return user;
}

/** Đổi mật khẩu: server thu hồi mọi token cũ và trả token mới, thay vào bộ nhớ ngay. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  const res = await apiRequest<TokenResult>('POST', '/auth/change-password', { body: { currentPassword, newPassword } });
  setAccessToken(res.data.accessToken);
  return res.message;
}

/** Đăng xuất: báo server thu hồi token, rồi bỏ token khỏi bộ nhớ (kể cả khi server không trả lời). */
export async function logout(): Promise<void> {
  try {
    await apiRequest<null>('POST', '/auth/logout', { sessionRequired: false });
  } finally {
    setAccessToken(null);
    setCacheOwner(null);
  }
}

/** Chỉ để ẩn, hiện nút; server vẫn kiểm lại mọi API (đặc tả 3.4). */
export function can(user: CurrentUser | null, permission: string): boolean {
  return user?.permissions.includes(permission) ?? false;
}
