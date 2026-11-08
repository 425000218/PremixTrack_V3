// E2E module Nhu cầu sửa tay (F04b: US-LOC-03, US-VIE-02 phần ghi, US-POS-02) qua HTTP thật: Controller, DTO, Guard toàn cục
// (position.view / demand-override.edit), Service, domain/overrideRules, JWT, Exception Filter thật. Repository nhu cầu là bản giả mô phỏng
// usp_DemandOverride_* (bảng chỉ thêm dòng); repository vị thế bọc bản giả để DOI, mức đổi sau khi lưu qua calculatePosition thật.
// Không cần CSDL; SP kiểm ở tests/db/demandOverride.db.test.ts và tests/unit/demandOverrideSqlContract.test.ts.
// Ngày chốt mới nhất = FAKE_C = 2026-10-05, nên tháng sửa được là 10/2026 và 11/2026.
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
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
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { DEMAND_OVERRIDE_CONTROLLERS, DEMAND_OVERRIDE_SERVICES } from '../../src/modules/demand-override/demand-override.module.js';
import { DEMAND_OVERRIDE_REPOSITORY } from '../../src/modules/demand-override/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_CONTROLLERS, POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeDemandOverrideRepository, OverlayDemandPositionRepository, type FakeOverridePair } from '../support/demandOverrideFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-dov-abcdef';
const PASSWORD = 'override-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'dov.admin', planner: 'dov.planner', factory: 'dov.factory', viewer: 'dov.viewer' };

let app: INestApplication;
let overrides: FakeDemandOverrideRepository;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const allPairs: FakeOverridePair[] = fixturePairs().map((p) => ({
  factoryId: p.factoryId,
  factoryCode: p.factoryCode,
  materialId: p.materialId,
  materialCode: p.materialCode,
  materialName: p.materialName,
}));
const pairOf = (factoryCode: string, materialCode: string) => allPairs.find((p) => p.factoryCode === factoryCode && p.materialCode === materialCode)!;
/** BD / 3400701: SOH 2.044 kg, dự báo cho chuẩn 22,61 kg/ngày, thực tế 18,4 kg/ngày: DOI 90,4 → OVERSTOCK. Nhà máy BD KHÔNG thuộc tài khoản FACTORY. */
const BD = pairOf('BD', '3400701');
/** HG / 3302060: nhà máy HG của tài khoản FACTORY. */
const HG = pairOf('HG', '3302060');
/** Cặp có trong danh mục giả nhưng đã ngừng dùng. */
const STOPPED = { factoryId: 3, factoryCode: 'VL2', materialId: 777, materialCode: 'NGUNG', materialName: 'Nguyên liệu đã ngừng', active: false } satisfies FakeOverridePair;

const body = (pair: { factoryId: number; materialId: number }, demandKg: number | null, extra: Record<string, unknown> = {}) => ({
  factoryId: pair.factoryId,
  materialId: pair.materialId,
  periodMonth: '2026-10',
  demandKg,
  reason: 'Tăng ca đột xuất',
  ...extra,
});

