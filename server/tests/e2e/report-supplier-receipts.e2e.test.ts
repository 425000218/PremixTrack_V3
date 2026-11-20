// E2E báo cáo R2 "Nhập theo NCC" (M15 bước B3, US-RPT-02) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view),
// Service, domain, JWT, Exception Filter thật; repository R2 là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/reportSupplierReceipts.db.test.ts.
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
import { PO_TRACKING_REPOSITORY } from '../../src/modules/reports/po-tracking.ports.js';
import { MATERIAL_CONSUMPTION_REPOSITORY } from '../../src/modules/reports/material-consumption.ports.js';
import { INBOUND_SCHEDULE_REPOSITORY } from '../../src/modules/reports/ports.js';
import { REPORT_CONTROLLERS, REPORT_SERVICES } from '../../src/modules/reports/reports.module.js';
import { SUPPLIER_RECEIPTS_REPOSITORY } from '../../src/modules/reports/supplier-receipts.ports.js';
import { FakeAuthUserRepository, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeForecastChangesRepository } from '../support/forecastChangesFakes.js';
import { FakePoTrackingRepository } from '../support/poTrackingFakes.js';
import { FakeMaterialConsumptionRepository } from '../support/materialConsumptionFakes.js';
import { FakeInboundScheduleRepository } from '../support/reportInboundFakes.js';
import { FakeSupplierReceiptsRepository } from '../support/supplierReceiptsFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-r2-abcdef';
const PASSWORD = 'report-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, factoryNone: 6, noReport: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'r2.admin',
  planner: 'r2.planner',
  factory: 'r2.factory',
  viewer: 'r2.viewer',
  factoryNone: 'r2.khongnm',
  noReport: 'r2.khongbc',
};
const URL = '/api/v1/reports/supplier-receipts';
const WEEK = 'from=2026-11-01&to=2026-11-18&granularity=week';

let app: INestApplication;
let repo: FakeSupplierReceiptsRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

interface Row { periodKey: string; supplierCode: string; factoryCode: string; materialCode: string; receivedQtyKg: number; receiptCount: number }
interface Chart { periods: { key: string; partial: boolean }[]; series: { key: string }[]; points: { period: string; series: string; value: number }[]; summary: { total: number; maxPeriod: string | null } }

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
  repo = new FakeSupplierReceiptsRepository(undefined, assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...REPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: SUPPLIER_RECEIPTS_REPOSITORY, useValue: repo },
      { provide: INBOUND_SCHEDULE_REPOSITORY, useValue: new FakeInboundScheduleRepository() }, // REPORT_SERVICES gồm cả R1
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

describe('quyền và đăng nhập (AC-RPT-00.2, AC-RPT-02.5)', () => {
  it('AC-RPT-00.2: không token → 401', async () => {
    const res = await http().get(URL).expect(401);
    expect(res.body.success).toBe(false);
  });

  it('AC-RPT-00.2: vai trò thiếu report.view → 403', async () => {
    const res = await http().get(URL).set(bearer('noReport')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-RPT-00.2: ADMIN, PLANNER, FACTORY, VIEWER có report.view → 200', async () => {
    for (const who of ['admin', 'planner', 'factory', 'viewer'] as const) await http().get(`${URL}?${WEEK}`).set(bearer(who)).expect(200);
  });
});

describe('GET /reports/supplier-receipts: số liệu (AC-RPT-02.1, .2)', () => {
  it('AC-RPT-02.1: 200 có range, chart (kỳ, chuỗi, điểm, tóm tắt), rows và meta', async () => {
    const res = await http().get(`${URL}?${WEEK}&supplierId=1`).set(bearer('admin')).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.range).toEqual({ from: '2026-11-01', to: '2026-11-18', granularity: 'week' });
    expect(Object.keys(res.body.data.chart).sort()).toEqual(['periods', 'points', 'series', 'summary']);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 2, totalPages: 1 });
  });

  it('AC-RPT-02.2: tuần 02/11 A 4.000 kg 1 phiếu; tuần 16/11 (không trọn) A 9.500 kg 2 phiếu; tuần 26/10 và 09/11 không có dòng', async () => {
    const res = await http().get(`${URL}?${WEEK}&supplierId=1`).set(bearer('admin')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows.map((r) => [r.periodKey, r.supplierCode, r.receivedQtyKg, r.receiptCount])).toEqual([
      ['2026-11-02', 'S1', 4000, 1],
      ['2026-11-16', 'S1', 9500, 2],
    ]);
    const chart = res.body.data.chart as Chart;
    expect(chart.periods.map((p) => [p.key, p.partial])).toEqual([
      ['2026-10-26', true],
      ['2026-11-02', false],
      ['2026-11-09', false],
      ['2026-11-16', true],
    ]);
    expect(chart.summary).toMatchObject({ total: 13500, maxPeriod: '2026-11-16' });
  });

  it('AC-RPT-02.2: kỳ tháng 11/2026 → A 13.500 kg 3 phiếu; B 2.000 kg 1 phiếu (người FACTORY BD)', async () => {
    const res = await http().get(`${URL}?from=2026-11-01&to=2026-11-18&granularity=month`).set(bearer('factory')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows.map((r) => [r.periodKey, r.supplierCode, r.receivedQtyKg, r.receiptCount])).toEqual([
      ['2026-11', 'S1', 13500, 3],
      ['2026-11', 'S2', 2000, 1],
    ]);
  });

  it('AC-RPT-02.4: bỏ trống khoảng → mặc định 8 tuần kết thúc ở ngày chốt C (18/11): 28/09 – 18/11, kỳ tuần', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.data.range).toEqual({ from: '2026-09-28', to: '2026-11-18', granularity: 'week' });
    expect((res.body.data.chart as Chart).periods).toHaveLength(8);
  });
});

