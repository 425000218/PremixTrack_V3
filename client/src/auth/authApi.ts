// Gọi API /auth (F01a). Giao diện chỉ hiển thị kết quả; mọi kiểm tra quyền thật nằm ở server.
import { apiRequest, setAccessToken } from '../api/client';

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
  return res.data.user;
}

export async function fetchMe(): Promise<CurrentUser> {
  return (await apiRequest<CurrentUser>('GET', '/auth/me')).data;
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
  }
}

/** Chỉ để ẩn, hiện nút; server vẫn kiểm lại mọi API (đặc tả 3.4). */
export function can(user: CurrentUser | null, permission: string): boolean {
  return user?.permissions.includes(permission) ?? false;
}
