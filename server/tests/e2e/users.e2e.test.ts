// E2E API F01b (plan TASK-B02) qua HTTP thật: Controller, DTO, Guard toàn cục, Service, bcrypt, JWT, Exception Filter THẬT;
// repository tài khoản, vai trò, nhà máy, nhật ký là bản giả DÙNG CHUNG kho người dùng với Guard (thấy ngay A6).
// Không cần CSDL; SP kiểm riêng ở tests/db/users.db.test.ts. Dữ liệu ảo (BR-30).
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AppModule } from '../../src/app.module.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../src/modules/auth/ports.js';
import { FakeRefreshTokenRepository } from '../support/authFakes.js';
import { seedPermissions } from '../fixtures/seedRoles.js';
import { AUTH_SERVICES, USER_ADMIN_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { RolesController } from '../../src/modules/auth/controllers/roles.controller.js';
import { UsersController } from '../../src/modules/auth/controllers/users.controller.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  ROLE_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  USER_ACCOUNT_REPOSITORY,
} from '../../src/modules/auth/ports.js';
import { FactoriesController } from '../../src/modules/master-data/controllers/factories.controller.js';
// Chỉ dịch vụ nhà máy: các dịch vụ danh mục khác (bước 3) cần CATALOG_REPOSITORY, kiểm ở catalog.e2e.test.ts.
import { ListFactoriesService } from '../../src/modules/master-data/services/list-factories.service.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { fakeFactories, FakeFactoryRepository, FakeRoleRepository, FakeUserAccountRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASS = { admin: 'admin-pass-1', helper: 'helper-pass-1', planner: 'planner-pass-1', factory: 'factory-pass-1', viewer: 'viewer-pass-1', admin2: 'admin2-pass-1' };
type Who = keyof typeof PASS;
const ID: Record<Who, number> = { admin: 1, helper: 2, planner: 3, factory: 4, viewer: 5, admin2: 6 };

interface TestApp {
  app: INestApplication;
  auth: FakeAuthUserRepository;
  accounts: FakeUserAccountRepository;
  audit: RecordingAuditWriter;
  http: () => ReturnType<typeof request>;
}

let hashes: Record<Who, string>;

async function createApp(): Promise<TestApp> {
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, 'thu.admin', 'ADMIN', hashes.admin),
    fakeUser(ID.planner, 'thu.planner', 'PLANNER', hashes.planner),
    fakeUser(ID.factory, 'thu.factory', 'FACTORY', hashes.factory, [2, 5]),
    fakeUser(ID.viewer, 'thu.viewer', 'VIEWER', hashes.viewer),
    fakeUser(ID.admin2, 'thu.admin2', 'ADMIN', hashes.admin2),
  ]);
  const roles = new FakeRoleRepository();
  // Vai trò tự tạo có user.* nhưng KHÔNG có role.view và không phải ADMIN (A7).
  // BR-59: kèm 6 quyền của VIEWER để gán được VIEWER; PLANNER (20 quyền) vượt tập quyền của USER_ADMIN.
  roles.addRole('USER_ADMIN', ['user.view', 'user.create', 'user.update', 'user.delete', ...seedPermissions('VIEWER')]);
  const helperRole = roles.find('USER_ADMIN')!;
  auth.users.set(ID.helper, {
    passwordHash: hashes.helper,
    user: { ...fakeUser(ID.helper, 'thu.helper', 'VIEWER', hashes.helper).user, role: 'USER_ADMIN', roleName: helperRole.roleName, permissions: helperRole.permissions },
  });
  const accounts = new FakeUserAccountRepository(auth, roles);
  const factories = new FakeFactoryRepository(fakeFactories(5), (id) => auth.users.get(id)?.user.factoryIds ?? []);
  const audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, UsersController, RolesController, FactoriesController],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: USER_ACCOUNT_REPOSITORY, useValue: accounts },
      { provide: ROLE_REPOSITORY, useValue: roles },
      { provide: FACTORY_REPOSITORY, useValue: factories },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...USER_ADMIN_SERVICES,
      ListFactoriesService,
    ],
  })
  class UsersTestModule {}

  const app = configureApp(await NestFactory.create(UsersTestModule, { logger: false }));
  await app.init();
  return { app, auth, accounts, audit, http: () => request(app.getHttpServer()) };
}

