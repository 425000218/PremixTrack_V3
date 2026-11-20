// RBAC động (TASK-039, plans/TASK-039-plan.md mục 3): DANH MỤC mã quyền nằm ở code (A1) — mỗi mã gắn với chỗ code
// kiểm (requirePermission ở route, hasPermission ở service, CLI). Vai trò nào có mã nào lưu ở CSDL (sys_Role_Permission,
// DM-27), đọc kèm người dùng mỗi request. ADMIN là vai trò hệ thống luôn có MỌI mã trong danh mục, tính ở đây (ADMIN_PERMISSIONS),
// không phụ thuộc dòng CSDL (A4; BR-58 quyết 08/11/2026 thay bộ 21 quyền của Q2).
// Đọc dữ liệu tra cứu dùng chung (nhà máy, NL, NCC, cấu hình) không có mã quyền: mọi người đã đăng nhập (A5).

/** Nhóm quyền theo module (thứ tự hiển thị ở màn hình Phân quyền). */
export const PERMISSION_GROUPS = [
  'dashboard',
  'position',
  'import',
  'catalog',
  'block',
  'transfer',
  'delivery-plan',
  'purchase-request',
  'purchase-need',
  'transfer-request',
  'report',
  'user',
  'system',
] as const;
export type PermissionGroup = (typeof PERMISSION_GROUPS)[number];

export const PERMISSIONS = [
  'dashboard.view', //           màn hình Tổng quan, GET /dashboard/summary
  'position.view', //            vị thế, chi tiết, nhu cầu sửa tay (xem)
  'demand-override.edit', //     sửa, bỏ nhu cầu tháng sửa tay
  'import.view', //              lịch sử nạp, cảnh báo của lần nạp
  'import.run', //               nạp file D365, Forecast, Master (web và CLI)
  'catalog.view', //             màn hình Danh mục (API tra cứu vẫn mở, A5)
  'material.edit', //            sửa thuộc tính NL
  'supplier.edit', //            sửa lead time NCC
  'factory-material.edit', //    bật, tắt theo dõi cặp NM–NL
  'threshold.edit', //           ghi đè ngưỡng theo cặp
  'system-config.edit', //       sửa cfg_System
  'block.view', //               xem tồn bị khóa
  'block.create', //             khóa tồn
  'block.release', //            mở khóa tồn
  'delivery-plan.view', //       xem kế hoạch giao
  'delivery-plan.edit', //       sửa kế hoạch giao, nút Đề xuất
  'purchase-request.view', //    xem đề nghị mua, gợi ý
  'purchase-request.create', //  tạo đề nghị mua
  'purchase-request.status', //  đổi trạng thái đề nghị
  'purchase-request.export', //  xuất Excel đề nghị
  'purchase-need.view', //       xem danh sách cần mua (F08b, Q-028)
  'purchase-need.edit', //       đưa cặp thiếu nguồn vào danh sách, đổi trạng thái (F08b)
  'transfer.view', //             tra cứu TO: danh sách, lọc, chi tiết (plan TASK-TO)
  'transfer-request.view', //    xem đề nghị điều chuyển (F09, BR-66; NM gán: bên cho hoặc bên nhận)
  'transfer-request.create', //  xem đề xuất nguồn, tạo đề nghị điều chuyển (BR-60, BR-61, BR-63)
  'transfer-request.status', //  đổi trạng thái, xác nhận khớp TO (BR-63, BR-65)
  'transfer-request.export', //  xuất Excel đề nghị điều chuyển
  'report.view', //              trang Báo cáo /reports, mọi GET /reports/* (F10, BR-75; chỉ đọc)
  'user.view', //                màn hình Tài khoản, danh sách
  'user.create', //              tạo tài khoản
  'user.update', //              sửa tài khoản, gán vai trò, nhà máy, khóa, đặt lại mật khẩu
  'user.delete', //              xóa tài khoản chưa có dữ liệu
  'role.view', //                màn hình Phân quyền, danh sách vai trò, danh mục quyền
  'role.manage', //              tạo, sửa, xóa vai trò và quyền của vai trò
  'api-docs.view', //            tài liệu API /api/docs/
  'audit.view', //               màn hình Nhật ký thao tác, API xem nhật ký (Q7, chỉ ADMIN)
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Nhóm của một mã: phần trước dấu chấm, riêng một số mã gom về nhóm module chứa nó. */
const GROUP_OF: Readonly<Partial<Record<Permission, PermissionGroup>>> = {
  'demand-override.edit': 'position',
  'material.edit': 'catalog',
  'supplier.edit': 'catalog',
  'factory-material.edit': 'catalog',
  'threshold.edit': 'catalog',
  'system-config.edit': 'catalog',
  'role.view': 'user',
  'role.manage': 'user',
  'api-docs.view': 'system',
  'audit.view': 'system',
};

export function permissionGroup(permission: Permission): PermissionGroup {
  return GROUP_OF[permission] ?? (permission.split('.')[0] as PermissionGroup);
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/** Mã vai trò hệ thống: bộ quyền cố định (ADMIN_PERMISSIONS), phạm vi mọi nhà máy, không sửa quyền, không xóa (A4). */
export const ADMIN_ROLE = 'ADMIN';

/**
 * Quyền cố định của ADMIN = TOÀN BỘ danh mục PERMISSIONS (chủ dự án quyết 08/11/2026, BR-58; thay bộ 21 quyền của Q2/Q-028):
 * mã thêm vào danh mục sau này ADMIN có ngay, không phải sửa danh sách riêng. Danh mục (A1) là nguồn duy nhất, CSDL không có bảng mã quyền.
 */
export const ADMIN_PERMISSIONS: readonly Permission[] = PERMISSIONS;

/**
 * Quyền thật của một vai trò từ các dòng CSDL: ADMIN → bộ cố định ADMIN_PERMISSIONS (bỏ qua dòng CSDL, A4);
 * vai trò khác → các mã có trong danh mục (mã lạ còn sót trong CSDL bị bỏ qua), theo thứ tự danh mục.
 */
export function resolvePermissions(roleCode: string, stored: readonly string[]): Permission[] {
  if (roleCode === ADMIN_ROLE) return PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p));
  const set = new Set(stored);
  return PERMISSIONS.filter((p) => set.has(p));
}

export function hasPermission(user: { readonly permissions: readonly string[] }, permission: Permission): boolean {
  return user.permissions.includes(permission);
}
