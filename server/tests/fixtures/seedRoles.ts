// Đáp án dữ liệu khởi tạo 4 vai trò (ADMIN 36 = đủ mọi mã từ 08/11/2026 BR-58, trước đó 21; PLANNER 25, FACTORY 12, VIEWER 8 = 81 dòng,
// sau F10 / migration 011; 77 dòng sau F09 / migration 009).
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
  'demand-override.edit': ['ADMIN', 'PLANNER', 'FACTORY'],
  'import.view': ['ADMIN', 'PLANNER'],
  'import.run': ['ADMIN', 'PLANNER'],
  'catalog.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'material.edit': ['ADMIN'],
  'supplier.edit': ['ADMIN'],
  'factory-material.edit': ['ADMIN', 'PLANNER'],
  'threshold.edit': ['ADMIN', 'PLANNER'],
  'system-config.edit': ['ADMIN'],
  'block.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'block.create': ['ADMIN', 'PLANNER', 'FACTORY'],
  'block.release': ['ADMIN', 'PLANNER', 'FACTORY'],
  'delivery-plan.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'delivery-plan.edit': ['ADMIN', 'PLANNER', 'FACTORY'],
  'purchase-request.view': ['ADMIN', 'PLANNER'],
  'purchase-request.create': ['ADMIN', 'PLANNER'],
  'purchase-request.status': ['ADMIN', 'PLANNER'],
  'purchase-request.export': ['ADMIN', 'PLANNER'],
  'purchase-need.view': ['ADMIN', 'PLANNER'],
  'purchase-need.edit': ['ADMIN', 'PLANNER'],
  'user.view': ['ADMIN'],
  'user.create': ['ADMIN'],
  'user.update': ['ADMIN'],
  'user.delete': ['ADMIN'],
  'role.view': ['ADMIN'],
  'role.manage': ['ADMIN'],
  'transfer.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'transfer-request.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'transfer-request.create': ['ADMIN', 'PLANNER'],
  'transfer-request.status': ['ADMIN', 'PLANNER'],
  'transfer-request.export': ['ADMIN', 'PLANNER'],
  'report.view': ['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER'],
  'api-docs.view': ['ADMIN'],
  'audit.view': ['ADMIN'],
};

export const SEED_SCOPE: Record<SeedRole, FactoryScope> = { ADMIN: 'ALL', PLANNER: 'ALL', FACTORY: 'ASSIGNED', VIEWER: 'ALL' };

export function seedPermissions(role: SeedRole): Permission[] {
  return PERMISSIONS.filter((p) => SEED_MATRIX[p].includes(role));
}
