// E2E báo cáo R5 "Theo dõi PO" (M15 bước B4, US-RPT-05) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view), Service, domain, JWT,
// Exception Filter thật; repository R5 là bản giả trong bộ nhớ (kể cả repository của R1, R2, R3 vì REPORT_SERVICES gồm cả bốn). Không cần CSDL;
// SP kiểm ở tests/db/reportPoTracking.db.test.ts. "Hôm nay" cố định 19/11/2026 qua AppClock giả để kiểm mốc TODAY (G9).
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

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-r5-abcdef';
const PASSWORD = 'report-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, factoryNone: 6, noReport: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'r5.admin',
  planner: 'r5.planner',
  factory: 'r5.factory',
  viewer: 'r5.viewer',
  factoryNone: 'r5.khongnm',
  noReport: 'r5.khongbc',
};
const URL = '/api/v1/reports/po-tracking';
const SUP = `${URL}/suppliers`;
/** Hôm nay giả cho mốc TODAY (AC-RPT-05.3). */
const TODAY = '2026-11-19';

let app: INestApplication;
let repo: FakePoTrackingRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

interface Row { poNumber: string; supplierCode: string; factoryCode: string; ageMonths: number | null; ageDays: number | null; late: boolean; remainingQtyKg: number; plannedAfterKg: number; unscheduledKg: number; planExceedsPo: boolean }
interface Summary { supplierCode: string; poCount: number; remainingQtyKg: number; unscheduledKg: number; latePoCount: number; oldestLateMonths: number | null; oldestLateDays: number | null }
interface Chart { periods: { key: string }[]; series: { key: string }[]; points: { period: string; series: string; value: number }[] }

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
  repo = new FakePoTrackingRepository(undefined, assigned);
  const clock = { today: () => TODAY, now: () => new Date(`${TODAY}T05:00:00Z`), timeZone: 'Asia/Ho_Chi_Minh' };

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...REPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: PO_TRACKING_REPOSITORY, useValue: repo },
      { provide: INBOUND_SCHEDULE_REPOSITORY, useValue: new FakeInboundScheduleRepository() }, // REPORT_SERVICES gồm cả R1
      { provide: SUPPLIER_RECEIPTS_REPOSITORY, useValue: new FakeSupplierReceiptsRepository() }, // REPORT_SERVICES gồm cả R2
      { provide: MATERIAL_CONSUMPTION_REPOSITORY, useValue: new FakeMaterialConsumptionRepository() }, // REPORT_SERVICES gồm cả R3
      { provide: AppClock, useValue: clock },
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

beforeEach(() => {
  repo.calls.length = 0;
  repo.config = { poLateMonths: 3, poAgeReference: 'SNAPSHOT' };
});