const USERNAME: Record<Who, string> = {
  admin: 'thu.admin',
  helper: 'thu.helper',
  planner: 'thu.planner',
  factory: 'thu.factory',
  viewer: 'thu.viewer',
  admin2: 'thu.admin2',
};

async function login(t: TestApp, username: string, password: string, expected = 200): Promise<string> {
  const res = await t.http().post('/api/v1/auth/login').send({ username, password }).expect(expected);
  return res.body.data?.accessToken as string;
}
const loginAs = (t: TestApp, who: Who) => login(t, USERNAME[who], PASS[who]);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hasher = new BcryptPasswordHasher();
  hashes = Object.fromEntries(await Promise.all(Object.entries(PASS).map(async ([k, p]) => [k, await hasher.hash(p)]))) as Record<Who, string>;
});

describe('Quyền và 401 / 403 cho /users, /roles, /factories', () => {
  let t: TestApp;
  let tok: Record<Who, string>;
  beforeAll(async () => {
    t = await createApp();
    const who = Object.keys(PASS) as Who[];
    tok = Object.fromEntries(await Promise.all(who.map(async (w) => [w, await loginAs(t, w)]))) as Record<Who, string>;
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it.each([
    ['get', '/api/v1/users'],
    ['post', '/api/v1/users'],
    ['put', '/api/v1/users/3'],
    ['put', '/api/v1/users/3/factories'],
    ['put', '/api/v1/users/3/password'],
    ['delete', '/api/v1/users/3'],
    ['get', '/api/v1/roles'],
    ['get', '/api/v1/factories'],
  ] as const)('không token → 401: %s %s', async (method, url) => {
    await t.http()[method](url).expect(401);
  });

  it.each([
    ['get', '/api/v1/users', 'user.view'],
    ['post', '/api/v1/users', 'user.create'],
    ['put', '/api/v1/users/5', 'user.update'],
    ['put', '/api/v1/users/5/factories', 'user.update'],
    ['put', '/api/v1/users/5/password', 'user.update'],
    ['delete', '/api/v1/users/5', 'user.delete'],
  ] as const)('PLANNER thiếu quyền → 403 trước khi kiểm body: %s %s (%s)', async (method, url, _permission) => {
    const res = await t.http()[method](url).set(bearer(tok.planner)).send({}).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(t.accounts.calls).toEqual([]);
  });

  it('GET /roles: ADMIN (role.view) và USER_ADMIN (chỉ user.view) → 200; VIEWER thiếu cả hai → 403 (plan D2)', async () => {
    const admin = await t.http().get('/api/v1/roles?pageSize=all').set(bearer(tok.admin)).expect(200);
    // F01c: có meta; mặc định vai trò hệ thống trước, rồi theo mã (như usp_Role_List).
    expect(admin.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
    expect(admin.body.data.map((r: { roleCode: string }) => r.roleCode)).toEqual(['ADMIN', 'FACTORY', 'PLANNER', 'USER_ADMIN', 'VIEWER']);
    expect(admin.body.data[0]).toMatchObject({ isSystem: true, factoryScope: 'ALL' });
    expect(admin.body.data[0].permissions).toHaveLength(31);
    await t.http().get('/api/v1/roles').set(bearer(tok.helper)).expect(200);
    await t.http().get('/api/v1/roles').set(bearer(tok.viewer)).expect(403);
  });

  it('GET /factories (A5): mọi người đã đăng nhập; FACTORY chỉ thấy nhà máy gán 2, 5; có meta phân trang', async () => {
    const admin = await t.http().get('/api/v1/factories?pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(admin.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
    const own = await t.http().get('/api/v1/factories?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect(own.body.data.map((f: { factoryId: number }) => f.factoryId)).toEqual([2, 5]);
    await t.http().get('/api/v1/factories?sort=FactoryID').set(bearer(tok.viewer)).expect(400);
  });
});

describe('GET /users (AC-01b.L1, L2)', () => {
  let t: TestApp;
  let admin: string;
  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, 'admin');
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('phân trang 10 / trang, sắp xếp, meta; không có hash, mật khẩu', async () => {
    const res = await t.http().get('/api/v1/users?page=1&pageSize=10&sort=username&order=desc').set(bearer(admin)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 6, totalPages: 1 });
    expect(res.body.data.map((u: { username: string }) => u.username)).toEqual(['thu.viewer', 'thu.planner', 'thu.helper', 'thu.factory', 'thu.admin2', 'thu.admin']);
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({ userId: ID.viewer, role: 'VIEWER', roleName: 'VIEWER', factoryScope: 'ALL', isActive: true, factoryIds: [], email: null }),
    );
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$|pass-1/);
  });

  it('lọc vai trò, trạng thái, nhà máy, tìm kiếm', async () => {
    const byRole = await t.http().get('/api/v1/users?role=ADMIN').set(bearer(admin)).expect(200);
    expect(byRole.body.data.map((u: { userId: number }) => u.userId)).toEqual([ID.admin, ID.admin2]);
    const byFactory = await t.http().get('/api/v1/users?factoryId=5').set(bearer(admin)).expect(200);
    expect(byFactory.body.data.map((u: { userId: number }) => u.userId)).toEqual([ID.factory]);
    const search = await t.http().get('/api/v1/users?search=PLANNER').set(bearer(admin)).expect(200);
    expect(search.body.data.map((u: { userId: number }) => u.userId)).toEqual([ID.planner]);
    const locked = await t.http().get('/api/v1/users?isActive=false').set(bearer(admin)).expect(200);
    expect(locked.body.meta.totalItems).toBe(0);
    expect(t.accounts.lastFilter.at(-1)).toMatchObject({ isActive: false });
  });

  it.each(['pageSize=15', 'sort=PasswordHash', 'order=up', 'isActive=co', 'factoryId=0', 'page=0', 'role='])('tham số sai → 400: %s', async (q) => {
    const res = await t.http().get(`/api/v1/users?${q}`).set(bearer(admin)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /users (AC-01.05, AC-01b.C1, C2, A7)', () => {
  let t: TestApp;
  let admin: string;
  let helper: string;
  beforeAll(async () => {
    t = await createApp();
    [admin, helper] = await Promise.all([loginAs(t, 'admin'), loginAs(t, 'helper')]);
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('201 → tài khoản mới đăng nhập được bằng mật khẩu tạm, đúng nhà máy; phản hồi không có hash, mật khẩu', async () => {
    const res = await t
      .http()
      .post('/api/v1/users')
      .set(bearer(admin))
      .send({ username: 'nm.moi', fullName: 'Người mới', email: 'moi@vd.vn', role: 'FACTORY', factoryIds: [3], password: 'tam-thoi-1' })
      .expect(201);
    expect(res.body).toMatchObject({ success: true, message: 'Đã tạo tài khoản', data: { username: 'nm.moi', role: 'FACTORY', factoryIds: [3], isActive: true } });
    expect(JSON.stringify(res.body)).not.toMatch(/tam-thoi-1|passwordHash|\$2[aby]\$/);
    const token = await login(t, 'nm.moi', 'tam-thoi-1');
    const me = await t.http().get('/api/v1/auth/me').set(bearer(token)).expect(200);
    expect(me.body.data).toMatchObject({ factoryScope: 'ASSIGNED', factoryIds: [3] });
  });

  it('AC-01.05: FACTORY không có nhà máy → 400, không tạo dòng', async () => {
    const before = t.auth.users.size;
    const res = await t.http().post('/api/v1/users').set(bearer(admin)).send({ username: 'nm.x', fullName: 'X', role: 'FACTORY', factoryIds: [], password: 'tam-thoi-1' }).expect(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'factoryIds' })]);
    expect(t.auth.users.size).toBe(before);
  });

  it('vai trò lạ, nhà máy lạ, mật khẩu ngắn, username sai mẫu, trường lạ → 400; trùng username → 409', async () => {
    const ok = { username: 'nm.y', fullName: 'Y', role: 'VIEWER', password: 'tam-thoi-1' };
    for (const body of [
      { ...ok, role: 'KHONG_CO' },
      { ...ok, role: 'FACTORY', factoryIds: [42] },
      { ...ok, password: 'ngan' },
      { ...ok, username: 'có dấu' },
      { ...ok, factoryIds: ['2'] },
      { ...ok, isAdmin: true },
    ]) {
      await t.http().post('/api/v1/users').set(bearer(admin)).send(body).expect(400);
    }
    const dup = await t.http().post('/api/v1/users').set(bearer(admin)).send({ ...ok, username: 'thu.planner' }).expect(409);
    expect(dup.body.error).toMatchObject({ code: 'CONFLICT', message: 'Tên đăng nhập đã có' });
  });

  it('A7: USER_ADMIN tạo tài khoản vai trò ADMIN → 403 + nhật ký FAILURE; tạo VIEWER → 201', async () => {
    await t.http().post('/api/v1/users').set(bearer(helper)).send({ username: 'nm.len', fullName: 'L', role: 'ADMIN', password: 'tam-thoi-1' }).expect(403);
    expect(t.audit.entries.filter((e) => e.action === 'user.create' && e.result === 'FAILURE')).toHaveLength(1);
    await t.http().post('/api/v1/users').set(bearer(helper)).send({ username: 'nm.thuong', fullName: 'T', role: 'VIEWER', password: 'tam-thoi-1' }).expect(201);
  });
});

describe('AC-ADM-04.9: POST /users chặn gán vai trò mạnh hơn người gọi (BR-59)', () => {
  it('USER_ADMIN gán PLANNER → 403 kèm mã vượt, nhật ký FAILURE, không tạo; ADMIN gán PLANNER → 201', async () => {
    const t = await createApp();
    const [admin, helper] = await Promise.all([loginAs(t, 'admin'), loginAs(t, 'helper')]);
    const res = await t.http().post('/api/v1/users').set(bearer(helper)).send({ username: 'nm.leo', fullName: 'L', role: 'PLANNER', password: 'tam-thoi-1' }).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(res.body.error.details.length).toBeGreaterThan(0);
    expect(res.body.error.details.every((d: { field: string }) => d.field === 'permissions')).toBe(true);
    expect(t.audit.entries.filter((e) => e.action === 'user.create' && e.result === 'FAILURE' && e.entityKey === 'nm.leo')).toHaveLength(1);
    await t.http().post('/api/v1/users').set(bearer(admin)).send({ username: 'nm.leo', fullName: 'L', role: 'PLANNER', password: 'tam-thoi-1' }).expect(201);
  });
});

describe('PUT /users/:id, /factories (AC-01b.U1–U3, F1, A6, A7)', () => {
  let t: TestApp;
  let admin: string;
  let helper: string;
  beforeEach(async () => {
    t = await createApp();
    [admin, helper] = await Promise.all([loginAs(t, 'admin'), loginAs(t, 'helper')]);
  });
  afterAll(async () => {
    await t?.app.close();
  });
  const body = (o: Record<string, unknown> = {}) => ({ fullName: 'Tên mới', email: null, role: 'PLANNER', isActive: true, ...o });

  it('A6: khóa tài khoản đang đăng nhập → request kế tiếp của người đó 401; mở khóa → đăng nhập lại được', async () => {
    const planner = await loginAs(t, 'planner');
    await t.http().get('/api/v1/auth/me').set(bearer(planner)).expect(200);
    const res = await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(admin)).send(body({ isActive: false })).expect(200);
    expect(res.body).toMatchObject({ message: 'Đã lưu tài khoản', data: { isActive: false, fullName: 'Tên mới' } });
    await t.http().get('/api/v1/auth/me').set(bearer(planner)).expect(401);
    await login(t, USERNAME.planner, PASS.planner, 401);
    await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(admin)).send(body()).expect(200);
    await loginAs(t, 'planner');
  });

  it('A6: đổi vai trò → quyền mới có hiệu lực ngay ở request kế tiếp, không cần đăng nhập lại', async () => {
    const planner = await loginAs(t, 'planner');
    await t.http().get('/api/v1/users').set(bearer(planner)).expect(403);
    await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(admin)).send(body({ role: 'USER_ADMIN' })).expect(200);
    await t.http().get('/api/v1/users').set(bearer(planner)).expect(200);
  });

  it('tự khóa / tự đổi vai trò → 403; sang FACTORY khi chưa có nhà máy → 400; không có → 404; id không phải số → 400', async () => {
    await t.http().put(`/api/v1/users/${ID.admin}`).set(bearer(admin)).send(body({ role: 'ADMIN', isActive: false })).expect(403);
    await t.http().put(`/api/v1/users/${ID.admin}`).set(bearer(admin)).send(body({ role: 'PLANNER' })).expect(403);
    await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(admin)).send(body({ role: 'FACTORY' })).expect(400);
    await t.http().put('/api/v1/users/999').set(bearer(admin)).send(body()).expect(404);
    await t.http().put('/api/v1/users/abc').set(bearer(admin)).send(body()).expect(400);
    await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(admin)).send(body({ isActive: 'false' })).expect(400);
  });

  it('A7: USER_ADMIN sửa, khóa, gán nhà máy tài khoản ADMIN, hoặc nâng PLANNER lên ADMIN → 403', async () => {
    await t.http().put(`/api/v1/users/${ID.admin2}`).set(bearer(helper)).send(body({ role: 'ADMIN', isActive: false })).expect(403);
    await t.http().put(`/api/v1/users/${ID.planner}`).set(bearer(helper)).send(body({ role: 'ADMIN' })).expect(403);
    await t.http().put(`/api/v1/users/${ID.admin2}/factories`).set(bearer(helper)).send({ factoryIds: [1] }).expect(403);
    expect(t.auth.users.get(ID.admin2)!.user).toMatchObject({ role: 'ADMIN', isActive: true, factoryIds: [] });
    expect(t.audit.entries.filter((e) => e.result === 'FAILURE').map((e) => e.action)).toEqual(['user.lock', 'user.update', 'user.set-factories']);
  });

  it('gán nhà máy: FACTORY thấy ngay danh sách nhà máy mới (A6); [] với vai trò ASSIGNED → 400; nhà máy lạ → 400', async () => {
    const factory = await loginAs(t, 'factory');
    const res = await t.http().put(`/api/v1/users/${ID.factory}/factories`).set(bearer(admin)).send({ factoryIds: [1, 4] }).expect(200);
    expect(res.body.data.factoryIds).toEqual([1, 4]);
    const own = await t.http().get('/api/v1/factories?pageSize=all').set(bearer(factory)).expect(200);
    expect(own.body.data.map((f: { factoryId: number }) => f.factoryId)).toEqual([1, 4]);
    await t.http().put(`/api/v1/users/${ID.factory}/factories`).set(bearer(admin)).send({ factoryIds: [] }).expect(400);
    await t.http().put(`/api/v1/users/${ID.factory}/factories`).set(bearer(admin)).send({ factoryIds: [42] }).expect(400);
    await t.http().put(`/api/v1/users/${ID.factory}/factories`).set(bearer(admin)).send({}).expect(400);
  });
});

