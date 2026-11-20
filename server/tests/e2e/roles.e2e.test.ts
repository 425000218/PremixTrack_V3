// E2E API F01c (phân quyền động) và M09 (xem nhật ký) qua HTTP thật: Controller, DTO, Guard toàn cục, Service, bcrypt, JWT,
// Exception Filter THẬT; repository vai trò, nhật ký, người dùng là bản giả (quyền đọc từ kho vai trò mỗi request — A6).
// Không cần CSDL; SP kiểm riêng ở tests/db/roles.db.test.ts, audit.db.test.ts. Tên ca chứa mã AC (D4). Dữ liệu ảo (BR-30).
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { AuditLogsController } from '../../src/modules/audit/controllers/audit-logs.controller.js';
import { AUDIT_LOG_REPOSITORY } from '../../src/modules/audit/ports.js';
import { ListAuditLogsService } from '../../src/modules/audit/services/list-audit-logs.service.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../src/modules/auth/ports.js';
import { FakeRefreshTokenRepository } from '../support/authFakes.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { CreateRoleService } from '../../src/modules/auth/services/create-role.service.js';
import { DeleteRoleService } from '../../src/modules/auth/services/delete-role.service.js';
import { ListPermissionsService } from '../../src/modules/auth/services/list-permissions.service.js';
import { ListRolesService } from '../../src/modules/auth/services/list-roles.service.js';
import { UpdateRoleService } from '../../src/modules/auth/services/update-role.service.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { RolesController } from '../../src/modules/auth/controllers/roles.controller.js';
import { PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, ROLE_REPOSITORY, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { auditEntry, FakeAuditLogRepository, RoleBackedAuthUserRepository } from '../support/auditFakes.js';
import { FakeRoleRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASS = { admin: 'admin-pass-1', planner: 'planner-pass-1', viewer: 'viewer-pass-1', member: 'member-pass-1' };
type Who = keyof typeof PASS;
const ID: Record<Who, number> = { admin: 1, planner: 2, viewer: 3, member: 4 };
const USERNAME: Record<Who, string> = { admin: 'thu.admin', planner: 'thu.planner', viewer: 'thu.viewer', member: 'thu.member' };

interface TestApp {
  app: INestApplication;
  roles: FakeRoleRepository;
  logs: FakeAuditLogRepository;
  audit: RecordingAuditWriter;
  http: () => ReturnType<typeof request>;
}

let hashes: Record<Who, string>;

async function createApp(): Promise<TestApp> {
  const roles = new FakeRoleRepository();
  // Vai trò tự tạo mà người dùng "member" thuộc về: chỉ xem Phân quyền (role.view).
  roles.addRole('XEM_QUYEN', ['role.view']);
  const auth = new RoleBackedAuthUserRepository(
    [
      fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hashes.admin),
      fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hashes.planner),
      fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hashes.viewer),
    ],
    roles,
  );
  auth.users.set(ID.member, { passwordHash: hashes.member, user: { ...fakeUser(ID.member, USERNAME.member, 'VIEWER', hashes.member).user, role: 'XEM_QUYEN' } });
  const logs = new FakeAuditLogRepository();
  const audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, RolesController, AuditLogsController],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: ROLE_REPOSITORY, useValue: roles },
      { provide: AUDIT_LOG_REPOSITORY, useValue: logs },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ListRolesService,
      CreateRoleService,
      UpdateRoleService,
      DeleteRoleService,
      ListPermissionsService,
      ListAuditLogsService,
    ],
  })
  class RolesTestModule {}

  const app = configureApp(await NestFactory.create(RolesTestModule, { logger: false }));
  await app.init();
  return { app, roles, logs, audit, http: () => request(app.getHttpServer()) };
}

