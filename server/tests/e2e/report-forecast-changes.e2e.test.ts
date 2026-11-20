// E2E báo cáo R4 "Biến động dự báo" (M15 bước B6, US-RPT-04) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view),
// Service, domain, JWT, Exception Filter thật; repository R4 là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/reportForecastChanges.db.test.ts.
// REPORT_SERVICES gồm service của MỌI báo cáo nên module thử phải cung cấp repository giả của mọi báo cáo khác (thiếu thì Nest lỗi khởi tạo).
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
import { FORECAST_CHANGES_REPOSITORY } from '../../src/modules/reports/forecast-changes.ports.js';
import { MATERIAL_CONSUMPTION_REPOSITORY } from '../../src/modules/reports/material-consumption.ports.js';
import { PO_TRACKING_REPOSITORY } from '../../src/modules/reports/po-tracking.ports.js';
import { INBOUND_SCHEDULE_REPOSITORY } from '../../src/modules/reports/ports.js';
import { REPORT_CONTROLLERS, REPORT_SERVICES } from '../../src/modules/reports/reports.module.js';
import { SUPPLIER_RECEIPTS_REPOSITORY } from '../../src/modules/reports/supplier-receipts.ports.js';
import { FakeAuthUserRepository, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeForecastChangesRepository } from '../support/forecastChangesFakes.js';
import { FakeMaterialConsumptionRepository } from '../support/materialConsumptionFakes.js';
import { FakePoTrackingRepository } from '../support/poTrackingFakes.js';
import { FakeInboundScheduleRepository } from '../support/reportInboundFakes.js';
import { FakeSupplierReceiptsRepository } from '../support/supplierReceiptsFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-r4-abcdef';
const PASSWORD = 'report-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, factoryNone: 6, noReport: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'r4.admin',
  planner: 'r4.planner',
  factory: 'r4.factory',
  viewer: 'r4.viewer',
  factoryNone: 'r4.khongnm',
  noReport: 'r4.khongbc',
};
const URL = '/api/v1/reports/forecast-changes';

let app: INestApplication;
let repo: FakeForecastChangesRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

