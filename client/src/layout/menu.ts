// Menu điều hướng và hàm lọc theo quyền (US-ALL-07; AC-ALL-07.1, .9). File THUẦN: không import React, không đọc thời gian hay window,
// để test (server/tests/unit/uiShellMenu.test.ts) nạp thẳng. Mục ẩn chỉ để tiện: quyền thật kiểm ở server và RouteGuards (đặc tả 3.4).
// Thứ tự MENU là thứ tự cũ của AppLayout (không thêm, bớt), trừ "Điều chuyển" chuyển sang nhóm Kế hoạch, liền sau "Đề nghị mua" (chủ dự án duyệt 04/11/2026), và nhóm mới "Báo cáo" (F10, AC-RPT-00.1) đặt sau nhóm Kế hoạch; nhóm chỉ là tiêu đề đặt trên các mục LIỀN NHAU.
import type { Messages } from '../i18n';

export type NavIconName =
  | 'dashboard'
  | 'position'
  | 'blocks'
  | 'deliveryPlans'
  | 'purchaseRequests'
  | 'catalog'
  | 'imports'
  | 'transfers'
  | 'reports'
  | 'users'
  | 'roles'
  | 'audit'
  | 'apiDocs'
  | 'home';

/** Khóa tiêu đề nhóm trong t.layout.groups. */
export type MenuGroupKey = keyof Messages['layout']['groups'];

export interface MenuItem {
  to: string;
  /** Khóa chữ trong t.layout.menu. */
  label: keyof Messages['layout']['menu'];
  /** null = mọi người đã đăng nhập. */
  permission: string | null;
  group: MenuGroupKey;
  icon: NavIconName;
  /** false = không vẽ ở thanh bên/ngăn kéo (mục nằm ở menu người dùng, AC-LAY-02.7) nhưng vẫn ở MENU cho Ctrl K và breadcrumb. Mặc định true. */
  sidebar?: false;
}

/**
 * Liên kết "Tài liệu API" (AC-LAY-02.6): trang ngoài giao diện (Swagger), nằm ở menu người dùng, KHÔNG thuộc MENU/thanh bên.
 * Mở ở tab mới bằng thẻ a (không đi qua React Router). Chỉ hiện khi có quyền `permission` (cùng điều kiện cũ của mục thanh bên).
 */
export const API_DOCS_LINK = { to: '/api/docs', permission: 'api-docs.view' } as const;

export const MENU: MenuItem[] = [
  { to: '/', label: 'dashboard', permission: 'dashboard.view', group: 'monitor', icon: 'dashboard' },
  { to: '/position', label: 'position', permission: 'position.view', group: 'monitor', icon: 'position' },
  { to: '/blocks', label: 'blocks', permission: 'block.view', group: 'monitor', icon: 'blocks' },
  { to: '/delivery-plans', label: 'deliveryPlans', permission: 'delivery-plan.view', group: 'planning', icon: 'deliveryPlans' },
  { to: '/purchase-requests', label: 'purchaseRequests', permission: 'purchase-request.view', group: 'planning', icon: 'purchaseRequests' },
  { to: '/transfers', label: 'transfers', permission: 'transfer.view', group: 'planning', icon: 'transfers' },
  { to: '/reports', label: 'reports', permission: 'report.view', group: 'reports', icon: 'reports' },
  { to: '/catalog', label: 'catalog', permission: 'catalog.view', group: 'data', icon: 'catalog' },
  { to: '/imports', label: 'imports', permission: 'import.view', group: 'data', icon: 'imports' },
  { to: '/users', label: 'users', permission: 'user.view', group: 'admin', icon: 'users' },
  { to: '/roles', label: 'roles', permission: 'role.view', group: 'admin', icon: 'roles' },
  { to: '/audit', label: 'audit', permission: 'audit.view', group: 'admin', icon: 'audit' },
  { to: '/home', label: 'home', permission: null, group: 'personal', icon: 'home', sidebar: false },
];

/** Các mục người dùng được thấy, giữ nguyên thứ tự của `items`. `can` nhận mã quyền (vd. 'user.view'). */
export function visibleMenu(items: readonly MenuItem[], can: (permission: string) => boolean): MenuItem[] {
  return items.filter((m) => m.permission === null || can(m.permission));
}

/** Mục vẽ ở thanh bên và ngăn kéo (AC-LAY-02.7): bỏ mục `sidebar: false`. QuickSearch và breadcrumb dùng danh sách chưa lọc. */
export function sidebarMenu(items: readonly MenuItem[]): MenuItem[] {
  return items.filter((m) => m.sidebar !== false);
}

export interface MenuSection {
  group: MenuGroupKey;
  items: MenuItem[];
}

/** Gom các mục liền nhau cùng nhóm; nhóm không còn mục nào (không có quyền) tự biến mất. Không đổi thứ tự mục. */
export function groupMenu(items: readonly MenuItem[]): MenuSection[] {
  const sections: MenuSection[] = [];
  for (const m of items) {
    const last = sections[sections.length - 1];
    if (last && last.group === m.group) last.items.push(m);
    else sections.push({ group: m.group, items: [m] });
  }
  return sections;
}

/** Mục đang chọn theo đường dẫn: `/` chỉ khớp đúng trang chủ, các mục khác khớp cả đường dẫn con (vd. /position/…). */
export function isActivePath(itemTo: string, pathname: string): boolean {
  if (itemTo === '/') return pathname === '/';
  return pathname === itemTo || pathname.startsWith(`${itemTo}/`);
}