describe('PUT /users/:id/password (Q-052, AC-T39.08)', () => {
  let t: TestApp;
  let admin: string;
  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, 'admin');
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('< 8 ký tự → 400; cho chính mình → 400; A7 → 403', async () => {
    await t.http().put(`/api/v1/users/${ID.planner}/password`).set(bearer(admin)).send({ newPassword: '1234567' }).expect(400);
    const self = await t.http().put(`/api/v1/users/${ID.admin}/password`).set(bearer(admin)).send({ newPassword: 'mat-khau-moi' }).expect(400);
    expect(self.body.error.message).toContain('Đổi mật khẩu');
    const helper = await loginAs(t, 'helper');
    await t.http().put(`/api/v1/users/${ID.admin2}/password`).set(bearer(helper)).send({ newPassword: 'mat-khau-moi' }).expect(403);
  });

  it('đúng → 204 không có thân; mật khẩu mới đăng nhập được, cũ 401; token cũ của người đó 401 (plan D3)', async () => {
    const planner = await loginAs(t, 'planner');
    const res = await t.http().put(`/api/v1/users/${ID.planner}/password`).set(bearer(admin)).send({ newPassword: 'mat-khau-moi' }).expect(204);
    expect(res.text).toBe('');
    await t.http().get('/api/v1/auth/me').set(bearer(planner)).expect(401);
    await login(t, USERNAME.planner, PASS.planner, 401);
    const fresh = await login(t, USERNAME.planner, 'mat-khau-moi');
    await t.http().get('/api/v1/auth/me').set(bearer(fresh)).expect(200);
    await t.http().get('/api/v1/auth/me').set(bearer(admin)).expect(200);
    expect(JSON.stringify(t.audit.entries)).not.toContain('mat-khau-moi');
  });
});

