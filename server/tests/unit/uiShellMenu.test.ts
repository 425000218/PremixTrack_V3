// Menu điều hướng của khung giao diện (US-ALL-07; AC-ALL-07.1, .9). client/src/layout/menu.ts là hàm thuần nên nạp lúc chạy như themeStorage.test.ts.
// Đáp án số mục mỗi vai trò lấy từ ma trận quyền docs/domain/roles-permissions.md (mã `*.view`) và khớp số QA T4 đo trên tài khoản thật: 12/9/7/7.
// Kiểm bằng trình duyệt thật (đăng nhập bốn vai trò, mở thẳng /users bằng VIEWER → "không có quyền", F5, drawer): ảnh ở docs/playwright-mcp/ui-m2-*.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Item {
  to: string;
  label: string;
  permission: string | null;
  group: string;
  icon: string;
  sidebar?: false;
}
interface Section {
  group: string;
  items: Item[];
}
interface MenuModule {
  MENU: Item[];
  visibleMenu(items: readonly Item[], can: (permission: string) => boolean): Item[];
  groupMenu(items: readonly Item[]): Section[];
  sidebarMenu(items: readonly Item[]): Item[];
  isActivePath(itemTo: string, pathname: string): boolean;
}
const modulePath = path.resolve(__dirname, '../../../client/src/layout/menu.ts');
const { MENU, visibleMenu, groupMenu, sidebarMenu, isActivePath } = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as MenuModule;

const ALL_VIEW = [
  'dashboard.view',
  'position.view',
  'block.view',
  'delivery-plan.view',
  'purchase-request.view',
  'catalog.view',
  'import.view',
  'transfer.view',
  'user.view',
  'role.view',
  'audit.view',
  'api-docs.view',
  'report.view',
];
// Mã `*.view` của từng vai trò theo ma trận (bỏ các mã ghi dữ liệu; menu chỉ dùng `.view`).
const ROLES: Record<string, string[]> = {
  ADMIN: ALL_VIEW,
  PLANNER: ['dashboard.view', 'position.view', 'block.view', 'delivery-plan.view', 'purchase-request.view', 'catalog.view', 'import.view', 'transfer.view', 'report.view'],
  FACTORY: ['dashboard.view', 'position.view', 'block.view', 'delivery-plan.view', 'catalog.view', 'transfer.view', 'report.view'],
  VIEWER: ['dashboard.view', 'position.view', 'block.view', 'delivery-plan.view', 'catalog.view', 'transfer.view', 'report.view'],
};
const menuFor = (role: string) => visibleMenu(MENU, (p) => ROLES[role].includes(p)).map((m) => m.label);

