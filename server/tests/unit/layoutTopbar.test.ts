// Thanh trên gộp, breadcrumb, menu người dùng, logo ở thanh bên (AC-LAY-02.x; chủ dự án duyệt mẫu khung 08/11/2026).
// client/src/layout/breadcrumbTrail.ts và menu.ts là hàm thuần nên nạp lúc chạy; phần JSX kiểm tĩnh bằng đọc mã. Trình duyệt thật: xem mô tả PR (NOT_RUN ở phiên code).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Item {
  to: string;
  label: string;
  group: string;
  external?: boolean;
}
type Crumb = { kind: 'group'; group: string } | { kind: 'page'; label: string; to: string; current: boolean };
const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const { MENU, API_DOCS_LINK } = (await import(pathToFileURL(path.join(clientSrc, 'layout/menu.ts')).href)) as {
  MENU: Item[];
  API_DOCS_LINK: { to: string; permission: string };
};
const { buildBreadcrumb } = (await import(pathToFileURL(path.join(clientSrc, 'layout/breadcrumbTrail.ts')).href)) as {
  buildBreadcrumb(pathname: string, items?: readonly Item[]): Crumb[];
};

describe('AC-LAY-02.1: breadcrumb dựng từ MENU', () => {
  it('mọi route trong MENU (trừ trang ngoài) có breadcrumb [nhóm, trang], trang cuối là trang hiện tại', () => {
    for (const m of MENU.filter((x) => !x.external)) {
      const c = buildBreadcrumb(m.to);
      expect(c, m.to).toHaveLength(2);
      expect(c[0]).toEqual({ kind: 'group', group: m.group });
      expect(c[1]).toEqual({ kind: 'page', label: m.label, to: m.to, current: true });
    }
  });
  it('ví dụ: /position → Theo dõi › Vị thế (monitor › position)', () => {
    expect(buildBreadcrumb('/position')).toEqual([
      { kind: 'group', group: 'monitor' },
      { kind: 'page', label: 'position', to: '/position', current: true },
    ]);
  });
  it('đường dẫn con khớp mục cha; "/" chỉ khớp trang chủ; /blocks-old không khớp /blocks', () => {
    expect(buildBreadcrumb('/position/abc')[1]).toMatchObject({ label: 'position' });
    expect(buildBreadcrumb('/')[1]).toMatchObject({ label: 'dashboard' });
    // AC-LAY-02.9: /home rời thanh bên nhưng breadcrumb vẫn "Cá nhân › Tài khoản của tôi"
    expect(buildBreadcrumb('/home')).toEqual([
      { kind: 'group', group: 'personal' },
      { kind: 'page', label: 'home', to: '/home', current: true },
    ]);
    expect(buildBreadcrumb('/blocks-old')).toEqual([]);
  });
  it('trang không có trong MENU (404) và trang ngoài (Swagger) → rỗng; mục khớp dài nhất thắng', () => {
    expect(buildBreadcrumb('/khong-co')).toEqual([]);
    expect(buildBreadcrumb('/api/docs')).toEqual([]);
    const items: Item[] = [
      { to: '/a', label: 'position', group: 'monitor' },
      { to: '/a/b', label: 'blocks', group: 'planning' },
    ];
    expect(buildBreadcrumb('/a/b/c', items)[1]).toMatchObject({ label: 'blocks' });
  });
  it('nhãn nhóm và trang có đủ trong từ điển VI/EN (không hardcode lặp)', () => {
    const msg = read('i18n/messages/layout.ts');
    expect(msg.match(/\bbreadcrumb:/g)?.length).toBe(2);
    const bc = strip(read('layout/Breadcrumb.tsx'));
    expect(bc).toContain('t.layout.groups[c.group]');
    expect(bc).toContain('t.layout.menu[c.label]');
  });
});

describe('AC-LAY-02.2: Breadcrumb a11y và thu gọn dưới 900px', () => {
  const bc = strip(read('layout/Breadcrumb.tsx'));
  it('<nav aria-label>, danh sách <ol>, trang cuối aria-current="page", cấp trước là liên kết khi có route', () => {
    expect(bc).toContain('<nav aria-label={t.layout.breadcrumb}');
    expect(bc).toContain('<ol');
    expect(bc).toContain('aria-current="page"');
    expect(bc).toContain('<Link to={c.to}');
  });
  it('dưới 900px chỉ còn tên trang: cấp không phải cuối và dấu ngăn ẩn', () => {
    expect(bc).toContain("last ? '' : 'max-[899px]:hidden'");
    expect(bc).toContain('max-[899px]:hidden');
  });
});

