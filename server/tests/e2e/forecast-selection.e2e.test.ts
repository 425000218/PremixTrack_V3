// E2E API file chốt dự báo (TASK-du-bao-chot PR-B; US-SUP-11; BR-55 → BR-57) qua HTTP thật: Controller, DTO + ValidationPipe, Guard toàn cục,
// Service, domain, JWT, Exception Filter THẬT; Repository là bản giả mô phỏng usp_Forecast_* (tests/support/forecastVersionFakes.ts).
// Không cần CSDL (SP kiểm ở tests/db/forecastSelection.db.test.ts). Ngày chốt mới nhất = 2026-10-25, nên chọn được tháng 10 và 11/2026.
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import { IMPORT_CONTROLLERS, IMPORT_SERVICES } from '../../src/modules/import/import.module.js';
import { FakeAuthUserRepository, fakeUser, FakeRefreshTokenRepository, RecordingAuditWriter } from '../support/authFakes.js';
import { defaultFakeVersions } from '../support/forecastVersionFakes.js';
import { createImportFakes, importProviders } from '../support/importTestProviders.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-fcsel-abcdef';
const PASSWORD = 'forecast-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, assignedImporter: 8 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'fc.admin', planner: 'fc.planner', factory: 'fc.factory', viewer: 'fc.viewer', assignedImporter: 'fc.nhapnm' };
const VERSIONS = '/api/v1/imports/forecast/versions';
const SELECTIONS = '/api/v1/imports/forecast/selections';
const SELECTION = '/api/v1/imports/forecast/selection';
const BD = 2;
const DN = 1;

let app: INestApplication;
const fakes = createImportFakes();
const forecasts = fakes.forecastVersions;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });
const put = (body: Record<string, unknown>, who: Who = 'planner') => http().put(SELECTION).set(bearer(who)).send(body);
const choose = (extra: Record<string, unknown> = {}) => ({ periodMonth: '2026-10', factoryId: BD, versionDate: '2026-10-02', ...extra });

type VersionItem = { periodMonth: string; factoryCode: string; versionDate: string; usage: string | null; selectable: boolean; pairCount: number; totalKg: number; fileName: string };
async function versionsOf(query = '?pageSize=all'): Promise<{ items: VersionItem[]; meta: Record<string, unknown> }> {
  const res = await http().get(`${VERSIONS}${query}`).set(bearer('planner')).expect(200);
  return { items: res.body.data as VersionItem[], meta: res.body.meta as Record<string, unknown> };
}
const usageOf = (items: VersionItem[], factoryCode: string, month: string, versionDate: string) =>
  items.find((v) => v.factoryCode === factoryCode && v.periodMonth === month && v.versionDate === versionDate)!.usage;

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [2]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò tự tạo phạm vi ASSIGNED được tick import.run: vẫn bị chặn ở PUT vì cần phạm vi ALL (cùng quy tắc nạp file).
  const base = fakeUser(ID.assignedImporter, USERNAME.assignedImporter, 'FACTORY', hash, [2]);
  auth.users.set(ID.assignedImporter, { ...base, user: { ...base.user, role: 'NHAP_NM', roleName: 'Nạp tại NM', permissions: ['import.view', 'import.run'] } });

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...IMPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...importProviders(fakes),
      ...AUTH_SERVICES,
      ...IMPORT_SERVICES,
    ],
  })
  class ForecastSelectionTestModule {}

  app = configureApp(await NestFactory.create(ForecastSelectionTestModule, { logger: false }));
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
  forecasts.versions = defaultFakeVersions();
  forecasts.selections = [];
  forecasts.audit = [];
  forecasts.nextId = 1;
  forecasts.latest = '2026-10-25';
});

describe('AC-SUP-11.4: đăng nhập và quyền', () => {
  it('không token → 401 ở cả 3 route', async () => {
    await http().get(VERSIONS).expect(401);
    await http().get(SELECTIONS).expect(401);
    await http().put(SELECTION).send(choose()).expect(401);
  });

  it('GET cần import.view: ADMIN, PLANNER xem được; FACTORY, VIEWER → 403', async () => {
    for (const who of ['admin', 'planner'] as const) {
      await http().get(VERSIONS).set(bearer(who)).expect(200);
      await http().get(SELECTIONS).set(bearer(who)).expect(200);
    }
    for (const who of ['factory', 'viewer'] as const) {
      await http().get(VERSIONS).set(bearer(who)).expect(403);
      await http().get(SELECTIONS).set(bearer(who)).expect(403);
    }
  });

  it('PUT cần import.run và phạm vi ALL: FACTORY, VIEWER → 403; vai trò phạm vi ASSIGNED có import.run → 403; không ghi gì', async () => {
    for (const who of ['factory', 'viewer', 'assignedImporter'] as const) await put(choose(), who).expect(403);
    expect(forecasts.selections).toHaveLength(0);
    expect(forecasts.audit).toHaveLength(0);
  });
});

