// Trạng thái phiên đăng nhập của giao diện. Access token chỉ trong bộ nhớ (api/client.ts). Mở trang (F5) thì gọi /auth/refresh MỘT lần
// để khôi phục phiên từ cookie refresh HttpOnly (Q-012); trong lúc đó `loading` = true để không nháy trang đăng nhập.
// API trả 401 mà không làm mới được (hết 7 ngày, bị thu hồi, tài khoản bị khóa) → về trang đăng nhập kèm thông báo.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setSessionRefresher, setUnauthorizedHandler } from '../api/client';
import * as authApi from './authApi';
import type { CurrentUser } from './authApi';

interface AuthState {
  user: CurrentUser | null;
  /** Đang khôi phục phiên lúc mở trang: chưa biết có đăng nhập hay không, đừng hiện trang đăng nhập. */
  loading: boolean;
  /** Lý do vừa bị đưa về trang đăng nhập (phiên hết hiệu lực); là mã, chữ do trang đăng nhập dịch theo ngôn ngữ hiện hành. */
  notice: 'sessionExpired' | null;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [notice, setNotice] = useState<AuthState['notice']>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setNotice('sessionExpired');
    });
    // Mọi API cần đăng nhập nhận 401 sẽ gọi hàm này một lần rồi gửi lại; chung một lần refresh với bước khôi phục phiên bên dưới.
    setSessionRefresher(async () => (await authApi.refreshSession()) !== null);
    return () => {
      setUnauthorizedHandler(null);
      setSessionRefresher(null);
    };
  }, []);

  // Khôi phục phiên lúc mở trang. StrictMode chạy effect hai lần ở dev nhưng refreshSession dùng chung một Promise nên chỉ có MỘT request.
  useEffect(() => {
    let active = true;
    authApi
      .refreshSession()
      .then((u) => {
        if (active && u) setUser(u);
      })
      .catch(() => undefined) // mất mạng hoặc server lỗi: coi như chưa đăng nhập, người dùng đăng nhập tay
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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

  const value = useMemo(() => ({ user, loading, notice, login, logout, refresh }), [user, loading, notice, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider'); // lỗi lập trình, không hiển thị cho người dùng
  return ctx;
}
