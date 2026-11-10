// Service quản lý tài khoản F01b (plan TASK-B02) với repository giả: thứ tự kiểm 400 → 404 → 403, A7, tự thao tác,
// phạm vi ASSIGNED, D3 (gồm nhật ký thao tác), đặt lại mật khẩu thu hồi token (D3 của plan). Domain userDataUsage: đáp án tính tay.
import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import { dataUsageDetails, USER_DATA_KIND_LABELS } from '../../src/modules/auth/domain/userDataUsage.js';
import { ADMIN_ONLY_MESSAGE } from '../../src/modules/auth/domain/userRules.js';
import { InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import type { VerifiedToken } from '../../src/modules/auth/ports.js';
import { CreateUserService } from '../../src/modules/auth/services/create-user.service.js';
import { DeleteUserService, SELF_DELETE } from '../../src/modules/auth/services/delete-user.service.js';
import { ListUsersService } from '../../src/modules/auth/services/list-users.service.js';
import { OWN_PASSWORD_RESET, ResetUserPasswordService } from '../../src/modules/auth/services/reset-user-password.service.js';
import { SetUserFactoriesService } from '../../src/modules/auth/services/set-user-factories.service.js';
import { ASSIGN_FACTORIES_FIRST, UpdateUserService } from '../../src/modules/auth/services/update-user.service.js';
import type { UserAdminActor } from '../../src/modules/auth/services/user-admin.support.js';
import { ListFactoriesService } from '../../src/modules/master-data/services/list-factories.service.js';
import { toAuthUser } from '../../src/modules/auth/ports.js';
import { seedPermissions } from '../fixtures/seedRoles.js';
import { FakeAuthUserRepository, FakeClock, FakeHasher, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { fakeFactories, FakeFactoryRepository, FakeRoleRepository, FakeUserAccountRepository } from '../support/userAdminFakes.js';

describe('domain userDataUsage (D3)', () => {
  it('mỗi loại có dữ liệu một dòng "<nhãn>: <số> dòng"; bỏ loại 0 dòng; mã lạ giữ nguyên làm nhãn', () => {
    expect(
      dataUsageDetails([
        { kind: 'IMPORT_BATCH', count: 3 },
        { kind: 'THRESHOLD', count: 0 },
        { kind: 'AUDIT_LOG', count: 12 },
        { kind: 'NEW_KIND', count: 1 },
      ]),
    ).toEqual([
      { field: 'IMPORT_BATCH', message: 'Lần nạp file: 3 dòng' },
      { field: 'AUDIT_LOG', message: 'Nhật ký thao tác: 12 dòng' },
      { field: 'NEW_KIND', message: 'NEW_KIND: 1 dòng' },
    ]);
  });

  it('có nhãn cho đủ 10 loại mà usp_User_Delete đếm (9 loại của đặc tả 3.3 D3 + nhật ký)', () => {
    expect(Object.keys(USER_DATA_KIND_LABELS)).toEqual([
      'IMPORT_BATCH',
      'SYSTEM_CONFIG',
      'THRESHOLD',
      'BLOCK_CREATED',
      'BLOCK_RELEASED',
      'DELIVERY_PLAN',
      'PURCHASE_REQUEST',
      'DEMAND_OVERRIDE',
      'ROLE',
      'AUDIT_LOG',
    ]);
  });
});

interface Ctx {
  auth: FakeAuthUserRepository;
  roles: FakeRoleRepository;
  accounts: FakeUserAccountRepository;
  audit: RecordingAuditWriter;
  hasher: FakeHasher;
  revoked: InMemoryTokenRevocationStore;
  refresh: FakeRefreshTokenRepository;
  clock: FakeClock;
  admin: UserAdminActor;
  /** Vai trò USER_ADMIN tự tạo: có user.* nhưng không phải ADMIN (A7). */
  helper: UserAdminActor;
}

const ADMIN_ID = 1;
const HELPER_ID = 2;
const PLANNER_ID = 3;
const FACTORY_ID = 4;
const ADMIN2_ID = 5;

function setup(): Ctx {
  const auth = new FakeAuthUserRepository([
    fakeUser(ADMIN_ID, 'thu.admin', 'ADMIN', 'h:x'),
    fakeUser(PLANNER_ID, 'thu.planner', 'PLANNER', 'h:planner-old'),
    fakeUser(FACTORY_ID, 'thu.factory', 'FACTORY', 'h:x', [2, 5]),
    fakeUser(ADMIN2_ID, 'thu.admin2', 'ADMIN', 'h:x'),
  ]);
  const roles = new FakeRoleRepository();
  // BR-59: helper có thêm 6 quyền của VIEWER để gán được VIEWER; PLANNER (20 quyền) vượt tập quyền của helper.
  roles.addRole('USER_ADMIN', ['user.view', 'user.create', 'user.update', 'user.delete', ...seedPermissions('VIEWER')]);
  const helperRole = roles.find('USER_ADMIN')!;
  auth.users.set(HELPER_ID, {
    passwordHash: 'h:x',
    user: { ...fakeUser(HELPER_ID, 'thu.helper', 'VIEWER', 'h:x').user, role: 'USER_ADMIN', roleName: helperRole.roleName, permissions: helperRole.permissions },
  });
  const accounts = new FakeUserAccountRepository(auth, roles);
  return {
    auth,
    roles,
    accounts,
    audit: new RecordingAuditWriter(),
    hasher: new FakeHasher(),
    revoked: new InMemoryTokenRevocationStore(),
    refresh: new FakeRefreshTokenRepository(),
    clock: new FakeClock(Date.UTC(2026, 9, 17, 3, 0, 0)),
    admin: { user: auth.users.get(ADMIN_ID)!.user, ipAddress: '10.0.0.1' },
    helper: { user: auth.users.get(HELPER_ID)!.user, ipAddress: '10.0.0.2' },
  };
}

describe('ListUsersService', () => {
  it('chuyển phân trang, lọc xuống repository; meta theo tổng số dòng', async () => {
    const c = setup();
    const service = new ListUsersService(c.accounts);
    const res = await service.execute({ page: toPageRequest({ page: 2, pageSize: '10', sort: 'fullName', order: 'desc', search: ' thu ' }), role: 'ADMIN', isActive: true });
    expect(c.accounts.lastFilter[0]).toEqual({ search: 'thu', role: 'ADMIN', isActive: true, factoryId: undefined, sort: 'fullName', order: 'desc', offset: 10, limit: 10 });
    expect(res.meta).toEqual({ page: 2, pageSize: 10, totalItems: 2, totalPages: 1 });
    expect(res.items).toEqual([]);
  });

  it('mặc định sắp theo username, pageSize 20; "all" → limit null, một trang', async () => {
    const c = setup();
    const service = new ListUsersService(c.accounts);
    await service.execute({ page: toPageRequest({}) });
    expect(c.accounts.lastFilter[0]).toMatchObject({ sort: 'username', order: 'asc', offset: 0, limit: 20 });
    const all = await service.execute({ page: toPageRequest({ pageSize: 'all' }) });
    expect(all.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
    expect(all.items.map((u) => u.username)).toEqual(['thu.admin', 'thu.admin2', 'thu.factory', 'thu.helper', 'thu.planner']);
  });
});

describe('CreateUserService', () => {
  let c: Ctx;
  let service: CreateUserService;
  beforeEach(() => {
    c = setup();
    service = new CreateUserService(c.accounts, c.roles, c.hasher, c.audit);
  });

  it('hợp lệ → lưu HASH (không lưu mật khẩu thô), trả tài khoản đọc lại, không có hash; ghi kèm người thao tác', async () => {
    const created = await service.execute({
      actor: c.admin,
      username: ' nm.hoa ',
      fullName: ' Nguyễn Hoa ',
      email: ' ',
      role: 'FACTORY',
      factoryIds: [5, 2, 5],
      password: 'tam-thoi-1',
    });
    expect(created).toMatchObject({ username: 'nm.hoa', fullName: 'Nguyễn Hoa', email: null, role: 'FACTORY', factoryIds: [2, 5], isActive: true });
    expect(JSON.stringify(created)).not.toMatch(/hash|tam-thoi-1/i);
    expect(c.auth.users.get(created.userId)!.passwordHash).toBe('h:tam-thoi-1');
    expect(c.accounts.calls).toEqual([{ op: 'create', userId: created.userId, actor: { userId: ADMIN_ID, username: 'thu.admin', ipAddress: '10.0.0.1' } }]);
  });

  it('AC-01.05: vai trò ASSIGNED không có nhà máy → 400 ở factoryIds, không gọi ghi', async () => {
    await expect(service.execute({ actor: c.admin, username: 'nm.a', fullName: 'A', role: 'FACTORY', factoryIds: [], password: 'tam-thoi-1' })).rejects.toMatchObject({
      constructor: ValidationError,
      details: [expect.objectContaining({ field: 'factoryIds' })],
    });
    expect(c.accounts.calls).toEqual([]);
  });

  it('dữ liệu sai gom đủ lỗi từng trường; vai trò lạ → 400 ở role', async () => {
    const err = await service.execute({ actor: c.admin, username: 'có dấu', fullName: '', email: 'khong-a-cong', role: 'PLANNER', password: '123' }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.details.map((d: { field: string }) => d.field).sort()).toEqual(['email', 'fullName', 'password', 'username']);
    await expect(service.execute({ actor: c.admin, username: 'nm.b', fullName: 'B', role: 'KHONG_CO', password: 'tam-thoi-1' })).rejects.toMatchObject({
      details: [{ field: 'role', message: 'Vai trò không tồn tại' }],
    });
  });

  it('A7: vai trò khác ADMIN gán vai trò ADMIN → 403 + nhật ký FAILURE; gán vai trò thường thì được', async () => {
    await expect(service.execute({ actor: c.helper, username: 'nm.c', fullName: 'C', role: 'ADMIN', password: 'tam-thoi-1' })).rejects.toThrow(ForbiddenError);
    expect(c.audit.entries).toEqual([expect.objectContaining({ action: 'user.create', result: 'FAILURE', entityKey: 'nm.c', userId: HELPER_ID, detail: ADMIN_ONLY_MESSAGE })]);
    expect(c.accounts.calls).toEqual([]);
    await expect(service.execute({ actor: c.helper, username: 'nm.d', fullName: 'D', role: 'VIEWER', password: 'tam-thoi-1' })).resolves.toMatchObject({ role: 'VIEWER' });
  });

  it('AC-ADM-04.9: gán vai trò có quyền ngoài tập quyền của mình (PLANNER, 20 quyền) → 403 + nhật ký FAILURE, không tạo; ADMIN không bị chặn', async () => {
    const err = await service.execute({ actor: c.helper, username: 'nm.e', fullName: 'E', role: 'PLANNER', password: 'tam-thoi-1' }).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenError);
    const missing = c.roles.find('PLANNER')!.permissions.filter((p) => !c.helper.user.permissions.includes(p));
    expect(missing.length).toBeGreaterThan(0);
    expect(err.details).toEqual(missing.map((p) => ({ field: 'permissions', message: `Bạn không có quyền ${p}` })));
    expect(c.audit.entries).toEqual([expect.objectContaining({ action: 'user.create', result: 'FAILURE', entityKey: 'nm.e', userId: HELPER_ID })]);
    expect(c.accounts.calls).toEqual([]);
    await expect(service.execute({ actor: c.admin, username: 'nm.f', fullName: 'F', role: 'PLANNER', password: 'tam-thoi-1' })).resolves.toMatchObject({ role: 'PLANNER' });
  });

  it('trùng username: lỗi 50409 của SP đi thẳng lên (Exception Filter đổi 409)', async () => {
    await expect(service.execute({ actor: c.admin, username: 'thu.planner', fullName: 'P', role: 'VIEWER', password: 'tam-thoi-1' })).rejects.toMatchObject({ number: 50409 });
  });
});

describe('UpdateUserService', () => {
  let c: Ctx;
  let service: UpdateUserService;
  beforeEach(() => {
    c = setup();
    service = new UpdateUserService(c.accounts, c.roles, c.audit, c.refresh, c.clock.asAppClock());
  });
  const base = { fullName: 'Tên mới', email: null, role: 'PLANNER', isActive: true };

  it('sửa họ tên, email, vai trò; trả tài khoản đọc lại sau khi ghi', async () => {
    const res = await service.execute({ actor: c.admin, userId: PLANNER_ID, ...base, email: 'p@vd.vn', role: 'VIEWER' });
    expect(res).toMatchObject({ userId: PLANNER_ID, fullName: 'Tên mới', email: 'p@vd.vn', role: 'VIEWER' });
    expect(c.auth.users.get(PLANNER_ID)!.user.permissions).not.toContain('import.run');
  });

  it('không có tài khoản → 404 (sau khi kiểm dữ liệu); dữ liệu sai → 400 trước, không đọc CSDL', async () => {
    await expect(service.execute({ actor: c.admin, userId: 99, ...base })).rejects.toThrow(NotFoundError);
    await expect(service.execute({ actor: c.admin, userId: 99, ...base, fullName: ' ' })).rejects.toThrow(ValidationError);
  });

  it('tự khóa, tự đổi vai trò, tự hạ ADMIN → 403 + nhật ký FAILURE (đặc tả 3.4)', async () => {
    const self = { actor: c.admin, userId: ADMIN_ID, ...base, role: 'ADMIN' };
    await expect(service.execute({ ...self, isActive: false })).rejects.toThrow('Không thể tự khóa tài khoản của chính mình');
    await expect(service.execute({ ...self, role: 'PLANNER' })).rejects.toThrow('Không thể tự hạ quyền ADMIN của chính mình');
    expect(c.audit.entries.map((e) => [e.action, e.result])).toEqual([
      ['user.lock', 'FAILURE'],
      ['user.update', 'FAILURE'],
    ]);
    expect(c.accounts.calls).toEqual([]);
    await expect(service.execute({ ...self, fullName: 'ADMIN đổi tên mình' })).resolves.toMatchObject({ fullName: 'ADMIN đổi tên mình' });
  });

  it('A7: vai trò khác ADMIN sửa / khóa tài khoản ADMIN, hoặc nâng người khác lên ADMIN → 403', async () => {
    await expect(service.execute({ actor: c.helper, userId: ADMIN2_ID, ...base, role: 'ADMIN', isActive: false })).rejects.toThrow(ADMIN_ONLY_MESSAGE);
    await expect(service.execute({ actor: c.helper, userId: PLANNER_ID, ...base, role: 'ADMIN' })).rejects.toThrow(ADMIN_ONLY_MESSAGE);
    await expect(service.execute({ actor: c.helper, userId: PLANNER_ID, ...base, isActive: false })).resolves.toMatchObject({ isActive: false });
  });

  it('AC-ADM-04.9: đổi sang vai trò mạnh hơn mình → 403 + nhật ký FAILURE; sang vai trò trong tập quyền của mình được; giữ vai trò cũ thì sửa tên, khóa không bị kiểm', async () => {
    // helper (quyền user.* + 6 quyền VIEWER) đổi FACTORY_ID (FACTORY, 10 quyền) sang PLANNER (20 quyền) → vượt.
    await expect(service.execute({ actor: c.helper, userId: FACTORY_ID, ...base, role: 'PLANNER' })).rejects.toThrow(ForbiddenError);
    expect(c.audit.entries).toEqual([expect.objectContaining({ action: 'user.update', result: 'FAILURE', entityKey: String(FACTORY_ID), userId: HELPER_ID })]);
    expect(c.accounts.calls).toEqual([]);
    // PLANNER_ID đang giữ PLANNER (mạnh hơn helper): sửa tên và khóa không phải "gán" nên qua.
    await expect(service.execute({ actor: c.helper, userId: PLANNER_ID, ...base, fullName: 'Tên khác' })).resolves.toMatchObject({ role: 'PLANNER', fullName: 'Tên khác' });
    // Sang VIEWER (6 quyền ⊆ quyền của helper) được; ADMIN đổi sang PLANNER không bị chặn.
    await expect(service.execute({ actor: c.helper, userId: PLANNER_ID, ...base, role: 'VIEWER' })).resolves.toMatchObject({ role: 'VIEWER' });
    await expect(service.execute({ actor: c.admin, userId: FACTORY_ID, ...base, role: 'PLANNER', factoryIds: undefined })).resolves.toMatchObject({ role: 'PLANNER' });
  });

  it('AC-T39.03: sang vai trò ASSIGNED khi chưa có nhà máy → 400; đã có nhà máy thì được', async () => {
    await expect(service.execute({ actor: c.admin, userId: PLANNER_ID, ...base, role: 'FACTORY' })).rejects.toThrow(ASSIGN_FACTORIES_FIRST);
    c.auth.users.get(PLANNER_ID)!.user.factoryIds = [3];
    await expect(service.execute({ actor: c.admin, userId: PLANNER_ID, ...base, role: 'FACTORY' })).resolves.toMatchObject({ factoryScope: 'ASSIGNED' });
  });
});

describe('SetUserFactoriesService', () => {
  it('thay danh sách (bỏ trùng); ASSIGNED còn 0 nhà máy → 400; A7 với tài khoản ADMIN → 403; không có → 404', async () => {
    const c = setup();
    const service = new SetUserFactoriesService(c.accounts, c.audit);
    await expect(service.execute({ actor: c.admin, userId: FACTORY_ID, factoryIds: [3, 1, 3] })).resolves.toMatchObject({ factoryIds: [1, 3] });
    await expect(service.execute({ actor: c.admin, userId: FACTORY_ID, factoryIds: [] })).rejects.toThrow(ValidationError);
    await expect(service.execute({ actor: c.admin, userId: PLANNER_ID, factoryIds: [] })).resolves.toMatchObject({ factoryIds: [] });
    await expect(service.execute({ actor: c.helper, userId: ADMIN2_ID, factoryIds: [1] })).rejects.toThrow(ForbiddenError);
    await expect(service.execute({ actor: c.admin, userId: 99, factoryIds: [1] })).rejects.toThrow(NotFoundError);
    await expect(service.execute({ actor: c.admin, userId: FACTORY_ID, factoryIds: [42] })).rejects.toMatchObject({ number: 50400 });
  });
});

describe('ResetUserPasswordService (Q-052, AC-T39.08)', () => {
  let c: Ctx;
  let service: ResetUserPasswordService;
  beforeEach(() => {
    c = setup();
    service = new ResetUserPasswordService(c.accounts, c.hasher, c.revoked, c.audit, c.clock.asAppClock(), c.refresh);
  });
  const token = (userId: number, issuedAtMs: number): VerifiedToken => ({ userId, tokenId: `t-${issuedAtMs}`, issuedAtMs, expiresAtMs: issuedAtMs + 8 * 3600_000 });

  it('< 8 ký tự → 400; cho chính mình → 400 (không phải 403); không đụng CSDL', async () => {
    await expect(service.execute({ actor: c.admin, userId: PLANNER_ID, newPassword: '1234567' })).rejects.toThrow(ValidationError);
    await expect(service.execute({ actor: c.admin, userId: ADMIN_ID, newPassword: 'mat-khau-moi' })).rejects.toThrow(OWN_PASSWORD_RESET);
    expect(c.accounts.calls).toEqual([]);
  });

  it('đúng → lưu HASH mới; mọi token của người đó phát tới lúc đặt lại bị thu hồi (plan D3), token người khác vẫn dùng được', async () => {
    const now = c.clock.nowMs;
    const old = token(PLANNER_ID, now - 60_000);
    const other = token(FACTORY_ID, now - 60_000);
    await service.execute({ actor: c.admin, userId: PLANNER_ID, newPassword: 'mat-khau-moi' });
    expect(c.auth.users.get(PLANNER_ID)!.passwordHash).toBe('h:mat-khau-moi');
    expect(c.revoked.isRevoked(old, now)).toBe(true);
    expect(c.revoked.isRevoked(other, now)).toBe(false);
    expect(c.revoked.isRevoked(token(PLANNER_ID, now + 1000), now + 1000)).toBe(false);
  });

  it('A7: vai trò khác ADMIN đặt lại mật khẩu ADMIN → 403 + FAILURE; không có tài khoản → 404', async () => {
    await expect(service.execute({ actor: c.helper, userId: ADMIN_ID, newPassword: 'mat-khau-moi' })).rejects.toThrow(ForbiddenError);
    expect(c.audit.entries).toEqual([expect.objectContaining({ action: 'user.reset-password', result: 'FAILURE' })]);
    expect(JSON.stringify(c.audit.entries)).not.toContain('mat-khau-moi');
    await expect(service.execute({ actor: c.admin, userId: 99, newPassword: 'mat-khau-moi' })).rejects.toThrow(NotFoundError);
  });
});

describe('DeleteUserService (D3, AC-T39.07)', () => {
  let c: Ctx;
  let service: DeleteUserService;
  beforeEach(() => {
    c = setup();
    service = new DeleteUserService(c.accounts, c.audit);
  });

  it('chưa có dữ liệu → xóa; tự xóa → 403 trước cả khi đọc CSDL; không có → 404', async () => {
    await expect(service.execute({ actor: c.admin, userId: ADMIN_ID })).rejects.toThrow(SELF_DELETE);
    expect(c.accounts.calls).toEqual([]);
    await service.execute({ actor: c.admin, userId: PLANNER_ID });
    expect(c.auth.users.has(PLANNER_ID)).toBe(false);
    await expect(service.execute({ actor: c.admin, userId: PLANNER_ID })).rejects.toThrow(NotFoundError);
  });

  it('đã có dữ liệu (kể cả chỉ có nhật ký) → 409 kèm từng loại + số dòng, gợi ý khóa; tài khoản còn nguyên; nhật ký FAILURE', async () => {
    c.accounts.usage.set(PLANNER_ID, [
      { kind: 'IMPORT_BATCH', count: 2 },
      { kind: 'AUDIT_LOG', count: 7 },
    ]);
    const err = await service.execute({ actor: c.admin, userId: PLANNER_ID }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.message).toContain('hãy khóa tài khoản');
    expect(err.details).toEqual([
      { field: 'IMPORT_BATCH', message: 'Lần nạp file: 2 dòng' },
      { field: 'AUDIT_LOG', message: 'Nhật ký thao tác: 7 dòng' },
    ]);
    expect(c.auth.users.has(PLANNER_ID)).toBe(true);
    expect(c.audit.entries).toEqual([expect.objectContaining({ action: 'user.delete', result: 'FAILURE', entityKey: String(PLANNER_ID) })]);
  });

  it('A7: vai trò khác ADMIN xóa tài khoản ADMIN → 403', async () => {
    await expect(service.execute({ actor: c.helper, userId: ADMIN2_ID })).rejects.toThrow(ADMIN_ONLY_MESSAGE);
    expect(c.auth.users.has(ADMIN2_ID)).toBe(true);
  });
});

describe('ListFactoriesService (A5: lọc theo phạm vi nhà máy)', () => {
  it('phạm vi ALL → mọi nhà máy; ASSIGNED → chỉ nhà máy gán', async () => {
    const c = setup();
    const repo = new FakeFactoryRepository(fakeFactories(6), (id) => c.auth.users.get(id)?.user.factoryIds ?? []);
    const service = new ListFactoriesService(repo);
    const all = await service.execute({ user: toAuthUser(c.admin.user), page: toPageRequest({ pageSize: 'all' }) });
    expect(all.items).toHaveLength(6);
    expect(repo.lastFilter[0].onlyUserId).toBeNull();
    const own = await service.execute({ user: toAuthUser(c.auth.users.get(FACTORY_ID)!.user), page: toPageRequest({ pageSize: 'all' }) });
    expect(own.items.map((f) => f.factoryId)).toEqual([2, 5]);
    expect(repo.lastFilter[1]).toMatchObject({ onlyUserId: FACTORY_ID, sort: 'factoryCode' });
  });
});

describe('Thu hồi refresh token khi khóa tài khoản, đặt lại mật khẩu (AC-ALL-03.5)', () => {
  async function loginRefresh(c: Ctx, userId: number) {
    const hash = `h-${userId}-${c.refresh.rows.length}`;
    await c.refresh.issue(userId, hash, new Date(c.clock.nowMs), new Date(c.clock.nowMs + 7 * 86_400_000), null);
  }

  it('khóa tài khoản → mọi refresh token của người đó bị thu hồi; người khác không bị đụng', async () => {
    const c = setup();
    await loginRefresh(c, PLANNER_ID);
    await loginRefresh(c, PLANNER_ID);
    await loginRefresh(c, FACTORY_ID);
    const service = new UpdateUserService(c.accounts, c.roles, c.audit, c.refresh, c.clock.asAppClock());
    await service.execute({ actor: c.admin, userId: PLANNER_ID, fullName: 'P', email: null, role: 'PLANNER', isActive: false });
    expect(c.refresh.liveCount(PLANNER_ID)).toBe(0);
    expect(c.refresh.liveCount(FACTORY_ID)).toBe(1);
  });

  it('sửa họ tên, mở khóa hoặc bị từ chối (403): không thu hồi', async () => {
    const c = setup();
    await loginRefresh(c, PLANNER_ID);
    const service = new UpdateUserService(c.accounts, c.roles, c.audit, c.refresh, c.clock.asAppClock());
    await service.execute({ actor: c.admin, userId: PLANNER_ID, fullName: 'Tên khác', email: null, role: 'PLANNER', isActive: true });
    await expect(service.execute({ actor: c.admin, userId: ADMIN_ID, fullName: 'A', email: null, role: 'ADMIN', isActive: false })).rejects.toThrow(ForbiddenError);
    expect(c.refresh.liveCount(PLANNER_ID)).toBe(1);
  });

  it('đặt lại mật khẩu → mọi refresh token của người đó bị thu hồi; không cho chính mình thì không thu hồi gì', async () => {
    const c = setup();
    await loginRefresh(c, PLANNER_ID);
    await loginRefresh(c, ADMIN_ID);
    const service = new ResetUserPasswordService(c.accounts, c.hasher, c.revoked, c.audit, c.clock.asAppClock(), c.refresh);
    await expect(service.execute({ actor: c.admin, userId: ADMIN_ID, newPassword: 'mat-khau-moi' })).rejects.toThrow(ValidationError);
    expect(c.refresh.liveCount(ADMIN_ID)).toBe(1);
    await service.execute({ actor: c.admin, userId: PLANNER_ID, newPassword: 'mat-khau-moi' });
    expect(c.refresh.liveCount(PLANNER_ID)).toBe(0);
    expect(c.refresh.liveCount(ADMIN_ID)).toBe(1);
  });
});
