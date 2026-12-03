// Gập/mở nhóm ở thanh bên (UI-9, AC-ALL-07.20; chủ dự án duyệt 01/12/2026). Hàm THUẦN nhận "kho lưu" làm tham số, không chạm DOM hay React,
// để test được ở server/tests/unit/sidebarGroups.test.ts. Cùng họ khóa với chế độ thanh bên (SIDEBAR_KEY_PREFIX): giá trị chỉ là mảng khóa
// nhóm đang gập (monitor, planning…), không phải token hay dữ liệu nghiệp vụ. Không lưu lên server.
import type { MenuGroupKey, MenuItem } from '../menu';
import { NAV_COUNT_CAP, navBadgeOf, type NavBadge, type NavCounts } from '../navCounts';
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

/**
 * Mở hay gập chỉ theo lựa chọn người dùng đã bấm (sửa 02/12/2026): nhóm chứa trang đang mở cũng gập được, chuyển trang không tự mở.
 * Chưa có lựa chọn thì mở.
 */
export function isGroupOpen(group: MenuGroupKey, collapsed: readonly string[]): boolean {
  return !collapsed.includes(group);
}

/**
 * Nút "thu gọn / mở tất cả" (AC-ALL-07.26). `current` = nhóm chứa trang đang xem (null: trang không thuộc nhóm nào).
 * Còn nhóm KHÁC `current` đang mở → thu gọn; ngược lại (đã thu gọn hết) → mở tất cả.
 */
export function groupsAction(groups: readonly MenuGroupKey[], collapsed: readonly string[], current: MenuGroupKey | null): 'collapse' | 'expand' {
  return groups.some((g) => g !== current && isGroupOpen(g, collapsed)) ? 'collapse' : 'expand';
}

/**
 * Danh sách nhóm đang gập sau khi bấm nút. Thu gọn: gập mọi nhóm trừ nhóm chứa trang đang xem (nhóm đó mở). Mở: mở mọi nhóm đang vẽ.
 * Khóa của nhóm không vẽ (người dùng không có quyền) giữ nguyên.
 */
export function toggleAllGroups(groups: readonly MenuGroupKey[], collapsed: readonly string[], current: MenuGroupKey | null): string[] {
  const others = collapsed.filter((g) => !(groups as readonly string[]).includes(g));
  return groupsAction(groups, collapsed, current) === 'collapse' ? [...others, ...groups.filter((g) => g !== current)] : others;
}

/** Các số đếm của mục trong nhóm, để tiêu đề nhóm đang gập vẫn báo (chip tổng + câu đầy đủ từng số cho trình đọc màn hình). */
export function groupBadges(items: readonly MenuItem[], counts: NavCounts | null): NavBadge[] {
  return items.map((m) => navBadgeOf(m, counts)).filter((b): b is NavBadge => b !== null);
}

/**
 * Chip trên tiêu đề nhóm đang gập: cộng các số server đã đếm chỉ để HIỂN THỊ (không đếm lại, không công thức nghiệp vụ), quá 99 hiện "99+".
 * `critical` = trong tổng có số cặp Nguy cấp (tô đỏ). Không có số nào thì null.
 */
export function groupBadgeTotal(badges: readonly NavBadge[]): { count: number; text: string; critical: boolean } | null {
  if (badges.length === 0) return null;
  const count = badges.reduce((sum, b) => sum + b.count, 0);
  return { count, text: count > NAV_COUNT_CAP ? `${NAV_COUNT_CAP}+` : String(count), critical: badges.some((b) => b.key === 'positionCritical') };
}
