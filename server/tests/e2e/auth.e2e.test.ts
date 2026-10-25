// E2E API F01a qua HTTP thật (supertest) với Controller, DTO, Guard toàn cục, Service, bcrypt, JWT, Exception Filter THẬT;
// chỉ repository tài khoản và nhật ký là bản giả (không cần CSDL; test:db kiểm SP riêng). Dữ liệu ảo (BR-30).
// ProbeController chỉ có trong test: bước 1 chưa có API nghiệp vụ cần mã quyền, nên dùng nó để chứng minh 401 trước, 403 sau.
import 'reflect-metadata';
import { Controller, Get, Module, type INestApplication, type LoggerService } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AppModule } from '../../src/app.module.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { ADMIN_PERMISSIONS, PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { CurrentUser, RequirePermission } from '../../src/modules/auth/guards/auth.decorators.js';
import { PERMISSION_DENIED } from '../../src/modules/auth/guards/auth.guard.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  type SessionUser,
} from '../../src/modules/auth/ports.js';
import { LOGIN_FAILED } from '../../src/modules/auth/services/login.service.js';
import { HealthController } from '../../src/modules/health/controllers/health.controller.js';
import { HEALTH_REPOSITORY } from '../../src/modules/health/ports.js';
import { SqlHealthRepository } from '../../src/modules/health/repositories/sql-health.repository.js';
import { GetHealthService } from '../../src/modules/health/services/get-health.service.js';
import { SEED_ROLE_CODES, SEED_SCOPE, seedPermissions, type SeedRole } from '../fixtures/seedRoles.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter, type FakeUser } from '../support/authFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASSWORDS: Record<SeedRole, string> = { ADMIN: 'admin-pass-1', PLANNER: 'planner-pass-1', FACTORY: 'factory-pass-1', VIEWER: 'viewer-pass-1' };
const USERNAMES: Record<SeedRole, string> = { ADMIN: 'thu.admin', PLANNER: 'thu.planner', FACTORY: 'thu.factory', VIEWER: 'thu.viewer' };

@Controller('probe')
class ProbeController {
  @Get('login-only')
  loginOnly(@CurrentUser() user: SessionUser) {
    return { userId: user.userId };
  }

  @Get('user-view')
  @RequirePermission('user.view')
  userView() {
    return 'ok';
  }

  @Get('block-create')
  @RequirePermission('block.create')
  blockCreate() {
    return 'ok';
  }
}

let hashes: Record<SeedRole, string>;

function seedUsers(): FakeUser[] {
  return SEED_ROLE_CODES.map((role, i) => fakeUser(i + 1, USERNAMES[role], role, hashes[role], role === 'FACTORY' ? [2, 5] : []));
}

interface TestApp {
  app: INestApplication;
  users: FakeAuthUserRepository;
  audit: RecordingAuditWriter;
  http: () => ReturnType<typeof request>;
}

async function createApp(options: { users?: FakeAuthUserRepository; logger?: LoggerService } = {}): Promise<TestApp> {
  const users = options.users ?? new FakeAuthUserRepository(seedUsers());
  const audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, HealthController, ProbeController],
    providers: [
      GetHealthService,
      { provide: HEALTH_REPOSITORY, useClass: SqlHealthRepository },
      { provide: AUTH_USER_REPOSITORY, useValue: users },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      ...AUTH_SERVICES,
    ],
  })
  class AuthTestModule {}

  const app = configureApp(await NestFactory.create(AuthTestModule, { logger: options.logger ?? false }));
  await app.init();
  return { app, users, audit, http: () => request(app.getHttpServer()) };
}

async function loginAs(t: TestApp, role: SeedRole): Promise<string> {
  const res = await t.http().post('/api/v1/auth/login').send({ username: USERNAMES[role], password: PASSWORDS[role] }).expect(200);
  return res.body.data.accessToken as string;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hasher = new BcryptPasswordHasher();
  hashes = Object.fromEntries(await Promise.all(SEED_ROLE_CODES.map(async (r) => [r, await hasher.hash(PASSWORDS[r])]))) as Record<SeedRole, string>;
});

