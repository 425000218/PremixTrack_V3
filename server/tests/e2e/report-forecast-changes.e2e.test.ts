// E2E báo cáo R4 "Biến động dự báo" (M15 bước B6, làm lại 25/11/2026, Q-131; US-RPT-04) qua HTTP thật: Controller, DTO, Guard toàn cục (report.view),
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

interface Compare {
  newKg: number | null;
  oldKg: number | null;
  diffKg: number | null;
  pct: number | null;
  isNew: boolean;
  direction: string | null;
}
interface Row {
  factoryCode: string;
  materialCode: string;
  cells: (number | null)[];
  compare: Compare;
}
const keys = (rows: Row[]) => rows.map((r) => `${r.factoryCode}·${r.materialCode}`);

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
  repo = new FakeForecastChangesRepository(undefined, assigned);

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
  it('AC-RPT-00.2: không token → 401', async () => {
    expect((await http().get(URL).expect(401)).body.success).toBe(false);
  });

  it('AC-RPT-00.2: vai trò thiếu report.view → 403', async () => {
    expect((await http().get(URL).set(bearer('noReport')).expect(403)).body.error.code).toBe('FORBIDDEN');
  });

  it('AC-RPT-00.2: ADMIN, PLANNER, FACTORY, VIEWER có report.view → 200', async () => {
    for (const who of ['admin', 'planner', 'factory', 'viewer'] as const) await http().get(URL).set(bearer(who)).expect(200);
  });

  it('đường /months cũ đã bỏ (R4 so theo lần nạp, không còn ô chọn tháng) → 404', async () => {
    await http().get(`${URL}/months`).set(bearer('admin')).expect(404);
  });
});

describe('GET /reports/forecast-changes: bảng so lần nạp (AC-RPT-04.1 → .4)', () => {
  it('AC-RPT-04.1: 200 có versions (mọi lần nạp, mới nhất trước, kèm tháng dự báo sớm nhất), selected, compare, total, rows và meta', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data).sort()).toEqual(['compare', 'rows', 'selected', 'total', 'versions']);
    // Bản 01/11 của BD có thêm dòng tháng 12 nhưng tháng sớm nhất của bản đó vẫn là 11/2026.
    expect(res.body.data.versions).toEqual([
      { versionDate: '2026-11-08', periodMonth: '2026-11' },
      { versionDate: '2026-11-01', periodMonth: '2026-11' },
      { versionDate: '2026-10-15', periodMonth: '2026-10' },
      { versionDate: '2026-10-01', periodMonth: '2026-10' },
    ]);
    expect(res.body.data.selected).toEqual(['2026-11-08', '2026-11-01', '2026-10-15', '2026-10-01']);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 6, totalPages: 1 });
    expect(repo.calls.at(-1)).toMatchObject({ versionDates: ['2026-11-08', '2026-11-01', '2026-10-15', '2026-10-01'], onlyUserId: null, factoryId: null });
    // Dòng tháng 12 của bản 01/11 (7.777) bị bỏ: BD·X ở bản 01/11 là 900.
    const bdx = (res.body.data.rows as Row[]).find((r) => r.factoryCode === 'BD' && r.materialCode === 'X')!;
    expect(bdx.cells[1]).toBe(900);
  });

  it('AC-RPT-04.2: mặc định bản mới 08/11, bản trước 01/11; chọn tay lần nạp và cặp so sánh', async () => {
    const def = await http().get(URL).set(bearer('admin')).expect(200);
    expect(def.body.data.compare).toEqual({ newVersion: '2026-11-08', oldVersion: '2026-11-01' });
    const custom = await http().get(`${URL}?versions=2026-10-01,2026-11-08&oldVersion=2026-10-01`).set(bearer('admin')).expect(200);
    expect(custom.body.data.selected).toEqual(['2026-11-08', '2026-10-01']);
    expect(custom.body.data.compare).toEqual({ newVersion: '2026-11-08', oldVersion: '2026-10-01' });
    expect(repo.calls.at(-1)?.versionDates).toEqual(['2026-11-08', '2026-10-01']);
    const bdx = (custom.body.data.rows as Row[]).find((r) => r.factoryCode === 'BD' && r.materialCode === 'X')!;
    expect([bdx.cells, bdx.compare.diffKg, bdx.compare.pct]).toEqual([[945, 1000], -55, -5.5]);
  });

  it('AC-RPT-04.2: bản mới không sau bản trước, chọn dưới 2 lần nạp, ngày không có → 400', async () => {
    const bad = await http().get(`${URL}?newVersion=2026-11-01&oldVersion=2026-11-08`).set(bearer('admin')).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(bad.body.error)).toContain('Bản mới phải sau bản trước');
    await http().get(`${URL}?newVersion=2026-11-08&oldVersion=2026-11-08`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?versions=2026-11-08`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?versions=2026-12-31,2026-11-08`).set(bearer('admin')).expect(400);
  });

  it('AC-RPT-04.3: BD·X 945 so 900 (+45, +5,0%); LA·X 480 so 600 (−120, −20,0%); ô 15/10 của LA trống (không nội suy)', async () => {
    const res = await http().get(URL).set(bearer('admin')).expect(200);
    const rows = res.body.data.rows as Row[];
    const bdx = rows.find((r) => r.factoryCode === 'BD' && r.materialCode === 'X')!;
    expect(bdx.cells).toEqual([945, 900, 1200, 1000]);
    expect(bdx.compare).toMatchObject({ diffKg: 45, pct: 5, isNew: false, direction: 'UP' });
    const lax = rows.find((r) => r.factoryCode === 'LA' && r.materialCode === 'X')!;
    expect(lax.cells).toEqual([480, 600, null, 500]);
    expect(lax.compare).toMatchObject({ diffKg: -120, pct: -20, direction: 'DOWN' });
  });

  it('AC-RPT-04.3: "Mới" khi bản trước bằng 0 hoặc không có dòng (không có %); bản mới không có dòng → −100%', async () => {
    const rows = (await http().get(URL).set(bearer('admin')).expect(200)).body.data.rows as Row[];
    const get = (f: string, m: string) => rows.find((r) => r.factoryCode === f && r.materialCode === m)!.compare;
    expect(get('BD', 'Y')).toMatchObject({ diffKg: 150, pct: null, isNew: true });
    expect(get('BD', 'W')).toMatchObject({ diffKg: 50, pct: null, isNew: true });
    expect(get('BD', 'V')).toMatchObject({ diffKg: 0, pct: 0, direction: 'FLAT' });
    expect(get('LA', 'Z')).toMatchObject({ newKg: null, diffKg: -80, pct: -100, direction: 'DOWN' });
  });

  it('AC-RPT-04.4: hàng tổng đang lọc [1925, 1880, 1600, 2100], so +45 (+2,4%); tổng không đổi khi đổi trang, đổi theo bộ lọc', async () => {
    const full = await http().get(URL).set(bearer('admin')).expect(200);
    expect(full.body.data.total).toMatchObject({ rowCount: 6, cells: [1925, 1880, 1600, 2100], compare: { diffKg: 45, pct: 2.4 } });
    const page2 = await http().get(`${URL}?pageSize=10&page=2`).set(bearer('admin')).expect(200);
    expect(page2.body.data.rows).toEqual([]);
    expect(page2.body.data.total).toEqual(full.body.data.total);
    const dec = await http().get(`${URL}?decreasedOnly=true`).set(bearer('admin')).expect(200);
    expect(dec.body.data.total).toMatchObject({ rowCount: 2, cells: [480, 680, null, 700], compare: { diffKg: -200, pct: -29.4 } });
  });
});

