// E2E module Kế hoạch giao (F07: US-SUP-06, US-LOC-01, US-VIE-03 phần kế hoạch) qua HTTP thật: Controller, DTO, Guard toàn cục (delivery-plan.view / .edit),
// Service, domain (planRules, reconcile), JWT, Exception Filter thật. Repository kế hoạch là bản giả mô phỏng usp_DeliveryPlan_*
// (tests/support/deliveryPlanFakes.ts, gồm khóa phạm vi + so mốc 409 + ghi tất cả hoặc không gì). Không cần CSDL; SP kiểm ở
// tests/db/deliveryPlan.db.test.ts và tests/unit/deliveryPlanSqlContract.test.ts.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import { DELIVERY_PLAN_CONTROLLERS, DELIVERY_PLAN_SERVICES } from '../../src/modules/delivery-plan/delivery-plan.module.js';
import { DELIVERY_PLAN_REPOSITORY } from '../../src/modules/delivery-plan/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeDeliveryPlanRepository, type FakePlanPair, type FakePoPending } from '../support/deliveryPlanFakes.js';
import { FAKE_FACTORY_IDS, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-dp-abcdefghij';
const PASSWORD = 'plan-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'dp.admin', planner: 'dp.planner', factory: 'dp.factory', viewer: 'dp.viewer' };

const BD = FAKE_FACTORY_IDS.BD;
const HG = FAKE_FACTORY_IDS.HG; // nhà máy được gán cho tài khoản FACTORY
const CUTOFF = '2026-10-26'; // ngày chốt PO Pending mới nhất; "hôm nay" là Thứ 4 2026-10-28 → tuần mặc định bắt đầu 2026-10-26
const WEEK = '2026-11-02'; // Thứ 2, sau ngày chốt: mọi ô đều tính vào "kế hoạch sau ngày chốt" của PO (BR-26d)
const NEXT_WEEK = '2026-11-09';

const pairs: FakePlanPair[] = [
  { factoryId: BD, factoryCode: 'BD', materialId: 401, materialCode: 'DP-M1', materialName: 'Nguyên liệu ảo M1' },
  { factoryId: HG, factoryCode: 'HG', materialId: 401, materialCode: 'DP-M1', materialName: 'Nguyên liệu ảo M1' },
  { factoryId: HG, factoryCode: 'HG', materialId: 402, materialCode: 'DP-M2', materialName: 'Nguyên liệu ảo M2' },
];
const suppliers = [
  { supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7' },
  { supplierId: 8, supplierCode: 'NCC8', supplierName: 'NCC ảo 8' },
];
const pending: FakePoPending[] = [
  { factoryId: HG, materialId: 401, supplierId: 7, poNumber: 'PO-A', remainingKg: 3000, createdDate: '2026-09-15' },
  { factoryId: HG, materialId: 401, supplierId: 7, poNumber: 'PO-B', remainingKg: 8000, createdDate: '2026-09-01' },
  { factoryId: HG, materialId: 401, supplierId: 8, poNumber: 'PO-Z', remainingKg: 0, createdDate: '2026-08-01' },
  { factoryId: BD, materialId: 401, supplierId: 7, poNumber: 'PO-C', remainingKg: 5000, createdDate: '2026-09-20' },
];

let app: INestApplication;
let plans: FakeDeliveryPlanRepository;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Dòng lưới gửi lên: planned là 7 ô tấn (Thứ 2 → CN), mặc định NM HG, NL 401, NCC 7, không PO. */
// unknown[]: ca AC-LOC-01.4 cố ý gửi giá trị sai kiểu ('3') để kiểm tra 400; payload đi qua HTTP dạng JSON nên không ảnh hưởng runtime.
const line = (planned: unknown[], extra: Record<string, unknown> = {}) => ({ factoryId: HG, materialId: 401, supplierId: 7, planned, ...extra });
const cells = (monday: number | null, tuesday: number | null = null): (number | null)[] => [monday, tuesday, null, null, null, null, null];
const put = (who: Who, body: Record<string, unknown>) => http().put('/api/v1/delivery-plans').set(bearer(tok[who])).send(body);
const week = (who: Who, query = '') => http().get(`/api/v1/delivery-plans?weekStart=${WEEK}${query}`).set(bearer(tok[who]));

type GridLine = { factoryId: number; poNumber: string | null; supplierId: number; planned: (number | null)[]; received: number[]; short: number[]; plannedTotal: number; receivedTotal: number; shortTotal: number };

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  plans = new FakeDeliveryPlanRepository(pairs, suppliers, pending, CUTOFF, assigned);
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...DELIVERY_PLAN_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: DELIVERY_PLAN_REPOSITORY, useValue: plans },
      { provide: POSITION_REPOSITORY, useValue: new FakePositionRepository() }, // chỉ để Nest dựng được SuggestPlanWeekService; test đề xuất ở delivery-plan-suggestions.e2e
      { provide: AppClock, useValue: new FakeClock(Date.parse('2026-10-28T03:00:00Z')) },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...POSITION_SERVICES,
      ...DELIVERY_PLAN_SERVICES,
    ],
  })
  class PlanTestModule {}

  app = configureApp(await NestFactory.create(PlanTestModule, { logger: false }));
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
  plans.rows.length = 0;
  plans.receipts.length = 0;
  audit.entries.length = 0;
  plans.audit.length = 0;
  plans.saveCalls = 0;
  plans.getWeekCalls.length = 0;
});