describe('POST /auth/login, GET /auth/me (AC-01.01)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it.each(SEED_ROLE_CODES)('%s: đăng nhập → token Bearer + đúng quyền, phạm vi của vai trò khởi tạo; /me trả cùng người', async (role) => {
    const res = await t.http().post('/api/v1/auth/login').send({ username: USERNAMES[role], password: PASSWORDS[role] }).expect(200);
    expect(res.body).toMatchObject({
      success: true,
      message: 'Đăng nhập thành công',
      data: {
        tokenType: 'Bearer',
        expiresIn: 28_800,
        user: { username: USERNAMES[role], role, factoryScope: SEED_SCOPE[role], timeZone: 'Asia/Ho_Chi_Minh' },
      },
    });
    expect(res.body.data.user.permissions).toEqual(seedPermissions(role));
    expect(res.body.data.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);

    const me = await t.http().get('/api/v1/auth/me').set(bearer(res.body.data.accessToken)).expect(200);
    expect(me.body.data).toEqual(res.body.data.user);
    for (const body of [JSON.stringify(res.body), JSON.stringify(me.body)]) {
      expect(body).not.toMatch(/passwordHash|password"|\$2[aby]\$/);
      expect(body).not.toContain(PASSWORDS[role]);
    }
    expect(JSON.stringify(me.body)).not.toContain(res.body.data.accessToken);
  });

  it('AC-ADM-04.4: ADMIN có đúng bộ 20 quyền cố định; FACTORY thấy đúng nhà máy được gán', async () => {
    const adminToken = await loginAs(t, 'ADMIN');
    const factoryToken = await loginAs(t, 'FACTORY');
    const admin = await t.http().get('/api/v1/auth/me').set(bearer(adminToken)).expect(200);
    expect(admin.body.data.permissions).toEqual(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p)));
    expect(admin.body.data.permissions).toHaveLength(20);
    const factory = await t.http().get('/api/v1/auth/me').set(bearer(factoryToken)).expect(200);
    expect(factory.body.data).toMatchObject({ factoryScope: 'ASSIGNED', factoryIds: [2, 5] });
  });

  it('sai mật khẩu, tên không tồn tại, tài khoản khóa → cùng 401 và cùng một thông báo; ghi nhật ký FAILURE', async () => {
    t.users.users.get(4)!.user.isActive = false;
    const bodies: unknown[] = [];
    for (const body of [
      { username: USERNAMES.PLANNER, password: 'sai-mat-khau' },
      { username: 'khong.ton.tai', password: 'bat-ky-gi-1' },
      { username: USERNAMES.VIEWER, password: PASSWORDS.VIEWER },
    ]) {
      const res = await t.http().post('/api/v1/auth/login').send(body).expect(401);
      bodies.push(res.body);
    }
    t.users.users.get(4)!.user.isActive = true;
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
    expect(bodies[0]).toEqual({ success: false, error: { code: 'UNAUTHORIZED', message: LOGIN_FAILED, details: [] } });
    expect(t.audit.entries.filter((e) => e.action === 'auth.login' && e.result === 'FAILURE')).toHaveLength(3);
    expect(t.audit.entries.some((e) => e.action === 'auth.login' && e.result === 'SUCCESS')).toBe(true);
  });

  it('thiếu trường, sai kiểu, thêm trường lạ → 400 kèm danh sách trường', async () => {
    const res = await t.http().post('/api/v1/auth/login').send({ username: 'a' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain('password');
    await t.http().post('/api/v1/auth/login').send({ username: 1, password: 'x' }).expect(400);
    await t.http().post('/api/v1/auth/login').send({ username: 'a', password: 'x', role: 'ADMIN' }).expect(400);
  });
});

