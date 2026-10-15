// Trạng thái phiên đăng nhập của giao diện. Token chỉ trong bộ nhớ (api/client.ts): mở trang (F5) luôn bắt đầu chưa đăng nhập.
// API trả 401 (token hết hạn, bị thu hồi, tài khoản bị khóa) → về trang đăng nhập kèm thông báo.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setUnauthorizedHandler } from '../api/client';
import * as authApi from './authApi';
import type { CurrentUser } from './authApi';

interface AuthState {
  user: CurrentUser | null;
  /** Lý do vừa bị đưa về trang đăng nhập (phiên hết hiệu lực). */
  notice: string | null;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export const SESSION_EXPIRED = 'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setNotice(SESSION_EXPIRED);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const u = await authApi.login(username, password);
    setNotice(null);
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    setNotice(null);
  }, []);

  /** Đọc lại người dùng (quyền có thể vừa đổi, A6). */
  const refresh = useCallback(async () => {
    setUser(await authApi.fetchMe());
  }, []);

  const value = useMemo(() => ({ user, notice, login, logout, refresh }), [user, notice, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
