// Repository giả cho test e2e của M09 (xem nhật ký) và F01c (A6: quyền theo vai trò đọc lại mỗi request). Dữ liệu ảo (BR-30).
import type { AuditLogEntry, AuditLogFilter, AuditLogRepository } from '../../src/modules/audit/ports.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { FakeAuthUserRepository } from './authFakes.js';
import type { FakeRoleRepository } from './userAdminFakes.js';

export class FakeAuditLogRepository implements AuditLogRepository {
  entries: AuditLogEntry[] = [];
  readonly filters: AuditLogFilter[] = [];

  async list(filter: AuditLogFilter): Promise<{ items: AuditLogEntry[]; totalItems: number }> {
    this.filters.push(filter);
    const matched = this.entries.filter((e) => (filter.userId === undefined || e.userId === filter.userId) && (!filter.result || e.result === filter.result));
    const items = filter.limit === null ? matched : matched.slice(filter.offset, filter.offset + filter.limit);
    return { items: structuredClone(items), totalItems: matched.length };
  }
}

/** Như usp_Auth_GetCurrentUser: quyền của người dùng lấy từ vai trò ở kho vai trò MỖI lần đọc (A6). */
export class RoleBackedAuthUserRepository extends FakeAuthUserRepository {
  constructor(
    users: ConstructorParameters<typeof FakeAuthUserRepository>[0],
    private readonly roleStore: FakeRoleRepository,
  ) {
    super(users);
  }

  override async findSessionUser(userId: number): Promise<SessionUser | null> {
    const user = await super.findSessionUser(userId);
    const role = user ? this.roleStore.find(user.role) : undefined;
    if (!user || !role) return user;
    return { ...user, roleName: role.roleName, factoryScope: role.factoryScope, permissions: [...role.permissions] };
  }
}

export function auditEntry(id: number, overrides: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    auditId: id,
    occurredAt: `2026-10-27T0${id % 10}:00:00.000Z`,
    userId: 1,
    username: 'thu.admin',
    action: 'user.create',
    entityType: 'sys_User',
    entityKey: String(id),
    result: 'SUCCESS',
    detail: null,
    ipAddress: '192.0.2.1',
    ...overrides,
  };
}