describe('quyền và đăng nhập (AC-RPT-00.2, AC-RPT-05.7)', () => {
  it('AC-RPT-00.2: không token → 401 cho cả hai đường dẫn', async () => {
    for (const u of [URL, SUP]) {
      const res = await http().get(u).expect(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('AC-RPT-00.2: vai trò thiếu report.view → 403', async () => {
    for (const u of [URL, SUP]) {
      const res = await http().get(u).set(bearer('noReport')).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('AC-RPT-00.2: ADMIN, PLANNER, FACTORY, VIEWER có report.view → 200', async () => {
    for (const who of ['admin', 'planner', 'factory', 'viewer'] as const) {
      await http().get(URL).set(bearer(who)).expect(200);
      await http().get(SUP).set(bearer(who)).expect(200);
    }
  });
});

describe('GET /reports/po-tracking: số liệu (AC-RPT-05.1, .2, .4)', () => {
  it('AC-RPT-05.1: 200 có snapshotDate, refDate, trendRange, chart (kỳ, chuỗi, điểm, tóm tắt), rows và meta', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data).sort()).toEqual(['chart', 'refDate', 'rows', 'snapshotDate', 'trendRange']);
    expect(Object.keys(res.body.data.chart).sort()).toEqual(['periods', 'points', 'series', 'summary']);
    expect(res.body.data.snapshotDate).toBe('2026-11-18');
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 50, totalItems: 28 }); // P1, P2, P3 + 25 PO của NCC C
  });

  it('AC-RPT-05.2: P1 3 tháng 8 ngày trễ chưa có lịch 3.000; P2 3 tháng 0 ngày trễ 1.000; P3 2 tháng 30 ngày không trễ, 0, vượt PO; P4 không hiện', async () => {
    const res = await http().get(`${URL}?supplierId=1`).set(bearer('admin')).expect(200);
    const a = res.body.data.rows as Row[];
    expect(a.map((r) => [r.poNumber, r.ageMonths, r.ageDays, r.late, r.plannedAfterKg, r.unscheduledKg])).toEqual([
      ['P1', 3, 8, true, 2000, 3000],
      ['P2', 3, 0, true, 0, 1000],
    ]);
    const all = await http().get(`${URL}?pageSize=all`).set(bearer('admin')).expect(200);
    const rows = all.body.data.rows as Row[];
    expect(rows.find((r) => r.poNumber === 'P3')).toMatchObject({ ageMonths: 2, ageDays: 30, late: false, unscheduledKg: 0, planExceedsPo: true });
    expect(rows.some((r) => r.poNumber === 'P4')).toBe(false);
    expect(repo.calls.at(-1)).toMatchObject({ snapshotDate: '2026-11-18', onlyUserId: null }); // C lấy từ latestSnapshotDate rồi truyền xuống SP
  });

  it('AC-RPT-05.4: xu hướng mặc định 19/10 – 18/11; điểm 16/11 = 12.000, 18/11 = 10.000 + 250 (NCC C), không có 17/11', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.data.trendRange).toEqual({ from: '2026-10-19', to: '2026-11-18' });
    const chart = res.body.data.chart as Chart;
    expect(chart.periods.map((p) => p.key)).toEqual(['2026-11-16', '2026-11-18']);
    const dayTotal = (d: string) => chart.points.filter((p) => p.period === d).reduce((s, p) => s + p.value, 0);
    expect(dayTotal('2026-11-16')).toBe(12000);
    expect(dayTotal('2026-11-18')).toBe(10250);
  });

  it('AC-RPT-05.4: khoảng xu hướng tự chọn 17/11 – 18/11 chỉ còn điểm 18/11; sai khoảng → 400 theo trường trendFrom, trendTo', async () => {
    const ok = await http().get(`${URL}?trendFrom=2026-11-17&trendTo=2026-11-18`).set(bearer('admin')).expect(200);
    expect((ok.body.data.chart as Chart).periods.map((p) => p.key)).toEqual(['2026-11-18']);
    const reversed = await http().get(`${URL}?trendFrom=2026-11-18&trendTo=2026-11-01`).set(bearer('admin')).expect(400);
    expect(reversed.body.error.code).toBe('VALIDATION_ERROR');
    expect(reversed.body.error.details.map((d: { field: string }) => d.field)).toContain('trendFrom');
    await http().get(`${URL}?trendFrom=2026-01-01&trendTo=2026-11-18`).set(bearer('admin')).expect(400); // quá 92 ngày
  });
});

describe('mốc tuổi và ngày chốt khác (AC-RPT-05.3, .5)', () => {
  it('AC-RPT-05.3: PoAgeReference = TODAY, hôm nay 19/11 → P3 3 tháng 0 ngày và trễ; refDate = 19/11', async () => {
    repo.config = { poLateMonths: 3, poAgeReference: 'TODAY' };
    const res = await http().get(`${URL}?pageSize=all`).set(bearer('admin')).expect(200);
    expect(res.body.data.refDate).toBe(TODAY);
    expect((res.body.data.rows as Row[]).find((r) => r.poNumber === 'P3')).toMatchObject({ ageMonths: 3, ageDays: 0, late: true });
  });

  it('AC-RPT-05.3: SNAPSHOT → refDate là ngày chốt 18/11', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.data.refDate).toBe('2026-11-18');
  });

  it('AC-RPT-05.5: chọn S = 16/11 → bản 16/11, kế hoạch sau 16/11 của P1 = 5.000 (gồm 18/11), tuổi tính tới 16/11', async () => {
    const res = await http().get(`${URL}?snapshotDate=2026-11-16`).set(bearer('admin')).expect(200);
    expect(res.body.data).toMatchObject({ snapshotDate: '2026-11-16', refDate: '2026-11-16' });
    const rows = res.body.data.rows as Row[];
    expect(rows.map((r) => r.poNumber)).toEqual(['P1', 'P2', 'P3']);
    expect(rows[0]).toMatchObject({ remainingQtyKg: 7000, plannedAfterKg: 5000, unscheduledKg: 2000, ageMonths: 3, ageDays: 6 });
  });

  it('AC-RPT-05.5: ngày chốt không có bản PO Pending → 404; ngày sai dạng → 400', async () => {
    const res = await http().get(`${URL}?snapshotDate=2026-11-17`).set(bearer('admin')).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await http().get(`${SUP}?snapshotDate=2026-11-17`).set(bearer('admin')).expect(404);
    await http().get(`${URL}?snapshotDate=17-11-2026`).set(bearer('admin')).expect(400);
  });
});