async function login(t: TestApp, who: Who): Promise<string> {
  const res = await t.http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASS[who] }).expect(200);
  return res.body.data.accessToken as string;
}
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hasher = new BcryptPasswordHasher();
  hashes = Object.fromEntries(await Promise.all(Object.entries(PASS).map(async ([k, p]) => [k, await hasher.hash(p)]))) as Record<Who, string>;
});

const NEW_ROLE = { roleCode: 'KE_HOACH_PHU', roleName: 'Kế hoạch phụ', description: 'Xem vị thế', factoryScope: 'ASSIGNED', permissions: ['position.view', 'dashboard.view'] };

describe('F01c: quyền và 401 / 403 cho /roles, /permissions, /audit-logs', () => {
  let t: TestApp;
  let tok: Record<Who, string>;
  beforeAll(async () => {
    t = await createApp();
    tok = Object.fromEntries(await Promise.all((Object.keys(PASS) as Who[]).map(async (w) => [w, await login(t, w)]))) as Record<Who, string>;
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it.each([
    ['get', '/api/v1/roles'],
    ['get', '/api/v1/permissions'],
    ['post', '/api/v1/roles'],
    ['put', '/api/v1/roles/PLANNER'],
    ['delete', '/api/v1/roles/PLANNER'],
    ['get', '/api/v1/audit-logs'],
  ] as const)('AC-ADM-03.4, AC-ADM-04: %s %s không token → 401', async (method, path) => {
    await t.http()[method](path).expect(401);
  });

  it('AC-ADM-04.1: ghi vai trò cần role.manage — PLANNER, VIEWER, người chỉ có role.view → 403', async () => {
    for (const who of ['planner', 'viewer', 'member'] as const) {
      await t.http().post('/api/v1/roles').set(bearer(tok[who])).send(NEW_ROLE).expect(403);
      await t.http().put('/api/v1/roles/VIEWER').set(bearer(tok[who])).send(NEW_ROLE).expect(403);
      await t.http().delete('/api/v1/roles/VIEWER').set(bearer(tok[who])).expect(403);
    }
    expect(t.roles.writes).toEqual([]);
  });

  it('AC-ADM-04.1: GET /permissions cần role.view — member 200, PLANNER, VIEWER 403; trả đủ 36 mã, cả 36 mã đều thuộc ADMIN cố định (BR-58); AC-RPT-00.4 có nhóm "Báo cáo"', async () => {
    await t.http().get('/api/v1/permissions').set(bearer(tok.planner)).expect(403);
    await t.http().get('/api/v1/permissions').set(bearer(tok.viewer)).expect(403);
    await t.http().get('/api/v1/permissions').set(bearer(tok.member)).expect(200);
    const res = await t.http().get('/api/v1/permissions').set(bearer(tok.admin)).expect(200);
    const { groups, permissions } = res.body.data as { groups: { group: string }[]; permissions: { code: string; group: string; label: string; adminFixed: boolean }[] };
    expect(permissions.map((p) => p.code)).toEqual([...PERMISSIONS]);
    expect(permissions.filter((p) => p.adminFixed)).toHaveLength(36);
    expect(groups).toContainEqual(expect.objectContaining({ group: 'report', label: 'Báo cáo' }));
    expect(permissions.find((p) => p.code === 'report.view')).toMatchObject({ group: 'report', adminFixed: true });
    expect(permissions.every((p) => p.label.length > 0 && groups.some((g) => g.group === p.group))).toBe(true);
  });

  it('AC-ADM-03.4: GET /audit-logs cần audit.view — chỉ ADMIN 200; PLANNER, VIEWER, member 403', async () => {
    for (const who of ['planner', 'viewer', 'member'] as const) await t.http().get('/api/v1/audit-logs').set(bearer(tok[who])).expect(403);
    await t.http().get('/api/v1/audit-logs').set(bearer(tok.admin)).expect(200);
  });

  it('AC-ADM-03.3: không có route sửa hoặc xóa nhật ký (ADMIN gọi cũng 404)', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      await t.http()[method]('/api/v1/audit-logs').set(bearer(tok.admin)).send({}).expect(404);
      await t.http()[method]('/api/v1/audit-logs/1').set(bearer(tok.admin)).send({}).expect(404);
    }
  });
});

