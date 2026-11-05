// E2E AC-DOC-01.x: /api/docs* qua HTTP thật (middleware, service, bcrypt, Exception Filter thật; repository tài khoản giả, không CSDL).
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
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  REFRESH_TOKEN_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
} from '../../src/modules/auth/ports.js';
import { FakeAuthUserRepository, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';

const PASS = 'mat-khau-thu-1';
const basic = (user: string, pass: string) => ({ Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}` });

let app: INestApplication;
let users: FakeAuthUserRepository;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  // NODE_ENV khác production: cổng vẫn bật (AC-DOC-01.9, không có cửa sau khi chạy local).
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
  const hash = await new BcryptPasswordHasher().hash(PASS);
  users = new FakeAuthUserRepository([
    fakeUser(1, 'thu.admin', 'ADMIN', hash),
    fakeUser(2, 'thu.planner', 'PLANNER', hash),
    fakeUser(3, 'thu.khoa', 'ADMIN', hash),
  ]);
  users.users.get(3)!.user.isActive = false;

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: users },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useValue: new FakeRefreshTokenRepository() },
      ...AUTH_SERVICES,
    ],
  })
  class DocsTestModule {}
  app = configureApp(await NestFactory.create(DocsTestModule, { logger: false }));
  await app.init();
});
afterAll(async () => {
  await app?.close();
});

describe('/api/docs: Basic Auth + api-docs.view', () => {
  it('AC-DOC-01.1: không header → 401 kèm WWW-Authenticate Basic, cho cả trang, tài nguyên và spec', async () => {
    for (const p of ['/api/docs', '/api/docs/', '/api/docs/swagger-ui-init.js', '/api/docs-json', '/API/DOCS-JSON']) {
      const res = await http().get(p).expect(401);
      expect(res.headers['www-authenticate']).toBe('Basic realm="PremixTrack API", charset="UTF-8"');
      expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    }
  });
  it('AC-DOC-01.3: sai mật khẩu → 401, phản hồi không chứa mật khẩu', async () => {
    const res = await http().get('/api/docs').set(basic('thu.admin', 'sai-mat-khau')).expect(401);
    expect(res.headers['www-authenticate']).toMatch(/^Basic /);
    expect(JSON.stringify(res.body) + JSON.stringify(res.headers)).not.toContain('sai-mat-khau');
  });
  it('AC-DOC-01.4: đúng mật khẩu nhưng thiếu api-docs.view → 403', async () => {
    const res = await http().get('/api/docs-json').set(basic('thu.planner', PASS)).expect(403);
    expect(res.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
    expect(res.headers['www-authenticate']).toBeUndefined();
  });
  it('AC-DOC-01.6: tài khoản đã khóa → 401 chung như sai mật khẩu', async () => {
    const locked = await http().get('/api/docs').set(basic('thu.khoa', PASS)).expect(401);
    const wrong = await http().get('/api/docs').set(basic('thu.admin', 'x')).expect(401);
    expect(locked.body.error.message).toBe(wrong.body.error.message);
  });
  it('AC-DOC-01.5: đủ quyền → 200 trang, tài nguyên tĩnh và spec; Bearer của Authorize vẫn nằm trong spec', async () => {
    const page = await http().get('/api/docs').set(basic('thu.admin', PASS)).expect(200);
    expect(page.text).toContain('swagger-ui');
    expect(JSON.stringify(page.headers)).not.toContain(PASS);
    const spec = await http().get('/api/docs-json').set(basic('thu.admin', PASS)).expect(200);
    expect(spec.body.components.securitySchemes).toHaveProperty('bearer');
  });
  it('AC-DOC-01.8: cổng chỉ chặn trang tài liệu; API nghiệp vụ vẫn do Guard Bearer riêng xử lý (không có Basic)', async () => {
    const res = await http().get('/api/v1/auth/me').expect(401);
    expect(res.headers['www-authenticate']).toBeUndefined();
  });
  it('AC-DOC-01.7: sai quá 5 lần / IP → 429 kể cả đúng mật khẩu (đặt cuối vì khóa theo IP)', async () => {
    for (let i = 0; i < 5; i++) await http().get('/api/docs').set(basic('thu.admin', 'sai')).expect((r) => expect([401, 429]).toContain(r.status)); // các ca trước đã tính vài lần sai cùng IP
    const res = await http().get('/api/docs').set(basic('thu.admin', PASS)).expect(429);
    expect(res.headers['retry-after']).toBeDefined();
  });
});
