// E2E nút "Đề xuất" của lưới Kế hoạch giao (F04c, bước 13: US-SUP-05, AC-SUP-05.1 → .3; BR-36 → BR-36c) qua HTTP thật:
// Controller, DTO, Guard (delivery-plan.edit), Service, domain suggestDeliveries, Exception Filter thật. Dữ liệu vị thế là bản giả
// (tests/support/positionFakes.ts); không cần CSDL. Đề xuất CHỈ ĐỌC: bản giả không có phương thức ghi, test còn kiểm số lần nạp.
// Tiêu hao d = 100 kg/ngày (dự báo 100 × 28), số ngày an toàn 7 → L = 700 kg, hàng bao 25 kg, N chung 7 → một chuyến U = 700 kg.
// Ngày chốt C = 05/10/2026 (Thứ 2); "hôm nay" = C. Tuần xem 05/10 → 11/10 (E = 06/10, H = Chủ nhật 11/10).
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
import { POSITION_REPOSITORY, type PositionPairData, type PositionRepository } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeDeliveryPlanRepository } from '../support/deliveryPlanFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-sg-abcdefghij';
const PASSWORD = 'sug-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'sg.admin', planner: 'sg.planner', factory: 'sg.factory', viewer: 'sg.viewer' };

const BD = FAKE_FACTORY_IDS.BD;
const HG = FAKE_FACTORY_IDS.HG; // nhà máy được gán cho tài khoản FACTORY
const WEEK = '2026-10-05';
const PAST_WEEK = '2026-09-28';
const DAILY_100_FORECAST = 100 * FAKE_CONFIG.standardMonthDays;