describe('GET /reports/po-tracking/suppliers: tóm tắt NCC (AC-RPT-05.2)', () => {
  it('AC-RPT-05.2: NCC A 2 PO, 6.000, chưa có lịch 4.000, 2 PO trễ, tuổi trễ cũ nhất 3 tháng 8 ngày; NCC B 1 PO, 4.000, 0, 0, không có tuổi', async () => {
    const res = await http().get(SUP).set(bearer('admin')).expect(200);
    expect(res.body.data).toMatchObject({ snapshotDate: '2026-11-18', refDate: '2026-11-18' });
    const rows = res.body.data.rows as Summary[];
    expect(rows.find((r) => r.supplierCode === 'A')).toMatchObject({ poCount: 2, remainingQtyKg: 6000, unscheduledKg: 4000, latePoCount: 2, oldestLateMonths: 3, oldestLateDays: 8 });
    expect(rows.find((r) => r.supplierCode === 'B')).toMatchObject({ poCount: 1, remainingQtyKg: 4000, unscheduledKg: 0, latePoCount: 0, oldestLateMonths: null, oldestLateDays: null });
    expect(rows.map((r) => r.supplierCode)).toEqual(['A', 'B', 'C']); // còn lại giảm dần: 6.000, 4.000, 250
  });

  it('AC-RPT-05.6: tìm theo tên NCC, sắp xếp, phân trang all / 10', async () => {
    const byName = await http().get(`${SUP}?search=ncc%20b`).set(bearer('admin')).expect(200);
    expect((byName.body.data.rows as Summary[]).map((r) => r.supplierCode)).toEqual(['B']);
    expect(repo.calls.at(-1)?.search).toBeNull(); // từ khóa NCC lọc ở service, không gửi xuống SP
    const asc = await http().get(`${SUP}?sort=remainingQtyKg&order=asc&pageSize=10`).set(bearer('admin')).expect(200);
    expect((asc.body.data.rows as Summary[]).map((r) => r.supplierCode)).toEqual(['C', 'B', 'A']);
    expect(asc.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 3, totalPages: 1 });
    await http().get(`${SUP}?sort=khongCo`).set(bearer('admin')).expect(400);
  });
});