describe('DELETE /users/:id (D3, AC-T39.07)', () => {
  let t: TestApp;
  let admin: string;
  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, 'admin');
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('đã có dữ liệu → 409 kèm từng loại + số dòng, gợi ý khóa; tài khoản còn nguyên', async () => {
    t.accounts.usage.set(ID.planner, [
      { kind: 'BLOCK_CREATED', count: 4 },
      { kind: 'AUDIT_LOG', count: 9 },
    ]);
    const res = await t.http().delete(`/api/v1/users/${ID.planner}`).set(bearer(admin)).expect(409);
    expect(res.body.error).toEqual({
      code: 'CONFLICT',
      message: 'Tài khoản "thu.planner" đã có dữ liệu nên không xóa được; hãy khóa tài khoản thay vì xóa',
      details: [
        { field: 'BLOCK_CREATED', message: 'Khóa tồn: 4 dòng' },
        { field: 'AUDIT_LOG', message: 'Nhật ký thao tác: 9 dòng' },
      ],
    });
    expect(t.auth.users.has(ID.planner)).toBe(true);
  });

  it('chưa có dữ liệu → 204 rồi 404; tự xóa → 403; A7 → 403', async () => {
    await t.http().delete(`/api/v1/users/${ID.admin}`).set(bearer(admin)).expect(403);
    const helper = await loginAs(t, 'helper');
    await t.http().delete(`/api/v1/users/${ID.admin2}`).set(bearer(helper)).expect(403);
    await t.http().delete(`/api/v1/users/${ID.viewer}`).set(bearer(admin)).expect(204);
    await t.http().delete(`/api/v1/users/${ID.viewer}`).set(bearer(admin)).expect(404);
  });
});