type PositionRow = {
  factoryCode: string;
  materialCode: string;
  demandOverrideKg: number | null;
  demandMonthKg: number | null;
  doi: number | null;
  level: string;
  dataWarnings: string[];
  usageDeviation: { direction: string; percent: number } | null;
};
async function positionOf(who: Who, pair: FakeOverridePair): Promise<PositionRow> {
  const res = await http().get('/api/v1/position?pageSize=all').set(bearer(tok[who])).expect(200);
  return (res.body.data as PositionRow[]).find((r) => r.factoryCode === pair.factoryCode && r.materialCode === pair.materialCode)!;
}

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    // Tài khoản FACTORY được gán nhà máy HG.
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  overrides = new FakeDemandOverrideRepository([...allPairs, STOPPED], FAKE_C, assigned);
  // Dữ liệu có sẵn: HG đã được sửa 3.000 kg (từ 02/10) rồi 3.500 kg (từ 04/10); BD/2300138 một dòng của tháng trước (chỉ xem).
  overrides.seed(HG, '2026-10-01', '2026-10-02', 3000, 'Bảo trì dây chuyền');
  overrides.seed(HG, '2026-10-01', '2026-10-04', 3500, 'Đơn hàng gấp');
  overrides.seed(pairOf('DN', '3400501'), '2026-09-01', '2026-09-10', 800, 'Tháng cũ');

  const positions = new OverlayDemandPositionRepository(new FakePositionRepository(undefined, undefined, assigned), overrides);
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...DEMAND_OVERRIDE_CONTROLLERS, ...POSITION_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: DEMAND_OVERRIDE_REPOSITORY, useValue: overrides },
      { provide: POSITION_REPOSITORY, useValue: positions },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...DEMAND_OVERRIDE_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class DemandOverrideTestModule {}

  app = configureApp(await NestFactory.create(DemandOverrideTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('đăng nhập và quyền', () => {
  it('AC-LOC-03.5: không token → 401 cho danh sách, lịch sử, sửa', async () => {
    await http().get('/api/v1/demand-overrides').expect(401);
    await http().get(`/api/v1/demand-overrides/history?factoryId=${HG.factoryId}&materialId=${HG.materialId}`).expect(401);
    await http().post('/api/v1/demand-overrides').send(body(HG, 100)).expect(401);
  });

  it('AC-VIE-02.2: VIEWER sửa nhu cầu → 403 và không có dòng mới; xem được lịch sử và danh sách', async () => {
    const before = overrides.rows.length;
    const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.viewer)).send(body(HG, 100)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(overrides.rows).toHaveLength(before);
    expect(overrides.createCalls).toBe(0);
    await http().get('/api/v1/demand-overrides').set(bearer(tok.viewer)).expect(200);
    await http().get(`/api/v1/demand-overrides/history?factoryId=${HG.factoryId}&materialId=${HG.materialId}`).set(bearer(tok.viewer)).expect(200);
  });

  it('AC-LOC-03.5: VIEWER không có demand-override.edit → 403, nhưng xem được (ADMIN có đủ quyền từ BR-58)', async () => {
    await http().post('/api/v1/demand-overrides').set(bearer(tok.viewer)).send(body(HG, 100)).expect(403);
    expect(overrides.createCalls).toBe(0);
    await http().get('/api/v1/demand-overrides').set(bearer(tok.viewer)).expect(200);
  });
});

describe('GET /demand-overrides (US-LOC-03, US-VIE-02)', () => {
  it('AC-VIE-02.1: VIEWER thấy dòng của mọi nhà máy kèm meta; mỗi lần sửa là một dòng', async () => {
    const res = await http().get('/api/v1/demand-overrides?pageSize=all').set(bearer(tok.viewer)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 3, totalPages: 1 });
    expect(new Set((res.body.data as { factoryCode: string }[]).map((r) => r.factoryCode))).toEqual(new Set(['HG', 'DN']));
  });

  it('AC-LOC-03.5: FACTORY (HG) chỉ thấy dòng của HG; lọc nhà máy khác → 403', async () => {
    const res = await http().get('/api/v1/demand-overrides?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect((res.body.data as { factoryCode: string }[]).map((r) => r.factoryCode)).toEqual(['HG', 'HG']);
    expect(res.body.meta.totalItems).toBe(2);
    const other = await http().get(`/api/v1/demand-overrides?factoryId=${BD.factoryId}`).set(bearer(tok.factory)).expect(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
  });

  it('lọc tháng, tìm mã NL và lý do, sắp xếp, phân trang Tất cả / 50 / 20 / 10', async () => {
    const september = await http().get('/api/v1/demand-overrides?month=2026-09&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((september.body.data as { reason: string }[]).map((r) => r.reason)).toEqual(['Tháng cũ']);
    const byReason = await http().get('/api/v1/demand-overrides?search=g%E1%BA%A5p&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((byReason.body.data as { reason: string }[]).map((r) => r.reason)).toEqual(['Đơn hàng gấp']);
    const byCode = await http().get(`/api/v1/demand-overrides?search=${HG.materialCode}&pageSize=all`).set(bearer(tok.planner)).expect(200);
    expect(byCode.body.data).toHaveLength(2);
    const sorted = await http().get('/api/v1/demand-overrides?sort=demandKg&order=desc&pageSize=10').set(bearer(tok.planner)).expect(200);
    expect((sorted.body.data as { demandKg: number }[]).map((r) => r.demandKg)).toEqual([3500, 3000, 800]);
    for (const size of ['50', '20', '10'] as const) {
      const page = await http().get(`/api/v1/demand-overrides?pageSize=${size}`).set(bearer(tok.planner)).expect(200);
      expect(page.body.meta).toEqual({ page: 1, pageSize: Number(size), totalItems: 3, totalPages: 1 });
    }
  });

  it.each(['pageSize=7', 'sort=mo-ta', 'month=10/2026', 'factoryId=abc', 'order=len'])('tham số sai → 400: %s', async (q) => {
    const res = await http().get(`/api/v1/demand-overrides?${q}`).set(bearer(tok.planner)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /demand-overrides/history (AC-LOC-03.4)', () => {
  it('AC-LOC-03.4: lịch sử HG gồm 2 dòng, dòng mới nhất của tháng được đánh dấu; tháng sửa được 10/2026 và 11/2026', async () => {
    const res = await http().get(`/api/v1/demand-overrides/history?factoryId=${HG.factoryId}&materialId=${HG.materialId}`).set(bearer(tok.factory)).expect(200);
    const h = res.body.data as {
      latestSnapshotDate: string;
      items: { demandKg: number; isLatestOfMonth: boolean }[];
      editableMonths: { periodMonth: string; defaultEffectiveDate: string; minEffectiveDate: string; hasActiveOverride: boolean; current: { demandKg: number } | null }[];
    };
    expect(h.latestSnapshotDate).toBe(FAKE_C);
    expect(h.items.map((i) => [i.demandKg, i.isLatestOfMonth])).toEqual([[3500, true], [3000, false]]);
    expect(h.editableMonths.map((m) => m.periodMonth)).toEqual(['2026-10-01', '2026-11-01']);
    expect(h.editableMonths[0]).toMatchObject({ defaultEffectiveDate: '2026-10-05', minEffectiveDate: '2026-10-04', hasActiveOverride: true });
    expect(h.editableMonths[0].current?.demandKg).toBe(3500);
    expect(h.editableMonths[1]).toMatchObject({ defaultEffectiveDate: '2026-11-01', minEffectiveDate: '2026-11-01', hasActiveOverride: false, current: null });
  });

  it('AC-LOC-03.5: FACTORY xem lịch sử nhà máy ngoài phạm vi → 403', async () => {
    await http().get(`/api/v1/demand-overrides/history?factoryId=${BD.factoryId}&materialId=${BD.materialId}`).set(bearer(tok.factory)).expect(403);
  });

  it('cặp không có → 404; thiếu tham số → 400', async () => {
    const missing = await http().get('/api/v1/demand-overrides/history?factoryId=1&materialId=99999').set(bearer(tok.planner)).expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    await http().get('/api/v1/demand-overrides/history?factoryId=1').set(bearer(tok.planner)).expect(400);
  });
});

describe('POST /demand-overrides — sửa, bỏ nhu cầu tháng (AC-LOC-03.1 → .5)', () => {
  it('AC-LOC-03.5: FACTORY sửa nhà máy ngoài phạm vi → 403, không có dòng mới', async () => {
    const before = overrides.createCalls;
    const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.factory)).send(body(BD, 10_000)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(overrides.createCalls).toBe(before);
  });

  it('AC-LOC-03.2: kg âm → 400 "Nhu cầu..." trên demandKg, không ghi', async () => {
    const before = overrides.createCalls;
    const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, -1)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'demandKg' })]);
    expect(overrides.createCalls).toBe(before);
  });

  it('AC-LOC-03.3: thiếu lý do hoặc lý do toàn khoảng trắng → 400 trên reason, không ghi', async () => {
    const before = overrides.createCalls;
    const { reason: _omit, ...noReason } = body(BD, 10_000);
    const missing = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(noReason).expect(400);
    expect(missing.body.error.details).toEqual([expect.objectContaining({ field: 'reason' })]);
    await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, 10_000, { reason: '   ' })).expect(400);
    expect(overrides.createCalls).toBe(before);
  });

  it('thiếu demandKg hoặc trường lạ → 400 (phải gửi null mới là bỏ sửa tay)', async () => {
    const { demandKg: _omit, ...noKg } = body(BD, 1);
    await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(noKg).expect(400);
    await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send({ ...body(BD, 1), thua: 1 }).expect(400);
  });

  it('tháng không sửa được (09/2026, 12/2026) và ngày áp dụng sau ngày chốt mới nhất → 400', async () => {
    for (const extra of [{ periodMonth: '2026-09' }, { periodMonth: '2026-12' }, { effectiveDate: '2026-10-06' }, { periodMonth: '2026-11', effectiveDate: '2026-11-03' }]) {
      const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, 5000, extra)).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(overrides.createCalls).toBe(0);
  });

  it('nhà máy, nguyên liệu đã ngừng dùng → 400; cặp không có → 404', async () => {
    const stopped = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(STOPPED, 5000)).expect(400);
    expect(stopped.body.error.code).toBe('VALIDATION_ERROR');
    const unknown = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body({ factoryId: 1, materialId: 99999 }, 5000)).expect(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });

  it('bỏ sửa tay khi tháng chưa có số sửa tay → 409, không ghi', async () => {
    const before = overrides.createCalls;
    const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, null)).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(overrides.createCalls).toBe(before);
  });

  it('AC-LOC-03.1 + AC-LOC-03.4 + AC-POS-02.4: PLANNER sửa 10.000 kg → 201, DOI tính lại (2.044 ÷ 357,14 = 5,7 → NGUY CẤP), có cờ nhu cầu sửa tay; bỏ sửa tay là dòng mới, DOI trở lại 90,4', async () => {
    const before = await positionOf('planner', BD);
    expect(before).toMatchObject({ demandOverrideKg: null, doi: 90.4, level: 'OVERSTOCK' });
    expect(before.dataWarnings).not.toContain('DEMAND_OVERRIDE');

    const created = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, 10_000)).expect(201);
    expect(created.body.message).toBe('Đã lưu nhu cầu sửa tay');
    expect(created.body.data).toMatchObject({
      factoryId: BD.factoryId,
      materialId: BD.materialId,
      periodMonth: '2026-10-01',
      effectiveDate: FAKE_C, // mặc định = ngày chốt mới nhất (BR-05b)
      demandKg: 10_000,
      reason: 'Tăng ca đột xuất',
      createdByName: USERNAME.planner,
      isLatestOfMonth: true,
    });
    const firstId = created.body.data.overrideId as number;

    const after = await positionOf('planner', BD);
    // Chuẩn 10.000 ÷ 28 = 357,14 kg/ngày > thực tế 18,4 → DOI = 2.044 ÷ 357,14 = 5,72 → 5,7; < Critical 7 → NGUY CẤP.
    expect(after).toMatchObject({ demandOverrideKg: 10_000, demandMonthKg: 10_000, doi: 5.7, level: 'CRITICAL' });
    expect(after.dataWarnings).toContain('DEMAND_OVERRIDE');
    // BR-51: thực tế 92 ÷ 5 = 18,4 so với chuẩn 357,14 → giảm 94,8 %.
    expect(after.dataWarnings).toContain('USAGE_DEVIATION');
    expect(after.usageDeviation).toEqual({ direction: 'DOWN', percent: 94.8 });

    // Bỏ sửa tay (cùng ngày chốt): một dòng MỚI, dòng cũ không đổi.
    const snapshotOfFirst = JSON.stringify(overrides.rows.find((r) => r.overrideId === firstId));
    const cleared = await http().post('/api/v1/demand-overrides').set(bearer(tok.planner)).send(body(BD, null, { reason: 'Dùng Forecast mới' })).expect(201);
    expect(cleared.body.message).toBe('Đã bỏ nhu cầu sửa tay');
    expect(cleared.body.data.overrideId).toBeGreaterThan(firstId);
    expect(cleared.body.data).toMatchObject({ demandKg: null, effectiveDate: FAKE_C });
    expect(JSON.stringify(overrides.rows.find((r) => r.overrideId === firstId))).toBe(snapshotOfFirst);

    const restored = await positionOf('planner', BD);
    expect(restored).toMatchObject({ demandOverrideKg: null, doi: 90.4, level: 'OVERSTOCK' });
    expect(restored.dataWarnings).not.toContain('DEMAND_OVERRIDE');

    // Lịch sử: 2 dòng, dòng "bỏ" là dòng mới nhất của tháng.
    const history = await http().get(`/api/v1/demand-overrides/history?factoryId=${BD.factoryId}&materialId=${BD.materialId}`).set(bearer(tok.planner)).expect(200);
    expect((history.body.data.items as { demandKg: number | null; isLatestOfMonth: boolean }[]).map((i) => [i.demandKg, i.isLatestOfMonth])).toEqual([[null, true], [10_000, false]]);
    expect(history.body.data.editableMonths[0]).toMatchObject({ hasActiveOverride: false });
  });

  it('AC-LOC-03.4: nhật ký ghi giá trị cũ / mới theo BR-53 ({"old":…,"new":…}, tên trường theo cột), người sửa và IP', () => {
    const entries = overrides.audit;
    expect(entries.map((e) => e.action)).toEqual(['demand-override.create', 'demand-override.create']);
    expect(JSON.parse(entries[0].detail!)).toEqual({
      old: null,
      new: { periodMonth: '2026-10-01', effectiveDate: FAKE_C, demandQtyKg: 10_000, reason: 'Tăng ca đột xuất' },
    });
    expect(JSON.parse(entries[1].detail!)).toEqual({
      old: { periodMonth: '2026-10-01', effectiveDate: FAKE_C, demandQtyKg: 10_000, reason: 'Tăng ca đột xuất' },
      new: { periodMonth: '2026-10-01', effectiveDate: FAKE_C, demandQtyKg: null, reason: 'Dùng Forecast mới' },
    });
    expect(entries[0]).toMatchObject({ userId: ID.planner, username: USERNAME.planner, entityType: 'fact_Demand_Override', result: 'SUCCESS' });
  });

  it('AC-LOC-03.1: FACTORY sửa nhà máy mình được gán (HG) → 201; ngày áp dụng chọn trong khoảng cho phép; tháng sau mặc định ngày 1', async () => {
    const created = await http().post('/api/v1/demand-overrides').set(bearer(tok.factory)).send(body(HG, 4000, { effectiveDate: '2026-10-05' })).expect(201);
    expect(created.body.data).toMatchObject({ demandKg: 4000, effectiveDate: '2026-10-05', createdByName: USERNAME.factory, isLatestOfMonth: true });
    const november = await http().post('/api/v1/demand-overrides').set(bearer(tok.factory)).send(body(HG, 4200, { periodMonth: '2026-11' })).expect(201);
    expect(november.body.data).toMatchObject({ periodMonth: '2026-11-01', effectiveDate: '2026-11-01', demandKg: 4200 });
  });

  it('AC-LOC-03.4: ngày áp dụng sớm hơn lần sửa gần nhất của tháng (HG đã có 05/10) → 400', async () => {
    const res = await http().post('/api/v1/demand-overrides').set(bearer(tok.factory)).send(body(HG, 4100, { effectiveDate: '2026-10-03' })).expect(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'effectiveDate' })]);
  });
});

