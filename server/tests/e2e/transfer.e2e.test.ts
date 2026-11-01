// E2E module TO (plan TASK-TO, US-TO-01 → US-TO-04) qua HTTP thật: Controller, DTO, Guard toàn cục (transfer.view),
// Service, JWT, Exception Filter thật; repository TO là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/transfer.db.test.ts.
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
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { TRANSFER_CONTROLLERS, TRANSFER_SERVICES } from '../../src/modules/transfer/transfer.module.js';
import { TRANSFER_REPOSITORY } from '../../src/modules/transfer/ports.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';
import { FakeTransferRepository } from '../support/transferFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-to-abcdef';
const PASSWORD = 'transfer-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, noTransfer: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'to.admin',
  planner: 'to.planner',
  factory: 'to.factory',
  viewer: 'to.viewer',
  noTransfer: 'to.khongto',
};

let app: INestApplication;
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
    // Tài khoản FACTORY được gán nhà máy 4 (HG).
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [4]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò KHÔNG có transfer.view.
  const base = fakeUser(ID.noTransfer, USERNAME.noTransfer, 'VIEWER', hash);
  auth.users.set(ID.noTransfer, { ...base, user: { ...base.user, role: 'NO_TRANSFER', roleName: 'Không có TO', permissions: ['dashboard.view'] } });

  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  const transfers = new FakeTransferRepository(undefined, assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...TRANSFER_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: TRANSFER_REPOSITORY, useValue: transfers },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...TRANSFER_SERVICES,
    ],
  })
  class TransferTestModule {}

  app = configureApp(await NestFactory.create(TransferTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

type Line = { transferNumber: string; materialCode: string; displayStatus: string; longTransit: boolean; transitAgeDays: number | null };

describe('quyền và đăng nhập (US-TO-04, AC-TO-01.04, AC-TO-04.02, AC-TO-04.03)', () => {
  it('AC-TO-01.04: không token → 401 cho danh sách và chi tiết', async () => {
    await http().get('/api/v1/transfers').expect(401);
    await http().get('/api/v1/transfers/TO-001').expect(401);
  });

  it('AC-TO-04.02: vai trò thiếu transfer.view → 403 cho danh sách và chi tiết', async () => {
    const list = await http().get('/api/v1/transfers').set(bearer(tok.noTransfer)).expect(403);
    expect(list.body.error.code).toBe('FORBIDDEN');
    await http().get('/api/v1/transfers/TO-001').set(bearer(tok.noTransfer)).expect(403);
  });
});

describe('GET /transfers (US-TO-01, US-TO-02)', () => {
  it('AC-TO-01.01: ADMIN thấy đủ dòng, có meta và trạng thái hiển thị', async () => {
    const res = await http().get('/api/v1/transfers?pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
    const zz01 = res.body.data.find((l: Line) => l.transferNumber === 'TO-001' && l.materialCode === 'ZZ01') as Line;
    expect(zz01).toMatchObject({ displayStatus: 'IN_TRANSIT', transitAgeDays: 7, longTransit: true });
  });

  it('AC-TO-01.02: TO Created hiển thị "chưa xuất"; TO đã nhận không đi lâu', async () => {
    const res = await http().get('/api/v1/transfers?pageSize=all').set(bearer(tok.viewer)).expect(200);
    const byNumber = (n: string) => res.body.data.filter((l: Line) => l.transferNumber === n);
    expect(byNumber('TO-003')[0]).toMatchObject({ displayStatus: 'NOT_SHIPPED', transitAgeDays: null, longTransit: false });
    expect(byNumber('TO-002')[0]).toMatchObject({ displayStatus: 'RECEIVED', longTransit: false });
  });

  it('AC-TO-02.01: lọc chỉ đang đi đường → 3 dòng (kể cả dòng nhận sau C, BR-20)', async () => {
    const res = await http().get('/api/v1/transfers?inTransitOnly=true&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect(res.body.data.map((l: Line) => `${l.transferNumber}/${l.materialCode}`).sort()).toEqual(['TO-001/ZZ01', 'TO-001/ZZ02', 'TO-004/ZZ02']);
  });

  it('AC-TO-02.01: lọc trạng thái và kho đến', async () => {
    const res = await http().get('/api/v1/transfers?status=Shipped&toFactoryId=4&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((l: { toFactoryCode: string }) => l.toFactoryCode === 'HG')).toBe(true);
  });

  it('AC-TO-02.02: tìm theo số TO hoặc mã nguyên liệu, không phân biệt hoa thường', async () => {
    const byNumber = await http().get('/api/v1/transfers?search=to-003').set(bearer(tok.admin)).expect(200);
    expect(byNumber.body.data.map((l: Line) => l.transferNumber)).toEqual(['TO-003']);
    const byCode = await http().get('/api/v1/transfers?search=ZZ03').set(bearer(tok.admin)).expect(200);
    expect(byCode.body.data).toHaveLength(1);
  });

  it('AC-TO-02.03: phân trang chỉ nhận all / 50 / 20 / 10; Tất cả trả đủ 5 dòng', async () => {
    const p10 = await http().get('/api/v1/transfers?pageSize=10&page=1').set(bearer(tok.admin)).expect(200);
    expect(p10.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 5, totalPages: 1 });
    const all = await http().get('/api/v1/transfers?pageSize=all&page=2').set(bearer(tok.admin)).expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
    expect(all.body.data).toHaveLength(5);
  });

  it('AC-TO-02.04: sắp xếp theo ngày xuất giảm dần; dòng chưa xuất (NULL) xếp cuối', async () => {
    const res = await http().get('/api/v1/transfers?sort=shippedDate&order=desc&pageSize=all').set(bearer(tok.admin)).expect(200);
    const dates = res.body.data.map((l: { shippedDate: string | null }) => l.shippedDate);
    expect(dates[dates.length - 1]).toBeNull();
    expect(dates[0]).toBe('2026-10-03');
  });

  it.each(['pageSize=7', 'sort=mo-ta', 'status=Lost', 'shippedFrom=2026/10/01', 'inTransitOnly=co', 'materialGroup=Khac'])(
    'AC-TO-02.05: tham số sai → 400: %s',
    async (q) => {
      const res = await http().get(`/api/v1/transfers?${q}`).set(bearer(tok.admin)).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );
});

describe('GET /transfers/:transferNumber (US-TO-03, US-TO-04)', () => {
  it('AC-TO-03.01: TO có 2 nguyên liệu → đầu trang và 2 dòng, cùng trạng thái tổng hợp Đang đi đường', async () => {
    const res = await http().get('/api/v1/transfers/TO-001').set(bearer(tok.admin)).expect(200);
    expect(res.body.data).toMatchObject({
      transferNumber: 'TO-001',
      fromFactoryCode: 'BD',
      toFactoryCode: 'HG',
      displayStatus: 'IN_TRANSIT',
      snapshotDate: '2026-10-05',
    });
    expect(res.body.data.lines).toHaveLength(2);
  });

  it('AC-TO-03.03: số TO không có → 404', async () => {
    const res = await http().get('/api/v1/transfers/TO-999').set(bearer(tok.admin)).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('AC-TO-03.04: FACTORY (HG) mở TO BD → VL2 → 403, không có dữ liệu nào', async () => {
    const res = await http().get('/api/v1/transfers/TO-002').set(bearer(tok.factory)).expect(403);
    expect(res.body.data).toBeUndefined();
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-TO-04.01: FACTORY (HG) thấy TO có kho đến HG; danh sách không có TO của nhà máy khác', async () => {
    await http().get('/api/v1/transfers/TO-001').set(bearer(tok.factory)).expect(200);
    const res = await http().get('/api/v1/transfers?pageSize=all').set(bearer(tok.factory)).expect(200);
    const numbers = new Set(res.body.data.map((l: Line) => l.transferNumber));
    expect([...numbers].sort()).toEqual(['TO-001', 'TO-003']);
    expect(res.body.data.some((l: Line) => l.transferNumber === 'TO-002')).toBe(false);
  });
});
