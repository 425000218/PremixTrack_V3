// Repository giả cho test service và e2e của F01b (quản lý tài khoản), dùng CHUNG kho người dùng với
// FakeAuthUserRepository để Guard thấy ngay thay đổi (A6: khóa, đổi vai trò, đổi nhà máy → request kế tiếp).
// Mô phỏng lớp an toàn của SP: trùng username → lỗi 50409, vai trò / nhà máy lạ → 50400, không có → 50404. Dữ liệu ảo (BR-30).
import { resolvePermissions } from '../../src/modules/auth/domain/permissions.js';
import type {
  AuditActor,
  NewRole,
  NewUserAccount,
  RoleChanges,
  RoleListFilter,
  RoleRepository,
  RoleSummary,
  UserAccount,
  UserAccountChanges,
  UserAccountRepository,
  UserDataUsageRow,
  UserListFilter,
} from '../../src/modules/auth/ports.js';
import type { Factory, FactoryListFilter, FactoryRepository } from '../../src/modules/master-data/ports.js';
import { SEED_ROLE_CODES, SEED_SCOPE, seedPermissions } from '../fixtures/seedRoles.js';
import type { FakeAuthUserRepository } from './authFakes.js';

/** Lỗi giống lỗi THROW của SP (Exception Filter đổi theo `number`). */
export function sqlThrow(number: number, message: string): Error {
  return Object.assign(new Error(message), { number });
}

export class FakeRoleRepository implements RoleRepository {
  readonly roles: RoleSummary[] = SEED_ROLE_CODES.map((code) => ({
    roleCode: code,
    roleName: `Vai trò ${code}`,
    description: null,
    factoryScope: SEED_SCOPE[code],
    isSystem: code === 'ADMIN',
    permissions: resolvePermissions(code, seedPermissions(code)),
    userCount: 0,
  }));

  /** Vai trò tự tạo (TASK-039), vd vai trò có user.* nhưng không phải ADMIN (A7). */
  addRole(roleCode: string, permissions: string[], factoryScope: 'ALL' | 'ASSIGNED' = 'ALL'): void {
    this.roles.push({
      roleCode,
      roleName: `Vai trò ${roleCode}`,
      description: null,
      factoryScope,
      isSystem: false,
      permissions: resolvePermissions(roleCode, permissions),
      userCount: 0,
    });
  }

  find(roleCode: string): RoleSummary | undefined {
    return this.roles.find((r) => r.roleCode === roleCode);
  }

  /** Lọc, sắp xếp, cắt trang như usp_Role_List (ADMIN trước khi không sắp theo cột). */
  async page(filter: RoleListFilter): Promise<{ items: RoleSummary[]; totalItems: number }> {
    const needle = filter.search?.toLowerCase();
    const matched = this.roles.filter(
      (r) =>
        (!filter.factoryScope || r.factoryScope === filter.factoryScope) &&
        (!needle || [r.roleCode, r.roleName, r.description ?? ''].some((v) => v.toLowerCase().includes(needle))),
    );
    const dir = filter.order === 'desc' ? -1 : 1;
    const key = (r: RoleSummary): string | number => (filter.sort === 'userCount' ? r.userCount : r[filter.sort]);
    const sorted = [...matched].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      // Như SP: sắp theo mã tăng dần là thứ tự mặc định (vai trò hệ thống trước, rồi theo mã).
      const byKey = filter.sort === 'roleCode' && dir === 1 ? 0 : ka < kb ? -1 : ka > kb ? 1 : 0;
      return byKey * dir || Number(b.isSystem) - Number(a.isSystem) || a.roleCode.localeCompare(b.roleCode);
    });
    const items = filter.limit === null ? sorted : sorted.slice(filter.offset, filter.offset + filter.limit);
    return { items: structuredClone(items), totalItems: matched.length };
  }

  async findByCode(roleCode: string): Promise<RoleSummary | null> {
    const role = this.find(roleCode);
    return role ? structuredClone(role) : null;
  }

  readonly writes: { op: 'create' | 'update' | 'delete'; roleCode: string; actor: AuditActor }[] = [];

  async create(role: NewRole, actor: AuditActor): Promise<void> {
    if (this.find(role.roleCode)) throw sqlThrow(50409, 'Mã vai trò đã có');
    if (this.roles.some((r) => r.roleName.toLowerCase() === role.roleName.toLowerCase())) throw sqlThrow(50409, 'Tên vai trò đã có');
    this.roles.push({ ...role, isSystem: false, permissions: resolvePermissions(role.roleCode, role.permissions), userCount: 0 });
    this.writes.push({ op: 'create', roleCode: role.roleCode, actor });
  }

  async update(roleCode: string, changes: RoleChanges, actor: AuditActor): Promise<void> {
    const role = this.find(roleCode);
    if (!role) throw sqlThrow(50404, 'Không có vai trò này');
    if (role.isSystem) throw sqlThrow(50403, 'Vai trò hệ thống ADMIN không sửa quyền, phạm vi');
    if (this.roles.some((r) => r.roleCode !== roleCode && r.roleName.toLowerCase() === changes.roleName.toLowerCase())) {
      throw sqlThrow(50409, 'Tên vai trò đã có');
    }
    Object.assign(role, { ...changes, permissions: resolvePermissions(roleCode, changes.permissions) });
    this.writes.push({ op: 'update', roleCode, actor });
  }

  async delete(roleCode: string, actor: AuditActor): Promise<{ userCount: number } | null> {
    const role = this.find(roleCode);
    if (!role) throw sqlThrow(50404, 'Không có vai trò này');
    if (role.isSystem) throw sqlThrow(50403, 'Vai trò hệ thống ADMIN không xóa được');
    if (role.userCount > 0) return { userCount: role.userCount };
    this.roles.splice(this.roles.indexOf(role), 1);
    this.writes.push({ op: 'delete', roleCode, actor });
    return null;
  }
}