describe('AC-LAY-02.1, .3, .4: khung AppLayout và thanh bên', () => {
  const layout = strip(read('layout/AppLayout.tsx'));
  const sidebar = strip(read('layout/Sidebar.tsx'));
  it('một thanh trên 52px; thanh xanh tiện ích và nút Đổi mật khẩu/Đăng xuất rời cũ không còn; không ô tìm nhanh, Fullscreen API, Xuất Excel (G6)', () => {
    expect(layout.match(/<header\b/g)?.length).toBe(1);
    expect(layout).toContain('h-(--topbar-h)');
    expect(layout).not.toMatch(/utility-bar|h-9\b|h-14\b/);
    expect(layout).not.toMatch(/Ctrl|requestFullscreen|Excel/i); // toàn màn hình dạng bố cục được duyệt 21/11/2026 (AC-LAY-06.4); Fullscreen API vẫn cấm
    expect(layout).toContain('<Breadcrumb />');
    expect(layout).toContain('<SidebarToggle'); // giữ ba trạng thái (AC-LAY-01.1)
  });
  it('logo + tên hệ thống ở đầu thanh bên cao 52px; dải biểu tượng chỉ logo đứng thu nhỏ; ngăn kéo cũng có', () => {
    expect(sidebar).toContain('export function SidebarBrand');
    expect(sidebar).toContain('h-[52px]');
    expect(sidebar).toContain('<BrandLogo variant="vertical" height={36} />');
    expect(sidebar).toContain('t.common.appName');
    expect(sidebar).toContain('<SidebarBrand collapsed={mode !== \'full\'} />');
    expect(sidebar.match(/<BrandLogo\b/g)?.length).toBe(3); // dải biểu tượng, đầy đủ, ngăn kéo
    expect(layout).not.toContain('t.common.appName'); // tên đã chuyển khỏi thanh trên
  });
  it('vẫn dùng đúng một BrandLogo không thêm ảnh mới; lọc quyền không đổi; thanh bên không còn link Tài liệu API (AC-LAY-02.6)', () => {
    const logo = read('layout/BrandLogo.tsx');
    expect(logo).toContain('BRAND.logo[variant]'); // đường dẫn ảnh nằm ở theme/brand.config.ts (AC-ALL-06.28)
    expect(read('theme/brand.config.ts').match(/\/brand\/[a-z-]+\.png/g)?.length).toBe(4);
    expect(layout).toContain('visibleMenu(MENU,');
    expect(layout).toContain('<Sidebar items={navItems}'); // AC-LAY-02.7: thanh bên và ngăn kéo dùng danh sách đã lọc
    expect(layout).toContain('<NavDrawer items={navItems} counts={navCounts}');
    expect(layout).toContain('<QuickSearch items={items}'); // AC-LAY-02.9: Ctrl K vẫn tìm ra Tài khoản của tôi
    expect(read('layout/menu.ts')).not.toContain("label: 'apiDocs'");
    expect(sidebar).not.toMatch(/api\/docs|apiDocs|_blank|external/);
  });
});