interface Row {
  versionDate: string;
  factoryCode: string;
  materialCode: string;
  forecastQtyKg: number | null;
  diffPrevKg: number | null;
  diffPrevPct: number | null;
  diffFirstKg: number | null;
  diffFirstPct: number | null;
  inUse: string | null;
}
interface Chart {
  periods: { key: string; partial: boolean }[];
  series: { key: string; dashed?: boolean }[];
  points: { period: string; series: string; value: number }[];
  summary: { total: number; maxPeriod: string | null };
}

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    // Tài khoản FACTORY được gán nhà máy 4 (BD); tài khoản FACTORY thứ hai không gán nhà máy nào.
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [4]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
    fakeUser(ID.factoryNone, USERNAME.factoryNone, 'FACTORY', hash, []),
  ]);
  // Vai trò KHÔNG có report.view.
  const base = fakeUser(ID.noReport, USERNAME.noReport, 'VIEWER', hash);
  auth.users.set(ID.noReport, { ...base, user: { ...base.user, role: 'NO_REPORT', roleName: 'Không có báo cáo', permissions: ['dashboard.view'] } });

  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  repo = new FakeForecastChangesRepository(undefined, undefined, assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...REPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: MATERIAL_CONSUMPTION_REPOSITORY, useValue: new FakeMaterialConsumptionRepository() }, // REPORT_SERVICES gồm cả R3
      { provide: PO_TRACKING_REPOSITORY, useValue: new FakePoTrackingRepository() }, // REPORT_SERVICES gồm cả R5
      { provide: SUPPLIER_RECEIPTS_REPOSITORY, useValue: new FakeSupplierReceiptsRepository() }, // REPORT_SERVICES gồm cả R2
      { provide: INBOUND_SCHEDULE_REPOSITORY, useValue: new FakeInboundScheduleRepository() }, // REPORT_SERVICES gồm cả R1
      { provide: FORECAST_CHANGES_REPOSITORY, useValue: repo },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...REPORT_SERVICES,
    ],
  })
  class ReportTestModule {}

  app = configureApp(await NestFactory.create(ReportTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('quyền và đăng nhập (AC-RPT-00.2, AC-RPT-04.6)', () => {
  it('AC-RPT-00.2: không token → 401 cho cả hai đường', async () => {
    expect((await http().get(URL).expect(401)).body.success).toBe(false);
    await http().get(`${URL}/months`).expect(401);
  });

  it('AC-RPT-00.2: vai trò thiếu report.view → 403 cho cả hai đường', async () => {
    expect((await http().get(URL).set(bearer('noReport')).expect(403)).body.error.code).toBe('FORBIDDEN');
    await http().get(`${URL}/months`).set(bearer('noReport')).expect(403);
  });

  it('AC-RPT-00.2: ADMIN, PLANNER, FACTORY, VIEWER có report.view → 200', async () => {
    for (const who of ['admin', 'planner', 'factory', 'viewer'] as const) {
      await http().get(URL).set(bearer(who)).expect(200);
      await http().get(`${URL}/months`).set(bearer(who)).expect(200);
    }
  });
});

describe('GET /reports/forecast-changes: số liệu (AC-RPT-04.1 → .4)', () => {
  const pair = (rows: Row[], f: string, m: string) => rows.filter((r) => r.factoryCode === f && r.materialCode === m);

  it('AC-RPT-04.1: 200 có periodMonth, snapshotDate, chart (kỳ, chuỗi, điểm, tóm tắt), rows và meta; mặc định tháng của C (11/2026)', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.periodMonth).toBe('2026-11');
    expect(res.body.data.snapshotDate).toBe('2026-11-18');
    expect(Object.keys(res.body.data.chart).sort()).toEqual(['periods', 'points', 'series', 'summary']);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 8, totalPages: 1 });
    expect(repo.calls.at(-1)).toMatchObject({ periodMonth: '2026-11-01', onlyUserId: null, factoryId: null });
  });

  it('AC-RPT-04.2: BD·X 1.000 → 1.200 (+200, +20,0%) → 900 (−300, −25,0%; so bản đầu −100, −10,0%)', async () => {
    const res = await http().get(`${URL}?periodMonth=2026-11`).set(bearer('admin')).expect(200);
    const rows = pair(res.body.data.rows as Row[], 'BD', 'X');
    expect(rows.map((r) => [r.versionDate, r.forecastQtyKg, r.diffPrevKg, r.diffPrevPct, r.diffFirstKg, r.diffFirstPct])).toEqual([
      ['2026-10-01', 1000, null, null, null, null],
      ['2026-10-15', 1200, 200, 20, 200, 20],
      ['2026-11-01', 900, -300, -25, -100, -10],
    ]);
  });

  it('AC-RPT-04.2: LA·X chỉ có 01/10 (500) và 01/11 (600, +100, +20,0%), không có điểm 15/10; biểu đồ LA không có điểm 15/10', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    const rows = pair(res.body.data.rows as Row[], 'LA', 'X');
    expect(rows.map((r) => [r.versionDate, r.forecastQtyKg, r.diffPrevKg, r.diffPrevPct])).toEqual([['2026-10-01', 500, null, null], ['2026-11-01', 600, 100, 20]]);
    const chart = res.body.data.chart as Chart;
    expect(chart.periods.map((p) => p.key)).toEqual(['2026-10-01', '2026-10-15', '2026-11-01']);
    expect(chart.series.map((s) => s.key)).toEqual(['BD', 'LA']);
    expect(chart.points.filter((p) => p.series === 'LA').map((p) => [p.period, p.value])).toEqual([['2026-10-01', 500], ['2026-11-01', 600]]);
  });

  it('AC-RPT-04.3: BD·Y 01/11 "không có dự báo": số null, chênh null; kể cả khi lọc riêng nguyên liệu Y', async () => {
    const all = await http().get(URL).set(bearer('admin')).expect(200);
    const y = pair(all.body.data.rows as Row[], 'BD', 'Y').find((r) => r.versionDate === '2026-11-01')!;
    expect([y.forecastQtyKg, y.diffPrevKg, y.diffPrevPct, y.diffFirstKg, y.diffFirstPct]).toEqual([null, null, null, null, null]);
    const onlyY = await http().get(`${URL}?materialId=11`).set(bearer('admin')).expect(200);
    expect((onlyY.body.data.rows as Row[]).map((r) => [r.versionDate, r.forecastQtyKg])).toEqual([['2026-10-01', 400], ['2026-10-15', 400], ['2026-11-01', null]]);
  });

  it('AC-RPT-04.4: C = 18/11 thuộc tháng 11 → nhãn "đang dùng" (mặc định) ở bản 01/11 của BD và LA; tháng 10 không có nhãn', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    const used = (res.body.data.rows as Row[]).filter((r) => r.inUse !== null);
    expect(used.map((r) => [r.factoryCode, r.materialCode, r.versionDate, r.inUse])).toEqual([
      ['BD', 'X', '2026-11-01', 'DEFAULT'], ['BD', 'Y', '2026-11-01', 'DEFAULT'], ['LA', 'X', '2026-11-01', 'DEFAULT'],
    ]);
    const oct = await http().get(`${URL}?periodMonth=2026-10`).set(bearer('admin')).expect(200);
    expect((oct.body.data.rows as Row[]).every((r) => r.inUse === null)).toBe(true);
    expect((oct.body.data.rows as Row[]).map((r) => [r.versionDate, r.forecastQtyKg])).toEqual([['2026-10-05', 800]]);
  });
});