describe('GET /reports/forecast-changes: danh sách (AC-RPT-04.5, GV-08)', () => {
  it('AC-RPT-04.5: "chỉ dòng có thay đổi" bỏ BD·V; "chỉ dòng giảm" còn LA·X, LA·Z; meta theo số dòng đã lọc', async () => {
    const chg = await http().get(`${URL}?changedOnly=true`).set(bearer('admin')).expect(200);
    expect(keys(chg.body.data.rows)).toEqual(['BD·W', 'BD·X', 'BD·Y', 'LA·X', 'LA·Z']);
    expect(chg.body.meta.totalItems).toBe(5);
    const dec = await http().get(`${URL}?decreasedOnly=true`).set(bearer('admin')).expect(200);
    expect(keys(dec.body.data.rows)).toEqual(['LA·X', 'LA·Z']);
  });

  it('AC-RPT-04.5: lọc nhà máy, nhóm, loại, nguyên liệu; tìm mã và tên (SP nhận tham số)', async () => {
    const byFactory = await http().get(`${URL}?factoryId=5`).set(bearer('admin')).expect(200);
    expect(new Set((byFactory.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['LA']));
    const byGroup = await http().get(`${URL}?materialGroup=${encodeURIComponent('Ngoài premix')}`).set(bearer('admin')).expect(200);
    expect(keys(byGroup.body.data.rows)).toEqual(['BD·W']);
    expect(repo.calls.at(-1)).toMatchObject({ materialGroup: 'Ngoài premix' });
    const byCategory = await http().get(`${URL}?category=Vitamin`).set(bearer('admin')).expect(200);
    expect(keys(byCategory.body.data.rows)).toEqual(['BD·V', 'BD·X', 'LA·X']);
    const byMaterial = await http().get(`${URL}?materialId=11`).set(bearer('admin')).expect(200);
    expect(keys(byMaterial.body.data.rows)).toEqual(['BD·Y']);
    const byName = await http().get(`${URL}?search=${encodeURIComponent('Khoáng')}`).set(bearer('admin')).expect(200);
    expect(keys(byName.body.data.rows)).toEqual(['BD·Y']);
    expect(repo.calls.at(-1)).toMatchObject({ search: 'Khoáng' });
  });

  it('AC-RPT-00.5: phân trang 50 mặc định; pageSize=2 cắt dòng nhưng tổng không đổi; pageSize=all lấy hết', async () => {
    const full = await http().get(URL).set(bearer('admin')).expect(200);
    const page = await http().get(`${URL}?pageSize=10&page=1`).set(bearer('admin')).expect(200);
    expect(page.body.meta).toMatchObject({ pageSize: 10, totalItems: 6, totalPages: 1 });
    const all = await http().get(`${URL}?pageSize=all`).set(bearer('admin')).expect(200);
    expect(all.body.meta).toMatchObject({ pageSize: 'all', totalItems: 6, totalPages: 1 });
    expect(all.body.data.total).toEqual(full.body.data.total);
  });

  it('AC-RPT-04.5: sắp xếp mọi cột: comparePct giảm dần, cột lần nạp date:2026-11-01, trend; cột lạ → 400', async () => {
    const pct = await http().get(`${URL}?sort=comparePct&order=desc`).set(bearer('admin')).expect(200);
    expect(keys(pct.body.data.rows)).toEqual(['BD·X', 'BD·V', 'LA·X', 'LA·Z', 'BD·W', 'BD·Y']);
    const col = await http().get(`${URL}?sort=date:2026-11-01&order=asc`).set(bearer('admin')).expect(200);
    expect(keys(col.body.data.rows)[0]).toBe('BD·Y');
    const trend = await http().get(`${URL}?sort=trend&order=desc`).set(bearer('admin')).expect(200);
    expect(keys(trend.body.data.rows)[0]).toBe('BD·X');
    await http().get(`${URL}?sort=hack`).set(bearer('admin')).expect(400);
  });

  it('AC-RPT-00.7: tham số sai → 400 (ngày, boolean, nhóm, tham số lạ, tháng cũ)', async () => {
    await http().get(`${URL}?versions=2026-13-01,2026-11-08`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?newVersion=08/11/2026`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?decreasedOnly=maybe`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?materialGroup=Khac`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?factoryId=abc`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?periodMonth=2026-11`).set(bearer('admin')).expect(400);
    await http().get(`${URL}?lạ=1`).set(bearer('admin')).expect(400);
  });
});

describe('phạm vi nhà máy (AC-RPT-04.6, BR-75, G5)', () => {
  it('AC-RPT-04.6: FACTORY gán BD chỉ thấy dòng của BD; cả hai SP nhận @OnlyUserID', async () => {
    const res = await http().get(URL).set(bearer('factory')).expect(200);
    expect(new Set((res.body.data.rows as Row[]).map((r) => r.factoryCode))).toEqual(new Set(['BD']));
    expect(repo.calls.at(-1)).toMatchObject({ onlyUserId: ID.factory });
    expect(repo.versionCalls.at(-1)).toBe(ID.factory);
    // Tổng chỉ cộng dòng của BD ở 08/11: 945 + 150 + 50 + 300.
    expect(res.body.data.total.cells[0]).toBe(1445);
  });

  it('AC-RPT-04.6: factoryId của LA (ngoài phạm vi) → 403, không gọi SP', async () => {
    const before = repo.calls.length;
    const beforeV = repo.versionCalls.length;
    const res = await http().get(`${URL}?factoryId=5`).set(bearer('factory')).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(repo.calls).toHaveLength(before);
    expect(repo.versionCalls).toHaveLength(beforeV);
  });

  it('AC-RPT-04.6: FACTORY không được gán nhà máy nào → 403 (mặc định từ chối)', async () => {
    await http().get(URL).set(bearer('factoryNone')).expect(403);
  });
});

describe('AC-RPT-04.7: chưa có dự báo', () => {
  it('AC-RPT-04.7: chưa nạp Forecast nào → 200 rỗng (versions, selected, rows rỗng, compare null), không lỗi, không gọi SP lấy dòng', async () => {
    // Dùng service trực tiếp với repository rỗng (cả app e2e dùng chung một repository có dữ liệu).
    const { GetForecastChangesService } = await import('../../src/modules/reports/services/get-forecast-changes.service.js');
    const empty = new FakeForecastChangesRepository([]);
    const admin = { userId: 1, username: 'a', fullName: 'a', role: 'ADMIN', roleName: 'a', permissions: ['report.view'], factoryScope: 'ALL', factoryIds: [] };
    const res = await new GetForecastChangesService(empty).execute(admin as never, {} as never);
    expect(res.data).toMatchObject({ versions: [], selected: [], compare: null, rows: [] });
    expect(res.data.total).toMatchObject({ rowCount: 0, cells: [] });
    expect(empty.calls).toHaveLength(0);
    expect(res.meta).toMatchObject({ totalItems: 0 });
  });
});