describe('AC-LAY-02.4, .5: menu người dùng', () => {
  const menu = strip(read('layout/UserMenu.tsx'));
  const layout = strip(read('layout/AppLayout.tsx'));
  it('AC-LAY-02.6: popover có Đổi mật khẩu → Tài liệu API (tab mới, chỉ khi có quyền) → Đăng xuất (chữ đỏ), đúng thứ tự', () => {
    const iPw = menu.indexOf('t.layout.changePassword');
    const iDocs = menu.indexOf('t.layout.apiDocs}');
    const iOut = menu.indexOf('t.layout.logout');
    expect(iPw).toBeGreaterThan(-1);
    expect(iDocs).toBeGreaterThan(iPw);
    expect(iOut).toBeGreaterThan(iDocs);
    expect(menu).toContain('{apiDocsHref && (');
    expect(menu).toContain('target="_blank"');
    expect(menu).toContain('rel="noopener noreferrer"');
    expect(menu).toContain('t.layout.opensInNewTab');
    expect(menu).toContain('text-danger');
    // Cùng điều kiện quyền cũ, đọc từ cùng nguồn (can) ở AppLayout; không quyền thì không truyền href → còn 2 dòng.
    expect(layout).toContain('can(user, API_DOCS_LINK.permission) ? API_DOCS_LINK.to : undefined');
    expect(API_DOCS_LINK).toEqual({ to: '/api/docs', permission: 'api-docs.view' });
    expect(MENU.some((m) => m.to === '/api/docs')).toBe(false);
  });
  it('AC-LAY-02.8: dòng đầu popover là "Tài khoản của tôi" (liên kết router /home, icon người, đóng popover khi chọn) trước Đổi mật khẩu; thứ tự → Đổi mật khẩu → Tài liệu API → Đăng xuất', () => {
    const iHome = menu.indexOf('<NavLink to={ACCOUNT_PATH}');
    expect(iHome).toBeGreaterThan(-1);
    expect(iHome).toBeLessThan(menu.indexOf('t.layout.changePassword'));
    expect(menu).toContain("const ACCOUNT_PATH = '/home'");
    expect(menu).toContain('t.layout.menu.home');
    expect(menu).toContain('<Icon name="home" />'); // home = UserRound (navIcons)
    expect(read('layout/navIcons.tsx')).toMatch(/home: UserRound/);
    expect(menu).toContain('<NavLink to={ACCOUNT_PATH} end onClick={() => setOpen(false)}'); // NavLink tự đặt aria-current="page" ở /home
    expect(MENU.find((m) => m.label === 'home')?.to).toBe('/home'); // cùng route, không đổi
    const vi = read('i18n/messages/layout.ts');
    expect(vi).toContain("home: 'Tài khoản của tôi'");
    expect(vi).toContain("home: 'My account'");
  });
  it('avatar tròn chữ cái đầu + tên + vai trò; popover có Đổi mật khẩu, Tài liệu API (điều kiện) và Đăng xuất', () => {
    expect(menu).toContain('rounded-[50%]'); // tròn theo mẫu đã duyệt; không dùng rounded-full vì AC-ALL-06.21 cấm
    expect(menu).toContain('fullName.trim().charAt(0).toUpperCase()');
    expect(menu).toContain('{roleName}');
    expect(menu).toContain('t.layout.changePassword');
    expect(menu).toContain('t.layout.logout');
    expect(menu.match(/<button\b/g)?.length).toBe(3); // nút mở + hai nút trong popover
  });
  it('a11y: aria-haspopup, aria-expanded, aria-controls; Esc trả tiêu điểm về nút; bấm ngoài đóng', () => {
    expect(menu).toContain('aria-haspopup="true"');
    expect(menu).toContain('aria-expanded={open}');
    expect(menu).toContain('aria-controls={menuId}');
    expect(menu).toContain("e.key === 'Escape'");
    expect(menu).toContain('buttonRef.current?.focus()');
    expect(menu).toContain("addEventListener('mousedown'");
  });
  it('AC-LAY-06.1: thanh trên không còn cụm VI/EN + sáng/tối (chuyển xuống chân thanh bên); tên chỉ hiện từ 1024px (dưới đó là icon)', () => {
    expect(layout).not.toContain('UtilityCluster');
    expect(layout).toContain('showText={isLg}');
  });
  it('AC-LAY-06.1: chân thanh bên có cụm (xếp dọc khi không đầy đủ) và chân ngăn kéo có cụm (hình nút: AC-LAY-06.2 ở layoutNutGon.test.ts)', () => {
    const sidebar = read('layout/Sidebar.tsx');
    expect(sidebar).toContain("import { UtilityCluster } from './UtilityCluster'");
    expect(sidebar).toContain("<UtilityCluster vertical={mode !== 'full'} middle={mode === 'full' ? <ToggleAllButton");
    expect(sidebar.match(/<UtilityCluster\b/g)?.length).toBe(2); // Sidebar + NavDrawer
    expect(read('layout/UtilityCluster.tsx')).toContain('vertical');
  });
  it('không mã màu thô trong các file mới', () => {
    for (const f of ['layout/UserMenu.tsx', 'layout/Breadcrumb.tsx', 'layout/AppLayout.tsx', 'layout/Sidebar.tsx']) {
      expect(strip(read(f)), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|slate-|sky-|text-white|bg-white/);
    }
  });
});
