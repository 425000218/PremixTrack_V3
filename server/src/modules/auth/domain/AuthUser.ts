// Người dùng đã đăng nhập và quy tắc phạm vi nhà máy (domain/roles-permissions.md mục 1).
// Vai trò, phạm vi, quyền đọc từ CSDL mỗi request (TASK-039, A3, A6); không so tên vai trò để quyết quyền.
import type { Permission } from './permissions.js';

/** Mã vai trò (sys_Role.RoleCode), vd ADMIN, PLANNER hoặc vai trò ADMIN tự tạo. */
export type RoleCode = string;

/** Phạm vi nhà máy của vai trò (A3): ALL = mọi nhà máy; ASSIGNED = chỉ nhà máy gán ở sys_User_Factory. */
export const FACTORY_SCOPES = ['ALL', 'ASSIGNED'] as const;
export type FactoryScope = (typeof FACTORY_SCOPES)[number];

export function isFactoryScope(value: unknown): value is FactoryScope {
  return typeof value === 'string' && (FACTORY_SCOPES as readonly string[]).includes(value);
}

export interface AuthUser {
  userId: number;
  username: string;
  role: RoleCode;
  factoryScope: FactoryScope;
  /** Nhà máy được gán (sys_User_Factory); chỉ có ý nghĩa khi phạm vi ASSIGNED. */
  factoryIds: number[];
  /** Quyền của vai trò (resolvePermissions). */
  permissions: readonly Permission[];
}

/** Vai trò phạm vi ALL thấy mọi nhà máy; ASSIGNED chỉ thấy nhà máy được gán. */
export function canAccessFactory(user: AuthUser, factoryId: number): boolean {
  if (user.factoryScope === 'ALL') return true;
  return user.factoryIds.includes(factoryId);
}

/** Phạm vi lọc danh sách: `null` = mọi nhà máy; ASSIGNED → nhà máy được gán. */
export function factoryScope(user: AuthUser): number[] | null {
  return user.factoryScope === 'ASSIGNED' ? user.factoryIds : null;
}

/** Danh tính ghi trong token phiên. Quyền không nằm trong token: đọc lại mỗi request (A6). */
export interface TokenSubject {
  userId: number;
  username: string;
  role: RoleCode;
  factoryIds: number[];
}