describe('menu điều hướng (AC-ALL-07.1)', () => {
  it('AC-ALL-07.1 (cập nhật AC-LAY-02.6, AC-RPT-00.1): MENU có 13 mục, "Tài liệu API" ở menu người dùng; thứ tự cũ, "Điều chuyển" liền sau "Đề nghị mua", "Báo cáo" liền sau nhóm Kế hoạch', () => {
    expect(MENU.map((m) => m.label)).toEqual([
      'dashboard',
      'position',
      'blocks',
      'deliveryPlans',
      'purchaseRequests',
      'transfers',
      'reports',
      'catalog',
      'imports',
      'users',
      'roles',
      'audit',
      'home',
    ]);
    expect(MENU.map((m) => m.to)).toEqual([
      '/',
      '/position',
      '/blocks',
      '/delivery-plans',
      '/purchase-requests',
      '/transfers',
      '/reports',
      '/catalog',
      '/imports',
      '/users',
      '/roles',
      '/audit',
      '/home',
    ]);
  });

  it('AC-ALL-07.1, AC-RPT-00.1: số mục mỗi vai trò = 13 / 10 / 8 / 8 (ADMIN / PLANNER / FACTORY / VIEWER; mỗi vai trò thêm "Báo cáo")', () => {
    expect(menuFor('ADMIN')).toHaveLength(13);
    expect(menuFor('PLANNER')).toHaveLength(10);
    expect(menuFor('FACTORY')).toHaveLength(8);
    expect(menuFor('VIEWER')).toHaveLength(8);
  });

  it('AC-ALL-07.1: vai trò hạn chế không thấy mục quản trị, vẫn có "Tài khoản của tôi" ở cuối MENU (hiện ở menu người dùng, AC-LAY-02.7), thứ tự giữ nguyên', () => {
    expect(menuFor('VIEWER')).toEqual(['dashboard', 'position', 'blocks', 'deliveryPlans', 'transfers', 'reports', 'catalog', 'home']);
    expect(menuFor('PLANNER')).toEqual(['dashboard', 'position', 'blocks', 'deliveryPlans', 'purchaseRequests', 'transfers', 'reports', 'catalog', 'imports', 'home']);
    for (const role of ['PLANNER', 'FACTORY', 'VIEWER']) {
      for (const hidden of ['users', 'roles', 'audit']) expect(menuFor(role), `${role} không được thấy ${hidden}`).not.toContain(hidden);
    }
  });

  it('AC-LAY-02.10: không có quyền nào thì thanh bên không còn mục, không nhóm rỗng, không lỗi; MENU vẫn giữ "home" cho Ctrl K và breadcrumb (AC-ALL-07.9)', () => {
    expect(visibleMenu(MENU, () => false).map((m) => m.label)).toEqual(['home']); // QuickSearch và breadcrumb vẫn thấy
    expect(sidebarMenu(visibleMenu(MENU, () => false))).toEqual([]);
    expect(groupMenu(sidebarMenu(visibleMenu(MENU, () => false)))).toEqual([]);
  });

  it('AC-ALL-07.9: không thêm mã quyền ngoài mã `*.view` đã có', () => {
    const codes = MENU.map((m) => m.permission).filter((p): p is string => p !== null);
    expect(codes.sort()).toEqual(ALL_VIEW.filter((p) => p !== 'api-docs.view').sort()); // api-docs.view chỉ dùng ở menu người dùng (AC-LAY-02.6)
  });

  it('AC-LAY-02.7: thanh bên/ngăn kéo (sidebarMenu) không còn "Tài khoản của tôi" và nhóm "Cá nhân"; MENU vẫn giữ /home', () => {
    const home = MENU.find((m) => m.to === '/home');
    expect(home?.sidebar).toBe(false);
    expect(MENU.filter((m) => m.sidebar === false).map((m) => m.to)).toEqual(['/home']); // chỉ một mục được ẩn khỏi thanh bên
    for (const role of Object.keys(ROLES)) {
      const side = sidebarMenu(visibleMenu(MENU, (p) => ROLES[role].includes(p)));
      expect(side.map((m) => m.label), role).not.toContain('home');
      expect(groupMenu(side).map((s) => s.group), role).not.toContain('personal');
    }
    expect(sidebarMenu(visibleMenu(MENU, (p) => ROLES.ADMIN.includes(p)))).toHaveLength(12);
  });

  it('AC-ALL-07.1: nhóm gom các mục liền nhau, nhóm rỗng tự ẩn, tổng mục không đổi', () => {
    const admin = groupMenu(sidebarMenu(visibleMenu(MENU, (p) => ROLES.ADMIN.includes(p))));
    expect(admin.map((s) => s.group)).toEqual(['monitor', 'planning', 'reports', 'data', 'admin']);
    expect(admin.flatMap((s) => s.items)).toHaveLength(12);
    const viewer = groupMenu(sidebarMenu(visibleMenu(MENU, (p) => ROLES.VIEWER.includes(p))));
    expect(viewer.map((s) => s.group)).toEqual(['monitor', 'planning', 'reports', 'data']); // không còn nhóm quản trị và Cá nhân
    expect(groupMenu([])).toEqual([]);
  });

  it('AC-RPT-00.1, .2: nhóm "Báo cáo" có đúng một mục /reports cần report.view; không có quyền thì nhóm biến mất', () => {
    const item = MENU.find((m) => m.to === '/reports');
    expect(item).toMatchObject({ label: 'reports', permission: 'report.view', group: 'reports', icon: 'reports' });
    expect(MENU.filter((m) => m.group === 'reports')).toHaveLength(1);
    const noReport = groupMenu(sidebarMenu(visibleMenu(MENU, (p) => p !== 'report.view')));
    expect(noReport.map((s) => s.group)).not.toContain('reports');
  });

  it('AC-ALL-07.7: isActivePath chọn đúng mục (trang chủ chỉ khớp "/", mục khác khớp cả đường dẫn con, không khớp tiền tố giả)', () => {
    expect(isActivePath('/', '/')).toBe(true);
    expect(isActivePath('/', '/position')).toBe(false);
    expect(isActivePath('/position', '/position')).toBe(true);
    expect(isActivePath('/position', '/position/detail')).toBe(true);
    expect(isActivePath('/blocks', '/blocks-old')).toBe(false);
  });
});

