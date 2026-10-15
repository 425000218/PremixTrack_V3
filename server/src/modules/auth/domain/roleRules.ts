// Quy tắc vai trò (TASK-039, plan mục 2): mã vai trò là khóa, không đổi (A2); ADMIN khóa (A4); chỉ ghi mã quyền có
// trong danh mục (A1). Hàm thuần; service gọi rồi ném ValidationError / ForbiddenError.
import type { ErrorDetail } from '../../../common/errors.js';
import { isFactoryScope, type FactoryScope } from './AuthUser.js';
import { ADMIN_ROLE, isPermission, PERMISSIONS, type Permission } from './permissions.js';

/** Chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ; 2–30 ký tự (khớp CK_sys_Role_Code). */
const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,29}$/;

export const ADMIN_ROLE_LOCKED = 'Vai trò ADMIN luôn toàn quyền: không sửa quyền, phạm vi, không xóa';

export function checkRoleCode(code: unknown): ErrorDetail[] {
  return typeof code === 'string' && ROLE_CODE_PATTERN.test(code)
    ? []
    : [{ field: 'roleCode', message: '2–30 ký tự: chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ' }];
}

export interface RoleFields {
  roleName: string;
  description: string | null;
  factoryScope: FactoryScope;
  permissions: Permission[];
}

/**
 * Đọc tên, mô tả, phạm vi, danh sách quyền từ body. Trả lỗi theo từng trường; mã quyền lạ nêu tên mã.
 * Quyền bỏ trùng, xếp theo thứ tự danh mục.
 */
export function parseRoleFields(input: {
  roleName: unknown;
  description?: unknown;
  factoryScope: unknown;
  permissions: unknown;
}): { fields: RoleFields | null; details: ErrorDetail[] } {
  const details: ErrorDetail[] = [];
  const roleName = typeof input.roleName === 'string' ? input.roleName.trim() : '';
  if (roleName.length === 0 || roleName.length > 100) details.push({ field: 'roleName', message: 'Bắt buộc, tối đa 100 ký tự' });

  let description: string | null = null;
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== 'string' || input.description.trim().length > 250) {
      details.push({ field: 'description', message: 'Tối đa 250 ký tự' });
    } else description = input.description.trim() || null;
  }

  if (!isFactoryScope(input.factoryScope)) details.push({ field: 'factoryScope', message: 'Phải là ALL hoặc ASSIGNED' });

  let permissions: Permission[] = [];
  if (!Array.isArray(input.permissions)) {
    details.push({ field: 'permissions', message: 'Danh sách mã quyền (mảng)' });
  } else {
    const unknown = input.permissions.filter((p) => !isPermission(p));
    if (unknown.length > 0) details.push({ field: 'permissions', message: `Mã quyền không có trong danh mục: ${unknown.map(String).join(', ')}` });
    const set = new Set(input.permissions);
    permissions = PERMISSIONS.filter((p) => set.has(p));
  }

  if (details.length > 0) return { fields: null, details };
  return { fields: { roleName, description, factoryScope: input.factoryScope as FactoryScope, permissions }, details };
}

export function isSystemRole(roleCode: string): boolean {
  return roleCode === ADMIN_ROLE;
}