export interface RecordedCall {
  op: 'create' | 'update' | 'setFactories' | 'setPassword' | 'delete';
  userId: number;
  actor: AuditActor;
}

export class FakeUserAccountRepository implements UserAccountRepository {
  readonly calls: RecordedCall[] = [];
  /** Dữ liệu đã có theo UserID (D3); không có = xóa được. */
  readonly usage = new Map<number, UserDataUsageRow[]>();
  readonly lastFilter: UserListFilter[] = [];
  private readonly createdAt = new Map<number, string>();

  constructor(
    private readonly auth: FakeAuthUserRepository,
    private readonly roles: FakeRoleRepository,
    /** Nhà máy có trong dim_Factory. */
    readonly factoryIds: number[] = [1, 2, 3, 4, 5],
  ) {}

  private toAccount(userId: number): UserAccount | null {
    const found = this.auth.users.get(userId);
    if (!found) return null;
    const u = found.user;
    const at = this.createdAt.get(userId) ?? `2026-10-01T00:00:${String(userId % 60).padStart(2, '0')}.000Z`;
    return {
      userId: u.userId,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      roleName: u.roleName,
      factoryScope: u.factoryScope,
      isActive: u.isActive,
      factoryIds: [...u.factoryIds].sort((a, b) => a - b),
      createdAt: at,
      updatedAt: at,
    };
  }

  private requireRole(roleCode: string) {
    const role = this.roles.find(roleCode);
    if (!role) throw sqlThrow(50400, 'Vai trò không tồn tại');
    return role;
  }

  private checkFactories(ids: number[]) {
    if (ids.some((id) => !this.factoryIds.includes(id))) throw sqlThrow(50400, 'Có nhà máy không tồn tại');
  }

