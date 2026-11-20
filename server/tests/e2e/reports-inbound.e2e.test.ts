// E2E báo cáo R1 "Lịch nhập" (F10, M15; US-RPT-01) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view), Service, domain, JWT,
// Exception Filter thật; repository là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/reportInboundSchedule.db.test.ts.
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
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, REFRESH_TOKEN_REPOSITORY, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { FORECAST_CHANGES_REPOSITORY } from '../../src/modules/reports/forecast-changes.ports.js';
import { PO_TRACKING_REPOSITORY } from '../../src/modules/reports/po-tracking.ports.js';
import { MATERIAL_CONSUMPTION_REPOSITORY } from '../../src/modules/reports/material-consumption.ports.js';
import { INBOUND_SCHEDULE_REPOSITORY } from '../../src/modules/reports/ports.js';
import { REPORT_CONTROLLERS, REPORT_SERVICES } from '../../src/modules/reports/reports.module.js';
import { SUPPLIER_RECEIPTS_REPOSITORY } from '../../src/modules/reports/supplier-receipts.ports.js';
import { FakeAuthUserRepository, fakeUser, FakeRefreshTokenRepository, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeForecastChangesRepository } from '../support/forecastChangesFakes.js';
import { FakeMaterialConsumptionRepository } from '../support/materialConsumptionFakes.js';
import { FakeInboundScheduleRepository, manyDaysInboundData, sampleInboundData } from '../support/reportInboundFakes.js';
import { FakePoTrackingRepository } from '../support/poTrackingFakes.js';
import { FakeSupplierReceiptsRepository } from '../support/supplierReceiptsFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-bao-cao-abcdef';
const PASSWORD = 'report-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, noReport: 7, factoryNone: 8 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'rp.admin', planner: 'rp.planner', factory: 'rp.factory', viewer: 'rp.viewer', noReport: 'rp.khongbc', factoryNone: 'rp.khongnm' };
const URL = '/api/v1/reports/inbound-schedule';