describe('Guard toàn cục: 401 trước, 403 sau (AC-01.02, AC-01.04, G5)', () => {
  let t: TestApp;
  let viewer: string;
  let factory: string;
  let admin: string;
  beforeAll(async () => {
    t = await createApp();
    [viewer, factory, admin] = await Promise.all([loginAs(t, 'VIEWER'), loginAs(t, 'FACTORY'), loginAs(t, 'ADMIN')]);
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it.each(['/api/v1/auth/me', '/api/v1/probe/login-only', '/api/v1/probe/user-view'])('không có token → 401: %s', async (url) => {
    const res = await t.http().get(url).expect(401);
    expect(res.body).toEqual({ success: false, error: { code: 'UNAUTHORIZED', message: 'Yêu cầu đăng nhập', details: [] } });
  });

  it.each([
    ['Basic', 'Basic dXNlcjpwYXNz'],
    ['token rác', 'Bearer abc.def.ghi'],
    ['thiếu chữ Bearer', 'xyz'],
  ])('%s → 401', async (_case, header) => {
    await t.http().get('/api/v1/auth/me').set('Authorization', header).expect(401);
  });

  it('route không gắn quyền vẫn cần đăng nhập (mặc định từ chối); có token → 200', async () => {
    await t.http().get('/api/v1/probe/login-only').set(bearer(viewer)).expect(200, { success: true, message: 'Thành công', data: { userId: 4 } });
  });

  it('VIEWER gọi API cần user.view / block.create → 403; ADMIN, FACTORY đúng quyền → 200', async () => {
    const denied = await t.http().get('/api/v1/probe/user-view').set(bearer(viewer)).expect(403);
    expect(denied.body).toEqual({ success: false, error: { code: 'FORBIDDEN', message: PERMISSION_DENIED, details: [] } });
    await t.http().get('/api/v1/probe/block-create').set(bearer(viewer)).expect(403);
    await t.http().get('/api/v1/probe/user-view').set(bearer(admin)).expect(200);
    await t.http().get('/api/v1/probe/block-create').set(bearer(factory)).expect(200);
    await t.http().get('/api/v1/probe/user-view').set(bearer(factory)).expect(403);
  });

  it('A6: khóa tài khoản, bỏ quyền có hiệu lực ngay ở request kế tiếp với cùng token', async () => {
    const planner = await loginAs(t, 'PLANNER');
    await t.http().get('/api/v1/probe/block-create').set(bearer(planner)).expect(200);
    const u = t.users.users.get(2)!.user;
    u.permissions = u.permissions.filter((p) => p !== 'block.create');
    await t.http().get('/api/v1/probe/block-create').set(bearer(planner)).expect(403);
    u.isActive = false;
    await t.http().get('/api/v1/auth/me').set(bearer(planner)).expect(401);
  });

  it('token hết hạn, ký HS512, alg none, sai khóa → 401', async () => {
    const now = Math.floor(Date.now() / 1000);
    const sign = (secret: string, algorithm: 'HS256' | 'HS512', payload: object) => new JwtService({ secret }).sign(payload, { algorithm });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: '1', jti: 'n', iat: now, exp: now + 600 }),
    ).toString('base64url')}.`;
    for (const token of [
      sign(SECRET, 'HS256', { sub: '1', jti: 'a', iat: now - 7200, exp: now - 60 }),
      sign(SECRET, 'HS512', { sub: '1', jti: 'b', iat: now, exp: now + 600 }),
      sign('mot-khoa-khac-hoan-toan-0123456789-xyz', 'HS256', { sub: '1', jti: 'c', iat: now, exp: now + 600 }),
      none,
    ]) {
      await t.http().get('/api/v1/auth/me').set(bearer(token)).expect(401);
    }
    // Cùng khóa, HS256, còn hạn → được (chứng minh 4 ca trên bị chặn vì đúng lý do)
    await t.http().get('/api/v1/auth/me').set(bearer(sign(SECRET, 'HS256', { sub: '1', jti: 'd', iat: now, exp: now + 600 }))).expect(200);
  });

  it('health vẫn công khai (@Public)', async () => {
    await t.http().get('/api/v1/health').expect(200);
  });
});

describe('POST /auth/logout (AC-01.07)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('đăng xuất → token đó gọi API bị 401; phiên khác vẫn dùng được', async () => {
    const a = await loginAs(t, 'PLANNER');
    const b = await loginAs(t, 'PLANNER');
    await t.http().post('/api/v1/auth/logout').set(bearer(a)).expect(200, { success: true, message: 'Đã đăng xuất', data: null });
    await t.http().get('/api/v1/auth/me').set(bearer(a)).expect(401);
    await t.http().get('/api/v1/auth/me').set(bearer(b)).expect(200);
  });

  it('không có token hoặc token hỏng → vẫn 200', async () => {
    await t.http().post('/api/v1/auth/logout').expect(200);
    await t.http().post('/api/v1/auth/logout').set(bearer('hong')).expect(200);
  });
});

describe('POST /auth/change-password (AC-01.06, plan D10)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('chưa đăng nhập → 401', async () => {
    await t.http().post('/api/v1/auth/change-password').send({ currentPassword: 'a', newPassword: 'abcdefgh' }).expect(401);
  });

  it('mật khẩu hiện tại sai → 400; mật khẩu cũ vẫn đăng nhập được; ghi nhật ký FAILURE', async () => {
    const token = await loginAs(t, 'VIEWER');
    const res = await t
      .http()
      .post('/api/v1/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: 'sai-roi-nhe', newPassword: 'mat-khau-moi-1' })
      .expect(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ field: 'currentPassword' }] });
    await loginAs(t, 'VIEWER');
    await t.http().get('/api/v1/auth/me').set(bearer(token)).expect(200);
    expect(t.audit.entries.at(-1)).toMatchObject({ action: 'auth.login', result: 'SUCCESS' });
    expect(t.audit.entries.some((e) => e.action === 'auth.change-password' && e.result === 'FAILURE')).toBe(true);
  });

  it('mật khẩu mới < 8 ký tự → 400, không ghi', async () => {
    const token = await loginAs(t, 'VIEWER');
    await t.http().post('/api/v1/auth/change-password').set(bearer(token)).send({ currentPassword: PASSWORDS.VIEWER, newPassword: '1234567' }).expect(400);
    expect(t.users.passwordChanges).toEqual([]);
  });

  it('đúng → 200 + token mới; mọi token cũ 401; đăng nhập bằng mật khẩu mới được, mật khẩu cũ 401', async () => {
    const old1 = await loginAs(t, 'ADMIN');
    const old2 = await loginAs(t, 'ADMIN');
    const res = await t
      .http()
      .post('/api/v1/auth/change-password')
      .set(bearer(old1))
      .send({ currentPassword: PASSWORDS.ADMIN, newPassword: 'mat-khau-moi-admin' })
      .expect(200);
    expect(res.body).toMatchObject({ success: true, message: 'Đã đổi mật khẩu', data: { tokenType: 'Bearer', expiresIn: 28_800 } });
    expect(JSON.stringify(res.body)).not.toMatch(/mat-khau-moi-admin|\$2[aby]\$/);
    expect(t.users.passwordChanges[0].passwordHash).toMatch(/^\$2[aby]\$12\$/);

    await t.http().get('/api/v1/auth/me').set(bearer(old1)).expect(401);
    await t.http().get('/api/v1/auth/me').set(bearer(old2)).expect(401);
    await t.http().get('/api/v1/auth/me').set(bearer(res.body.data.accessToken)).expect(200);
    await t.http().post('/api/v1/auth/login').send({ username: USERNAMES.ADMIN, password: 'mat-khau-moi-admin' }).expect(200);
    await t.http().post('/api/v1/auth/login').send({ username: USERNAMES.ADMIN, password: PASSWORDS.ADMIN }).expect(401);
  });
});

describe('Rate limit đăng nhập: 5 lần sai / 15 phút / IP', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(async () => {
    await t?.app.close();
  });

  it('5 lần sai → 401; lần thứ 6 (kể cả mật khẩu đúng) → 429 có Retry-After, gói lỗi chuẩn', async () => {
    for (let i = 0; i < 5; i++) {
      await t.http().post('/api/v1/auth/login').send({ username: USERNAMES.PLANNER, password: `sai-${i}` }).expect(401);
    }
    const res = await t.http().post('/api/v1/auth/login').send({ username: USERNAMES.PLANNER, password: PASSWORDS.PLANNER }).expect(429);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'TOO_MANY_REQUESTS', message: 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau', details: [] },
    });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(890);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(900);
    // Lần bị chặn không ghi nhật ký (chỉ 5 dòng FAILURE)
    expect(t.audit.entries.filter((e) => e.action === 'auth.login')).toHaveLength(5);
  });

  it('header X-Forwarded-For giả không né được chặn (chưa bật trust proxy, Q-006)', async () => {
    for (const ip of ['198.51.100.7', '203.0.113.9, 198.51.100.8']) {
      await t
        .http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ username: USERNAMES.PLANNER, password: PASSWORDS.PLANNER })
        .expect(429);
    }
  });
});

describe('Log không chứa mật khẩu, token (BR-29, đặc tả mục 11)', () => {
  const OLD = 'Mk-Dac-Trung-Cu-7391';
  const NEW = 'Mk-Dac-Trung-Moi-8402';
  const WRONG = 'Mk-Dac-Trung-Sai-5517';
  let t: TestApp;
  const captured: string[] = [];
  const restore: (() => void)[] = [];

  beforeAll(async () => {
    // Bắt mọi đường ghi log: logger của Nest (gồm log truy cập, Exception Filter) và console / stdout / stderr.
    const sink = (...args: unknown[]) => {
      captured.push(args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    };
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      const original = console[method];
      console[method] = sink;
      restore.push(() => {
        console[method] = original;
      });
    }
    for (const stream of [process.stdout, process.stderr]) {
      const original = stream.write.bind(stream);
      stream.write = ((chunk: unknown, ...rest: unknown[]) => {
        sink(String(chunk));
        return (original as (...a: unknown[]) => boolean)(chunk, ...rest);
      }) as typeof stream.write;
      restore.push(() => {
        stream.write = original;
      });
    }
    const users = new FakeAuthUserRepository([fakeUser(1, 'thu.log', 'PLANNER', await new BcryptPasswordHasher().hash(OLD))]);
    t = await createApp({ users, logger: { log: sink, error: sink, warn: sink, debug: sink, verbose: sink, fatal: sink } });
  });
  afterAll(async () => {
    await t?.app.close();
    for (const r of restore) r();
  });

  it('đăng nhập sai, đúng, đổi mật khẩu sai, đúng: log và nhật ký không có mật khẩu, token, hash', async () => {
    await t.http().post('/api/v1/auth/login').send({ username: 'thu.log', password: WRONG }).expect(401);
    const login = await t.http().post('/api/v1/auth/login').send({ username: 'thu.log', password: OLD }).expect(200);
    const token = login.body.data.accessToken as string;
    await t.http().post('/api/v1/auth/change-password').set(bearer(token)).send({ currentPassword: WRONG, newPassword: NEW }).expect(400);
    const changed = await t.http().post('/api/v1/auth/change-password').set(bearer(token)).send({ currentPassword: OLD, newPassword: NEW }).expect(200);

    const text = captured.join('\n');
    expect(text).toContain('POST /api/v1/auth/login'); // chứng minh đã bắt được log truy cập
    const audit = JSON.stringify(t.audit.entries);
    for (const secret of [OLD, NEW, WRONG, token, changed.body.data.accessToken as string]) {
      expect(text).not.toContain(secret);
      expect(audit).not.toContain(secret);
    }
    expect(text).not.toMatch(/\$2[aby]\$\d\d\$/);
    expect(audit).not.toMatch(/\$2[aby]\$\d\d\$/);
  });
});

describe('AppModule thật (không có CSDL)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('Guard toàn cục đã gắn: /auth/me không token → 401; health → 200', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  });

  it('ProbeController chỉ có trong test: ứng dụng thật không có route /probe (404), Swagger không có', async () => {
    await request(app.getHttpServer()).get('/api/v1/probe/user-view').expect(404);
    const spec = (await request(app.getHttpServer()).get('/api/docs-json').expect(200)).body as { paths: Record<string, unknown> };
    expect(Object.keys(spec.paths).filter((p) => p.includes('/probe'))).toEqual([]);
  });

  it('Swagger có 4 endpoint /auth; /me, /change-password khai Bearer', async () => {
    const spec = (await request(app.getHttpServer()).get('/api/docs-json').expect(200)).body as {
      paths: Record<string, Record<string, { security?: unknown[] }>>;
    };
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining(['/api/v1/auth/login', '/api/v1/auth/logout', '/api/v1/auth/me', '/api/v1/auth/change-password']),
    );
    expect(spec.paths['/api/v1/auth/me'].get.security).toEqual([{ bearer: [] }]);
    expect(spec.paths['/api/v1/auth/change-password'].post.security).toEqual([{ bearer: [] }]);
    expect(spec.paths['/api/v1/auth/login'].post.security).toBeUndefined();
  });
});
