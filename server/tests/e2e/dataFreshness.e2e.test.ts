// E2E GET /data-freshness (BR-48) qua HTTP thật: Controller, Guard toàn cục (dashboard.view hoặc position.view), Service,
// JWT, Exception Filter thật; repository là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/dataFreshness.db.test.ts.
// "Hôm nay" do AppClock thật trả, nên ca báo cũ dùng ngày chốt rất xa (2000-01-01) và ca không báo dùng ngày rất xa phía sau (2999-01-01).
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
import { REFRESH_TOKEN_REPOSITORY } from '../../src/modules/auth/ports.js';
import { FakeRefreshTokenRepository } from '../support/authFakes.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
} from '../../src/modules/auth/ports.js';
import { DATA_FRESHNESS_CONTROLLERS, DATA_FRESHNESS_SERVICES } from '../../src/modules/data-freshness/data-freshness.module.js';
import { DATA_FRESHNESS_REPOSITORY, type FreshnessFacts } from '../../src/modules/data-freshness/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-fresh-abcdef';
const PASSWORD = 'fresh-pass-1';
const ID = { admin: 1, factory: 4, viewer: 5, noAccess: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'df.admin', factory: 'df.factory', viewer: 'df.viewer', noAccess: 'df.khongquyen' };

let app: INestApplication;
let facts: FreshnessFacts = { latestSnapshotDate: null, staleDataDays: 2, imports: [] };
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [4]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò KHÔNG có dashboard.view và position.view.
  const base = fakeUser(ID.noAccess, USERNAME.noAccess, 'VIEWER', hash);
  auth.users.set(ID.noAccess, { ...base, user: { ...base.user, role: 'NO_ACCESS', roleName: 'Không có quyền', permissions: ['transfer.view'] } });
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...DATA_FRESHNESS_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: DATA_FRESHNESS_REPOSITORY, useValue: { load: async () => facts } },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...DATA_FRESHNESS_SERVICES,
    ],
  })
  class FreshnessTestModule {}

  app = configureApp(await NestFactory.create(FreshnessTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('quyền (BR-48)', () => {
  it('không token → 401', async () => {
    await http().get('/api/v1/data-freshness').expect(401);
  });

  it('thiếu cả dashboard.view lẫn position.view → 403', async () => {
    const res = await http().get('/api/v1/data-freshness').set(bearer(tok.noAccess)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(['admin', 'factory', 'viewer'] as const)('%s xem được (200)', async (who) => {
    facts = { latestSnapshotDate: '2999-01-01', staleDataDays: 2, imports: [] };
    await http().get('/api/v1/data-freshness').set(bearer(tok[who])).expect(200);
  });
});

describe('nội dung', () => {
  it('ngày chốt rất cũ → isStale = true, kèm ngày chốt, ngưỡng và hôm nay', async () => {
    facts = { latestSnapshotDate: '2000-01-01', staleDataDays: 2, imports: [] };
    const res = await http().get('/api/v1/data-freshness').set(bearer(tok.admin)).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ latestSnapshotDate: '2000-01-01', staleDataDays: 2, hasData: true, isStale: true });
    expect(res.body.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body.data.ageDays).toBeGreaterThan(2);
  });

  it('ngày chốt ở tương lai xa → isStale = false', async () => {
    facts = { latestSnapshotDate: '2999-01-01', staleDataDays: 2, imports: [] };
    const res = await http().get('/api/v1/data-freshness').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data).toMatchObject({ hasData: true, isStale: false });
  });

  it('AC-LAY-08.2: imports luôn đủ 6 loại theo thứ tự cố định; loại chưa nạp có hai trường null, loại đã nạp giữ giờ nạp', async () => {
    facts = {
      latestSnapshotDate: '2999-01-01',
      staleDataDays: 2,
      imports: [
        { batchType: 'POR', latestSnapshotDate: '2999-01-01', lastImportedAt: '2026-11-26T01:30:00.000Z' },
        { batchType: 'ONHAND', latestSnapshotDate: '2998-12-31', lastImportedAt: '2026-11-25T23:00:00.000Z' },
      ],
    };
    const res = await http().get('/api/v1/data-freshness').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data.imports).toEqual([
      { batchType: 'ONHAND', latestSnapshotDate: '2998-12-31', lastImportedAt: '2026-11-25T23:00:00.000Z' },
      { batchType: 'MOVEMENT', latestSnapshotDate: null, lastImportedAt: null },
      { batchType: 'PO_PENDING', latestSnapshotDate: null, lastImportedAt: null },
      { batchType: 'POR', latestSnapshotDate: '2999-01-01', lastImportedAt: '2026-11-26T01:30:00.000Z' },
      { batchType: 'TRANSFER', latestSnapshotDate: null, lastImportedAt: null },
      { batchType: 'FORECAST', latestSnapshotDate: null, lastImportedAt: null },
    ]);
    // Các trường cũ của StaleDataBanner giữ nguyên (AC-LAY-08.4).
    expect(res.body.data).toMatchObject({ latestSnapshotDate: '2999-01-01', staleDataDays: 2, hasData: true, isStale: false });
  });

  it('chưa nạp lần nào → hasData = false, không báo cũ', async () => {
    facts = { latestSnapshotDate: null, staleDataDays: 2, imports: [] };
    const res = await http().get('/api/v1/data-freshness').set(bearer(tok.factory)).expect(200);
    expect(res.body.data).toMatchObject({ latestSnapshotDate: null, hasData: false, ageDays: null, isStale: false });
  });
});
