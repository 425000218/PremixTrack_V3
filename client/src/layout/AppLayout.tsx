// Khung trang sau khi đăng nhập: thanh trên có menu theo quyền, tên người dùng, đổi mật khẩu, đăng xuất.
// Menu chỉ hiện mục người dùng có quyền (đặc tả 3.4: giao diện ẩn, server vẫn kiểm). Màn hình các bước sau thêm vào MENU.
// Từ 768px trở lên Header 2 tầng (tên + tiện ích / menu trải ngang, thay vì tên và menu chen một hàng rồi tràn xuống 3 hàng); dưới 768px (AC-ALL-05.6) Header chỉ 2 hàng: tên + cụm VI/EN, sáng/tối ở hàng 1,
// thanh menu cuộn ngang TRONG khung riêng + nút tài khoản (tên, đổi mật khẩu, đăng xuất) ở hàng 2, nên trang không cuộn ngang mà mọi mục vẫn tới được.
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ChangePasswordDialog } from '../auth/ChangePasswordDialog';
import { useI18n, type Messages } from '../i18n';
import { ALERT_OK, BUTTON } from '../ui/styles';
import { UtilityCluster } from './UtilityCluster';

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

const LOGOUT_BUTTON =
  'rounded bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white';

export function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  // Đóng danh sách tài khoản khi bấm ra ngoài hoặc nhấn Esc.
  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  // Thanh menu cuộn ngang: đưa mục đang chọn vào giữa khung (chỉ cuộn trong khung, không cuộn trang).
  useEffect(() => {
    const nav = mobileNavRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [pathname, user]);

  if (!user) return null;

  const items = MENU.filter((m) => m.permission === null || can(user, m.permission));
  const linkClass = (isActive: boolean) =>
    `rounded px-3 py-1.5 text-sm max-md:flex max-md:min-h-10 max-md:shrink-0 max-md:items-center max-md:whitespace-nowrap ${isActive ? 'bg-sky-100 font-semibold text-sky-900 dark:bg-sky-900/40 dark:text-sky-100' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`;
  const links = items.map((m) => (
    <NavLink key={m.to} to={m.to} end={m.to === '/'} className={({ isActive }) => linkClass(isActive)}>
      {t.layout.menu[m.label]}
    </NavLink>
  ));
  const who = `${user.fullName} · ${user.roleName}`;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Từ 768px: bố cục một khối như trước. */}
        <div className="mx-auto hidden max-w-6xl flex-col gap-2 px-4 py-3 md:flex">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-lg font-bold">{t.common.appName}</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-500 dark:text-slate-400">{who}</span>
              <UtilityCluster />
              <button type="button" onClick={() => setDialog(true)} className={BUTTON}>
                {t.layout.changePassword}
              </button>
              <button type="button" onClick={() => void logout()} className={LOGOUT_BUTTON}>
                {t.layout.logout}
              </button>
            </div>
          </div>
          <nav aria-label={t.layout.mainMenu} className="flex flex-wrap gap-1">
            {links}
          </nav>
        </div>

        {/* Dưới 768px: đúng 2 hàng. */}
        <div className="flex flex-col gap-1 px-3 py-2 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-bold">{t.common.appName}</span>
            <UtilityCluster />
          </div>
          <div className="flex items-center gap-2">
            <nav ref={mobileNavRef} aria-label={t.layout.mainMenu} className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:thin]">
              {links}
            </nav>
            <div ref={accountRef} className="relative shrink-0">
              <button
                type="button"
                aria-label={t.layout.account}
                title={who}
                aria-haspopup="true"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
                className="flex size-10 items-center justify-center rounded-full border border-slate-300 text-sm font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {user.fullName.trim().charAt(0).toUpperCase()}
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full z-30 mt-1 flex w-64 flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <span className="break-words text-sm text-slate-600 dark:text-slate-300">{who}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      setDialog(true);
                    }}
                    className={`${BUTTON} min-h-10`}
                  >
                    {t.layout.changePassword}
                  </button>
                  <button type="button" onClick={() => void logout()} className={`${LOGOUT_BUTTON} min-h-10`}>
                    {t.layout.logout}
                  </button>
                </div>
              )}
            </div>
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