describe('khung giao diện (AC-ALL-07.4, .10; AC-ALL-06.9)', () => {
  const layoutDir = path.resolve(__dirname, '../../../client/src/layout');
  const sources = ['AppLayout.tsx', 'Sidebar.tsx', 'BrandLogo.tsx', 'menu.ts', 'navIcons.tsx', 'useMediaQuery.ts'].map((f) => readFileSync(path.join(layoutDir, f), 'utf8'));

  it('AC-ALL-07.4: trạng thái thu gọn chỉ ở React state, khung không đụng localStorage/sessionStorage', () => {
    for (const code of sources) expect(code.replace(/\/\/.*$/gm, '')).not.toMatch(/localStorage|sessionStorage/); // bỏ chú thích dòng
  });

  it('AC-ALL-06.9: logo dùng bốn file PNG có thật (màu cho Sáng, trắng cho Tối), alt từ từ điển, không ô nền đỡ', () => {
    const logo = sources[2] + readFileSync(path.resolve(__dirname, '../../../client/src/theme/brand.config.ts'), 'utf8'); // đường dẫn ảnh ở brand.config.ts (AC-ALL-06.28)
    const files = ['logo-lhu-ngang.png', 'logo-lhu-ngang-trang.png', 'logo-lhu-doc.png', 'logo-lhu-doc-trang.png'];
    for (const f of files) expect(logo).toContain('/brand/' + f);
    expect(logo).toContain('t.layout.logoAlt');
    expect(logo).toContain('useTheme'); // chọn đúng một ảnh theo chủ đề, không tải cả hai
    expect(logo).not.toMatch(/logo-bg|bg-paper|bg-surface|bg-white/); // bỏ ô trắng đỡ logo
    const brandDir = path.resolve(__dirname, '../../../client/public/brand');
    for (const f of files) {
      const bytes = readFileSync(path.join(brandDir, f));
      expect(bytes.subarray(1, 4).toString('ascii'), f).toBe('PNG');
      expect(bytes.readUInt8(25), f + ' phải có kênh alpha (color type 6)').toBe(6); // IHDR: byte 25 = color type; 6 = RGBA
    }
    for (const f of ['logo-lhu-ngang.webp', 'logo-lhu-doc.webp']) expect(existsSync(path.join(brandDir, f)), f + ' đã bị thay bằng PNG').toBe(false);
  });
  it('AC-ALL-06.32: hai ảnh logo dọc cùng 1020×826 và brand.config khai báo cùng 180×146, nên đổi chủ đề không đổi bố cục', () => {
    const brandDir = path.resolve(__dirname, '../../../client/public/brand');
    const size = (f: string) => { const b = readFileSync(path.join(brandDir, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }; // IHDR: rộng ở byte 16, cao ở byte 20
    expect(size('logo-lhu-doc-trang.png')).toEqual(size('logo-lhu-doc.png'));
    expect(size('logo-lhu-doc.png')).toEqual([1020, 826]);
    const cfg = readFileSync(path.resolve(__dirname, '../../../client/src/theme/brand.config.ts'), 'utf8');
    expect(cfg).toContain("light: { src: '/brand/logo-lhu-doc.png', width: 180, height: 146 }");
    expect(cfg).toContain("dark: { src: '/brand/logo-lhu-doc-trang.png', width: 180, height: 146 }");
  });


  it('AC-ALL-07.8: biểu tượng luôn aria-hidden; nút menu có aria-expanded và aria-controls', () => {
    expect(sources[4]).toContain('aria-hidden="true"');
    const app = sources[0];
    expect(app).toContain('aria-expanded={drawerOpen}');
    expect(app).toContain('aria-controls={DRAWER_ID}');
  });

  it('AC-ALL-07.13: vai utility-bar vẫn có bản sáng và tối (Đăng nhập còn dùng); thanh tiện ích xanh trong khung đã gộp vào thanh trên (AC-LAY-02.1)', () => {
    const app = noComments(sources[0]);
    expect(app).not.toContain('bg-utility-bar'); // thanh xanh riêng đã bỏ
    expect(app).not.toContain('border-accent');
    expect(app).toContain('bg-surface'); // thanh trên theo chủ đề: trắng ở Sáng, tối ở Tối
    const css = readFileSync(path.resolve(__dirname, '../../../client/src/theme/brand.css'), 'utf8');
    const light = css.split(':root.dark')[0];
    expect(light).toMatch(/--utility-bar:\s*var\(--primary\)/);
    expect(css).toMatch(/:root\.dark \{[\s\S]*--utility-bar:\s*color-mix\(in srgb, var\(--brand-blue-dark\)/);
    expect(css).toContain('--color-utility-bar: var(--utility-bar)');
    expect(css).toContain('--color-utility-bar-fg: var(--utility-bar-fg)');
  });

  it('AC-ALL-07.14 (sửa D1 30/11/2026): SectionTitle chữ thường đậm màu chữ chính fg, cỡ text-sm; không chấm/ô vuông, không in hoa, không xanh primary; không màu thô', () => {
    const code = noComments(readFileSync(path.join(layoutDir, 'SectionTitle.tsx'), 'utf8'));
    expect(code).toContain('text-sm font-bold text-fg');
    expect(code).not.toMatch(/\buppercase\b|\btracking-wide\b|text-primary|bg-primary|aria-hidden/);
    expect(code).not.toMatch(/slate-|sky-|text-highlight|#[0-9a-fA-F]{3,8}/);
  });

  it('AC-ALL-07.8 (cập nhật AC-LAY-02.5): menu người dùng khai aria-haspopup="true" (popover, không phải role=menu), aria-expanded + aria-controls', () => {
    const menu = readFileSync(path.join(layoutDir, 'UserMenu.tsx'), 'utf8');
    expect(menu).toContain('aria-haspopup="true"');
    expect(menu).not.toContain('role="menu"');
    expect(menu).toContain('aria-expanded={open}');
    expect(menu).toContain('aria-controls={menuId}');
  });

  // Sửa 02/12/2026 (chủ dự án yêu cầu): bỏ chấm vàng ở mục đang chọn; vàng chỉ còn là chấm số đếm, vẫn không làm chữ.
  it('AC-ALL-07.7: mục đang chọn không có chấm vàng; vàng ở sidebar không làm chữ', () => {
    const side = noComments(sources[1]);
    expect(side).not.toMatch(/active && [^\n]*bg-highlight/);
    expect(side).toMatch(/active \? 'bg-primary font-semibold text-primary-fg shadow-card'/);
    expect(side).not.toMatch(/text-highlight(?!-fg)/);
  });
});

function noComments(code: string): string {
  return code.replace(/\/\/.*$/gm, '');
}
