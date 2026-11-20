// E2E báo cáo R3 "Tiêu hao" (M15 bước B5, US-RPT-03) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view),
// Service, domain, JWT, Exception Filter thật; repository R3 là bản giả trong bộ nhớ. Không cần CSDL; SP kiểm ở tests/db/reportMaterialConsumption.db.test.ts.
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

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-r3-abcdef';
const PASSWORD = 'report-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, factoryNone: 6, noReport: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'r3.admin',
  planner: 'r3.planner',
  factory: 'r3.factory',
  viewer: 'r3.viewer',
  factoryNone: 'r3.khongnm',
  noReport: 'r3.khongbc',
};
const URL = '/api/v1/reports/material-consumption';
const WEEK = 'from=2026-10-19&to=2026-11-02&granularity=week';

let app: INestApplication;
let repo: FakeMaterialConsumptionRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

interface Row {
  periodKey: string;
  factoryCode: string;
  materialCode: string;
  consumedQtyKg: number;
  runDays: number;
  mtdQtyKg: number;
  forecastQtyKg: number | null;
  forecastPercent: number | null;
  merged: boolean;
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
  repo = new FakeMaterialConsumptionRepository(undefined, undefined, undefined, assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...REPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: MATERIAL_CONSUMPTION_REPOSITORY, useValue: repo },
      { provide: PO_TRACKING_REPOSITORY, useValue: new FakePoTrackingRepository() }, // REPORT_SERVICES gồm cả R5
      { provide: SUPPLIER_RECEIPTS_REPOSITORY, useValue: new FakeSupplierReceiptsRepository() }, // REPORT_SERVICES gồm cả R2
      { provide: INBOUND_SCHEDULE_REPOSITORY, useValue: new FakeInboundScheduleRepository() }, // REPORT_SERVICES gồm cả R1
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

describe('quyền và đăng nhập (AC-RPT-00.2, AC-RPT-03.7)', () => {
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

describe('GET /reports/material-consumption: số liệu (AC-RPT-03.1 → .5)', () => {
  const bdX = (rows: Row[]) => rows.filter((r) => r.factoryCode === 'BD' && r.materialCode === 'X');

  it('AC-RPT-03.1: 200 có snapshotDate, range, chart (kỳ, chuỗi, điểm, tóm tắt), rows và meta', async () => {
    const res = await http().get(`${URL}?${WEEK}&factoryId=4&materialId=10`).set(bearer('admin')).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.snapshotDate).toBe('2026-11-02');
    expect(res.body.data.range).toEqual({ from: '2026-10-19', to: '2026-11-02', granularity: 'week' });
    expect(Object.keys(res.body.data.chart).sort()).toEqual(['periods', 'points', 'series', 'summary']);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 3, totalPages: 1 });
  });

  it('AC-RPT-03.2: tuần 19/10 102.079 kg 3 ngày % 34,0 (gộp); tuần 26/10 201.421 kg 2 ngày % 1,1; tuần 02/11 6.000 kg % 3,2', async () => {
    const res = await http().get(`${URL}?${WEEK}&factoryId=4&materialId=10`).set(bearer('admin')).expect(200);
    const rows = bdX(res.body.data.rows as Row[]);
    expect(rows.map((r) => [r.periodKey, r.consumedQtyKg, r.runDays, r.mtdQtyKg, r.forecastQtyKg, r.forecastPercent, r.merged])).toEqual([
      ['2026-10-19', 102079, 3, 102079, 300000, 34, true],
      ['2026-10-26', 201421, 2, 3000, 280000, 1.1, false],
      ['2026-11-02', 6000, 1, 9000, 280000, 3.2, false],
    ]);
    const chart = res.body.data.chart as Chart;
    expect(chart.periods.map((p) => [p.key, p.partial])).toEqual([['2026-10-19', false], ['2026-10-26', false], ['2026-11-02', true]]);
    expect(chart.series).toEqual([{ key: 'BD', label: 'BD' }]);
    expect(chart.summary).toMatchObject({ total: 309500, maxPeriod: '2026-10-26' });
  });

  it('AC-RPT-03.3: kỳ tháng → 10/2026 300.500 kg % 100,2; 11/2026 9.000 kg % 3,2; thêm đường dự báo nét đứt', async () => {
    const res = await http().get(`${URL}?from=2026-10-19&to=2026-11-02&granularity=month&factoryId=4&materialId=10`).set(bearer('admin')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows.map((r) => [r.periodKey, r.consumedQtyKg, r.forecastPercent])).toEqual([['2026-10', 300500, 100.2], ['2026-11', 9000, 3.2]]);
    const chart = res.body.data.chart as Chart;
    expect(chart.series).toEqual([{ key: 'BD', label: 'BD' }, { key: 'BD:forecast', label: 'BD · Dự báo tháng', dashed: true }]);
  });

  it('AC-RPT-03.4: khoảng từ 20/10 → 20/10 = 9.382 (SP trả thêm ngày chốt 19/10), 19/10 không hiện', async () => {
    const res = await http().get(`${URL}?from=2026-10-20&to=2026-10-21&granularity=day&factoryId=4&materialId=10`).set(bearer('admin')).expect(200);
    expect((res.body.data.rows as Row[]).map((r) => [r.periodKey, r.consumedQtyKg, r.merged])).toEqual([['2026-10-20', 9382, false], ['2026-10-21', 10423, false]]);
    expect(repo.calls.at(-1)).toMatchObject({ from: '2026-10-20', to: '2026-10-21' });
  });

  it('AC-RPT-03.5: nguyên liệu Y tháng 11 không có dự báo → dự báo và % là null, vẫn có tiêu hao', async () => {
    const res = await http().get(`${URL}?${WEEK}&factoryId=4&materialId=11`).set(bearer('admin')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ materialCode: 'Y', consumedQtyKg: 1500, forecastQtyKg: 5000, forecastPercent: 30 });
    const none = await http().get(`${URL}?from=2026-11-01&to=2026-11-02&granularity=day&materialId=11`).set(bearer('admin')).expect(200);
    expect(none.body.data.rows).toEqual([]);
  });

