// E2E Danh sách cần mua (F08b, bước 15: US-SUP-10, AC-SUP-10.1 → .3; BR-34, BR-35, BR-36, BR-53; Q-027 a, Q-028) qua HTTP thật:
// Controller, DTO, Guard toàn cục (purchase-need.view / .edit), Service, domain (suggestDeliveries, needRules), JWT, Exception Filter thật.
// Vị thế là bản giả (positionFakes); repository danh sách cần mua là bản giả mô phỏng usp_PurchaseNeed_* (purchaseNeedFakes). Không cần CSDL;
// SP kiểm ở tests/db/purchaseNeed.db.test.ts và tests/unit/purchaseNeedSqlContract.test.ts.
// Tiêu hao d = 100 kg/ngày (dự báo 100 × 28), số ngày an toàn 7 → L = 700 kg. Ngày chốt C = FAKE_C; E = C+1, H = C+28.
// Đáp án tính tay (không PO, tồn trước không chặn ở 0 như BR-36): thiếu = L − tồn(H) = 700 − (SOH − 100 × 28).
//   SOH 690  → 700 − (690 − 2800)  = 2.810 kg
//   SOH 1390 → 700 − (1390 − 2800) = 2.110 kg
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY, type PositionPairData } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { ERP_PURCHASE_GATEWAY, PURCHASE_NEED_REPOSITORY, PURCHASE_REQUEST_REPOSITORY } from '../../src/modules/purchase-request/ports.js';
import { PURCHASE_REQUEST_CONTROLLERS, PURCHASE_REQUEST_SERVICES } from '../../src/modules/purchase-request/purchase-request.module.js';
import { REQUEST_WORKBOOK_BUILDER } from '../../src/modules/purchase-request/ports.js';
import { XlsxRequestWorkbookBuilder } from '../../src/modules/purchase-request/infrastructure/excel/request-workbook.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakePurchaseNeedRepository, type FakeNeedPair } from '../support/purchaseNeedFakes.js';
import { FakeErpPurchaseGateway, FakePurchaseRequestRepository } from '../support/purchaseRequestFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-pn-abcdefghij';
const PASSWORD = 'need-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'pn.admin', planner: 'pn.planner', factory: 'pn.factory', viewer: 'pn.viewer' };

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
const po = (poNumber: string, remainingKg: number) => ({ poNumber, remainingKg, createdDate: '2026-09-01', supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', lineStatus: 'Open Order' });

const P_SHORT = craft('BD', 601, 'PN-SHORT', 690); // thiếu 2.810 kg
const P_SHORT2 = craft('HG', 602, 'PN-SHORT2', 1390); // thiếu 2.110 kg
const P_PO_ENOUGH = craft('BD', 603, 'PN-POOK', 690, { purchaseOrders: [po('PO-BIG', 100_000)] }); // PO đủ → không thiếu
const P_STOCK_OK = craft('BD', 604, 'PN-STOCKOK', 100_000); // tồn dồi dào → không thiếu
const ALL = [P_SHORT, P_SHORT2, P_PO_ENOUGH, P_STOCK_OK];
const toPair = (p: PositionPairData): FakeNeedPair => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName });

