// E2E module Bảng điều khiển (F05: US-VIE-01) qua HTTP thật: Controller, DTO, Guard toàn cục (dashboard.view), Service,
// domain/calculatePosition + summarizeByLevel, JWT, Exception Filter thật; repository vị thế và nạp là bản giả trong bộ nhớ
// (10 cặp của fixture đáp án tính tay). Không cần CSDL; SP usp_Import_GetLatest kiểm ở tests/db/import*.db.test.ts.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppClock } from '../../src/common/time/app-clock.js';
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
import { DASHBOARD_CONTROLLERS, DASHBOARD_SERVICES } from '../../src/modules/dashboard/dashboard.module.js';
import { DASHBOARD_REPOSITORY, type DashboardRepository, type LatestImportFact } from '../../src/modules/dashboard/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_CONTROLLERS, POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-dash-abcdef';
const PASSWORD = 'dashboard-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, noDashboard: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'dash.admin',
  planner: 'dash.planner',
  factory: 'dash.factory',
  viewer: 'dash.viewer',
  noDashboard: 'dash.khongtongquan',
};

const LATEST: LatestImportFact[] = [
  { batchType: 'ONHAND', latestSnapshotDate: FAKE_C, lastImportedAt: '2026-10-05T01:00:00.000Z' },
  { batchType: 'FORECAST', latestSnapshotDate: '2026-10-01', lastImportedAt: '2026-10-02T02:30:00.000Z' },
];

let app: INestApplication;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