describe('danh sách: lọc, tìm, sắp xếp, phân trang (AC-RPT-02.4, AC-RPT-00.5)', () => {
  it('AC-RPT-02.4: lọc nhà máy, nguyên liệu, NCC', async () => {
    const dn = await http().get(`${URL}?${WEEK}&factoryId=1`).set(bearer('admin')).expect(200);
    expect((dn.body.data.rows as Row[]).every((r) => r.factoryCode === 'DN')).toBe(true);
    const mat = await http().get(`${URL}?${WEEK}&materialId=99`).set(bearer('admin')).expect(200);
    expect((mat.body.data.rows as Row[]).map((r) => r.materialCode)).toEqual(['M99']);
    const sup = await http().get(`${URL}?${WEEK}&supplierId=2`).set(bearer('admin')).expect(200);
    expect((sup.body.data.rows as Row[]).map((r) => r.supplierCode)).toEqual(['S2']);
  });

  it('AC-RPT-02.4: tìm theo tên NCC và theo nguyên liệu', async () => {
    const byName = await http().get(`${URL}?${WEEK}&search=NCC%20B`).set(bearer('admin')).expect(200);
    expect((byName.body.data.rows as Row[]).map((r) => r.supplierCode)).toEqual(['S2']);
    const byMat = await http().get(`${URL}?${WEEK}&search=X07`).set(bearer('admin')).expect(200);
    expect((byMat.body.data.rows as Row[]).map((r) => r.materialCode)).toEqual(['X07']);
  });

  it('AC-RPT-02.4: sắp xếp theo mã nguyên liệu tăng và giảm; mặc định kỳ ↑, kg ↓', async () => {
    const def = await http().get(`${URL}?${WEEK}&supplierId=3`).set(bearer('admin')).expect(200);
    expect((def.body.data.rows as Row[])[0]).toMatchObject({ periodKey: '2026-11-02', materialCode: 'M99' });
    const asc = await http().get(`${URL}?${WEEK}&supplierId=3&sort=materialCode&order=asc`).set(bearer('admin')).expect(200);
    expect((asc.body.data.rows as Row[])[0].materialCode).toBe('M99');
    const desc = await http().get(`${URL}?${WEEK}&supplierId=3&sort=materialCode&order=desc`).set(bearer('admin')).expect(200);
    expect((desc.body.data.rows as Row[])[0].materialCode).toBe('X25');
    const kg = await http().get(`${URL}?${WEEK}&supplierId=3&sort=receivedQtyKg&order=desc`).set(bearer('admin')).expect(200);
    expect((kg.body.data.rows as Row[])[0].receivedQtyKg).toBe(700);
  });

  it('AC-RPT-00.5: phân trang all / 50 / 20 / 10 (26 dòng NCC C) và khối chart không đổi khi đổi trang', async () => {
    const get = (qs: string) => http().get(`${URL}?${WEEK}&supplierId=3&${qs}`).set(bearer('admin')).expect(200);
    const all = await get('pageSize=all');
    expect(all.body.data.rows).toHaveLength(26);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 26, totalPages: 1 });
    expect((await get('pageSize=50')).body.data.rows).toHaveLength(26);
    const p20 = await get('pageSize=20&page=2');
    expect(p20.body.data.rows).toHaveLength(6);
    expect(p20.body.meta).toEqual({ page: 2, pageSize: 20, totalItems: 26, totalPages: 2 });
    const p1 = await get('pageSize=10&page=1');
    const p3 = await get('pageSize=10&page=3');
    expect(p1.body.data.rows).toHaveLength(10);
    expect(p3.body.data.rows).toHaveLength(6);
    expect(p3.body.meta).toEqual({ page: 3, pageSize: 10, totalItems: 26, totalPages: 3 });
    expect(p1.body.data.chart).toEqual(p3.body.data.chart);
    expect(p1.body.data.chart).toEqual(all.body.data.chart);
    expect((p1.body.data.chart as Chart).summary.total).toBe(950);
  });
});