let app: INestApplication;
let needs: FakePurchaseNeedRepository;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const add = (who: Who, p: PositionPairData) => http().post('/api/v1/purchase-needs').set(bearer(tok[who])).send({ factoryId: p.factoryId, materialId: p.materialId });
type Need = { needId: number; factoryCode: string; materialCode: string; snapshotDate: string; shortageKg: number; needStatus: string; createdByName: string };

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  needs = new FakePurchaseNeedRepository(ALL.map(toPair), assigned);
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...PURCHASE_REQUEST_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: PURCHASE_NEED_REPOSITORY, useValue: needs },
      { provide: PURCHASE_REQUEST_REPOSITORY, useValue: new FakePurchaseRequestRepository([], [], assigned) },
      { provide: ERP_PURCHASE_GATEWAY, useValue: Object.assign(new FakeErpPurchaseGateway(), { configured: false }) },
      { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
      { provide: POSITION_REPOSITORY, useValue: new FakePositionRepository(undefined, ALL, assigned) },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...PURCHASE_REQUEST_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class NeedTestModule {}

  app = configureApp(await NestFactory.create(NeedTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('đăng nhập và quyền (Q-028: view cho ADMIN, PLANNER; edit chỉ PLANNER)', () => {
  it('AC-SUP-10.3: không token → 401 cho mọi đường dẫn', async () => {
    await http().get('/api/v1/purchase-needs').expect(401);
    await http().post('/api/v1/purchase-needs').send({ factoryId: 1, materialId: 1 }).expect(401);
    await http().put('/api/v1/purchase-needs/1/status').send({ status: 'DROPPED' }).expect(401);
  });

  it('FACTORY và VIEWER không có purchase-need.view, .edit → 403 mọi đường dẫn, không ghi gì', async () => {
    for (const who of ['factory', 'viewer'] as const) {
      const res = await http().get('/api/v1/purchase-needs').set(bearer(tok[who])).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      await add(who, P_SHORT2).expect(403);
      await http().put('/api/v1/purchase-needs/1/status').set(bearer(tok[who])).send({ status: 'DROPPED' }).expect(403);
    }
    expect(needs.needs).toHaveLength(0);
    expect(needs.upsertCalls).toBe(0);
  });

  it('BR-58: ADMIN có purchase-need.view → GET 200; VIEWER không có quyền nào của F08b → 403 (xem, thêm, đổi trạng thái), không ghi gì', async () => {
    await http().get('/api/v1/purchase-needs').set(bearer(tok.admin)).expect(200);
    await http().get('/api/v1/purchase-needs').set(bearer(tok.viewer)).expect(403);
    await add('viewer', P_SHORT).expect(403);
    await http().put('/api/v1/purchase-needs/1/status').set(bearer(tok.viewer)).send({ status: 'DROPPED' }).expect(403);
    expect(needs.upsertCalls).toBe(0);
  });
});

describe('AC-SUP-10.1: thêm cặp thiếu nguồn → dòng WAITING, lượng do server tính tới hết C+28 (Q-027 a)', () => {
  it('PLANNER thêm cặp BD thiếu 2.810 kg → 201, WAITING, ngày chốt C, nhật ký purchase-need.add', async () => {
    const res = await add('planner', P_SHORT).expect(201);
    const need = res.body.data as Need;
    expect(need).toMatchObject({ factoryCode: 'BD', materialCode: 'PN-SHORT', snapshotDate: FAKE_C, shortageKg: 2810, needStatus: 'WAITING', createdByName: USERNAME.planner });
    expect(res.body.message).toContain('danh sách cần mua');
    const entry = needs.audit.find((a) => a.action === 'purchase-need.add' && a.entityKey === String(need.needId))!;
    expect(entry.userId).toBe(ID.planner);
    expect(JSON.parse(entry.detail!)).toEqual({
      old: null,
      new: { factoryId: P_SHORT.factoryId, materialId: P_SHORT.materialId, snapshotDate: FAKE_C, shortageKg: 2810 },
    });
  });

  it('đáp án tính tay thứ hai: SOH 1.390 → thiếu 2.110 kg', async () => {
    const res = await add('planner', P_SHORT2).expect(201);
    expect((res.body.data as Need).shortageKg).toBe(2110);
  });

  it('server không nhận lượng từ client: gửi thêm shortageKg → 400, không ghi gì', async () => {
    const before = needs.upsertCalls;
    const res = await http()
      .post('/api/v1/purchase-needs')
      .set(bearer(tok.planner))
      .send({ factoryId: P_PO_ENOUGH.factoryId, materialId: P_PO_ENOUGH.materialId, shortageKg: 1 })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(needs.upsertCalls).toBe(before);
  });

  it.each([
    ['thiếu factoryId', { materialId: 601 }],
    ['thiếu materialId', { factoryId: 1 }],
    ['factoryId là chuỗi', { factoryId: '1', materialId: 601 }],
    ['materialId = 0', { factoryId: 1, materialId: 0 }],
    ['body rỗng', {}],
  ])('body sai (%s) → 400, không ghi gì', async (_name, body) => {
    const before = needs.upsertCalls;
    await http().post('/api/v1/purchase-needs').set(bearer(tok.planner)).send(body).expect(400);
    expect(needs.upsertCalls).toBe(before);
  });

  it('cặp có PO đủ, hoặc tồn dồi dào → 400 "không còn thiếu nguồn", không ghi gì', async () => {
    const before = needs.upsertCalls;
    for (const p of [P_PO_ENOUGH, P_STOCK_OK]) {
      const res = await add('planner', p).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toContain('không còn thiếu nguồn');
    }
    expect(needs.upsertCalls).toBe(before);
  });

  it('cặp không có hoặc chưa theo dõi → 404', async () => {
    const res = await http().post('/api/v1/purchase-needs').set(bearer(tok.planner)).send({ factoryId: P_SHORT.factoryId, materialId: 999_999 }).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('AC-SUP-10.2: thêm lại cặp đang WAITING → cập nhật, không thêm dòng', () => {
  it('thêm lại P_SHORT → 200, cùng needId, vẫn một dòng WAITING của cặp, nhật ký purchase-need.update', async () => {
    const first = needs.needs.find((n) => n.materialCode === 'PN-SHORT')!;
    needs.needs.find((n) => n.needId === first.needId)!.shortageKg = 100; // lượng cũ lệch để thấy cập nhật
    const rowsBefore = needs.needs.length;
    const res = await add('planner', P_SHORT).expect(200);
    const need = res.body.data as Need;
    expect(need.needId).toBe(first.needId);
    expect(need.shortageKg).toBe(2810);
    expect(needs.needs).toHaveLength(rowsBefore);
    expect(needs.needs.filter((n) => n.materialCode === 'PN-SHORT' && n.needStatus === 'WAITING')).toHaveLength(1);
    const entry = needs.audit.find((a) => a.action === 'purchase-need.update' && a.entityKey === String(need.needId))!;
    expect(JSON.parse(entry.detail!)).toEqual({ old: { snapshotDate: FAKE_C, shortageKg: 100 }, new: { snapshotDate: FAKE_C, shortageKg: 2810 } });
  });
});

describe('AC-SUP-10.3: đổi trạng thái WAITING → CONVERTED hoặc DROPPED', () => {
  it('CONVERTED → 200; đổi tiếp (cả DROPPED) → 409 (trạng thái cuối); nhật ký purchase-need.status cũ/mới', async () => {
    const target = needs.needs.find((n) => n.materialCode === 'PN-SHORT')!;
    const res = await http().put(`/api/v1/purchase-needs/${target.needId}/status`).set(bearer(tok.planner)).send({ status: 'CONVERTED' }).expect(200);
    expect((res.body.data as Need).needStatus).toBe('CONVERTED');
    const again = await http().put(`/api/v1/purchase-needs/${target.needId}/status`).set(bearer(tok.planner)).send({ status: 'DROPPED' }).expect(409);
    expect(again.body.error.code).toBe('CONFLICT');
    const entry = needs.audit.find((a) => a.action === 'purchase-need.status' && a.entityKey === String(target.needId))!;
    expect(JSON.parse(entry.detail!)).toEqual({ old: { needStatus: 'WAITING' }, new: { needStatus: 'CONVERTED' } });
  });

  it('DROPPED → 200', async () => {
    const target = needs.needs.find((n) => n.materialCode === 'PN-SHORT2')!;
    const res = await http().put(`/api/v1/purchase-needs/${target.needId}/status`).set(bearer(tok.planner)).send({ status: 'DROPPED' }).expect(200);
    expect((res.body.data as Need).needStatus).toBe('DROPPED');
  });

  it('sau khi rời WAITING, thêm lại cặp đó → 201, dòng WAITING mới (dòng cũ giữ nguyên)', async () => {
    const old = needs.needs.find((n) => n.materialCode === 'PN-SHORT')!;
    const res = await add('planner', P_SHORT).expect(201);
    const fresh = res.body.data as Need;
    expect(fresh.needId).not.toBe(old.needId);
    expect(fresh.needStatus).toBe('WAITING');
    expect(needs.needs.find((n) => n.needId === old.needId)!.needStatus).toBe('CONVERTED');
  });

  it.each([
    ['trạng thái WAITING', { status: 'WAITING' }],
    ['trạng thái lạ', { status: 'XYZ' }],
    ['thiếu status', {}],
    ['thừa trường', { status: 'DROPPED', poNumber: 'PO-1' }],
  ])('đổi trạng thái: %s → 400', async (_name, body) => {
    const target = needs.needs.find((n) => n.needStatus === 'WAITING')!;
    await http().put(`/api/v1/purchase-needs/${target.needId}/status`).set(bearer(tok.planner)).send(body).expect(400);
    expect(needs.needs.find((n) => n.needId === target.needId)!.needStatus).toBe('WAITING');
  });

  it('không có dòng → 404; id không phải số → 400', async () => {
    await http().put('/api/v1/purchase-needs/999999/status').set(bearer(tok.planner)).send({ status: 'DROPPED' }).expect(404);
    await http().put('/api/v1/purchase-needs/abc/status').set(bearer(tok.planner)).send({ status: 'DROPPED' }).expect(400);
  });
});

describe('GV-08: danh sách có phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc, tìm', () => {
  const list = (query: string, who: Who = 'planner') => http().get(`/api/v1/purchase-needs?${query}`).set(bearer(tok[who]));

  it('phân trang: pageSize all, 50, 20, 10 và meta', async () => {
    for (let i = 0; i < 12; i++) needs.seed(toPair(P_SHORT2), { shortageKg: 1000 + i, needStatus: 'DROPPED' });
    const all = await list('pageSize=all').expect(200);
    expect(all.body.meta).toMatchObject({ pageSize: 'all', page: 1 });
    const total = all.body.meta.totalItems as number;
    expect(all.body.data).toHaveLength(total);
    for (const size of [50, 20, 10]) {
      const res = await list(`pageSize=${size}`).expect(200);
      expect(res.body.data).toHaveLength(Math.min(size, total));
      expect(res.body.meta).toMatchObject({ pageSize: size, totalItems: total, totalPages: Math.ceil(total / size) });
    }
    const p2 = await list('pageSize=10&page=2').expect(200);
    expect(p2.body.data).toHaveLength(total - 10);
    await list('pageSize=7').expect(400);
  });

  it('sắp xếp theo shortageKg tăng, giảm; cột lạ → 400; mặc định mới nhất trước', async () => {
    const asc = ((await list('pageSize=all&sort=shortageKg&order=asc').expect(200)).body.data as Need[]).map((n) => n.shortageKg);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = ((await list('pageSize=all&sort=shortageKg&order=desc').expect(200)).body.data as Need[]).map((n) => n.shortageKg);
    expect(desc).toEqual([...asc].reverse());
    await list('sort=khong_co').expect(400);
    const def = (await list('pageSize=all').expect(200)).body.data as Need[];
    expect(def[0].needId).toBeGreaterThan(def.at(-1)!.needId);
  });

  it('lọc trạng thái, nhà máy; tìm mã NL; trạng thái lạ → 400; ADMIN xem được', async () => {
    const waiting = (await list('pageSize=all&status=WAITING').expect(200)).body.data as Need[];
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((n) => n.needStatus === 'WAITING')).toBe(true);
    const hg = (await list(`pageSize=all&factoryId=${FAKE_FACTORY_IDS.HG}`).expect(200)).body.data as Need[];
    expect(hg.every((n) => n.factoryCode === 'HG')).toBe(true);
    const found = (await list('pageSize=all&search=PN-SHORT2').expect(200)).body.data as Need[];
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((n) => n.materialCode === 'PN-SHORT2')).toBe(true);
    await list('status=XYZ').expect(400);
    await list('pageSize=all', 'admin').expect(200);
  });
});
