// Khung trang sau khi đăng nhập (US-ALL-07): Header một hàng (logo, tên hệ thống, tiện ích, tài khoản) + sidebar điều hướng theo quyền + nội dung.
// Menu chỉ hiện mục người dùng có quyền (đặc tả 3.4: giao diện ẩn, server vẫn kiểm; mở thẳng đường dẫn cấm thì RouteGuards chặn).
// Điểm gãy: ≥1024px sidebar mở rộng (mặc định) + tên/nút tài khoản trên Header; 768–1023px sidebar chỉ biểu tượng (mặc định), tài khoản gom vào menu tài khoản;
// <768px không có sidebar cố định, nút menu mở ngăn kéo, cụm VI/EN + sáng/tối chuyển vào menu tài khoản (AC-ALL-05.6, AC-ALL-07.3, .6).
import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ChangePasswordDialog } from '../auth/ChangePasswordDialog';
import { useI18n } from '../i18n';
import { ALERT_OK, BUTTON } from '../ui/styles';
import { BrandLogo } from './BrandLogo';
import { MENU, visibleMenu } from './menu';
import { Icon } from './navIcons';
import { DRAWER_ID, NavDrawer, Sidebar, SidebarToggle } from './Sidebar';
import { defaultSidebarMode, nextSidebarMode, readSidebarMode, sidebarStore, writeSidebarMode, type SidebarMode } from './sidebar/sidebarMode';
import { UtilityCluster } from './UtilityCluster';
import { useMediaQuery } from './useMediaQuery';

const ACCOUNT_MENU_ID = 'account-menu';
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const ICON_BUTTON = `flex size-10 shrink-0 items-center justify-center rounded border border-line-strong text-fg hover:bg-surface-muted ${FOCUS_RING}`;
const LOGOUT_BUTTON = `min-h-10 rounded bg-primary px-3 text-sm font-semibold text-primary-fg hover:bg-primary-hover ${FOCUS_RING}`;

export function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const isMd = useMediaQuery('(min-width: 768px)');
  const isLg = useMediaQuery('(min-width: 1024px)');
  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // null = chưa có lựa chọn → theo độ rộng (≥1024 mở rộng, 768–1023 chỉ biểu tượng). Lựa chọn được nhớ theo người dùng (AC-LAY-01.5).
  const userId = user?.userId ?? null;
  const [sidebarOverride, setSidebarOverride] = useState<SidebarMode | null>(() => readSidebarMode(sidebarStore(), userId));
  const accountRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Đóng menu tài khoản khi bấm ra ngoài hoặc nhấn Esc.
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

  // Vượt 768px thì ngăn kéo tự đóng (AC-ALL-07.12).
  useEffect(() => {
    if (isMd) setDrawerOpen(false);
  }, [isMd]);

  // Đổi người dùng (đăng xuất rồi đăng nhập tài khoản khác) thì nạp lựa chọn của người đó.
  useEffect(() => {
    setSidebarOverride(readSidebarMode(sidebarStore(), userId));
  }, [userId]);

  if (!user) return null;

  const items = visibleMenu(MENU, (permission) => can(user, permission));
  const who = `${user.fullName} · ${user.roleName}`;
  const sidebarMode = sidebarOverride ?? defaultSidebarMode(isLg);
  const cycleSidebar = () => {
    const next = nextSidebarMode(sidebarMode);
    setSidebarOverride(next);
    writeSidebarMode(sidebarStore(), userId, next);
  };

  const changePassword = () => {
    setAccountOpen(false);
    setDialog(true);
  };

  return (
    <div className="min-h-screen">
      {/* Thanh tiện ích xanh (chỉ từ 768px): tên người dùng + cụm VI/EN, sáng/tối canh phải. Dưới 768px cụm nằm trong menu tài khoản. */}
      {isMd && (
        <div className="flex h-9 items-center justify-end gap-3 bg-utility-bar px-4 text-xs text-utility-bar-fg">
          <span className="min-w-0 truncate" title={who}>
            {who}
          </span>
          <UtilityCluster onBar />
        </div>
      )}
      {/* Header chính: trắng ở Sáng, tối ở Tối (token surface). Viền dưới mảnh thay vạch accent 3px cũ: thanh xanh đã mang nhận diện nên vạch đỏ là thừa và dễ lẫn mức CRITICAL. */}
      <header className="h-14 border-b border-line bg-surface text-fg">
        <div className="flex h-full items-center gap-2 px-3 md:px-4">
          {!isMd && (
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t.layout.openMenu}
              title={t.layout.openMenu}
              aria-expanded={drawerOpen}
              aria-controls={DRAWER_ID}
              className={ICON_BUTTON}
            >
              <Icon name="menu" />
            </button>
          )}
          {isMd && <SidebarToggle mode={sidebarMode} onToggle={cycleSidebar} className={ICON_BUTTON} />}
          <BrandLogo />
          {isMd && <span className="min-w-0 truncate text-lg font-bold">{t.common.appName}</span>}

          <div className="ml-auto flex items-center gap-2">
            {isLg ? (
              <>
                <button type="button" onClick={() => setDialog(true)} className={`${BUTTON} min-h-10`}>
                  {t.layout.changePassword}
                </button>
                <button type="button" onClick={() => void logout()} className={LOGOUT_BUTTON}>
                  {t.layout.logout}
                </button>
              </>
            ) : (
              <div ref={accountRef} className="relative shrink-0">
                <button
                  type="button"
                  aria-label={t.layout.account}
                  title={who}
                  aria-expanded={accountOpen}
                  aria-controls={ACCOUNT_MENU_ID}
                  onClick={() => setAccountOpen((v) => !v)}
                  className={`${ICON_BUTTON} text-sm font-bold`}
                >
                  {user.fullName.trim().charAt(0).toUpperCase()}
                </button>
                {accountOpen && (
                  <div id={ACCOUNT_MENU_ID} className="absolute right-0 top-full z-30 mt-1 flex w-64 max-w-[calc(100vw-1.5rem)] flex-col gap-2 rounded border border-line-strong bg-surface p-3">
                    <span className="break-words text-sm text-fg-muted">{who}</span>
                    {!isMd && <UtilityCluster />}
                    <button type="button" onClick={changePassword} className={`${BUTTON} min-h-10`}>
                      {t.layout.changePassword}
                    </button>
                    <button type="button" onClick={() => void logout()} className={LOGOUT_BUTTON}>
                      {t.layout.logout}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex">
        {isMd && <Sidebar items={items} mode={sidebarMode} />}
        <main className="flex w-full min-w-0 flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
          {notice && (
            <p role="status" className={ALERT_OK}>
              {notice}
            </p>
          )}
          <Outlet />
        </main>
      </div>

      {!isMd && drawerOpen && <NavDrawer items={items} onClose={() => setDrawerOpen(false)} returnFocusRef={menuButtonRef} />}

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
