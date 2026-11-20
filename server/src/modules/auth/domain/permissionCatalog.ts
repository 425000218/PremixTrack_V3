// Danh mục mã quyền dạng dữ liệu cho màn hình Phân quyền (A1): mã, nhóm, nhãn tiếng Việt, mã có thuộc bộ cố định của ADMIN.
// Hàm thuần; nguồn duy nhất của danh sách mã vẫn là PERMISSIONS (permissions.ts) — client không giữ danh mục riêng.
import { ADMIN_PERMISSIONS, PERMISSIONS, permissionGroup, type Permission, type PermissionGroup } from './permissions.js';

export const PERMISSION_GROUP_LABELS: Readonly<Record<PermissionGroup, string>> = {
  dashboard: 'Tổng quan',
  position: 'Vị thế tồn kho',
  import: 'Nạp dữ liệu',
  catalog: 'Danh mục',
  block: 'Tồn bị khóa',
  transfer: 'Điều chuyển',
  'delivery-plan': 'Kế hoạch giao',
  'purchase-request': 'Đề nghị mua',
  'purchase-need': 'Danh sách cần mua',
  'transfer-request': 'Đề nghị điều chuyển',
  report: 'Báo cáo',
  user: 'Tài khoản, phân quyền',
  system: 'Hệ thống',
};

export const PERMISSION_LABELS: Readonly<Record<Permission, string>> = {
  'dashboard.view': 'Xem Bảng điều khiển',
  'position.view': 'Xem vị thế, chi tiết cặp, nhu cầu sửa tay',
  'demand-override.edit': 'Sửa, bỏ nhu cầu tháng',
  'import.view': 'Xem lịch sử nạp, cảnh báo',
  'import.run': 'Nạp file D365, Forecast, Master Data',
  'catalog.view': 'Xem Danh mục',
  'material.edit': 'Sửa thuộc tính nguyên liệu',
  'supplier.edit': 'Sửa lead time nhà cung cấp',
  'factory-material.edit': 'Bật, tắt theo dõi cặp nhà máy – nguyên liệu',
  'threshold.edit': 'Ghi đè ngưỡng theo cặp',
  'system-config.edit': 'Sửa cấu hình chung',
  'block.view': 'Xem tồn bị khóa',
  'block.create': 'Khóa tồn',
  'block.release': 'Mở khóa tồn',
  'transfer.view': 'Tra cứu điều chuyển nội bộ (TO)',
  'delivery-plan.view': 'Xem kế hoạch giao',
  'delivery-plan.edit': 'Sửa kế hoạch giao, nút Đề xuất',
  'purchase-request.view': 'Xem đề nghị mua, gợi ý',
  'purchase-request.create': 'Tạo đề nghị mua',
  'purchase-request.status': 'Đổi trạng thái đề nghị mua',
  'purchase-request.export': 'Xuất Excel đề nghị mua',
  'purchase-need.view': 'Xem danh sách cần mua',
  'purchase-need.edit': 'Đưa cặp thiếu nguồn vào danh sách cần mua, đổi trạng thái',
  'transfer-request.view': 'Xem đề nghị điều chuyển',
  'transfer-request.create': 'Xem đề xuất nguồn, tạo đề nghị điều chuyển',
  'transfer-request.status': 'Đổi trạng thái đề nghị điều chuyển, xác nhận khớp TO',
  'transfer-request.export': 'Xuất Excel đề nghị điều chuyển',
  'report.view': 'Xem báo cáo (lịch nhập, nhập theo NCC, tiêu hao, biến động dự báo, theo dõi PO)',
  'user.view': 'Xem danh sách tài khoản',
  'user.create': 'Tạo tài khoản',
  'user.update': 'Sửa, khóa tài khoản, gán vai trò, nhà máy, đặt lại mật khẩu',
  'user.delete': 'Xóa tài khoản chưa có dữ liệu',
  'role.view': 'Xem Phân quyền, danh mục quyền',
  'role.manage': 'Tạo, sửa, xóa vai trò và quyền',
  'api-docs.view': 'Xem tài liệu API',
  'audit.view': 'Xem Nhật ký thao tác',
};

export interface PermissionInfo {
  code: Permission;
  group: PermissionGroup;
  label: string;
  /** Thuộc bộ quyền cố định của ADMIN (A4): ADMIN luôn có, không sửa được. */
  adminFixed: boolean;
}

export interface PermissionCatalog {
  groups: { group: PermissionGroup; label: string }[];
  permissions: PermissionInfo[];
}

export function permissionCatalog(): PermissionCatalog {
  const present = new Set(PERMISSIONS.map(permissionGroup));
  return {
    groups: (Object.keys(PERMISSION_GROUP_LABELS) as PermissionGroup[])
      .filter((g) => present.has(g))
      .map((group) => ({ group, label: PERMISSION_GROUP_LABELS[group] })),
    permissions: PERMISSIONS.map((code) => ({
      code,
      group: permissionGroup(code),
      label: PERMISSION_LABELS[code],
      adminFixed: ADMIN_PERMISSIONS.includes(code),
    })),
  };
}