describe('cờ bản 3 trên bảng vị thế (AC-POS-02.3, AC-POS-02.4)', () => {
  it('AC-POS-02.4: lọc theo cờ REORDER_NEEDED, USAGE_DEVIATION; mỗi cờ chỉ ra đúng cặp tính tay', async () => {
    const reorder = await http().get('/api/v1/position?flag=REORDER_NEEDED&pageSize=all').set(bearer(tok.viewer)).expect(200);
    expect((reorder.body.data as PositionRow[]).map((r) => `${r.factoryCode}/${r.materialCode}`).sort()).toEqual(['DN/2300138', 'VL2/2300138']);
    const deviation = await http().get('/api/v1/position?flag=USAGE_DEVIATION&pageSize=all').set(bearer(tok.viewer)).expect(200);
    const rows = deviation.body.data as PositionRow[];
    expect(rows.every((r) => r.usageDeviation !== null)).toBe(true);
    const hg = rows.find((r) => r.factoryCode === 'HG' && r.materialCode === '3400225');
    expect(hg?.usageDeviation).toEqual({ direction: 'UP', percent: 47.2 }); // 616 ÷ 5 = 123,2 so với 83,71
    await http().get('/api/v1/position?flag=KHONG_CO').set(bearer(tok.viewer)).expect(400);
  });

  it('AC-POS-02.4: chưa nạp Movement đủ N ngày nên chưa có cặp nào UNUSED_STOCK (BR-49 "chưa đủ dữ liệu")', async () => {
    const res = await http().get('/api/v1/position?flag=UNUSED_STOCK&pageSize=all').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data).toEqual([]);
  });

  it('AC-POS-02.3: chi tiết cặp có PO trễ hạn nhận trả cờ PO_LATE_RECEIPT kèm tuổi (BR-19c) — không đổi', async () => {
    const res = await http().get('/api/v1/position?flag=PO_LATE_RECEIPT&pageSize=all').set(bearer(tok.viewer)).expect(200);
    for (const r of res.body.data as (PositionRow & { poLateAge: unknown })[]) expect(r.poLateAge).not.toBeNull();
  });
});

describe('Swagger', () => {
  it('có 3 endpoint /demand-overrides', async () => {
    const res = { body: apiSpec(app) as { paths: Record<string, Record<string, unknown>> } };
    const paths = Object.keys(res.body.paths as object);
    expect(paths).toEqual(expect.arrayContaining(['/api/v1/demand-overrides', '/api/v1/demand-overrides/history']));
    expect(Object.keys(res.body.paths['/api/v1/demand-overrides'])).toEqual(expect.arrayContaining(['get', 'post']));
  });

  it('ứng dụng thật (AppModule) đăng ký module Nhu cầu sửa tay', () => {
    expect(Reflect.getMetadata('imports', AppModule).map((m: { name: string }) => m.name)).toContain('DemandOverrideModule');
  });
});