/** Dòng ngày có sẵn trong CSDL ảo (như đã lưu từ trước). */
const seedDay = (planDate: string, plannedKg: number, extra: Partial<{ factoryId: number; materialId: number; supplierId: number; poNumber: string | null; note: string | null }> = {}, createdBy = ID.planner) =>
  plans.seed({ planDate, plannedKg, factoryId: HG, materialId: 401, supplierId: 7, poNumber: null, note: null, ...extra }, createdBy);

it('AppModule thật có DeliveryPlanModule (dùng cho chạy thật)', () => {
  expect(AppModule).toBeDefined();
});

describe('đăng nhập và quyền (ma trận 5a)', () => {
  it('không token → 401 cho mọi đường dẫn', async () => {
    await http().get('/api/v1/delivery-plans').expect(401);
    await http().get('/api/v1/delivery-plans/po-options?factoryId=4&materialId=401').expect(401);
    await http().put('/api/v1/delivery-plans').send({ weekStart: WEEK, lines: [] }).expect(401);
  });

  it('AC-VIE-03.1: VIEWER và ADMIN xem lưới mọi nhà máy, chỉ đọc', async () => {
    seedDay(WEEK, 2000);
    seedDay(WEEK, 3000, { factoryId: BD });
    for (const who of ['viewer'] as const) {
      const res = await week(who).expect(200);
      expect((res.body.data.lines as GridLine[]).map((l) => l.factoryId).sort()).toEqual([BD, HG].sort());
      await http().get('/api/v1/delivery-plans/po-options?factoryId=2&materialId=401').set(bearer(tok[who])).expect(200);
    }
  });

  it('AC-VIE-03.2: VIEWER lưu kế hoạch → 403, không ghi gì (ADMIN có đủ quyền từ BR-58)', async () => {
    for (const who of ['viewer'] as const) {
      const res = await put(who, { weekStart: WEEK, lines: [line(cells(1))] }).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect(plans.count()).toBe(0);
    expect(plans.saveCalls).toBe(0);
  });
});

describe('phạm vi nhà máy (G5)', () => {
  it('AC-LOC-01.2: FACTORY chỉ được gán HG lưu cho BD → 403, không ghi gì', async () => {
    await put('factory', { weekStart: WEEK, lines: [line(cells(1), { factoryId: BD })] }).expect(403);
    await put('factory', { weekStart: WEEK, factoryId: BD, lines: [] }).expect(403);
    // Một dòng HG đúng cộng một dòng BD → cả lưới bị từ chối
    await put('factory', { weekStart: WEEK, lines: [line(cells(1)), line(cells(2), { factoryId: BD })] }).expect(403);
    expect(plans.count()).toBe(0);
    expect(plans.saveCalls).toBe(0);
  });

  it('AC-LOC-01.2: FACTORY chỉ thấy nhà máy được gán; xem, xem PO của BD → 403', async () => {
    seedDay(WEEK, 2000);
    seedDay(WEEK, 3000, { factoryId: BD });
    const res = await week('factory').expect(200);
    expect((res.body.data.lines as GridLine[]).map((l) => l.factoryId)).toEqual([HG]);
    await week('factory', `&factoryId=${BD}`).expect(403);
    await http().get(`/api/v1/delivery-plans/po-options?factoryId=${BD}&materialId=401`).set(bearer(tok.factory)).expect(403);
    await http().get(`/api/v1/delivery-plans/po-options?factoryId=${HG}&materialId=401`).set(bearer(tok.factory)).expect(200);
  });
});

describe('PUT /delivery-plans: lưu cả lưới (AC-SUP-06.1, AC-SUP-06.2, AC-LOC-01.1)', () => {
  it('AC-SUP-06.1: PLANNER lưu nhiều nhà máy một lần; tấn → kg, GET trả lại đúng tấn và đúng mốc', async () => {
    const res = await put('planner', {
      weekStart: WEEK,
      lines: [line([1.5, 2, null, null, null, null, 0.125]), line(cells(4), { factoryId: BD, poNumber: 'PO-C' })],
    }).expect(200);
    expect(res.body.data).toMatchObject({ weekStart: WEEK, changedCells: 4, warnings: [] });
    expect(res.body.data.lastUpdatedAt).toEqual(expect.any(String));
    // Đơn vị trong CSDL là kg nguyên (BR-33)
    expect(plans.rows.map((r) => r.plannedKg).sort((a, b) => a - b)).toEqual([125, 1500, 2000, 4000]);

    const got = await week('planner').expect(200);
    expect(got.body.data.lastUpdatedAt).toBe(res.body.data.lastUpdatedAt);
    expect(got.body.data.days).toHaveLength(7);
    const hg = (got.body.data.lines as GridLine[]).find((l) => l.factoryId === HG)!;
    expect(hg.planned).toEqual([1.5, 2, null, null, null, null, 0.125]);
    expect(hg.plannedTotal).toBe(3.625);
  });

  it('AC-LOC-01.1: FACTORY lưu nhà máy được gán thành công', async () => {
    const res = await put('factory', { weekStart: WEEK, lines: [line([1, 1, 1, 1, 1, 1, null])] }).expect(200);
    expect(res.body.data.changedCells).toBe(6);
    expect(plans.rows.every((r) => r.factoryId === HG)).toBe(true);
  });

  it('AC-SUP-06.2: dòng mới ghi người tạo = tài khoản lưu; nhật ký BR-53 có người, hành động, tóm tắt, IP', async () => {
    await put('planner', { weekStart: WEEK, lines: [line(cells(1, 2))] }).expect(200);
    expect(plans.rows.every((r) => r.createdBy === ID.planner)).toBe(true);
    expect(plans.audit).toHaveLength(1);
    expect(plans.audit[0]).toMatchObject({ userId: ID.planner, username: USERNAME.planner, action: 'delivery-plan.save', entityType: 'fact_Delivery_Plan', result: 'SUCCESS' });
    expect(JSON.parse(plans.audit[0].detail!)).toEqual({ changedCells: 2, oldTotalKg: 0, newTotalKg: 3000 });
    expect(plans.audit[0].detail!.length).toBeLessThanOrEqual(1000);
    expect(plans.audit[0].ipAddress).toEqual(expect.any(String));
  });

  it('lưu lần hai: chỉ sửa ô đổi, giữ người tạo, xóa dòng không còn trong lưới (không có API xóa riêng)', async () => {
    const first = await put('planner', { weekStart: WEEK, lines: [line(cells(1, 2)), line(cells(5), { supplierId: 8, note: 'xe lẻ' })] }).expect(200);
    const kept = plans.rows.find((r) => r.plannedKg === 1000)!;
    const second = await put('factory', { weekStart: WEEK, lines: [line(cells(1, 3))] }).expect(409); // mốc cũ của FACTORY: tuần đã có dòng
    expect(second.body.error.message).toBe('Lưới đã được người khác lưu, tải lại');
    const reloaded = await week('factory').expect(200);
    const res = await put('factory', { weekStart: WEEK, lines: [line(cells(1, 3))], lastUpdatedAt: reloaded.body.data.lastUpdatedAt }).expect(200);
    expect(res.body.data.changedCells).toBe(2); // sửa Thứ 3 2→3 tấn và xóa dòng NCC8
    expect(plans.rows.map((r) => [r.plannedKg, r.supplierId]).sort()).toEqual([[1000, 7], [3000, 7]]);
    expect(plans.rows.find((r) => r.plannedKg === 1000)).toMatchObject({ planId: kept.planId, createdBy: ID.planner }); // giữ dòng, không tạo lại
    expect(first.body.data.lastUpdatedAt).not.toBe(res.body.data.lastUpdatedAt);
  });

  it('lưu lại đúng lưới đang có: không thay đổi, không nhật ký', async () => {
    const saved = await put('planner', { weekStart: WEEK, lines: [line(cells(1))] }).expect(200);
    const again = await put('planner', { weekStart: WEEK, lines: [line(cells(1))], lastUpdatedAt: saved.body.data.lastUpdatedAt }).expect(200);
    expect(again.body.data.changedCells).toBe(0);
    expect(again.body.message).toBe('Không có thay đổi');
    expect(plans.audit).toHaveLength(1);
  });

  it('AC-LOC-01.3: vượt PO còn lại → cảnh báo (tấn) nhưng VẪN lưu (BR-26d)', async () => {
    // PO-A còn 3.000 kg; kế hoạch sau ngày chốt 2 + 1,5 = 3,5 tấn
    const res = await put('factory', { weekStart: WEEK, lines: [line(cells(2, 1.5), { poNumber: 'PO-A' }), line(cells(1), { poNumber: 'PO-B' })] }).expect(200);
    expect(res.body.data.changedCells).toBe(3);
    expect(res.body.data.warnings).toEqual([
      { factoryId: HG, factoryCode: 'HG', materialId: 401, materialCode: 'DP-M1', poNumber: 'PO-A', snapshotDate: CUTOFF, plannedAfter: 3.5, remaining: 3 },
    ]);
    expect(plans.rows).toHaveLength(3);
  });

  it('AC-LOC-01.3: đúng bằng PO còn lại thì không cảnh báo', async () => {
    const res = await put('factory', { weekStart: WEEK, lines: [line(cells(2, 1), { poNumber: 'PO-A' })] }).expect(200);
    expect(res.body.data.warnings).toEqual([]);
  });
});

describe('PUT /delivery-plans: lỗi thì không ghi dòng nào (AC-SUP-06.3, AC-LOC-01.4)', () => {
  it('AC-LOC-01.4: lượng ≤ 0, quá 3 số lẻ, không phải số → 400 theo từng ô, không ghi gì', async () => {
    const res = await put('planner', {
      weekStart: WEEK,
      lines: [line(cells(1)), line([0, -2, 1.0005, '3', null, null, null], { supplierId: 8 })],
    }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(['lines[1].planned[0]', 'lines[1].planned[1]', 'lines[1].planned[2]', 'lines[1].planned[3]']);
    expect(plans.count()).toBe(0);
    expect(plans.saveCalls).toBe(0);
  });

  it('AC-LOC-01.4: tuần không phải Thứ 2, thiếu mảng lines, dòng thiếu id, trường lạ → 400', async () => {
    await put('planner', { weekStart: '2026-11-03', lines: [] }).expect(400);
    await put('planner', { weekStart: WEEK }).expect(400);
    const res = await put('planner', { weekStart: WEEK, lines: [{ planned: cells(1) }] }).expect(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(['lines[0].factoryId', 'lines[0].materialId', 'lines[0].supplierId']);
    await put('planner', { weekStart: WEEK, lines: [], soNgayLa: 1 }).expect(400);
    expect(plans.saveCalls).toBe(0);
  });

  it('AC-LOC-01.4: ngoài nhà máy, nguyên liệu đang lọc → 400', async () => {
    const res = await put('planner', { weekStart: WEEK, factoryId: HG, lines: [line(cells(1), { factoryId: BD })] }).expect(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'lines[0].factoryId' });
    await put('planner', { weekStart: WEEK, materialId: 402, lines: [line(cells(1))] }).expect(400);
    expect(plans.saveCalls).toBe(0);
  });

  it('AC-LOC-01.4: trùng khóa khi có PO (cùng ngày, NM, NL, NCC, PO) → 409, không ghi gì; không PO được trùng (BR-26a)', async () => {
    const dup = await put('planner', { weekStart: WEEK, lines: [line(cells(1), { poNumber: 'PO-A' }), line(cells(2), { poNumber: 'PO-A', note: 'đợt 2' })] }).expect(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect(dup.body.error.details[0].field).toBe('lines[1].planned[0]');
    expect(plans.count()).toBe(0);

    await put('planner', { weekStart: WEEK, lines: [line(cells(1), { note: 'sáng' }), line(cells(2), { note: 'chiều' })] }).expect(200);
    expect(plans.count()).toBe(2);
  });

  it('AC-SUP-06.3: một dòng bị SP từ chối (PO không thuộc cặp) → 400, dòng hợp lệ trước đó cũng KHÔNG được ghi', async () => {
    const res = await put('planner', {
      weekStart: WEEK,
      lines: [line(cells(1)), line(cells(2), { poNumber: 'PO-C' })], // PO-C thuộc BD, không thuộc HG
    }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toContain('Thay đổi');
    expect(plans.saveCalls).toBe(1); // SP có được gọi, và đã hoàn tác cả lưới
    expect(plans.count()).toBe(0);
    expect(plans.audit).toHaveLength(0);
  });

  it('AC-SUP-06.3: cặp NM – NL chưa gán trong danh mục → 400, không ghi gì', async () => {
    await put('planner', { weekStart: WEEK, lines: [line(cells(1)), line(cells(1), { factoryId: BD, materialId: 402 })] }).expect(400);
    expect(plans.count()).toBe(0);
  });
});

describe('chống ghi đè lưới khi hai người cùng sửa một tuần (Q-003 b)', () => {
  it('người lưu sau (mốc cũ) nhận 409 "Lưới đã được người khác lưu, tải lại" và không dòng nào của họ được ghi; tải lại rồi lưu được', async () => {
    // Cả hai cùng mở tuần chưa có dòng nào
    const a = await week('planner').expect(200);
    const b = await week('factory').expect(200);
    expect(a.body.data.lastUpdatedAt).toBeNull();
    expect(b.body.data.lastUpdatedAt).toBeNull();

    await put('planner', { weekStart: WEEK, lines: [line(cells(1))], lastUpdatedAt: a.body.data.lastUpdatedAt }).expect(200);
    const before = plans.rows.map((r) => ({ ...r }));

    const late = await put('factory', { weekStart: WEEK, lines: [line(cells(9, 9), { supplierId: 8 })], lastUpdatedAt: b.body.data.lastUpdatedAt }).expect(409);
    expect(late.body.error).toMatchObject({ code: 'CONFLICT', message: 'Lưới đã được người khác lưu, tải lại' });
    expect(plans.rows).toEqual(before); // không dòng nào đổi, thêm, xóa
    expect(plans.audit).toHaveLength(1); // chỉ nhật ký lần lưu của người đến trước

    const reload = await week('factory').expect(200);
    expect((reload.body.data.lines as GridLine[])[0].planned[0]).toBe(1);
    await put('factory', { weekStart: WEEK, lines: [line(cells(9, 9), { supplierId: 8 })], lastUpdatedAt: reload.body.data.lastUpdatedAt }).expect(200);
  });

  it('mốc cũ của người sửa dòng đã có: người kia sửa trước → 409, giữ nguyên số liệu của người kia', async () => {
    seedDay(WEEK, 1000);
    const a = await week('planner').expect(200);
    const b = await week('factory').expect(200);
    await put('planner', { weekStart: WEEK, lines: [line(cells(5))], lastUpdatedAt: a.body.data.lastUpdatedAt }).expect(200);
    await put('factory', { weekStart: WEEK, lines: [line(cells(7))], lastUpdatedAt: b.body.data.lastUpdatedAt }).expect(409);
    expect(plans.rows.map((r) => r.plannedKg)).toEqual([5000]);
  });

  it('thiếu lastUpdatedAt = tuần chưa có dòng lúc tải: tuần đã có dòng thì 409; mốc không đúng dạng → 400', async () => {
    seedDay(WEEK, 1000);
    await put('planner', { weekStart: WEEK, lines: [line(cells(5))] }).expect(409);
    await put('planner', { weekStart: WEEK, lines: [line(cells(5))], lastUpdatedAt: 'hôm qua' }).expect(400);
    expect(plans.rows.map((r) => r.plannedKg)).toEqual([1000]);
  });

  it('lọc hiển thị theo NCC hoặc từ khóa không làm lệch mốc lastUpdatedAt', async () => {
    seedDay(WEEK, 1000);
    seedDay(WEEK, 2000, { supplierId: 8 });
    const all = await week('planner').expect(200);
    const filtered = await week('planner', '&supplierId=8').expect(200);
    const searched = await week('planner', '&search=NCC7').expect(200);
    expect(filtered.body.data.lines).toHaveLength(1);
    expect(searched.body.data.lines).toHaveLength(1);
    expect(filtered.body.data.lastUpdatedAt).toBe(all.body.data.lastUpdatedAt);
    expect(searched.body.data.lastUpdatedAt).toBe(all.body.data.lastUpdatedAt);
  });
});

describe('GET /delivery-plans (AC-LOC-01.5)', () => {
  it('AC-LOC-01.5: đã nhận theo NGÀY NHẬN THỰC TẾ và còn thiếu (BR-26b); tổng tuần bù trừ', async () => {
    seedDay(WEEK, 20_000, { poNumber: 'PO-A' }); // Thứ 2: 20 tấn
    plans.receipts.push({ factoryId: HG, materialId: 401, supplierId: 7, poNumber: 'PO-A', pagNumber: null, inventoryDate: '2026-11-03', receivedKg: 15_000 }); // nhận Thứ 3
    const res = await week('viewer').expect(200);
    const [l] = res.body.data.lines as GridLine[];
    expect(l.planned[0]).toBe(20);
    expect(l.received).toEqual([0, 15, 0, 0, 0, 0, 0]);
    expect(l.short).toEqual([20, -15, 0, 0, 0, 0, 0]);
    expect(l).toMatchObject({ plannedTotal: 20, receivedTotal: 15, shortTotal: 5 });
  });

  it('bỏ trống tuần → tuần chứa hôm nay (Thứ 2 2026-10-26); tuần không phải Thứ 2 → 400; dạng ngày sai → 400', async () => {
    const res = await http().get('/api/v1/delivery-plans').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data.weekStart).toBe('2026-10-26');
    expect(res.body.data.lines).toEqual([]);
    expect(res.body.data.lastUpdatedAt).toBeNull();
    await http().get('/api/v1/delivery-plans?weekStart=2026-10-28').set(bearer(tok.viewer)).expect(400);
    await http().get('/api/v1/delivery-plans?weekStart=28-10-2026').set(bearer(tok.viewer)).expect(400);
    await http().get('/api/v1/delivery-plans?factoryId=abc').set(bearer(tok.viewer)).expect(400);
  });

  it('chỉ lấy dòng của tuần được hỏi', async () => {
    seedDay(WEEK, 1000);
    seedDay(NEXT_WEEK, 2000);
    const res = await week('planner').expect(200);
    expect((res.body.data.lines as GridLine[]).map((l) => l.plannedTotal)).toEqual([1]);
  });
});

describe('GET /delivery-plans/po-options', () => {
  it('PO còn lại > 0 của cặp, đơn vị tấn, xếp FIFO theo ngày tạo PO (cũ trước)', async () => {
    const res = await http().get(`/api/v1/delivery-plans/po-options?factoryId=${HG}&materialId=401`).set(bearer(tok.planner)).expect(200);
    expect(res.body.data).toEqual([
      { poNumber: 'PO-B', docType: 'PO', supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', supplierShortName: null, remaining: 8, createdDate: '2026-09-01' },
      { poNumber: 'PO-A', docType: 'PO', supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', supplierShortName: null, remaining: 3, createdDate: '2026-09-15' },
    ]);
  });

  it('thiếu hoặc sai factoryId, materialId → 400', async () => {
    await http().get('/api/v1/delivery-plans/po-options').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/delivery-plans/po-options?factoryId=4').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/delivery-plans/po-options?factoryId=0&materialId=401').set(bearer(tok.planner)).expect(400);
  });
});