describe('danh sách chi tiết: lọc, tìm, sắp xếp, phân trang (AC-RPT-05.6, AC-RPT-00.5)', () => {
  it('AC-RPT-05.6: chỉ PO trễ → P1, P2; chỉ chưa có lịch > 0 → P1, P2, 25 PO của C', async () => {
    const late = await http().get(`${URL}?onlyLate=true`).set(bearer('admin')).expect(200);
    expect((late.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    const unscheduled = await http().get(`${URL}?onlyUnscheduled=true&pageSize=all`).set(bearer('admin')).expect(200);
    expect(unscheduled.body.meta.totalItems).toBe(27);
    const both = await http().get(`${URL}?onlyLate=true&onlyUnscheduled=true`).set(bearer('admin')).expect(200);
    expect((both.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    await http().get(`${URL}?onlyLate=maybe`).set(bearer('admin')).expect(400);
  });

  it('AC-RPT-05.6: lọc nhà máy, NCC, nguyên liệu; tìm theo số PO, tên NCC và nguyên liệu', async () => {
    const fac = await http().get(`${URL}?factoryId=4`).set(bearer('admin')).expect(200);
    expect((fac.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    const sup = await http().get(`${URL}?supplierId=2`).set(bearer('admin')).expect(200);
    expect((sup.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P3']);
    const mat = await http().get(`${URL}?materialId=1`).set(bearer('admin')).expect(200);
    expect((mat.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P3']);
    const byPo = await http().get(`${URL}?search=Z07`).set(bearer('admin')).expect(200);
    expect((byPo.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['Z07']);
    const byName = await http().get(`${URL}?search=NCC%20A`).set(bearer('admin')).expect(200);
    expect((byName.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    const byMat = await http().get(`${URL}?search=Vitamin`).set(bearer('admin')).expect(200);
    expect((byMat.body.data.rows as Row[]).map((r) => r.poNumber)).toEqual(['P1', 'P3']);
  });

  it('AC-RPT-05.6: sắp xếp theo còn lại giảm dần, theo tuổi (ngày tạo) giảm dần; mặc định PO cũ trước', async () => {
    const def = await http().get(`${URL}?pageSize=10`).set(bearer('admin')).expect(200);
    expect((def.body.data.rows as Row[]).slice(0, 3).map((r) => r.poNumber)).toEqual(['P1', 'P2', 'P3']);
    const kg = await http().get(`${URL}?sort=remainingQtyKg&order=desc&pageSize=10`).set(bearer('admin')).expect(200);
    expect((kg.body.data.rows as Row[]).slice(0, 3).map((r) => r.poNumber)).toEqual(['P1', 'P3', 'P2']);
    const age = await http().get(`${URL}?sort=age&order=desc&pageSize=10`).set(bearer('admin')).expect(200);
    expect((age.body.data.rows as Row[])[0].poNumber.startsWith('Z')).toBe(true); // ngày tạo muộn nhất = tuổi nhỏ nhất
    await http().get(`${URL}?sort=khongCo`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?khongCo=1`).set(bearer('admin')).expect(400);
  });

  it('AC-RPT-00.5: phân trang all / 50 / 20 / 10 (28 dòng) và khối chart không đổi khi đổi trang', async () => {
    const get = (qs: string) => http().get(`${URL}?${qs}`).set(bearer('admin')).expect(200);
    const all = await get('pageSize=all');
    expect(all.body.data.rows).toHaveLength(28);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 28, totalPages: 1 });
    expect((await get('pageSize=50')).body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 28, totalPages: 1 });
    const p20 = await get('pageSize=20&page=2');
    expect(p20.body.data.rows).toHaveLength(8);
    expect(p20.body.meta).toEqual({ page: 2, pageSize: 20, totalItems: 28, totalPages: 2 });
    const p10 = await get('pageSize=10&page=1');
    expect(p10.body.data.rows).toHaveLength(10);
    expect(p10.body.data.chart).toEqual(all.body.data.chart);
  });
});

describe('phạm vi nhà máy (AC-RPT-05.7, BR-75, G5)', () => {
  it('AC-RPT-05.7: FACTORY được gán BD chỉ thấy P1, P2; tóm tắt chỉ có NCC A; onlyUserId truyền xuống SP', async () => {
    const res = await http().get(URL).set(bearer('factory')).expect(200);
    expect((res.body.data.rows as Row[]).map((r) => [r.poNumber, r.factoryCode])).toEqual([['P1', 'BD'], ['P2', 'BD']]);
    expect(repo.calls.at(-1)?.onlyUserId).toBe(ID.factory);
    const sup = await http().get(SUP).set(bearer('factory')).expect(200);
    expect((sup.body.data.rows as Summary[]).map((r) => r.supplierCode)).toEqual(['A']);
    // Xu hướng cũng chỉ của NCC trong phạm vi: không lộ NCC B, C của nhà máy khác.
    expect(new Set((res.body.data.chart as Chart).series.map((s) => s.key))).toEqual(new Set(['A']));
  });

  it('AC-RPT-05.7: factoryId của nhà máy khác (LA = 1) → 403; nhà máy được gán (4) → 200', async () => {
    const res = await http().get(`${URL}?factoryId=1`).set(bearer('factory')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    await http().get(`${SUP}?factoryId=1`).set(bearer('factory')).expect(403);
    await http().get(`${URL}?factoryId=4`).set(bearer('factory')).expect(200);
  });

  it('AC-RPT-05.7: FACTORY không được gán nhà máy nào → 403, repository không bị gọi', async () => {
    await http().get(URL).set(bearer('factoryNone')).expect(403);
    await http().get(SUP).set(bearer('factoryNone')).expect(403);
    expect(repo.calls).toHaveLength(0);
  });
});

describe('trạng thái rỗng (AC-RPT-05.8)', () => {
  it('AC-RPT-05.8: chưa nạp PO Pending lần nào → 200, snapshotDate null, không dòng, không điểm', async () => {
    const saved = { dataset: repo.dataset, snapshot: repo.snapshot };
    repo.dataset = { pending: {}, plans: [] };
    repo.snapshot = null;
    try {
      const res = await http().get(URL).set(bearer('admin')).expect(200);
      expect(res.body.data).toMatchObject({ snapshotDate: null, rows: [] });
      expect(res.body.data.chart.points).toEqual([]);
      expect(res.body.meta).toMatchObject({ totalItems: 0 });
      const sup = await http().get(SUP).set(bearer('admin')).expect(200);
      expect(sup.body.data.rows).toEqual([]);
    } finally {
      repo.dataset = saved.dataset;
      repo.snapshot = saved.snapshot;
    }
  });

  it('AC-RPT-05.8: bản S chỉ còn dòng còn lại 0 → 200, không dòng', async () => {
    const saved = repo.dataset;
    repo.dataset = { pending: { '2026-11-18': saved.pending['2026-11-18'].filter((l) => l.poNumber === 'P4') }, plans: [] };
    try {
      const res = await http().get(URL).set(bearer('admin')).expect(200);
      expect(res.body.data.rows).toEqual([]);
      expect(res.body.meta.totalItems).toBe(0);
    } finally {
      repo.dataset = saved;
    }
  });
});
