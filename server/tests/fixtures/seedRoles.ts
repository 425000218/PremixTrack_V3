// Đáp án dữ liệu khởi tạo 4 vai trò (đặc tả 3.3, DM-27). Chép phần dữ liệu từ PremixTrack-FE server/tests/fixtures/seedRoles.ts
// (bỏ phần dựng requireAuth của Express). Đổi dữ liệu khởi tạo phải sửa cả docs, database/seed/02_sys_Role.sql và đáp án này.
import type { FactoryScope } from '../../src/modules/auth/domain/AuthUser.js';
import { PERMISSIONS, type Permission } from '../../src/modules/auth/domain/permissions.js';

export type SeedRole = 'ADMIN' | 'PLANNER' | 'FACTORY' | 'VIEWER';
export const SEED_ROLE_CODES: SeedRole[] = ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'];

/** Mã quyền → vai trò khởi tạo có quyền (ADMIN luôn có). */
export const SEED_MATRIX: Record<Permission, SeedRole[]> = {
  'dashboard.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'position.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'demand-override.edit': ['ADMIN', 'PLANNER'],
  'import.view': ['ADMIN', 'PLANNER'],
  'import.run': ['ADMIN', 'PLANNER'],
  'catalog.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'material.edit': ['ADMIN'],
  'supplier.edit': ['ADMIN'],
  'factory-material.edit': ['ADMIN'],
  'threshold.edit': ['ADMIN', 'PLANNER'],
  'system-config.edit': ['ADMIN'],
  'block.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'block.create': ['ADMIN', 'PLANNER', 'FACTORY'],
  'block.release': ['ADMIN', 'PLANNER', 'FACTORY'],
  'delivery-plan.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'delivery-plan.edit': ['ADMIN', 'PLANNER'],
  'purchase-request.view': ['ADMIN', 'PLANNER'],
  'purchase-request.create': ['ADMIN', 'PLANNER'],
  'purchase-request.status': ['ADMIN', 'PLANNER'],
  'purchase-request.export': ['ADMIN', 'PLANNER'],
  'user.view': ['ADMIN'],
  'user.create': ['ADMIN'],
  'user.update': ['ADMIN'],
  'user.delete': ['ADMIN'],
  'role.view': ['ADMIN'],
  'role.manage': ['ADMIN'],
  'transfer.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'api-docs.view': ['ADMIN'],
};

export const SEED_SCOPE: Record<SeedRole, FactoryScope> = { ADMIN: 'ALL', PLANNER: 'ALL', FACTORY: 'ASSIGNED', VIEWER: 'ALL' };

export function seedPermissions(role: SeedRole): Permission[] {
  return PERMISSIONS.filter((p) => SEED_MATRIX[p].includes(role));
}
