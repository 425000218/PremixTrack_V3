// Khung trang sau khi đăng nhập (US-ALL-07, AC-LAY-02): thanh bên cao hết màn (logo + menu theo quyền) và cột phải gồm MỘT thanh trên mỏng 52px + nội dung.
// Thanh trên: nút thanh bên + breadcrumb "Nhóm › Trang" bên trái; menu người dùng bên phải. VI/EN và sáng/tối nằm ở chân thanh bên (và chân ngăn kéo trên màn hẹp).
// Menu chỉ hiện mục người dùng có quyền (đặc tả 3.4: giao diện ẩn, server vẫn kiểm; mở thẳng đường dẫn cấm thì RouteGuards chặn).
// Điểm gãy: ≥1024px thanh bên đầy đủ (mặc định), tên người dùng trên thanh trên; 768–1023px dải biểu tượng (mặc định);
// <768px không có thanh bên cố định, nút menu mở ngăn kéo (AC-ALL-05.6, AC-ALL-07.3, .6).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ChangePasswordDialog } from '../auth/ChangePasswordDialog';
import { useI18n } from '../i18n';
import { ALERT_OK } from '../ui/styles';
import { Breadcrumb } from './Breadcrumb';
import { BrandLogo } from './BrandLogo';
import { API_DOCS_LINK, MENU, sidebarMenu, visibleMenu } from './menu';
import { Icon } from './navIcons';
import { DRAWER_ID, NavDrawer, Sidebar, SidebarToggle } from './Sidebar';
import { defaultSidebarMode, nextSidebarMode, readSidebarMode, sidebarStore, writeSidebarMode, type SidebarMode } from './sidebar/sidebarMode';
import { QuickSearch } from './QuickSearch';
import { DataFreshnessChip } from './DataFreshnessChip';
import { useNavCounts } from './navCountsApi';
import { NotificationBell } from '../notifications/NotificationBell';
import { NotificationProvider, useNotifyState } from '../notifications/NotificationProvider';
import { ScrollJumpButtons } from './ScrollJumpButtons';
import { UserMenu } from './UserMenu';
import { useMediaQuery } from './useMediaQuery';
import { FullscreenContext, FullscreenExitContext, type FullscreenExit } from './fullscreenContext';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const ICON_BUTTON = `flex size-10 shrink-0 items-center justify-center rounded border border-line-strong text-fg hover:bg-surface-muted ${FOCUS_RING}`;

/** Thông báo nổi và chuông dùng chung (AC-LAY-06.13 → .22): provider gắn MỘT lần ở đây, mọi màn sau đăng nhập dùng useToast()/useNotify(). */
export function AppLayout() {
  return (
    <NotificationProvider>
      <AppFrame />
    </NotificationProvider>
  );
}