describe('F01c: tạo, sửa, xóa vai trò (AC-ADM-04.1 → .5)', () => {
  let t: TestApp;
  let tok: Record<Who, string>;
  beforeAll(async () => {
    t = await createApp();
    tok = Object.fromEntries(await Promise.all((Object.keys(PASS) as Who[]).map(async (w) => [w, await login(t, w)]))) as Record<Who, string>;
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('AC-ADM-04.1: ADMIN tạo vai trò → 201, quyền theo thứ tự danh mục, hiện trong danh sách; có người thực hiện cho nhật ký', async () => {
    const res = await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send(NEW_ROLE).expect(201);
    expect(res.body.data).toMatchObject({
      roleCode: 'KE_HOACH_PHU',
      roleName: 'Kế hoạch phụ',
      factoryScope: 'ASSIGNED',
      isSystem: false,
      permissions: ['dashboard.view', 'position.view'],
      userCount: 0,
    });
    const list = await t.http().get('/api/v1/roles?pageSize=all&search=phụ').set(bearer(tok.admin)).expect(200);
    expect(list.body.data.map((r: { roleCode: string }) => r.roleCode)).toEqual(['KE_HOACH_PHU']);
    expect(t.roles.writes.at(-1)).toMatchObject({ op: 'create', roleCode: 'KE_HOACH_PHU', actor: { userId: ID.admin, username: USERNAME.admin } });
  });

  it.each([
    ['mã chữ thường', { roleCode: 'abc' }, 'roleCode'],
    ['mã bắt đầu bằng số', { roleCode: '1ABC' }, 'roleCode'],
    ['mã có dấu gạch ngang', { roleCode: 'AB-CD' }, 'roleCode'],
    ['mã quá 30 ký tự', { roleCode: 'A'.repeat(31) }, 'roleCode'],
    ['tên rỗng', { roleName: '  ' }, 'roleName'],
    ['tên quá 100 ký tự', { roleName: 'x'.repeat(101) }, 'roleName'],
    ['phạm vi lạ', { factoryScope: 'SOME' }, 'factoryScope'],
    ['mã quyền lạ', { permissions: ['position.view', 'user.hack'] }, 'permissions'],
    ['quyền không phải mảng', { permissions: 'position.view' }, 'permissions'],
  ])('AC-ADM-04.3: tạo vai trò với %s → 400 nêu trường %s, không ghi gì', async (_name, patch, field) => {
    const before = t.roles.roles.length;
    const res = await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ ...NEW_ROLE, roleCode: 'THU_LOI', roleName: 'Tên thử lỗi', ...patch }).expect(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    expect(t.roles.roles).toHaveLength(before);
  });

  it('AC-ADM-04.3: thiếu trường bắt buộc hoặc trường thừa → 400', async () => {
    await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ roleCode: 'THIEU_TRUONG' }).expect(400);
    await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ ...NEW_ROLE, roleCode: 'THUA_TRUONG', isSystem: true }).expect(400);
  });

  it('AC-ADM-04.3: trùng mã hoặc trùng tên → 409, không thêm vai trò', async () => {
    const before = t.roles.roles.length;
    await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ ...NEW_ROLE, roleName: 'Tên khác hẳn' }).expect(409);
    await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ ...NEW_ROLE, roleCode: 'MA_KHAC', roleName: 'kế hoạch PHỤ' }).expect(409);
    expect(t.roles.roles).toHaveLength(before);
  });

  it('AC-ADM-04.2: ADMIN bỏ quyền role.view của vai trò → request kế tiếp của người thuộc vai trò bị 403 (A6)', async () => {
    await t.http().get('/api/v1/permissions').set(bearer(tok.member)).expect(200);
    const res = await t
      .http()
      .put('/api/v1/roles/XEM_QUYEN')
      .set(bearer(tok.admin))
      .send({ roleName: 'Xem quyền', factoryScope: 'ALL', permissions: ['dashboard.view'] })
      .expect(200);
    expect(res.body.data.permissions).toEqual(['dashboard.view']);
    // Cùng token, không đăng nhập lại.
    await t.http().get('/api/v1/permissions').set(bearer(tok.member)).expect(403);
    // Thêm lại quyền → có hiệu lực ngay.
    await t.http().put('/api/v1/roles/XEM_QUYEN').set(bearer(tok.admin)).send({ roleName: 'Xem quyền', factoryScope: 'ALL', permissions: ['role.view'] }).expect(200);
    await t.http().get('/api/v1/permissions').set(bearer(tok.member)).expect(200);
  });

  it('AC-ADM-04.3: sửa với mã quyền lạ → 400; trùng tên vai trò khác → 409; không có vai trò → 404', async () => {
    await t.http().put('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.admin)).send({ roleName: 'Kế hoạch phụ', factoryScope: 'ALL', permissions: ['khong.co'] }).expect(400);
    await t.http().put('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.admin)).send({ roleName: 'Vai trò VIEWER', factoryScope: 'ALL', permissions: [] }).expect(409);
    await t.http().put('/api/v1/roles/KHONG_CO').set(bearer(tok.admin)).send({ roleName: 'Gì đó', factoryScope: 'ALL', permissions: [] }).expect(404);
  });

  it('AC-ADM-04.8: PLANNER được thêm role.manage chỉ cấp được trong 20 quyền + role.manage của mình; thừa mã → 403 kèm mã vượt, nhật ký FAILURE, không ghi', async () => {
    const planner = t.roles.find('PLANNER')!;
    const original = planner.permissions;
    planner.permissions = [...original, 'role.manage'];
    try {
      const writesBefore = t.roles.writes.length;
      const base = { roleName: 'Vai trò phụ', factoryScope: 'ALL' };
      // Thừa user.update và audit.view (PLANNER không có) → 403, details liệt kê đúng các mã vượt theo thứ tự danh mục.
      const create = await t.http().post('/api/v1/roles').set(bearer(tok.planner)).send({ ...base, roleCode: 'PHU_LEO', permissions: ['position.view', 'user.update', 'audit.view'] }).expect(403);
      expect(create.body.error.code).toBe('FORBIDDEN');
      expect(create.body.error.details).toEqual([
        { field: 'permissions', message: 'Bạn không có quyền user.update' },
        { field: 'permissions', message: 'Bạn không có quyền audit.view' },
      ]);
      expect(JSON.stringify(create.body)).not.toMatch(/sql|EXEC|dbo./i);
      // Sửa vai trò: tự thêm quyền cho chính vai trò PLANNER của mình cũng bị chặn (leo thang tại chỗ).
      await t.http().put('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.planner)).send({ ...base, permissions: ['user.update'] }).expect(403);
      expect(t.roles.writes).toHaveLength(writesBefore);
      expect(t.audit.entries.filter((e) => e.result === 'FAILURE' && e.userId === ID.planner).map((e) => [e.action, e.entityKey])).toEqual([
        ['role.create', 'PHU_LEO'],
        ['role.update', 'KE_HOACH_PHU'],
      ]);
      // Chỉ chọn trong quyền của mình (kể cả role.manage vừa được thêm) → được.
      await t.http().post('/api/v1/roles').set(bearer(tok.planner)).send({ ...base, roleCode: 'PHU_TRONG', permissions: ['position.view', 'import.run', 'role.manage'] }).expect(201);
      await t.http().put('/api/v1/roles/PHU_TRONG').set(bearer(tok.planner)).send({ ...base, permissions: ['position.view'] }).expect(200);
    } finally {
      planner.permissions = original;
    }
  });

  it('AC-ADM-04.8: ADMIN (đủ 36 mã, BR-58) tạo vai trò chứa mọi mã quyền → 201, không bị chặn', async () => {
    await t.http().post('/api/v1/roles').set(bearer(tok.admin)).send({ roleCode: 'DU_QUYEN', roleName: 'Đủ quyền', factoryScope: 'ALL', permissions: [...PERMISSIONS] }).expect(201);
  });

  it('AC-ADM-04.4: sửa hoặc xóa vai trò ADMIN → 403 và nhật ký FAILURE đối tượng sys_Role', async () => {
    const body = { roleName: 'Quản trị', factoryScope: 'ALL', permissions: [] };
    const writesBefore = t.roles.writes.length;
    await t.http().put('/api/v1/roles/ADMIN').set(bearer(tok.admin)).send(body).expect(403);
    await t.http().delete('/api/v1/roles/ADMIN').set(bearer(tok.admin)).expect(403);
    expect(t.roles.writes).toHaveLength(writesBefore);
    const failures = t.audit.entries.filter((e) => e.entityType === 'sys_Role' && e.result === 'FAILURE' && e.userId === ID.admin);
    expect(failures.map((e) => [e.action, e.entityKey, e.userId])).toEqual([
      ['role.update', 'ADMIN', ID.admin],
      ['role.delete', 'ADMIN', ID.admin],
    ]);
  });

  it('AC-ADM-04.5: xóa vai trò còn người dùng → 409 kèm số người, vai trò còn nguyên, nhật ký FAILURE', async () => {
    t.roles.find('KE_HOACH_PHU')!.userCount = 2;
    const res = await t.http().delete('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.admin)).expect(409);
    expect(res.body.error.message).toContain('2 người dùng');
    expect(res.body.error.details).toEqual([{ field: 'userCount', message: '2' }]);
    expect(t.roles.find('KE_HOACH_PHU')).toBeDefined();
    expect(t.audit.entries.at(-1)).toMatchObject({ action: 'role.delete', entityKey: 'KE_HOACH_PHU', result: 'FAILURE' });
  });

  it('AC-ADM-04.5: xóa vai trò không còn người dùng → 204, hết trong danh sách; xóa lần nữa → 404', async () => {
    t.roles.find('KE_HOACH_PHU')!.userCount = 0;
    await t.http().delete('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.admin)).expect(204);
    expect(t.roles.find('KE_HOACH_PHU')).toBeUndefined();
    await t.http().delete('/api/v1/roles/KE_HOACH_PHU').set(bearer(tok.admin)).expect(404);
  });

  it('GV-08: GET /roles phân trang, sắp xếp, lọc phạm vi, tìm; sort lạ → 400', async () => {
    const total = t.roles.roles.length;
    const p1 = await t.http().get('/api/v1/roles?pageSize=10&page=1&sort=roleName&order=desc').set(bearer(tok.admin)).expect(200);
    expect(p1.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: total, totalPages: 1 });
    const names = p1.body.data.map((r: { roleName: string }) => r.roleName);
    expect(names).toEqual([...names].sort().reverse());
    const scoped = await t.http().get('/api/v1/roles?pageSize=all&factoryScope=ALL').set(bearer(tok.admin)).expect(200);
    expect(scoped.body.data.every((r: { factoryScope: string }) => r.factoryScope === 'ALL')).toBe(true);
    const searched = await t.http().get('/api/v1/roles?pageSize=all&search=planner').set(bearer(tok.admin)).expect(200);
    expect(searched.body.data.map((r: { roleCode: string }) => r.roleCode)).toEqual(['PLANNER']);
    await t.http().get('/api/v1/roles?sort=permissions').set(bearer(tok.admin)).expect(400);
    await t.http().get('/api/v1/roles?factoryScope=NONE').set(bearer(tok.admin)).expect(400);
  });
});

describe('M09: GET /audit-logs (AC-ADM-03.1, .2)', () => {
  let t: TestApp;
  let admin: string;
  beforeAll(async () => {
    t = await createApp();
    admin = await login(t, 'admin');
    t.logs.entries = [
      auditEntry(3, { action: 'role.update', entityType: 'sys_Role', entityKey: 'PLANNER', detail: '{"added":["block.view"],"removed":[]}' }),
      auditEntry(2, { action: 'user.delete', result: 'FAILURE', userId: 7, username: 'thu.khac' }),
      auditEntry(1, { action: 'auth.login', detail: '{"password":"matkhau-that","user":"a"} token: abc.def.ghi' }),
    ];
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('AC-ADM-03.1: trả đủ thời điểm, tài khoản, IP, hành động, đối tượng, kết quả, chi tiết kèm meta; mặc định mới nhất trước', async () => {
    const res = await t.http().get('/api/v1/audit-logs').set(bearer(admin)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, totalItems: 3, totalPages: 1 });
    expect(Object.keys(res.body.data[0])).toEqual(['auditId', 'occurredAt', 'userId', 'username', 'action', 'entityType', 'entityKey', 'result', 'detail', 'ipAddress']);
    expect(t.logs.filters.at(-1)).toMatchObject({ sort: 'occurredAt', order: 'desc', offset: 0, limit: 20 });
  });

  it('AC-ADM-03.2: chi tiết JSON theo khóa BR-53 được giữ nguyên để xem', async () => {
    const res = await t.http().get('/api/v1/audit-logs?search=PLANNER').set(bearer(admin)).expect(200);
    const detail = res.body.data.find((e: { action: string }) => e.action === 'role.update').detail;
    expect(JSON.parse(detail)).toEqual({ added: ['block.view'], removed: [] });
  });

  it('AC-ADM-03.1: không lộ mật khẩu, token trong chi tiết (che bằng ***)', async () => {
    const res = await t.http().get('/api/v1/audit-logs?pageSize=all').set(bearer(admin)).expect(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('matkhau-that');
    expect(text).not.toContain('abc.def.ghi');
    expect(res.body.data.find((e: { action: string }) => e.action === 'auth.login').detail).toContain('"password":"***"');
  });

  it('AC-ADM-03.1: bộ lọc chuyển cho repository; từ ngày, đến ngày theo múi giờ ứng dụng đổi sang UTC [từ, đến)', async () => {
    await t.http().get('/api/v1/audit-logs?userId=7&result=failure&action=user&entityType=sys_&fromDate=2026-10-01&toDate=2026-10-31&sort=username&order=asc&pageSize=all').set(bearer(admin)).expect(200);
    const f = t.logs.filters.at(-1)!;
    expect(f).toMatchObject({ userId: 7, result: 'FAILURE', action: 'user', entityType: 'sys_', sort: 'username', order: 'asc', limit: null });
    // Asia/Ho_Chi_Minh = UTC+7: 00:00 01/10 → 17:00 UTC 30/09; hết ngày 31/10 → 17:00 UTC 31/10.
    expect(f.fromUtc?.toISOString()).toBe('2026-09-30T17:00:00.000Z');
    expect(f.toUtc?.toISOString()).toBe('2026-10-31T17:00:00.000Z');
  });

  it.each([
    ['ngày không có thật', 'fromDate=2026-02-30'],
    ['sai định dạng ngày', 'toDate=31/10/2026'],
    ['đến ngày trước từ ngày', 'fromDate=2026-10-10&toDate=2026-10-01'],
    ['cột sắp xếp lạ', 'sort=detail'],
    ['kết quả lạ', 'result=MAYBE'],
    ['pageSize lạ', 'pageSize=7'],
    ['userId không phải số', 'userId=abc'],
  ])('AC-ADM-03.1: %s → 400', async (_name, query) => {
    await t.http().get(`/api/v1/audit-logs?${query}`).set(bearer(admin)).expect(400);
  });
});
