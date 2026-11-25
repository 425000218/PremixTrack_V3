// E2E GET /nav-counts (B7: số đếm cạnh mục thanh bên) qua HTTP thật: Controller, Guard toàn cục (đăng nhập), Service, domain vị thế, JWT,
// Exception Filter thật; repository vị thế và đếm đề nghị là bản giả trong bộ nhớ (10 cặp của fixture đáp án tính tay: 4 cặp Nguy cấp, nhà máy HG không có cặp nào).
// Không cần CSDL; SP usp_Nav_Counts kiểm ở tests/db/navCounts.db.test.ts.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppClock } from '../../src/common/time/app-clock.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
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
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { NAV_COUNTS_CONTROLLERS, NAV_COUNTS_SERVICES } from '../../src/modules/nav-counts/nav-counts.module.js';
import { NAV_COUNTS_REPOSITORY, type NavCountsQuery } from '../../src/modules/nav-counts/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, FakeClock, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-nav-abcdef';
const PASSWORD = 'navcounts-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, onlyPosition: 7, noAccess: 8 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'nav.admin', planner: 'nav.planner', factory: 'nav.factory', onlyPosition: 'nav.chivithe', noAccess: 'nav.khongquyen' };

let app: INestApplication;
let lastQuery: NavCountsQuery | null = null;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
  ]);
  // Vai trò phạm vi ASSIGNED có đủ quyền cả ba mục, để ca phạm vi kiểm số đếm theo nhà máy (quyền mặc định của FACTORY không cần đủ).
  const fac = auth.users.get(ID.factory)!;
  auth.users.set(ID.factory, { ...fac, user: { ...fac.user, permissions: ['position.view', 'transfer.view', 'transfer-request.view', 'purchase-request.view'] } });
  const only = fakeUser(ID.onlyPosition, USERNAME.onlyPosition, 'VIEWER', hash);
  auth.users.set(ID.onlyPosition, { ...only, user: { ...only.user, role: 'ONLY_POS', roleName: 'Chỉ vị thế', permissions: ['position.view'] } });
  const none = fakeUser(ID.noAccess, USERNAME.noAccess, 'VIEWER', hash);
  auth.users.set(ID.noAccess, { ...none, user: { ...none.user, role: 'NO_ACCESS', roleName: 'Không quyền', permissions: ['dashboard.view'] } });

  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  const positions = new FakePositionRepository(undefined, undefined, assigned);
  // Bản giả của usp_Nav_Counts: ghi lại tham số gọi; số trả khác nhau theo phạm vi để thấy phạm vi đi tới SP (ALL: 9 và 5; ASSIGNED: 2 và 1).
  const navRepo = {
    load: async (q: NavCountsQuery) => {
      lastQuery = q;
      const scoped = q.onlyUserId !== null;
      return {
        sentPurchaseRequests: q.includePurchaseRequests ? (scoped ? 2 : 9) : null,
        sentTransferRequests: q.includeTransferRequests ? (scoped ? 1 : 5) : null,
      };
    },
  };

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...NAV_COUNTS_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: POSITION_REPOSITORY, useValue: positions },
      { provide: NAV_COUNTS_REPOSITORY, useValue: navRepo },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...POSITION_SERVICES,
      ...NAV_COUNTS_SERVICES,
    ],
  })
  class NavCountsTestModule {}

  app = configureApp(await NestFactory.create(NavCountsTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

beforeEach(() => {
  lastQuery = null;
});

afterAll(async () => {
  await app?.close();
});

const get = (who: Who) => http().get('/api/v1/nav-counts').set(bearer(tok[who]));

describe('AC-LAY-09.2: đăng nhập và quyền từng số', () => {
  it('không token → 401', async () => {
    await http().get('/api/v1/nav-counts').expect(401);
  });

  it('ADMIN (mọi nhà máy): đủ ba số, Nguy cấp = số cặp Nguy cấp của vị thế (4), SP nhận onlyUserId = null', async () => {
    const res = await get('admin').expect(200);
    expect(res.body.data).toEqual({ positionCritical: 4, transfersSent: 5, purchaseRequestsSent: 9 });
    expect(lastQuery).toEqual({ onlyUserId: null, includePurchaseRequests: true, includeTransferRequests: true });
  });

  it('chỉ có position.view: chỉ có số Nguy cấp, hai số kia null và SP không được gọi', async () => {
    const res = await get('onlyPosition').expect(200);
    expect(res.body.data).toEqual({ positionCritical: 4, transfersSent: null, purchaseRequestsSent: null });
    expect(lastQuery).toBeNull();
  });

  it('không có quyền xem mục nào trong ba mục → cả ba null (vẫn 200)', async () => {
    const res = await get('noAccess').expect(200);
    expect(res.body.data).toEqual({ positionCritical: null, transfersSent: null, purchaseRequestsSent: null });
    expect(lastQuery).toBeNull();
  });
});

describe('AC-LAY-09.3: phạm vi nhà máy (G5)', () => {
  it('FACTORY (HG): Nguy cấp chỉ đếm nhà máy mình (HG không có cặp Nguy cấp → 0), SP nhận onlyUserId của người gọi', async () => {
    const res = await get('factory').expect(200);
    expect(res.body.data.positionCritical).toBe(0);
    expect(lastQuery?.onlyUserId).toBe(ID.factory);
    // Số đề nghị là kết quả SP theo phạm vi (bản giả trả số khác ALL), không phải số của mọi nhà máy.
    expect(res.body.data.purchaseRequestsSent).toBe(2);
    expect(res.body.data.transfersSent).toBe(1);
  });

  it('PLANNER (phạm vi ALL): đếm mọi nhà máy', async () => {
    const res = await get('planner').expect(200);
    expect(res.body.data.positionCritical).toBe(4);
    expect(lastQuery?.onlyUserId).toBeNull();
  });
});