function AppFrame() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const isMd = useMediaQuery('(min-width: 768px)');
  const isLg = useMediaQuery('(min-width: 1024px)');
  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // null = chưa có lựa chọn → theo độ rộng (≥1024 mở rộng, 768–1023 chỉ biểu tượng). Lựa chọn được nhớ theo người dùng (AC-LAY-01.5).
  const userId = user?.userId ?? null;
  const [sidebarOverride, setSidebarOverride] = useState<SidebarMode | null>(() => readSidebarMode(sidebarStore(), userId));
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Vượt 768px thì ngăn kéo tự đóng (AC-ALL-07.12).
  useEffect(() => {
    if (isMd) setDrawerOpen(false);
  }, [isMd]);

  // Đổi người dùng (đăng xuất rồi đăng nhập tài khoản khác) thì nạp lựa chọn của người đó.
  useEffect(() => {
    setSidebarOverride(readSidebarMode(sidebarStore(), userId));
  }, [userId]);

  // Toàn màn hình (AC-LAY-07.x), làm như bản FE: chế độ bố cục trong trang, không dùng Fullscreen API (nên không có chuyện trình duyệt không hỗ trợ
  // hay người dùng thoát bằng phím riêng của trình duyệt mà trạng thái lệch). Ẩn thanh bên và thanh trên; Esc hoặc nút nhỏ góc phải trên để thoát.
  // Đổi màn thì tự thoát. Esc nhường cho hộp thoại đang mở (hộp thoại tự xử lý Esc trước).
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => setFullscreen(false), [pathname]);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);
  // AC-LAY-06.23: trang có PageHeader tự đặt nút thoát cùng hàng tiêu đề (claim); khi đó bỏ hàng nút thoát riêng để bảng được thêm chiều cao.
  const [exitClaims, setExitClaims] = useState(0);
  const fullscreenExit = useMemo<FullscreenExit>(
    () => ({
      exit: () => setFullscreen(false),
      claim: () => {
        setExitClaims((n) => n + 1);
        return () => setExitClaims((n) => n - 1);
      },
    }),
    [],
  );

  // Nút "Xem danh sách" của thông báo nổi cần chuông, mà chuông nằm trên thanh trên (ẩn khi toàn màn hình): thoát toàn màn hình để chuông hiện (AC-LAY-06.21).
  const { openRequest } = useNotifyState();
  useEffect(() => {
    if (openRequest) setFullscreen(false);
  }, [openRequest]);

  // --sticky-top: mép trên của phần tử dính cấp trang (StickyHeaderRegion). Từ 768px thanh trên nằm NGOÀI khung cuộn nội dung nên mép là 0;
  // dưới 768px trang cuộn theo cửa sổ và thanh trên dính ở đầu nên mép là chiều cao thanh trên (0 khi toàn màn hình). Đặt ở <html> để scroll-padding-top cũng đọc được.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--sticky-top', isMd || fullscreen ? '0px' : 'var(--topbar-h)');
    return () => {
      root.style.removeProperty('--sticky-top');
    };
  }, [fullscreen, isMd]);

  // Số đếm cạnh mục thanh bên (B7): tải khi vào app, theo chu kỳ và sau thao tác ghi; đổi trang không gọi lại (AC-LAY-09.6).
  const navCounts = useNavCounts(user !== null);

  if (!user) return null;

  const items = visibleMenu(MENU, (permission) => can(user, permission));
  const navItems = sidebarMenu(items); // thanh bên/ngăn kéo; QuickSearch giữ `items` để vẫn tìm ra "Tài khoản của tôi" (AC-LAY-02.9)
  const sidebarMode = sidebarOverride ?? defaultSidebarMode(isLg);
  const cycleSidebar = () => {
    const next = nextSidebarMode(sidebarMode);
    setSidebarOverride(next);
    writeSidebarMode(sidebarStore(), userId, next);
  };

  return (
    // Từ 768px khung app cao đúng bằng màn hình, trang cuộn trong <main> chứ không ở cửa sổ: thanh trên đứng yên, bảng lấp phần còn lại (AC-LAY-06.8). Dưới 768px cuộn theo trang như cũ.
    <div className="flex min-h-screen md:h-dvh md:overflow-hidden">
      {isMd && !fullscreen && <Sidebar items={navItems} mode={sidebarMode} counts={navCounts} />}
      {/* data-fullscreen: cờ cho biến thể group-data-[fullscreen]/app (đệm, khoảng cách gọn khi toàn màn hình, AC-LAY-06.23). */}
      <div className="group/app flex min-w-0 flex-1 flex-col md:min-h-0" data-fullscreen={fullscreen || undefined}>
        {/* Thanh trên duy nhất, cao 52px = cao khối logo của thanh bên để hai đường kẻ dưới thẳng hàng (AC-LAY-02.1). */}
        {/* Dính đầu khung nhìn, nền đặc theo token; z-40 (tầng menu nổi) để menu người dùng mở từ đây vẫn nằm trên thanh lọc dính z-30 của trang;
            ngăn kéo z-50 và hộp thoại z-60 vẫn ở trên (AC-LAY-05.1, AC-ALL-07.17). Điều này chỉ đúng khi khung trang `.page-enter` bên dưới không tạo
            stacking context: hiệu ứng của nó không được dùng fill-mode `both`/`forwards` (index.css, AC-LAY-05.4). */}
        {fullscreen && exitClaims === 0 && (
          <div className="flex justify-end px-4 pt-3 lg:px-6">
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded border border-line-strong bg-surface px-3 text-xs font-semibold text-fg hover:bg-surface-muted ${FOCUS_RING}`}
            >
              <Icon name="minimize" className="size-4" />
              {t.layout.fullscreen.exit}
            </button>
          </div>
        )}
        {!fullscreen && (
        <header data-app-topbar className="sticky top-0 z-40 flex h-(--topbar-h) shrink-0 items-center gap-2 border-b border-line bg-surface px-3 text-fg md:px-4">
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
          {/* Thanh bên ẩn thì khối logo đi theo, để vẫn thấy nhận diện (AC-LAY-02.3). */}
          {isMd && sidebarMode === 'hidden' && <BrandLogo height={28} />}
          <Breadcrumb />

          <QuickSearch items={items} wide={isLg} blocked={drawerOpen} />

          <div className="flex shrink-0 items-center gap-2">
            <DataFreshnessChip />
            <NotificationBell />
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label={t.layout.fullscreen.enter}
              title={t.layout.fullscreen.enter}
              className={ICON_BUTTON}
            >
              <Icon name="maximize" />
            </button>
            <UserMenu
              fullName={user.fullName}
              roleName={user.roleName}
              showText={isLg}
              apiDocsHref={can(user, API_DOCS_LINK.permission) ? API_DOCS_LINK.to : undefined}
              onChangePassword={() => setDialog(true)}
              onLogout={() => void logout()}
            />
          </div>
        </header>
        )}

        <main className="flex w-full min-w-0 flex-1 flex-col gap-4 px-4 py-6 md:min-h-0 md:overflow-y-auto lg:px-6 relative group-data-[fullscreen]/app:gap-2 group-data-[fullscreen]/app:py-2" data-app-scroll>
          {notice && (
            <p role="status" className={ALERT_OK}>
              {notice}
            </p>
          )}
          {/* key = đường dẫn: đổi màn thì dựng lại khối này và chạy hiệu ứng hiện dần (index.css). Giữ bố cục cột như <main> để các trang không đổi. */}
          <div key={pathname} className="page-enter flex min-w-0 flex-1 flex-col gap-4 group-data-[fullscreen]/app:gap-2">
            <FullscreenContext.Provider value={fullscreen}>
              <FullscreenExitContext.Provider value={fullscreenExit}>
                <Outlet />
              </FullscreenExitContext.Provider>
            </FullscreenContext.Provider>
          </div>
        </main>
      </div>

      <ScrollJumpButtons />

      {!isMd && drawerOpen && <NavDrawer items={navItems} counts={navCounts} onClose={() => setDrawerOpen(false)} returnFocusRef={menuButtonRef} />}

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