const base = fixturePairs()[0];
function craft(factoryCode: string, materialId: number, materialCode: string, sohKg: number, extra: Partial<PositionPairData> = {}): PositionPairData {
  return {
    ...base,
    factoryId: FAKE_FACTORY_IDS[factoryCode],
    factoryCode,
    factoryName: `Nhà máy ${factoryCode}`,
    materialId,
    materialCode,
    materialName: `Nguyên liệu ảo ${materialCode}`,
    sohKg,
    forecastMonthKg: DAILY_100_FORECAST,
    demandOverrides: [],
    override: null,
    wipIssueHistory: [],
    blocks: [],
    transit: [],
    purchaseOrders: [],
    receiptsAfter: [],
    deliveryPlans: [],
    lastSupplier: null,
    ...extra,
  };
}
const po = (poNumber: string, remainingKg: number, createdDate = '2026-09-01') => ({ poNumber, remainingKg, createdDate, supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', lineStatus: 'Open Order' });

// P_FULL: PO dư; P_NO_PO: không PO (thiếu nguồn ngay); P_OK: tồn dồi dào (không đề xuất); P_BD: nhà máy BD (ngoài phạm vi FACTORY HG)
const P_FULL = craft('HG', 501, 'SG-FULL', 690, { purchaseOrders: [po('PO-FULL', 50_000)] });
const P_NO_PO = craft('HG', 502, 'SG-NOPO', 690);
const P_OK = craft('HG', 503, 'SG-OK', 100_000, { purchaseOrders: [po('PO-OK', 10_000)] });
const P_BD = craft('BD', 504, 'SG-BD', 690, { purchaseOrders: [po('PO-BD', 50_000)] });
const ALL = [P_FULL, P_NO_PO, P_OK, P_BD];

let app: INestApplication;
let positions: PositionRepository;
let loaded: FakePositionRepository;
const clock = new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`));
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const suggest = (who: Who, query: string) => http().get(`/api/v1/delivery-plans/suggestions?${query}`).set(bearer(tok[who]));

type Delivery = { date: string; tons: number; late: boolean; k: number; milestoneDate: string; lines: { poNumber: string; tons: number }[]; unitTons: number; unitSource: string };
type PairSug = { factoryCode: string; materialCode: string; deliveries: Delivery[]; beforeWeekCount: number; shortage: { fromDate: string; tons: number } | null };
type Body = { weekStart: string; status: string; message: string | null; snapshotDate: string | null; earliestDate: string | null; horizonDate: string; pairs: PairSug[] };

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
  loaded = new FakePositionRepository(undefined, ALL, assigned);
  positions = loaded;

  // Cổng chuyển tiếp để từng test đổi repository (vd. chưa nạp ngày chốt nào)
  const portal: PositionRepository = {
    listSnapshotDates: () => positions.listSnapshotDates(),
    loadSnapshot: (date, filter) => positions.loadSnapshot(date, filter),
  };

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...DELIVERY_PLAN_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: POSITION_REPOSITORY, useValue: portal },
      { provide: DELIVERY_PLAN_REPOSITORY, useValue: new FakeDeliveryPlanRepository([], [], [], FAKE_C, assigned) },
      { provide: AppClock, useValue: clock },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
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
  class SuggestTestModule {}

  app = configureApp(await NestFactory.create(SuggestTestModule, { logger: false }));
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
  positions = loaded;
  clock.nowMs = Date.parse(`${FAKE_C}T03:00:00Z`);
  loaded.loads.length = 0;
});

describe('quyền và tham số', () => {
  it('AC-SUP-05.1: không token → 401', async () => {
    await http().get(`/api/v1/delivery-plans/suggestions?weekStart=${WEEK}`).expect(401);
  });

  it('AC-SUP-05.1: PLANNER 200; ADMIN và VIEWER không có delivery-plan.edit → 403', async () => {
    await suggest('planner', `weekStart=${WEEK}`).expect(200);
    await suggest('admin', `weekStart=${WEEK}`).expect(403);
    await suggest('viewer', `weekStart=${WEEK}`).expect(403);
  });

  it('AC-SUP-05.1 / AC-LOC-01.3: FACTORY nhà máy được gán 200 (chỉ thấy cặp HG); lọc nhà máy khác → 403', async () => {
    const res = await suggest('factory', `weekStart=${WEEK}`).expect(200);
    expect((res.body.data as Body).pairs.every((p) => p.factoryCode === 'HG')).toBe(true);
    await suggest('factory', `weekStart=${WEEK}&factoryId=${BD}`).expect(403);
    // 403 vì ngoài phạm vi, kể cả khi tuần đã qua (không lộ trạng thái nhà máy khác)
    await suggest('factory', `weekStart=${PAST_WEEK}&factoryId=${BD}`).expect(403);
  });

  it('thiếu hoặc sai weekStart, tuần không bắt đầu Thứ 2 → 400', async () => {
    await suggest('planner', '').expect(400);
    await suggest('planner', 'weekStart=abc').expect(400);
    await suggest('planner', 'weekStart=2026-10-06').expect(400);
    await suggest('planner', `weekStart=${WEEK}&factoryId=x`).expect(400);
  });
});

describe('AC-SUP-05.1: điền lịch giao cho mọi cặp trong bộ lọc, tránh Chủ nhật, tấn tối đa 3 số lẻ', () => {
  it('cặp tồn 690 kg, d = 100: mốc là C → giao Thứ 3 06/10 trễ so với mốc, 0,7 tấn, 1 chuyến, từ PO-FULL', async () => {
    const res = await suggest('planner', `weekStart=${WEEK}&factoryId=${HG}&materialId=501`).expect(200);
    const body = res.body.data as Body;
    expect(body).toMatchObject({ weekStart: WEEK, status: 'OK', message: null, snapshotDate: FAKE_C, earliestDate: '2026-10-06', horizonDate: '2026-10-11' });
    expect(body.pairs).toHaveLength(1);
    const d = body.pairs[0].deliveries[0];
    // L = 100 × 7 = 700; tồn 06/10 = 590, 07/10 = 490 → cần 700 − 490 = 210 → k = 1 chuyến 700 kg (định mức N chung 7 ngày)
    expect(d).toMatchObject({ date: '2026-10-06', tons: 0.7, late: true, milestoneDate: FAKE_C, k: 1, unitTons: 0.7, unitSource: 'DEFAULT_DAYS' });
    expect(d.lines).toEqual([expect.objectContaining({ poNumber: 'PO-FULL', tons: 0.7 })]);
    expect(body.pairs[0].shortage).toBeNull();
  });

  it('không có lần giao nào rơi vào Chủ nhật; mọi lần giao nằm trong tuần; tấn tối đa 3 số lẻ', async () => {
    const res = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    const all = (res.body.data as Body).pairs.flatMap((p) => p.deliveries);
    expect(all.length).toBeGreaterThan(0);
    for (const d of all) {
      expect(new Date(`${d.date}T00:00:00Z`).getUTCDay()).not.toBe(0);
      expect(d.date >= WEEK && d.date <= '2026-10-11').toBe(true);
      expect(Math.round(d.tons * 1000) / 1000).toBe(d.tons);
    }
  });

  it('chỉ trả cặp cần xử lý: cặp tồn dồi dào (SG-OK) không có trong kết quả; không bộ lọc = mọi cặp trong phạm vi (PLANNER thấy cả BD)', async () => {
    const res = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    const codes = (res.body.data as Body).pairs.map((p) => p.materialCode).sort();
    expect(codes).toEqual(['SG-BD', 'SG-FULL', 'SG-NOPO']);
  });

  it('lịch giao đã lưu (tầng 1) đủ cho cả tuần → không đề xuất thêm', async () => {
    const withPlan = craft('HG', 501, 'SG-FULL', 690, {
      purchaseOrders: [po('PO-FULL', 50_000)],
      deliveryPlans: [{ planDate: '2026-10-06', poNumber: 'PO-FULL', supplierId: 7, plannedKg: 5000 }],
    });
    positions = new FakePositionRepository(undefined, [withPlan]);
    const res = await suggest('planner', `weekStart=${WEEK}&factoryId=${HG}&materialId=501`).expect(200);
    // Kế hoạch đã lưu 5.000 kg ngày 06/10 → tồn đủ cả tuần: không còn lần giao đề xuất nào
    expect((res.body.data as Body).pairs).toEqual([]);
  });

  it('tuần sau: số lần giao đề xuất trước tuần được đếm, không trả dòng', async () => {
    const res = await suggest('planner', `weekStart=2026-10-12&factoryId=${HG}&materialId=501`).expect(200);
    const body = res.body.data as Body;
    expect(body.status).toBe('OK');
    expect(body.pairs).toHaveLength(1);
    expect(body.pairs[0].beforeWeekCount).toBeGreaterThanOrEqual(1);
    expect(body.pairs[0].deliveries.every((d) => d.date >= '2026-10-12' && d.date <= '2026-10-18')).toBe(true);
  });
});

describe('AC-SUP-05.2: thiếu nguồn', () => {
  it('cặp không có PO: không có lần giao, thiếu nguồn từ 06/10, lượng thiếu = L − tồn cuối H = 700 − 90 = 610 kg = 0,61 tấn', async () => {
    const res = await suggest('planner', `weekStart=${WEEK}&factoryId=${HG}&materialId=502`).expect(200);
    const pair = (res.body.data as Body).pairs[0];
    expect(pair.deliveries).toEqual([]);
    expect(pair.shortage).toEqual({ fromDate: '2026-10-06', tons: 0.61 });
  });

  it('PO còn lại nhỏ hơn lượng một chuyến: giao tối đa phần có rồi báo thiếu nguồn (Q-025 a), không "PO bổ sung sau"', async () => {
    const small = craft('HG', 505, 'SG-SMALL', 690, { purchaseOrders: [po('PO-SMALL', 300)] });
    positions = new FakePositionRepository(undefined, [small]);
    const res = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    const pair = (res.body.data as Body).pairs[0];
    expect(pair.deliveries[0]).toMatchObject({ date: '2026-10-06', tons: 0.3, lines: [expect.objectContaining({ poNumber: 'PO-SMALL', tons: 0.3 })] });
    expect(pair.shortage).not.toBeNull();
    expect(pair.shortage!.tons).toBeGreaterThan(0);
  });
});

describe('AC-SUP-05.3: tuần đã qua hoặc chưa có ngày chốt → không điền gì', () => {
  it('tuần đã qua (H < E): status PAST_WEEK, không cặp nào', async () => {
    const res = await suggest('planner', `weekStart=${PAST_WEEK}`).expect(200);
    expect(res.body.data).toMatchObject({ status: 'PAST_WEEK', message: 'Tuần đã qua, không đề xuất', pairs: [] });
  });

  it('hôm nay đã sang tuần sau thì tuần 05/10 là tuần đã qua (E theo AppClock)', async () => {
    clock.nowMs = Date.parse('2026-10-14T03:00:00Z');
    const res = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    expect((res.body.data as Body).status).toBe('PAST_WEEK');
  });

  it('E = hôm nay khi hôm nay sau C+1: hôm nay 08/10 → lần giao đầu tiên không sớm hơn 08/10', async () => {
    clock.nowMs = Date.parse('2026-10-08T03:00:00Z');
    const res = await suggest('planner', `weekStart=${WEEK}&factoryId=${HG}&materialId=501`).expect(200);
    const body = res.body.data as Body;
    expect(body.earliestDate).toBe('2026-10-08');
    expect(body.pairs[0].deliveries[0].date >= '2026-10-08').toBe(true);
  });

  it('chưa có ngày chốt nào: status NO_SNAPSHOT, không cặp nào', async () => {
    positions = new FakePositionRepository([], ALL);
    const res = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    expect(res.body.data).toMatchObject({ status: 'NO_SNAPSHOT', message: 'Chưa có ngày chốt, không đề xuất', snapshotDate: null, pairs: [] });
  });
});

describe('chỉ đọc và dùng ngày chốt mới nhất', () => {
  it('AC-SUP-05.1: mỗi lần bấm nạp một lần ở ngày chốt mới nhất, không ghi gì; bấm lại cho cùng kết quả (không nhân đôi)', async () => {
    const a = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    const b = await suggest('planner', `weekStart=${WEEK}`).expect(200);
    expect(b.body.data).toEqual(a.body.data);
    expect(loaded.loads.map((l) => l.snapshotDate)).toEqual([FAKE_C, FAKE_C]);
  });

  it('FACTORY: SP chỉ nhận cặp của tài khoản (onlyUserId), PLANNER không bị giới hạn', async () => {
    await suggest('factory', `weekStart=${WEEK}`).expect(200);
    await suggest('planner', `weekStart=${WEEK}`).expect(200);
    expect(loaded.loads.map((l) => l.filter.onlyUserId)).toEqual([ID.factory, null]);
  });
});