describe('GET /reports/forecast-changes: danh sách (AC-RPT-04.5, GV-08)', () => {
  it('AC-RPT-04.5: chỉ dòng có thay đổi bỏ phiên bản đầu và dòng không đổi; meta theo số dòng đã lọc', async () => {
    const res = await http().get(`${URL}?changedOnly=true`).set(bearer('admin')).expect(200);
    expect((res.body.data.rows as Row[]).map((r) => `${r.versionDate} ${r.factoryCode}${r.materialCode}`)).toEqual([
      '2026-10-15 BDX', '2026-11-01 BDX', '2026-11-01 BDY', '2026-11-01 LAX',
    ]);
    expect(res.body.meta.totalItems).toBe(4);
    // Biểu đồ tính trên toàn bộ dòng của tháng trước khi lọc "chỉ dòng có thay đổi" và cắt trang.
    expect((res.body.data.chart as Chart).periods).toHaveLength(3);
  });

  it('AC-RPT-04.5: lọc nhà máy, nguyên liệu; tìm theo mã và tên nguyên liệu', async () => {
    const byFactory = await http().get(`${URL}?factoryId=5`).set(bearer('admin')).expect(200);
    expect(new Set((byFactory.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['LA']));
    const byCode = await http().get(`${URL}?search=y`).set(bearer('admin')).expect(200);
    expect(new Set((byCode.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['Y']));
    const byName = await http().get(`${URL}?search=Vitamin`).set(bearer('admin')).expect(200);
    expect(new Set((byName.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['X']));
    expect(repo.calls.at(-1)).toMatchObject({ search: 'Vitamin' });
  });

  it('AC-RPT-00.5: phân trang 50 mặc định, pageSize=2 cắt dòng nhưng chart không đổi; pageSize=all lấy hết', async () => {
    const full = await http().get(URL).set(bearer('admin')).expect(200);
    const page = await http().get(`${URL}?pageSize=10&page=1`).set(bearer('admin')).expect(200);
    expect(page.body.meta.pageSize).toBe(10);
    const small = await http().get(`${URL}?pageSize=10&page=2`).set(bearer('admin')).expect(200);
    expect(small.body.data.rows).toEqual([]);
    expect(small.body.data.chart).toEqual(full.body.data.chart);
    const all = await http().get(`${URL}?pageSize=all`).set(bearer('admin')).expect(200);
    expect(all.body.meta).toMatchObject({ pageSize: 'all', totalItems: 8, totalPages: 1 });
  });

  it('AC-RPT-04.5: sắp xếp mọi cột: diffPrevPct giảm dần, version giảm dần; cột lạ → 400', async () => {
    const pct = await http().get(`${URL}?sort=diffPrevPct&order=desc`).set(bearer('admin')).expect(200);
    expect((pct.body.data.rows as Row[]).slice(0, 2).map((r) => r.diffPrevPct)).toEqual([20, 20]);
    const ver = await http().get(`${URL}?sort=version&order=desc`).set(bearer('admin')).expect(200);
    expect((ver.body.data.rows as Row[])[0].versionDate).toBe('2026-11-01');
    await http().get(`${URL}?sort=hack`).set(bearer('admin')).expect(400);
  });

  it('AC-RPT-00.7: tham số sai → 400 (tháng, boolean, tham số lạ)', async () => {
    await http().get(`${URL}?periodMonth=2026-13`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?periodMonth=2026-11-01`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?changedOnly=maybe`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?factoryId=abc`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?lạ=1`).set(bearer('admin')).expect(400);
  });
});

describe('phạm vi nhà máy (AC-RPT-04.6, BR-75, G5)', () => {
  it('AC-RPT-04.6: FACTORY gán BD chỉ thấy dòng của BD; SP nhận @OnlyUserID', async () => {
    const res = await http().get(URL).set(bearer('factory')).expect(200);
    expect(new Set((res.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['BD']));
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: ID.factory });
    expect((res.body.data.chart as Chart).series.map((s) => s.key)).toEqual(['BD']);
  });

  it('AC-RPT-04.6: factoryId của LA (ngoài phạm vi) → 403, không gọi SP', async () => {
    const before = repo.calls.length;
    const res = await http().get(`${URL}?factoryId=5`).set(bearer('factory')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(repo.calls).toHaveLength(before);
  });

  it('AC-RPT-04.6: FACTORY không được gán nhà máy nào → 403 (mặc định từ chối), cả hai đường', async () => {
    await http().get(URL).set(bearer('factoryNone')).expect(403);
    await http().get(`${URL}/months`).set(bearer('factoryNone')).expect(403);
  });
});

describe('GET /reports/forecast-changes/months (AC-RPT-04.5)', () => {
  it('AC-RPT-04.5: trả các tháng có dự báo, mới nhất trước, kèm số phiên bản (11/2026: 3; 10/2026: 1)', async () => {
    const res = await http().get(`${URL}/months`).set(bearer('admin')).expect(200);
    expect(res.body.data).toEqual([{ periodMonth: '2026-11', versionCount: 3 }, { periodMonth: '2026-10', versionCount: 1 }]);
    expect(repo.monthCalls.at(-1)).toBeNull();
  });

  it('AC-RPT-04.6: FACTORY gán BD → SP nhận @OnlyUserID, số phiên bản chỉ tính BD (11/2026 vẫn 3 vì BD có cả ba)', async () => {
    const res = await http().get(`${URL}/months`).set(bearer('factory')).expect(200);
    expect(res.body.data).toEqual([{ periodMonth: '2026-11', versionCount: 3 }, { periodMonth: '2026-10', versionCount: 1 }]);
    expect(repo.monthCalls.at(-1)).toBe(ID.factory);
  });
});

describe('AC-RPT-04.7: tháng không có dự báo', () => {
  it('AC-RPT-04.7: tháng chưa có dự báo → 200 rỗng (rows, chart rỗng), không lỗi', async () => {
    const res = await http().get(`${URL}?periodMonth=2027-03`).set(bearer('admin')).expect(200);
    expect(res.body.data.rows).toEqual([]);
    expect(res.body.data.chart.periods).toEqual([]);
    expect(res.body.meta).toMatchObject({ totalItems: 0 });
  });
});