describe('AC-SUP-11.4: ADMIN (đủ 35 quyền từ PR #94)', () => {
  it('ADMIN có import.run và phạm vi ALL nên chọn được file chốt', async () => {
    await put(choose(), 'admin').expect(200);
    expect(forecasts.selections).toHaveLength(1);
  });
});

describe('AC-SUP-11.1: GET /imports/forecast/versions', () => {
  it('mỗi dòng có số cặp, tổng kg, file nạp; "Đang dùng" = DEFAULT ở version lớn nhất ≤ ngày chốt mới nhất của từng nhà máy', async () => {
    const { items, meta } = await versionsOf('?month=2026-10&pageSize=all&sort=versionDate&order=asc');
    expect(meta).toMatchObject({ page: 1, pageSize: 'all', totalItems: 7, totalPages: 1 });
    expect(items[0]).toMatchObject({ periodMonth: '2026-10-01', versionDate: '2026-10-02', pairCount: 12, fileName: 'Week 40 2026 RM usages 02102026.xlsx' });
    expect(usageOf(items, 'DN', '2026-10-01', '2026-10-16')).toBe('DEFAULT');
    expect(usageOf(items, 'DN', '2026-10-01', '2026-10-02')).toBeNull();
    expect(usageOf(items, 'BD', '2026-10-01', '2026-10-20')).toBe('DEFAULT'); // file riêng nhà máy thay cả BD (BR-56)
    expect(usageOf(items, 'BD', '2026-10-01', '2026-10-16')).toBeNull();
  });

  it('tháng sau: version có ngày bản sau ngày chốt mới nhất không được dùng và không chọn được (Q-074)', async () => {
    const { items } = await versionsOf('?month=2026-11&pageSize=all');
    expect(items).toHaveLength(3);
    for (const v of items) expect([v.usage, v.selectable]).toEqual([null, false]);
  });

  it('selectable: tháng 10 chọn được; tháng đã qua (09/2026) không (Q-070)', async () => {
    const { items } = await versionsOf('?pageSize=all');
    expect(items.find((v) => v.periodMonth === '2026-10-01')!.selectable).toBe(true);
    expect(items.find((v) => v.periodMonth === '2026-09-01')!.selectable).toBe(false);
  });

  it('phân trang 10 / 20 / 50 / tất cả, sắp xếp, lọc nhà máy, tìm tên file', async () => {
    const page1 = await versionsOf('?pageSize=10&page=1&sort=versionDate&order=desc');
    expect(page1.items).toHaveLength(10);
    expect(page1.meta).toMatchObject({ pageSize: 10, totalItems: 11, totalPages: 2 });
    expect(page1.items[0].versionDate).toBe('2026-11-06');
    expect((await versionsOf('?pageSize=10&page=2&sort=versionDate&order=desc')).items).toHaveLength(1);
    expect((await versionsOf('?pageSize=50')).meta).toMatchObject({ pageSize: 50, totalPages: 1 });
    expect((await versionsOf(`?factoryId=${BD}&pageSize=all`)).items.every((v) => v.factoryCode === 'BD')).toBe(true);
    const found = await versionsOf('?search=BD%2020102026&pageSize=all');
    expect(found.items.map((v) => `${v.factoryCode}/${v.versionDate}`)).toEqual(['BD/2026-10-20']);
    const byKg = await versionsOf('?sort=totalKg&order=asc&pageSize=all');
    expect(byKg.items.map((v) => v.totalKg)).toEqual(byKg.items.map((v) => v.totalKg).sort((a, b) => a - b));
  });

  it('tham số sai → 400: cột sắp xếp lạ, tháng sai, kích thước trang, factoryId', async () => {
    for (const q of ['sort=password', 'month=2026-13', 'month=10/2026', 'pageSize=7', 'factoryId=abc', 'factoryId=0']) {
      const res = await http().get(`${VERSIONS}?${q}`).set(bearer('planner')).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('chưa nạp ngày chốt nào: usage null, selectable false', async () => {
    forecasts.latest = null;
    const { items } = await versionsOf('?pageSize=all');
    expect(items.every((v) => v.usage === null && !v.selectable)).toBe(true);
  });
});

describe('AC-SUP-11.2: PUT /imports/forecast/selection — chọn file chốt', () => {
  it('chọn file cũ cho BD: 200, thêm một dòng, "Đang dùng" đổi sang SELECTED, nhà máy khác không đổi, nhật ký cũ/mới', async () => {
    const res = await put(choose({ reason: ' Đổi theo file cũ ' })).expect(200);
    expect(res.body.data).toMatchObject({
      selectionId: 1,
      periodMonth: '2026-10-01',
      factoryCode: 'BD',
      versionDate: '2026-10-02',
      effectiveDate: '2026-10-25', // mặc định = ngày chốt mới nhất (BR-57)
      reason: 'Đổi theo file cũ',
      selectedByUsername: 'fc.planner',
    });
    const { items } = await versionsOf('?month=2026-10&pageSize=all');
    expect(usageOf(items, 'BD', '2026-10-01', '2026-10-02')).toBe('SELECTED');
    expect(usageOf(items, 'BD', '2026-10-01', '2026-10-20')).toBeNull();
    expect(usageOf(items, 'DN', '2026-10-01', '2026-10-16')).toBe('DEFAULT');
    expect(forecasts.audit).toHaveLength(1);
    expect(forecasts.audit[0]).toMatchObject({ action: 'forecast.select', entityKey: '1', actor: { userId: ID.planner, username: 'fc.planner' } });
    expect(JSON.parse(forecasts.audit[0].detail)).toEqual({
      old: null,
      new: { periodMonth: '2026-10-01', factoryId: BD, versionDate: '2026-10-02', effectiveDate: '2026-10-25' },
    });
  });

  it('ngày hiệu lực tự đặt (≤ ngày chốt mới nhất) được giữ; lần chọn sau ghi "cũ" của lần trước', async () => {
    await put(choose({ effectiveDate: '2026-10-20' })).expect(200);
    await put(choose({ versionDate: '2026-10-16', effectiveDate: '2026-10-22' })).expect(200);
    expect(JSON.parse(forecasts.audit[1].detail).old).toEqual({ versionDate: '2026-10-02', effectiveDate: '2026-10-20' });
    expect(forecasts.selections).toHaveLength(2); // chỉ thêm dòng, không sửa dòng cũ
  });

  it('tháng sau chọn được khi file có ngày bản không sau ngày chốt mới nhất', async () => {
    forecasts.versions.push({ ...forecasts.versions[0], periodMonth: '2026-11-01', factoryId: BD, factoryCode: 'BD', versionDate: '2026-10-24' });
    const res = await put({ periodMonth: '2026-11', factoryId: BD, versionDate: '2026-10-24' }).expect(200);
    expect(res.body.data).toMatchObject({ periodMonth: '2026-11-01', effectiveDate: '2026-11-01' });
  });
});

describe('AC-SUP-11.3: về mặc định', () => {
  it('chọn rồi về mặc định: thêm dòng versionDate null, usage quay về DEFAULT, nhật ký forecast.reset', async () => {
    await put(choose({ effectiveDate: '2026-10-20' })).expect(200);
    const res = await put(choose({ versionDate: null })).expect(200);
    expect(res.body.data).toMatchObject({ versionDate: null, effectiveDate: '2026-10-25' });
    expect(forecasts.audit.map((a) => a.action)).toEqual(['forecast.select', 'forecast.reset']);
    const { items } = await versionsOf('?month=2026-10&pageSize=all');
    expect(usageOf(items, 'BD', '2026-10-01', '2026-10-20')).toBe('DEFAULT');
    expect(forecasts.selections).toHaveLength(2);
  });

  it('đang mặc định (chưa chọn) mà về mặc định → 409, không ghi gì', async () => {
    const res = await put(choose({ versionDate: null })).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(forecasts.selections).toHaveLength(0);
    expect(forecasts.audit).toHaveLength(0);
  });

  it('về mặc định hai lần liên tiếp → lần hai 409', async () => {
    await put(choose({ effectiveDate: '2026-10-20' })).expect(200);
    await put(choose({ versionDate: null })).expect(200);
    await put(choose({ versionDate: null })).expect(409);
  });
});

describe('AC-SUP-11.5: PUT — dữ liệu sai', () => {
  it('thiếu hoặc sai trường → 400 kèm danh sách trường, không ghi gì', async () => {
    const bad: Record<string, unknown>[] = [
      { periodMonth: '2026-10', factoryId: BD }, // thiếu versionDate (bắt buộc, null = về mặc định)
      choose({ versionDate: '02/10/2026' }),
      choose({ periodMonth: '2026-13' }),
      choose({ periodMonth: '10/2026' }),
      choose({ factoryId: 0 }),
      choose({ factoryId: 'BD' }),
      choose({ effectiveDate: '2026/10/20' }),
      choose({ reason: 'x'.repeat(201) }),
      choose({ role: 'ADMIN' }), // trường lạ (forbidNonWhitelisted)
    ];
    for (const b of bad) {
      const res = await put(b).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
    }
    expect(forecasts.selections).toHaveLength(0);
  });

  it('tháng đã qua hoặc quá tháng sau → 400 (Q-070)', async () => {
    for (const periodMonth of ['2026-09', '2026-12']) {
      const res = await put(choose({ periodMonth })).expect(400);
      expect(JSON.stringify(res.body.error.details)).toContain('periodMonth');
    }
  });

  it('ngày hiệu lực sau ngày chốt mới nhất, ngoài tháng, hoặc sớm hơn lần chọn trước → 400', async () => {
    await put(choose({ effectiveDate: '2026-10-26' })).expect(400);
    await put(choose({ effectiveDate: '2026-09-30' })).expect(400);
    await put(choose({ effectiveDate: '2026-10-20' })).expect(200);
    await put(choose({ versionDate: '2026-10-16', effectiveDate: '2026-10-19' })).expect(400);
  });

  it('nhà máy không có → 404; version không có dòng của nhà máy trong tháng → 404', async () => {
    await put(choose({ factoryId: 999 })).expect(404);
    await put(choose({ factoryId: DN, versionDate: '2026-10-20' })).expect(404); // 20/10 chỉ là file riêng của BD
    expect(forecasts.selections).toHaveLength(0);
  });

  it('chưa nạp ngày chốt nào → 400', async () => {
    forecasts.latest = null;
    await put(choose()).expect(400);
  });
});

describe('AC-SUP-11.6: file có ngày bản sau ngày chốt mới nhất', () => {
  it('chọn → 409 (Q-074), không ghi gì', async () => {
    const res = await put({ periodMonth: '2026-11', factoryId: DN, versionDate: '2026-11-06' }).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(forecasts.selections).toHaveLength(0);
  });
});

describe('AC-SUP-11.1: GET /imports/forecast/selections (lịch sử chọn)', () => {
  it('mới nhất trước; lọc tháng, nhà máy; tìm; sắp xếp; phân trang', async () => {
    await put(choose({ effectiveDate: '2026-10-20' })).expect(200);
    await put(choose({ versionDate: '2026-10-16', effectiveDate: '2026-10-22' })).expect(200);
    await put({ periodMonth: '2026-10', factoryId: DN, versionDate: '2026-10-02' }).expect(200);

    const all = await http().get(`${SELECTIONS}?pageSize=all`).set(bearer('planner')).expect(200);
    expect(all.body.data.map((s: { factoryCode: string; effectiveDate: string }) => `${s.factoryCode}/${s.effectiveDate}`)).toEqual(['BD/2026-10-22', 'BD/2026-10-20', 'DN/2026-10-25']);
    expect(all.body.meta).toMatchObject({ pageSize: 'all', totalItems: 3 });

    const onlyBd = await http().get(`${SELECTIONS}?factoryId=${BD}&month=2026-10&pageSize=10`).set(bearer('planner')).expect(200);
    expect(onlyBd.body.data).toHaveLength(2);
    const search = await http().get(`${SELECTIONS}?search=dn&pageSize=all`).set(bearer('planner')).expect(200);
    expect(search.body.data).toHaveLength(1);
    const sorted = await http().get(`${SELECTIONS}?sort=effectiveDate&order=asc&pageSize=10`).set(bearer('planner')).expect(200);
    expect(sorted.body.data.map((s: { effectiveDate: string }) => s.effectiveDate)).toEqual(['2026-10-20', '2026-10-22', '2026-10-25']);
    const paged = await http().get(`${SELECTIONS}?pageSize=10&page=2`).set(bearer('planner')).expect(200);
    expect(paged.body.data).toHaveLength(0);
    expect(paged.body.meta).toMatchObject({ page: 2, totalItems: 3, totalPages: 1 });
  });

  it('tham số sai → 400', async () => {
    for (const q of ['sort=reason', 'month=2026-00', 'factoryId=-1']) await http().get(`${SELECTIONS}?${q}`).set(bearer('planner')).expect(400);
  });
});

describe('Swagger: ba route có trong tài liệu API (GV-12)', () => {
  it('khai báo đủ đường dẫn, quyền và lỗi', async () => {
    const spec = apiSpec<{ paths: Record<string, Record<string, { responses: Record<string, unknown> }>> }>(app);
    const paths = spec.paths;
    expect(Object.keys(paths[`/api/v1/imports/forecast/versions`].get.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '403']));
    expect(Object.keys(paths[`/api/v1/imports/forecast/selections`].get.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '403']));
    expect(Object.keys(paths[`/api/v1/imports/forecast/selection`].put.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '403', '404', '409']));
  });
});