describe('AppModule thật (không có CSDL): route và Swagger của bước 2', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('các route mới đã gắn Guard: không token → 401', async () => {
    for (const url of ['/api/v1/users', '/api/v1/roles', '/api/v1/factories']) await request(app.getHttpServer()).get(url).expect(401);
  });

  it('Swagger có đủ endpoint /users, /roles, /factories, khai Bearer', async () => {
    const spec = apiSpec(app) as {
      paths: Record<string, Record<string, { security?: unknown[]; responses: Record<string, unknown> }>>;
    };
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining(['/api/v1/users', '/api/v1/users/{id}', '/api/v1/users/{id}/factories', '/api/v1/users/{id}/password', '/api/v1/roles', '/api/v1/factories']),
    );
    expect(Object.keys(spec.paths['/api/v1/users'])).toEqual(expect.arrayContaining(['get', 'post']));
    expect(Object.keys(spec.paths['/api/v1/users/{id}'])).toEqual(expect.arrayContaining(['put', 'delete']));
    expect(spec.paths['/api/v1/users'].get.security).toEqual([{ bearer: [] }]);
    expect(Object.keys(spec.paths['/api/v1/users/{id}'].delete.responses)).toEqual(expect.arrayContaining(['204', '403', '404', '409']));
  });
});
