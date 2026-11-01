// Khung trang sau khi đăng nhập: thanh trên có menu theo quyền, tên người dùng, đổi mật khẩu, đăng xuất.
// Menu chỉ hiện mục người dùng có quyền (đặc tả 3.4: giao diện ẩn, server vẫn kiểm). Màn hình các bước sau thêm vào MENU.
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ChangePasswordDialog } from '../auth/ChangePasswordDialog';
import { LanguageSwitch, useI18n, type Messages } from '../i18n';
import { ALERT_OK, BUTTON } from '../ui/styles';

interface MenuItem {
  to: string;
  /** Khóa chữ trong t.layout.menu. */
  label: keyof Messages['layout']['menu'];
  /** null = mọi người đã đăng nhập. */
  permission: string | null;
}

export const MENU: MenuItem[] = [
  { to: '/', label: 'dashboard', permission: 'dashboard.view' },
  { to: '/position', label: 'position', permission: 'position.view' },
  { to: '/blocks', label: 'blocks', permission: 'block.view' },
  { to: '/delivery-plans', label: 'deliveryPlans', permission: 'delivery-plan.view' },
  { to: '/purchase-requests', label: 'purchaseRequests', permission: 'purchase-request.view' },
  { to: '/catalog', label: 'catalog', permission: 'catalog.view' },
  { to: '/imports', label: 'imports', permission: 'import.view' },
  { to: '/transfers', label: 'transfers', permission: 'transfer.view' },
  { to: '/users', label: 'users', permission: 'user.view' },
  { to: '/roles', label: 'roles', permission: 'role.view' },
  { to: '/audit', label: 'audit', permission: 'audit.view' },
  { to: '/home', label: 'home', permission: null },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (!user) return null;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-lg font-bold">{t.common.appName}</span>
            <nav aria-label={t.layout.mainMenu} className="flex flex-wrap gap-1">
              {MENU.filter((m) => m.permission === null || can(user, m.permission)).map((m) => (
                <NavLink
                  key={m.to}
                  to={m.to}
                  end={m.to === '/'}
                  className={({ isActive }) =>
                    `rounded px-3 py-1.5 text-sm ${isActive ? 'bg-sky-100 font-semibold text-sky-900 dark:bg-sky-900/40 dark:text-sky-100' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`
                  }
                >
                  {t.layout.menu[m.label]}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {user.fullName} · {user.roleName}
            </span>
            <LanguageSwitch />
            <button type="button" onClick={() => setDialog(true)} className={BUTTON}>
              {t.layout.changePassword}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
            >
              {t.layout.logout}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        {notice && (
          <p role="status" className={ALERT_OK}>
            {notice}
          </p>
        )}
        <Outlet />
      </main>

      {dialog && (
        <ChangePasswordDialog
          onClose={() => setDialog(false)}
          onDone={(text) => {
            setDialog(false);
            setNotice(text);
          }}
        />
      )}
    </div>
  );
}
