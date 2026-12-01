// Gập/mở nhóm ở thanh bên (UI-9, AC-ALL-07.20; chủ dự án duyệt 01/12/2026). Hàm THUẦN nhận "kho lưu" làm tham số, không chạm DOM hay React,
// để test được ở server/tests/unit/sidebarGroups.test.ts. Cùng họ khóa với chế độ thanh bên (SIDEBAR_KEY_PREFIX): giá trị chỉ là mảng khóa
// nhóm đang gập (monitor, planning…), không phải token hay dữ liệu nghiệp vụ. Không lưu lên server.
import type { MenuGroupKey, MenuItem } from '../menu';
import { navBadgeOf, type NavBadge, type NavCounts } from '../navCounts';
import { sidebarKey, type SidebarStore } from './sidebarMode';

/** Khóa localStorage của danh sách nhóm đang gập, theo người dùng. */
export function sidebarGroupsKey(userId: number | null): string {
  return `${sidebarKey(userId)}:groups`;
}

/** Đọc các nhóm đang gập; không có kho, không có khóa, giá trị hỏng hoặc kho ném lỗi → rỗng (mọi nhóm mở). */
export function readCollapsedGroups(store: SidebarStore | null, userId: number | null): string[] {
  if (!store) return [];
  const key = sidebarGroupsKey(userId);
  try {
    const saved: unknown = JSON.parse(store.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter((g): g is string => typeof g === 'string') : [];
  } catch {
    return [];
  }
}

/** Ghi danh sách nhóm đang gập; lỗi ghi bị nuốt và trả false: lựa chọn vẫn có tác dụng trong phiên. */
export function writeCollapsedGroups(store: SidebarStore | null, userId: number | null, collapsed: readonly string[]): boolean {
  if (!store) return false;
  const key = sidebarGroupsKey(userId);
  try {
    store.setItem(key, JSON.stringify(collapsed));
    return true;
  } catch {
    return false;
  }
}

/** Đang gập thì mở, đang mở thì gập. */
export function toggleGroup(collapsed: readonly string[], group: MenuGroupKey): string[] {
  return collapsed.includes(group) ? collapsed.filter((g) => g !== group) : [...collapsed, group];
}

/** Nhóm chứa trang đang mở LUÔN mở; nhóm khác theo lựa chọn đã nhớ. */
export function isGroupOpen(group: MenuGroupKey, collapsed: readonly string[], hasActiveItem: boolean): boolean {
  return hasActiveItem || !collapsed.includes(group);
}

/** Các số đếm của mục trong nhóm, để tiêu đề nhóm đang gập vẫn báo (chấm + câu cho trình đọc màn hình). Không cộng gộp vì mỗi số một đơn vị. */
export function groupBadges(items: readonly MenuItem[], counts: NavCounts | null): NavBadge[] {
  return items.map((m) => navBadgeOf(m, counts)).filter((b): b is NavBadge => b !== null);
}