describe('phạm vi nhà máy (AC-RPT-02.5, BR-75, G5)', () => {
  it('AC-RPT-02.5: FACTORY gán BD chỉ thấy phiếu của BD, SP nhận OnlyUserID', async () => {
    const res = await http().get(`${URL}?${WEEK}`).set(bearer('factory')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.factoryCode === 'BD')).toBe(true);
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: ID.factory });
  });

  it('AC-RPT-02.5: ADMIN (phạm vi ALL) thấy mọi nhà máy, không giới hạn OnlyUserID', async () => {
    const res = await http().get(`${URL}?${WEEK}`).set(bearer('admin')).expect(200);
    expect(new Set((res.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['BD', 'DN']));
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: null });
  });

  it('AC-RPT-02.5: factoryId của nhà máy khác (DN) → 403; nhà máy được gán (BD) → 200', async () => {
    const res = await http().get(`${URL}?${WEEK}&factoryId=1`).set(bearer('factory')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    await http().get(`${URL}?${WEEK}&factoryId=4`).set(bearer('factory')).expect(200);
  });

  it('G5: FACTORY không gán nhà máy nào → 403 (mặc định từ chối), kể cả khi không chọn nhà máy', async () => {
    await http().get(`${URL}?${WEEK}`).set(bearer('factoryNone')).expect(403);
    await http().get(`${URL}?${WEEK}&factoryId=4`).set(bearer('factoryNone')).expect(403);
  });
});

describe('khoảng rỗng (AC-RPT-02.6)', () => {
  it('AC-RPT-02.6: khoảng không có phiếu → 200, rows rỗng, chart không điểm, tổng 0', async () => {
    const res = await http().get(`${URL}?from=2026-01-01&to=2026-01-31&granularity=week`).set(bearer('admin')).expect(200);
    expect(res.body.data.rows).toEqual([]);
    expect(res.body.data.chart.points).toEqual([]);
    expect(res.body.data.chart.summary).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
    expect(res.body.meta.totalItems).toBe(0);
  });
});

describe('tham số sai → 400 (AC-RPT-00.7, BR-74)', () => {
  const bad = async (qs: string) => {
    const res = await http().get(`${URL}?${qs}`).set(bearer('admin')).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    return res.body.error.details as { field: string }[];
  };

  it('AC-RPT-00.7: from sau to → 400 trường from', async () => {
    expect((await bad('from=2026-11-18&to=2026-11-01&granularity=week')).map((d) => d.field)).toContain('from');
  });

  it('AC-RPT-00.7: kỳ ngày quá 92 ngày, kỳ tuần quá 366 ngày → 400 trường to', async () => {
    expect((await bad('from=2026-01-01&to=2026-06-30&granularity=day')).map((d) => d.field)).toContain('to');
    expect((await bad('from=2025-01-01&to=2026-11-18&granularity=week')).map((d) => d.field)).toContain('to');
  });

  it('AC-RPT-00.7: kiểu kỳ lạ, ngày sai dạng, sort ngoài danh sách, pageSize lạ, tham số lạ → 400', async () => {
    await bad('from=2026-11-01&to=2026-11-18&granularity=year');
    await bad('from=01/11/2026&to=2026-11-18&granularity=week');
    await bad(`${WEEK}&sort=receiptNumber`);
    await bad(`${WEEK}&pageSize=7`);
    await bad(`${WEEK}&unknownParam=1`);
    await bad(`${WEEK}&supplierId=abc`);
  });
});