let app: INestApplication;
const repo = new FakeInboundScheduleRepository();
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
    // Tài khoản FACTORY được gán nhà máy 1 (BD).
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [1]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
    // FACTORY chưa gán nhà máy nào: mặc định từ chối (G5).
    fakeUser(ID.factoryNone, USERNAME.factoryNone, 'FACTORY', hash, []),
  ]);
  // Vai trò KHÔNG có report.view.
  const base = fakeUser(ID.noReport, USERNAME.noReport, 'VIEWER', hash);
  auth.users.set(ID.noReport, { ...base, user: { ...base.user, role: 'NO_REPORT', roleName: 'Không có báo cáo', permissions: ['dashboard.view'] } });
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...REPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: INBOUND_SCHEDULE_REPOSITORY, useValue: repo },
      { provide: SUPPLIER_RECEIPTS_REPOSITORY, useValue: new FakeSupplierReceiptsRepository() }, // REPORT_SERVICES gồm cả R2
      { provide: PO_TRACKING_REPOSITORY, useValue: new FakePoTrackingRepository() }, // REPORT_SERVICES gồm cả R5
      { provide: MATERIAL_CONSUMPTION_REPOSITORY, useValue: new FakeMaterialConsumptionRepository() }, // REPORT_SERVICES gồm cả R3
      { provide: FORECAST_CHANGES_REPOSITORY, useValue: new FakeForecastChangesRepository() }, // REPORT_SERVICES gồm cả R4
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
  class ReportsTestModule {}

  app = configureApp(await NestFactory.create(ReportsTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

type Row = { periodKey: string; factoryCode: string; sourceType: string; sourceCode: string; totalInboundKg: number };

describe('AC-RPT-00.2, AC-RPT-01.9: đăng nhập và quyền', () => {
  it('AC-RPT-00.2: không token → 401', async () => {
    const res = await http().get(URL).expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('AC-RPT-00.2: vai trò thiếu report.view → 403', async () => {
    const res = await http().get(URL).set(bearer(tok.noReport)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-RPT-01.9: FACTORY gán BD gửi factoryId của nhà máy khác → 403; FACTORY không có nhà máy nào → 403 (G5)', async () => {
    await http().get(`${URL}?factoryId=3`).set(bearer(tok.factory)).expect(403);
    await http().get(URL).set(bearer(tok.factoryNone)).expect(403);
  });
});

describe('GET /reports/inbound-schedule: 200 và nội dung (AC-RPT-01.1, .2, .8)', () => {
  it('AC-RPT-01.2: khoảng 16/11 – 29/11, kỳ tuần, nhà máy BD → chart 24.000 ở tuần 16/11, PO còn lại 10.000, ngày chốt 18/11', async () => {
    repo.data = sampleInboundData();
    const res = await http().get(`${URL}?from=2026-11-16&to=2026-11-29&granularity=week&factoryId=1&pageSize=all`).set(bearer(tok.admin)).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ snapshotDate: '2026-11-18', poRemainingKg: 10000, range: { from: '2026-11-16', to: '2026-11-29', granularity: 'week' } });
    expect(res.body.data.chart.series.map((s: { key: string }) => s.key)).toEqual(['supplierReceived', 'supplierPlanned', 'internalReceived', 'internalExpected']);
    expect(res.body.data.chart.summary).toEqual({ maxPeriod: '2026-11-16', maxValue: 24000, total: 38500 });
    const t1 = (res.body.data.rows as Row[]).filter((r) => r.periodKey === '2026-11-16');
    expect(t1.reduce((s, r) => s + r.totalInboundKg, 0)).toBe(24000);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 5, totalPages: 1 });
  });

  it('AC-RPT-01.8: không gửi khoảng → 4 tuần từ Thứ 2 của tuần chứa ngày chốt (16/11 – 13/12), kỳ tuần, mặc định 50 dòng mỗi trang', async () => {
    repo.data = sampleInboundData();
    repo.calls.length = 0;
    const res = await http().get(URL).set(bearer(tok.planner)).expect(200);
    expect(res.body.data.range).toEqual({ from: '2026-11-16', to: '2026-12-13', granularity: 'week' });
    expect(res.body.data.chart.periods).toHaveLength(4);
    expect(res.body.meta.pageSize).toBe(50);
    expect(repo.calls[0]).toMatchObject({ from: '2026-11-16', to: '2026-12-13', onlyUserId: null, factoryId: null });
  });

  it('AC-RPT-01.9: FACTORY gán BD → SP lọc bằng @OnlyUserID; chỉ dòng của BD, vẫn có "Nội bộ từ DN" kèm mã, tên DN', async () => {
    repo.data = sampleInboundData();
    repo.calls.length = 0;
    const res = await http().get(`${URL}?pageSize=all`).set(bearer(tok.factory)).expect(200);
    expect(repo.calls[0].onlyUserId).toBe(ID.factory);
    const rows = res.body.data.rows as (Row & { sourceName: string })[];
    expect(new Set(rows.map((r) => r.factoryCode))).toEqual(new Set(['BD']));
    expect(rows.find((r) => r.sourceType === 'INTERNAL' && r.sourceCode === 'DN')).toMatchObject({ sourceName: 'Đồng Nai' });
  });

  it('AC-RPT-01.10: khoảng không có dữ liệu → rows rỗng, chart không điểm, vẫn trả poRemainingKg', async () => {
    repo.data = { snapshotDate: '2026-11-18', plans: [], receipts: [], transfers: [], requests: [], poRemainingKg: 10000 };
    const res = await http().get(`${URL}?pageSize=all`).set(bearer(tok.viewer)).expect(200);
    expect(res.body.data.rows).toEqual([]);
    expect(res.body.data.chart.points).toEqual([]);
    expect(res.body.data.poRemainingKg).toBe(10000);
    expect(res.body.meta.totalItems).toBe(0);
  });

  it('sourceType, supplierId, materialId, search được chuyển xuống SP', async () => {
    repo.data = sampleInboundData();
    repo.calls.length = 0;
    await http().get(`${URL}?sourceType=SUPPLIER&supplierId=2&materialId=5&search=%20ncc%20`).set(bearer(tok.admin)).expect(200);
    expect(repo.calls[0]).toMatchObject({ sourceType: 'SUPPLIER', supplierId: 2, materialId: 5, search: 'ncc' });
  });
});

describe('AC-RPT-00.5, AC-RPT-01.7: phân trang, sắp xếp; chart không đổi khi đổi trang', () => {
  const q = 'from=2026-11-01&to=2026-11-30&granularity=day';

  it.each([
    ['all', 30, 1],
    ['50', 30, 1],
    ['20', 20, 2],
    ['10', 10, 3],
  ])('pageSize=%s → %i dòng, %i trang', async (size, rows, pages) => {
    repo.data = manyDaysInboundData();
    const res = await http().get(`${URL}?${q}&pageSize=${size}`).set(bearer(tok.admin)).expect(200);
    expect(res.body.data.rows).toHaveLength(rows);
    expect(res.body.meta).toMatchObject({ totalItems: 30, totalPages: pages });
  });

  it('đổi trang: dòng khác nhau nhưng khối chart và poRemainingKg giữ nguyên', async () => {
    repo.data = manyDaysInboundData();
    const p1 = await http().get(`${URL}?${q}&pageSize=10&page=1`).set(bearer(tok.admin)).expect(200);
    const p3 = await http().get(`${URL}?${q}&pageSize=10&page=3`).set(bearer(tok.admin)).expect(200);
    expect(p1.body.data.rows[0].periodKey).toBe('2026-11-01');
    expect(p3.body.data.rows[0].periodKey).toBe('2026-11-21');
    expect(p3.body.data.chart).toEqual(p1.body.data.chart);
    expect(p1.body.data.chart.summary.total).toBe(29400); // chỉ kế hoạch sau C vào biểu đồ: 100 × (19 + … + 30)
  });

  it('sắp xếp theo tổng nhập giảm dần', async () => {
    repo.data = manyDaysInboundData();
    const res = await http().get(`${URL}?${q}&pageSize=10&sort=totalInboundKg&order=desc`).set(bearer(tok.admin)).expect(200);
    // Kế hoạch ngày thứ i = 100 × i kg; ngày 1 → 18 là ≤ C (kế hoạch đến C, nhập 0), ngày 19 → 30 là kế hoạch sau C: lớn nhất 3.000 (30/11), rồi 2.900.
    expect((res.body.data.rows as Row[]).slice(0, 2).map((r) => r.totalInboundKg)).toEqual([3000, 2900]);
  });
});

describe('AC-RPT-00.7: 400', () => {
  it.each([
    ['from sau to', 'from=2026-11-20&to=2026-11-10'],
    ['kỳ ngày quá 92 ngày', 'from=2026-01-01&to=2026-06-30&granularity=day'],
    ['kỳ tuần quá 366 ngày', 'from=2025-01-01&to=2026-06-30&granularity=week'],
    ['kiểu kỳ lạ', 'granularity=quarter'],
    ['ngày không có thật', 'from=2026-02-31&to=2026-03-10'],
    ['pageSize lạ', 'pageSize=7'],
    ['sort lạ', 'sort=mo-ta'],
    ['sourceType lạ', 'sourceType=OTHER'],
    ['tham số lạ', 'foo=1'],
  ])('%s → 400', async (_name, query) => {
    repo.data = sampleInboundData();
    const res = await http().get(`${URL}?${query}`).set(bearer(tok.admin)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
