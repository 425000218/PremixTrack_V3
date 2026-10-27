// Đáp án dữ liệu khởi tạo 4 vai trò (đặc tả 3.3b, ma trận sau bước 5a: ADMIN 21, PLANNER 20, FACTORY 10, VIEWER 6 = 57 dòng; thêm purchase-need.* ở F08b).
// Đổi dữ liệu khởi tạo phải sửa cả docs/domain/roles-permissions.md, database/seed/02_sys_Role.sql, migration và đáp án này
// (test permissionMatrix.test.ts so cả ba).
import type { FactoryScope } from '../../src/modules/auth/domain/AuthUser.js';
import { PERMISSIONS, type Permission } from '../../src/modules/auth/domain/permissions.js';

export type SeedRole = 'ADMIN' | 'PLANNER' | 'FACTORY' | 'VIEWER';
export const SEED_ROLE_CODES: SeedRole[] = ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'];

/** Mã quyền → vai trò khởi tạo có quyền. */
export const SEED_MATRIX: Record<Permission, SeedRole[]> = {
  'dashboard.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'position.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'demand-override.edit': ['PLANNER', 'FACTORY'],
  'import.view': ['ADMIN', 'PLANNER'],
  'import.run': ['PLANNER'],
  'catalog.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'material.edit': ['ADMIN'],
  'supplier.edit': ['ADMIN'],
  'factory-material.edit': ['PLANNER'],
  'threshold.edit': ['ADMIN', 'PLANNER'],
  'system-config.edit': ['ADMIN'],
  'block.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'block.create': ['PLANNER', 'FACTORY'],
  'block.release': ['PLANNER', 'FACTORY'],
  'delivery-plan.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'delivery-plan.edit': ['PLANNER', 'FACTORY'],
  'purchase-request.view': ['ADMIN', 'PLANNER'],
  'purchase-request.create': ['PLANNER'],
  'purchase-request.status': ['PLANNER'],
  'purchase-request.export': ['PLANNER'],
  'purchase-need.view': ['ADMIN', 'PLANNER'],
  'purchase-need.edit': ['PLANNER'],
  'user.view': ['ADMIN'],
  'user.create': ['ADMIN'],
  'user.update': ['ADMIN'],
  'user.delete': ['ADMIN'],
  'role.view': ['ADMIN'],
  'role.manage': ['ADMIN'],
  'transfer.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'api-docs.view': ['ADMIN'],
  'audit.view': ['ADMIN'],
};

export const SEED_SCOPE: Record<SeedRole, FactoryScope> = { ADMIN: 'ALL', PLANNER: 'ALL', FACTORY: 'ASSIGNED', VIEWER: 'ALL' };

export function seedPermissions(role: SeedRole): Permission[] {
  return PERMISSIONS.filter((p) => SEED_MATRIX[p].includes(role));
}