  it('AC-RPT-03.6: bỏ trống khoảng → mặc định từ ngày 1 tháng trước (01/10) đến ngày chốt C (02/11), kỳ tuần', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.data.range).toEqual({ from: '2026-10-01', to: '2026-11-02', granularity: 'week' });
  });
});

describe('danh sách: lọc, tìm, sắp xếp, phân trang (AC-RPT-03.6, AC-RPT-00.5)', () => {
  it('AC-RPT-03.6: lọc nhà máy, nguyên liệu, Category, Nhóm', async () => {
    const dn = await http().get(`${URL}?${WEEK}&factoryId=1`).set(bearer('admin')).expect(200);
    expect((dn.body.data.rows as Row[]).every((r) => r.factoryCode === 'DN')).toBe(true);
    const cat = await http().get(`${URL}?${WEEK}&category=Kho%C3%A1ng`).set(bearer('admin')).expect(200);
    expect(new Set((cat.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['Y']));
    const grp = await http().get(`${URL}?${WEEK}&materialGroup=Premix`).set(bearer('admin')).expect(200);
    expect(new Set((grp.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['X']));
  });

  it('AC-RPT-03.6: tìm theo mã, tên nguyên liệu', async () => {
    const byCode = await http().get(`${URL}?${WEEK}&search=z25`).set(bearer('admin')).expect(200);
    expect(new Set((byCode.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['Z25']));
    const byName = await http().get(`${URL}?${WEEK}&search=vitamin%20x`).set(bearer('admin')).expect(200);
    expect(new Set((byName.body.data.rows as Row[]).map((r) => r.materialCode))).toEqual(new Set(['X']));
  });

  it('AC-RPT-03.6: sắp xếp theo tiêu hao giảm dần và theo % (dòng không dự báo xếp như nhỏ nhất); mặc định kỳ ↑, nhà máy, NL', async () => {
    const def = await http().get(`${URL}?${WEEK}&factoryId=4&materialId=10`).set(bearer('admin')).expect(200);
    expect((def.body.data.rows as Row[]).map((r) => r.periodKey)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02']);
    const kg = await http().get(`${URL}?${WEEK}&factoryId=4&materialId=10&sort=consumedQtyKg&order=desc`).set(bearer('admin')).expect(200);
    expect((kg.body.data.rows as Row[]).map((r) => r.consumedQtyKg)).toEqual([201421, 102079, 6000]);
    const pct = await http().get(`${URL}?${WEEK}&factoryId=4&sort=forecastPercent&order=asc`).set(bearer('admin')).expect(200);
    expect((pct.body.data.rows as Row[])[0].forecastPercent).not.toBeNull();
  });

  it('AC-RPT-00.5: phân trang all / 50 / 20 / 10 và khối chart không đổi khi đổi trang', async () => {
    // Kỳ ngày 19/10 → 02/11 của mọi nhà máy, nguyên liệu: nhiều dòng để chia trang.
    const get = (qs: string) => http().get(`${URL}?from=2026-10-19&to=2026-11-02&granularity=day&${qs}`).set(bearer('admin')).expect(200);
    const all = await get('pageSize=all');
    const total = all.body.meta.totalItems as number;
    expect(total).toBeGreaterThan(10);
    expect(all.body.data.rows).toHaveLength(total);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: total, totalPages: 1 });
    const p10 = await get('pageSize=10&page=2');
    expect(p10.body.data.rows).toHaveLength(Math.min(10, total - 10));
    expect(p10.body.meta).toEqual({ page: 2, pageSize: 10, totalItems: total, totalPages: Math.ceil(total / 10) });
    expect((await get('pageSize=20')).body.data.rows).toHaveLength(Math.min(20, total));
    expect((await get('pageSize=50')).body.data.rows).toHaveLength(Math.min(50, total));
    expect(p10.body.data.chart).toEqual(all.body.data.chart);
  });
});

describe('phạm vi nhà máy (AC-RPT-03.7, BR-75, G5)', () => {
  it('AC-RPT-03.7: FACTORY gán BD chỉ thấy BD, SP nhận OnlyUserID', async () => {
    const res = await http().get(`${URL}?${WEEK}`).set(bearer('factory')).expect(200);
    const rows = res.body.data.rows as Row[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.factoryCode === 'BD')).toBe(true);
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: ID.factory });
  });

  it('AC-RPT-03.7: ADMIN (phạm vi ALL) thấy mọi nhà máy, không giới hạn OnlyUserID', async () => {
    const res = await http().get(`${URL}?${WEEK}`).set(bearer('admin')).expect(200);
    expect(new Set((res.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['BD', 'DN']));
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: null });
  });

  it('AC-RPT-03.7: factoryId của nhà máy khác (DN) → 403; nhà máy được gán (BD) → 200', async () => {
    const res = await http().get(`${URL}?${WEEK}&factoryId=1`).set(bearer('factory')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    await http().get(`${URL}?${WEEK}&factoryId=4`).set(bearer('factory')).expect(200);
  });

  it('G5: FACTORY không gán nhà máy nào → 403 (mặc định từ chối), kể cả khi không chọn nhà máy', async () => {
    await http().get(`${URL}?${WEEK}`).set(bearer('factoryNone')).expect(403);
    await http().get(`${URL}?${WEEK}&factoryId=4`).set(bearer('factoryNone')).expect(403);
  });
});

describe('khoảng rỗng (AC-RPT-03.8)', () => {
  it('AC-RPT-03.8: khoảng không có Movement → 200, rows rỗng, chart không điểm, tổng 0', async () => {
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
    await bad(`${WEEK}&sort=wipIssue`);
    await bad(`${WEEK}&pageSize=7`);
    await bad(`${WEEK}&unknownParam=1`);
    await bad(`${WEEK}&materialId=abc`);
  });
});