  async list(filter: UserListFilter): Promise<{ items: UserAccount[]; totalItems: number }> {
    this.lastFilter.push(filter);
    const term = filter.search?.toLowerCase();
    const all = [...this.auth.users.keys()]
      .map((id) => this.toAccount(id)!)
      .filter((a) => (filter.role ? a.role === filter.role : true))
      .filter((a) => (filter.isActive === undefined ? true : a.isActive === filter.isActive))
      .filter((a) => (filter.factoryId ? a.factoryIds.includes(filter.factoryId) : true))
      .filter((a) => (term ? [a.username, a.fullName, a.email ?? ''].some((v) => v.toLowerCase().includes(term)) : true));
    const key = (a: UserAccount): string | number =>
      filter.sort === 'fullName' ? a.fullName : filter.sort === 'role' ? a.roleName : filter.sort === 'isActive' ? Number(a.isActive) : filter.sort === 'createdAt' ? a.createdAt : a.username;
    all.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      const c = ka < kb ? -1 : ka > kb ? 1 : a.username.localeCompare(b.username);
      return filter.order === 'desc' ? -c : c;
    });
    const items = filter.limit === null ? all.slice(filter.offset) : all.slice(filter.offset, filter.offset + filter.limit);
    return { items, totalItems: all.length };
  }

  async findById(userId: number): Promise<UserAccount | null> {
    return this.toAccount(userId);
  }

  async create(account: NewUserAccount, actor: AuditActor): Promise<number> {
    const role = this.requireRole(account.role);
    this.checkFactories(account.factoryIds);
    if (role.factoryScope === 'ASSIGNED' && account.factoryIds.length === 0) throw sqlThrow(50400, 'Phải có ít nhất một nhà máy');
    if ([...this.auth.users.values()].some((u) => u.user.username === account.username)) throw sqlThrow(50409, 'Tên đăng nhập đã có');
    const userId = Math.max(0, ...this.auth.users.keys()) + 1;
    this.auth.users.set(userId, {
      passwordHash: account.passwordHash,
      user: {
        userId,
        username: account.username,
        fullName: account.fullName,
        email: account.email,
        role: role.roleCode,
        roleName: role.roleName,
        factoryScope: role.factoryScope,
        isActive: true,
        factoryIds: [...account.factoryIds],
        permissions: [...role.permissions],
      },
    });
    this.createdAt.set(userId, new Date(Date.UTC(2026, 9, 17, 0, 0, userId)).toISOString());
    this.calls.push({ op: 'create', userId, actor });
    return userId;
  }

  async update(userId: number, changes: UserAccountChanges, actor: AuditActor): Promise<void> {
    const found = this.auth.users.get(userId);
    if (!found) throw sqlThrow(50404, 'Không có tài khoản này');
    const role = this.requireRole(changes.role);
    if (role.factoryScope === 'ASSIGNED' && found.user.factoryIds.length === 0) throw sqlThrow(50400, 'Gán nhà máy trước');
    Object.assign(found.user, {
      fullName: changes.fullName,
      email: changes.email,
      role: role.roleCode,
      roleName: role.roleName,
      factoryScope: role.factoryScope,
      isActive: changes.isActive,
      permissions: [...role.permissions],
    });
    this.calls.push({ op: 'update', userId, actor });
  }

  async setFactories(userId: number, factoryIds: number[], actor: AuditActor): Promise<void> {
    const found = this.auth.users.get(userId);
    if (!found) throw sqlThrow(50404, 'Không có tài khoản này');
    this.checkFactories(factoryIds);
    if (found.user.factoryScope === 'ASSIGNED' && factoryIds.length === 0) throw sqlThrow(50400, 'Phải có ít nhất một nhà máy');
    found.user.factoryIds = [...factoryIds];
    this.calls.push({ op: 'setFactories', userId, actor });
  }

  async setPassword(userId: number, passwordHash: string, actor: AuditActor): Promise<void> {
    const found = this.auth.users.get(userId);
    if (!found) throw sqlThrow(50404, 'Không có tài khoản này');
    found.passwordHash = passwordHash;
    this.calls.push({ op: 'setPassword', userId, actor });
  }

  async delete(userId: number, actor: AuditActor): Promise<UserDataUsageRow[]> {
    if (!this.auth.users.has(userId)) throw sqlThrow(50404, 'Không có tài khoản này');
    const usage = (this.usage.get(userId) ?? []).filter((u) => u.count > 0);
    this.calls.push({ op: 'delete', userId, actor });
    if (usage.length > 0) return usage;
    this.auth.users.delete(userId);
    return [];
  }
}

export class FakeFactoryRepository implements FactoryRepository {
  readonly lastFilter: FactoryListFilter[] = [];

  constructor(
    readonly factories: Factory[],
    /** Nhà máy gán theo UserID (sys_User_Factory). */
    private readonly assigned: (userId: number) => number[],
  ) {}

  async list(filter: FactoryListFilter): Promise<{ items: Factory[]; totalItems: number }> {
    this.lastFilter.push(filter);
    const allowed = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const all = this.factories.filter((f) => allowed === null || allowed.includes(f.factoryId));
    const items = filter.limit === null ? all.slice(filter.offset) : all.slice(filter.offset, filter.offset + filter.limit);
    return { items, totalItems: all.length };
  }
}

export function fakeFactories(count: number): Factory[] {
  return Array.from({ length: count }, (_, i) => ({
    factoryId: i + 1,
    factoryCode: `NM${String(i + 1).padStart(2, '0')}`,
    warehouseCode: `K${String(i + 1).padStart(2, '0')}`,
    factoryName: `Nhà máy thử ${i + 1}`,
    region: 'SOUTH',
    plantType: null,
    isActive: true,
  }));
}