type Cell = { factoryId: number; materialId: number; level: string; doi: number | null };
type Summary = {
  hasData: boolean;
  snapshotDate: string | null;
  summary: { total: number; byLevel: Record<string, number>; pairsWithWarnings: number; byWarning: Record<string, number>; blocked: { pairs: number; kg: number } };
  matrix: { factories: { factoryCode: string }[]; materials: { materialCode: string; worstLevel: string }[]; cells: Cell[] };
  latestImports: { batchType: string; latestSnapshotDate: string | null; lastImportedAt: string | null }[];
};

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    // Tài khoản FACTORY được gán nhà máy 4 (HG).
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò KHÔNG có dashboard.view (nhưng có position.view).
  const base = fakeUser(ID.noDashboard, USERNAME.noDashboard, 'VIEWER', hash);
  auth.users.set(ID.noDashboard, { ...base, user: { ...base.user, role: 'NO_DASH', roleName: 'Không có tổng quan', permissions: ['position.view'] } });

  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  const positions = new FakePositionRepository(undefined, undefined, assigned);
  const dashboardRepo: DashboardRepository = { latestImports: async () => LATEST };

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...POSITION_CONTROLLERS, ...DASHBOARD_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: POSITION_REPOSITORY, useValue: positions },
      { provide: DASHBOARD_REPOSITORY, useValue: dashboardRepo },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...POSITION_SERVICES,
      ...DASHBOARD_SERVICES,
    ],
  })
  class DashboardTestModule {}

  app = configureApp(await NestFactory.create(DashboardTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('quyền và đăng nhập', () => {
  it('AC-VIE-01.1: không token → 401', async () => {
    await http().get('/api/v1/dashboard/summary').expect(401);
  });

  it('AC-VIE-01.1: vai trò thiếu dashboard.view → 403 FORBIDDEN, không có dữ liệu', async () => {
    const res = await http().get('/api/v1/dashboard/summary').set(bearer(tok.noDashboard)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(res.body.data).toBeUndefined();
  });

  it.each(['admin', 'planner', 'factory', 'viewer'] as const)('AC-VIE-01.1: %s có dashboard.view → 200', async (who) => {
    await http().get('/api/v1/dashboard/summary').set(bearer(tok[who])).expect(200);
  });

  it('AC-VIE-01.4: không có API ghi — VIEWER gọi POST, PUT, PATCH, DELETE vào /dashboard đều không thành công', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const res = await http()[method]('/api/v1/dashboard/summary').set(bearer(tok.viewer));
      expect(res.status, method).toBe(404);
    }
  });
});

describe('GET /dashboard/summary (US-VIE-01)', () => {
  it('AC-VIE-01.1: ADMIN: số cặp theo mức khớp đáp án tính tay (4 nguy cấp, 1 cảnh báo, 2 cân bằng, 2 tồn dư, 1 không nhu cầu)', async () => {
    const res = await http().get('/api/v1/dashboard/summary').set(bearer(tok.admin)).expect(200);
    const d = res.body.data as Summary;
    expect(d.hasData).toBe(true);
    expect(d.snapshotDate).toBe(FAKE_C);
    expect(d.summary.total).toBe(10);
    expect(d.summary.byLevel).toEqual({ CRITICAL: 4, WARNING: 1, BALANCED: 2, OVERSTOCK: 2, NO_DEMAND: 1 });
  });

  it('AC-VIE-01.1: ma trận mỗi cặp một ô, mức và DOI giống bảng vị thế; NL mức nặng nhất lên trước', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.admin)).expect(200)).body.data as Summary;
    expect(d.matrix.cells).toHaveLength(10);
    expect(d.matrix.factories.map((f) => f.factoryCode)).toEqual(['BD', 'BD2', 'DN', 'HG', 'VL2']);
    const order = ['CRITICAL', 'WARNING', 'OVERSTOCK', 'BALANCED', 'NO_DEMAND'];
    const ranks = d.matrix.materials.map((m) => order.indexOf(m.worstLevel));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(d.matrix.materials[0].worstLevel).toBe('CRITICAL');

    const pos = (await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200)).body.data as {
      factoryId: number;
      materialId: number;
      level: string;
      doi: number | null;
    }[];
    for (const p of pos) {
      const c = d.matrix.cells.find((x) => x.factoryId === p.factoryId && x.materialId === p.materialId)!;
      expect({ level: c.level, doi: c.doi }).toEqual({ level: p.level, doi: p.doi });
    }
  });

  it('AC-VIE-01.10, .11: cặp cần xử lý ngay (5 = 4 nguy cấp + 1 cảnh báo, đúng thứ tự, mức và DOI như bảng vị thế) và cơ cấu 40/10/20/20/10 %', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.admin)).expect(200)).body.data as Summary & {
      urgentPairs: { items: { factoryId: number; materialId: number; level: string; doi: number | null }[]; total: number; byLevel: Record<string, number> };
      levelShares: { level: string; count: number; percent: number }[];
    };
    expect(d.urgentPairs.total).toBe(5);
    expect(d.urgentPairs.byLevel).toEqual({ CRITICAL: 4, WARNING: 1 });
    expect(d.urgentPairs.items).toHaveLength(5);
    expect(d.urgentPairs.items.map((p) => p.level)).toEqual(['CRITICAL', 'CRITICAL', 'CRITICAL', 'CRITICAL', 'WARNING']);
    const critical = d.urgentPairs.items.slice(0, 4).map((p) => p.doi);
    const known = critical.filter((x): x is number => x !== null);
    expect(known).toEqual([...known].sort((a, b) => a - b));
    expect(critical.indexOf(null) === -1 || critical.indexOf(null) >= known.length).toBe(true);

    const pos = (await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200)).body.data as {
      factoryId: number;
      materialId: number;
      level: string;
      doi: number | null;
    }[];
    for (const p of d.urgentPairs.items) {
      const r = pos.find((x) => x.factoryId === p.factoryId && x.materialId === p.materialId)!;
      expect({ level: p.level, doi: p.doi }).toEqual({ level: r.level, doi: r.doi });
    }
    expect(d.levelShares.map((s) => [s.level, s.count, s.percent])).toEqual([
      ['CRITICAL', 4, 40],
      ['WARNING', 1, 10],
      ['BALANCED', 2, 20],
      ['OVERSTOCK', 2, 20],
      ['NO_DEMAND', 1, 10],
    ]);
  });

  it('AC-VIE-01.10, G5: FACTORY (HG) chỉ thấy cặp cần xử lý của nhà máy mình', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.factory)).expect(200)).body.data as {
      urgentPairs: { items: { factoryId: number }[] };
    };
    expect(d.urgentPairs.items.every((p) => p.factoryId === FAKE_FACTORY_IDS.HG)).toBe(true);
  });

  it('AC-VIE-01.2: cờ dữ liệu (không đếm cờ thông tin) và tồn bị khóa (số cặp, tổng kg; không có tỷ lệ)', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.admin)).expect(200)).body.data as Summary;
    // Fixture: 6 cặp có cờ. Cờ dữ liệu của FE: FEW_ACTIVE_DAYS 1, MISSING_SOH 2, MISSING_FORECAST 2, MISSING_MOVEMENT 1, PREV_MONTH_USAGE 1 (4 cặp).
    // Cờ bản 3 (BR-50, BR-51), tính tay từ fixture, mặc định 20 ngày và 30 %: REORDER_NEEDED 2 (VL2/2300138 bảo vệ 0,4 ngày; DN/2300138 bảo vệ 0 ngày;
    // cặp khác ≥ 28,4 ngày), USAGE_DEVIATION 2 (HG/3400225: 616 ÷ 5 = 123,2 so với 83,71 → +47 %; BD2/3900701: 829 ÷ 5 = 165,8 so với 124,93 → +33 %).
    // Hai cặp USAGE_DEVIATION chưa có cờ khác nên thêm 2 cặp: 6.
    expect(d.summary.pairsWithWarnings).toBe(6);
    expect(d.summary.byWarning).toEqual({
      FEW_ACTIVE_DAYS: 1,
      MISSING_SOH: 2,
      MISSING_FORECAST: 2,
      MISSING_MOVEMENT: 1,
      PREV_MONTH_USAGE: 1,
      REORDER_NEEDED: 2,
      USAGE_DEVIATION: 2,
    });
    expect(d.summary.blocked).toEqual({ pairs: 0, kg: 0 });
    expect(Object.keys(d.summary.blocked).sort()).toEqual(['kg', 'pairs']);
  });

  it('AC-VIE-01.2: ngày chốt và lần nạp gần nhất của đủ 6 loại file (loại chưa nạp có null)', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.planner)).expect(200)).body.data as Summary;
    expect(d.latestImports.map((l) => l.batchType)).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST']);
    expect(d.latestImports[0]).toEqual({ batchType: 'ONHAND', latestSnapshotDate: FAKE_C, lastImportedAt: '2026-10-05T01:00:00.000Z' });
    expect(d.latestImports[1]).toEqual({ batchType: 'MOVEMENT', latestSnapshotDate: null, lastImportedAt: null });
    expect(d.latestImports[5].latestSnapshotDate).toBe('2026-10-01');
  });

  it('AC-VIE-01.3: tổng các ô mức = số dòng bảng vị thế cùng bộ lọc (nhà máy, Category, Nhóm)', async () => {
    const queries = [
      '',
      `factoryId=${FAKE_FACTORY_IDS.BD2}`,
      'category=Vitamin',
      'category=Khoáng',
      'materialGroup=Premix',
      `materialGroup=${encodeURIComponent('Ngoài premix')}`,
      `factoryId=${FAKE_FACTORY_IDS.BD}&category=Vitamin&materialGroup=Premix`,
    ];
    for (const q of queries) {
      const dash = (await http().get(`/api/v1/dashboard/summary?${q}`).set(bearer(tok.admin)).expect(200)).body.data as Summary;
      const pos = await http().get(`/api/v1/position?pageSize=all&${q}`).set(bearer(tok.admin)).expect(200);
      const sum = Object.values(dash.summary.byLevel).reduce((t, n) => t + n, 0);
      expect(sum, q).toBe(pos.body.meta.totalItems);
      expect(dash.summary.total, q).toBe(pos.body.meta.totalItems);
      expect(dash.matrix.cells, q).toHaveLength(pos.body.meta.totalItems);
    }
  });

  it('AC-VIE-01.3: ngày chốt cũ hơn → vẫn 200 cùng ngày được chỉ định; ngày chưa nạp → 404', async () => {
    const d = (await http().get('/api/v1/dashboard/summary?snapshotDate=2026-10-04').set(bearer(tok.admin)).expect(200)).body.data as Summary;
    expect(d.snapshotDate).toBe('2026-10-04');
    const miss = await http().get('/api/v1/dashboard/summary?snapshotDate=2026-09-01').set(bearer(tok.admin)).expect(404);
    expect(miss.body.error.code).toBe('NOT_FOUND');
  });

  it.each(['snapshotDate=2026/10/05', 'factoryId=abc', 'factoryId=0', 'materialGroup=Khac'])('tham số sai → 400: %s', async (q) => {
    const res = await http().get(`/api/v1/dashboard/summary?${q}`).set(bearer(tok.admin)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('phạm vi nhà máy (G5)', () => {
  it('AC-VIE-01.4: FACTORY (HG) chỉ thấy cột nhà máy mình và số liệu của nhà máy mình', async () => {
    const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok.factory)).expect(200)).body.data as Summary;
    expect(d.matrix.factories.map((f) => f.factoryCode)).toEqual(['HG']);
    // HG có 2 cặp: 3400225 (WARNING) và 3302060 (BALANCED).
    expect(d.summary.total).toBe(2);
    expect(d.summary.byLevel).toEqual({ CRITICAL: 0, WARNING: 1, BALANCED: 1, OVERSTOCK: 0, NO_DEMAND: 0 });
    expect(d.matrix.cells.every((c) => c.factoryId === FAKE_FACTORY_IDS.HG)).toBe(true);
  });

  it('AC-VIE-01.4: FACTORY (HG) gọi nhà máy khác → 403, không có dữ liệu; nhà máy mình → 200', async () => {
    const other = await http().get(`/api/v1/dashboard/summary?factoryId=${FAKE_FACTORY_IDS.BD}`).set(bearer(tok.factory)).expect(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
    expect(other.body.data).toBeUndefined();
    await http().get(`/api/v1/dashboard/summary?factoryId=${FAKE_FACTORY_IDS.HG}`).set(bearer(tok.factory)).expect(200);
  });

  it('AC-VIE-01.4: PLANNER, VIEWER (phạm vi mọi nhà máy) thấy đủ 5 cột nhà máy', async () => {
    for (const who of ['planner', 'viewer'] as const) {
      const d = (await http().get('/api/v1/dashboard/summary').set(bearer(tok[who])).expect(200)).body.data as Summary;
      expect(d.matrix.factories).toHaveLength(5);
    }
  });
});
