// E2E module Đề nghị mua (F08: US-SUP-07) qua HTTP thật: Controller, DTO, Guard toàn cục (purchase-request.view / .create / .status / .export),
// Service, domain (suggestPurchaseQty, requestRules), JWT, Exception Filter thật. Vị thế tính bằng calculatePosition thật từ cặp ảo;
// repository đề nghị là bản giả mô phỏng usp_PurchaseRequest_* (tests/support/purchaseRequestFakes.ts). Không cần CSDL;
// SP kiểm ở tests/db/purchaseRequest.db.test.ts và tests/unit/purchaseRequestSqlContract.test.ts.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import * as XLSX from 'xlsx';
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
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY, type PositionPairData } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { XlsxRequestWorkbookBuilder } from '../../src/modules/purchase-request/infrastructure/excel/request-workbook.js';
import { ERP_PURCHASE_GATEWAY, PURCHASE_NEED_REPOSITORY, PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER } from '../../src/modules/purchase-request/ports.js';
import { PURCHASE_REQUEST_CONTROLLERS, PURCHASE_REQUEST_SERVICES } from '../../src/modules/purchase-request/purchase-request.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakePurchaseNeedRepository } from '../support/purchaseNeedFakes.js';
import { FakeErpPurchaseGateway, FakePurchaseRequestRepository, type FakeRequestPair } from '../support/purchaseRequestFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-pr-abcdefghij';
const PASSWORD = 'request-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'pr.admin', planner: 'pr.planner', factory: 'pr.factory', viewer: 'pr.viewer' };
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

let app: INestApplication;
let requests: FakePurchaseRequestRepository;
let audit: RecordingAuditWriter;
/** Cổng ERP đề nghị mua giả (AC-SUP-07.21 → .27); đặt lại trước mỗi ca dùng tới. */
const erpGateway = new FakeErpPurchaseGateway();
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Tiêu hao 100 kg/ngày: dự báo tháng = 100 × số ngày chuẩn của tháng (BR-08), không có xuất WIP nên số thực tế bằng 0. */
const DAILY_100_FORECAST = 100 * FAKE_CONFIG.standardMonthDays;
const SUPPLIER = { supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', supplierShortName: 'N7', leadTimeDays: 10 };

const base = fixturePairs()[0];
function craft(materialId: number, materialCode: string, factoryCode: string, sohKg: number, extra: Partial<PositionPairData> = {}): PositionPairData {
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
    lastSupplier: SUPPLIER,
    ...extra,
  };
}
// Các cặp: DOI 6,9 → 1.000 kg · 14,9 và 15 → 800 kg · 15,1 → không gợi ý · cặp đã SENT 500 kg → 500 · cặp có PO 400 kg → 600.
const P_691 = craft(301, 'PR-DOI69', 'BD', 690);
const P_149 = craft(302, 'PR-DOI149', 'HG', 1490);
const P_150 = craft(303, 'PR-DOI150', 'BD2', 1500, { lastSupplier: null });
const P_151 = craft(304, 'PR-DOI151', 'DN', 1510);
const P_SENT = craft(305, 'PR-SENT', 'BD', 690);
const P_PO = craft(306, 'PR-PO', 'HG', 690, {
  purchaseOrders: [{ poNumber: 'PO-400', remainingKg: 400, createdDate: '2026-09-20', supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', lineStatus: 'Open Order' }],
});
// BR-62: đề nghị điều chuyển SENT đến cặp 600 kg (SP trả ở tập 16 của usp_Position_LoadSnapshot) → gợi ý mua 1.000 còn 400.
const P_TR = craft(307, 'PR-TR', 'DN', 690, { transferInboundKg: 600 });
const ALL_PAIRS = [P_691, P_149, P_150, P_151, P_SENT, P_PO, P_TR];
const toRequestPair = (p: PositionPairData): FakeRequestPair => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName });

type Suggestion = { materialCode: string; suggestedKg: number; baseKg: number; coverDays: number; sentKg: number; poPendingKg: number; supplierId: number | null; supplierName: string | null; needByDate: string; snapshotDate: string; stockoutDate: string | null; level: string };
const suggestions = async (who: Who, query = '') => {
  const res = await http().get(`/api/v1/purchase-requests/suggestions?pageSize=all${query}`).set(bearer(tok[who])).expect(200);
  return res.body.data as Suggestion[];
};
const line = (p: PositionPairData, requestedQtyKg: number, extra: Record<string, unknown> = {}) => ({ factoryId: p.factoryId, materialId: p.materialId, requestedQtyKg, ...extra });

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

  requests = new FakePurchaseRequestRepository(ALL_PAIRS.map(toRequestPair), [{ supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', supplierShortName: 'N7' }], assigned);
  // Đề nghị SENT 500 kg của cặp P_SENT (AC-08.03); một đề nghị MATCHED của P_691 không được trừ khỏi gợi ý.
  requests.seed(toRequestPair(P_SENT), { requestedQtyKg: 500, requestCode: 'PR261002-001', requestDate: '2026-10-02' });
  requests.seed(toRequestPair(P_691), { requestedQtyKg: 300, requestStatus: 'MATCHED', matchedPoNumber: 'PO-OLD', requestCode: 'PR260920-001', requestDate: '2026-09-20' });
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...PURCHASE_REQUEST_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: PURCHASE_REQUEST_REPOSITORY, useValue: requests },
      { provide: ERP_PURCHASE_GATEWAY, useValue: erpGateway },
      { provide: PURCHASE_NEED_REPOSITORY, useValue: new FakePurchaseNeedRepository([], assigned) },
      { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
      { provide: POSITION_REPOSITORY, useValue: new FakePositionRepository(undefined, ALL_PAIRS, assigned) },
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
  class RequestTestModule {}

  app = configureApp(await NestFactory.create(RequestTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

it('AppModule thật có PurchaseRequestModule (dùng cho chạy thật)', () => {
  expect(AppModule).toBeDefined();
});

describe('đăng nhập và quyền (ma trận 5a)', () => {
  it('AC-SUP-07.4: không token → 401 cho mọi đường dẫn', async () => {
    await http().get('/api/v1/purchase-requests/suggestions').expect(401);
    await http().get('/api/v1/purchase-requests').expect(401);
    await http().post('/api/v1/purchase-requests').send({ lines: [] }).expect(401);
    await http().put('/api/v1/purchase-requests/1/status').send({ status: 'CANCELLED' }).expect(401);
    await http().post('/api/v1/purchase-requests/export').send({ ids: [1] }).expect(401);
  });

  it('FACTORY và VIEWER không có purchase-request.view → 403 (gợi ý, danh sách)', async () => {
    for (const who of ['factory', 'viewer'] as const) {
      const res = await http().get('/api/v1/purchase-requests/suggestions').set(bearer(tok[who])).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      await http().get('/api/v1/purchase-requests').set(bearer(tok[who])).expect(403);
    }
  });

  it('BR-58: ADMIN có purchase-request.view → danh sách, gợi ý 200 (không ghi gì)', async () => {
    const before = requests.requests.length;
    await http().get('/api/v1/purchase-requests').set(bearer(tok.admin)).expect(200);
    await http().get('/api/v1/purchase-requests/suggestions').set(bearer(tok.admin)).expect(200);
    expect(requests.requests).toHaveLength(before);
    expect(requests.requests.find((r) => r.requestId === 1)!.requestStatus).toBe('SENT');
  });

  it('FACTORY và VIEWER không tạo, đổi trạng thái, xuất → 403', async () => {
    for (const who of ['factory', 'viewer'] as const) {
      await http().post('/api/v1/purchase-requests').set(bearer(tok[who])).send({ lines: [line(P_149, 800)] }).expect(403);
      await http().put('/api/v1/purchase-requests/1/status').set(bearer(tok[who])).send({ status: 'CANCELLED' }).expect(403);
      await http().post('/api/v1/purchase-requests/export').set(bearer(tok[who])).send({ ids: [1] }).expect(403);
    }
  });
});

describe('GET /purchase-requests/suggestions (AC-SUP-07.1, AC-08.01 → AC-08.03)', () => {
  it('AC-SUP-07.1, AC-08.01: DOI 6,9, 100 kg/ngày, không PO → gợi ý 1.000 kg (10 ngày × 100)', async () => {
    const row = (await suggestions('planner')).find((r) => r.materialCode === 'PR-DOI69')!;
    expect(row).toMatchObject({ suggestedKg: 1000, baseKg: 1000, coverDays: 10, sentKg: 0, poPendingKg: 0, level: 'CRITICAL', snapshotDate: FAKE_C });
  });

  it('AC-08.02: DOI 14,9 → 800; DOI đúng 15 → 800; DOI 15,1 → không có dòng', async () => {
    const rows = await suggestions('planner');
    expect(rows.find((r) => r.materialCode === 'PR-DOI149')).toMatchObject({ suggestedKg: 800, coverDays: 8 });
    expect(rows.find((r) => r.materialCode === 'PR-DOI150')).toMatchObject({ suggestedKg: 800, coverDays: 8 });
    expect(rows.find((r) => r.materialCode === 'PR-DOI151')).toBeUndefined();
  });

  it('AC-08.03: đã có đề nghị SENT 500 kg → gợi ý giảm 500; đề nghị MATCHED không bị trừ', async () => {
    const rows = await suggestions('planner');
    expect(rows.find((r) => r.materialCode === 'PR-SENT')).toMatchObject({ baseKg: 1000, sentKg: 500, suggestedKg: 500 });
    expect(rows.find((r) => r.materialCode === 'PR-DOI69')).toMatchObject({ sentKg: 0, suggestedKg: 1000 });
  });

  it('AC-SUP-13.5 (BR-62): đề nghị điều chuyển SENT đến cặp 600 kg → gợi ý mua 1.000 còn 400, trả kèm transferInboundKg', async () => {
    const row = (await suggestions('planner')).find((r) => r.materialCode === 'PR-TR')! as Suggestion & { transferInboundKg: number };
    expect(row).toMatchObject({ baseKg: 1000, sentKg: 0, transferInboundKg: 600, suggestedKg: 400 });
  });

  it('BR-25a: trừ cả PO chưa giao (1.000 − PO 400 = 600)', async () => {
    const row = (await suggestions('planner')).find((r) => r.materialCode === 'PR-PO')!;
    expect(row).toMatchObject({ poPendingKg: 400, suggestedKg: 600 });
  });

  // C = Thứ 2 05/10, d = 100, mức an toàn 700 = một chuyến U. Tồn 690, không PO: giao 06, 10, 17, 24, 31/10 = 5 × 700 = 3.500 (tính tay).
  it('AC-SUP-07.17: trả sourceShortageKg theo cặp (không PO 3.500; PO 400 → 3.100); sắp xếp và lọc nhà máy được', async () => {
    type Row = Suggestion & { sourceShortageKg: number | null };
    const rows = (await suggestions('planner')) as Row[];
    expect(rows.find((r) => r.materialCode === 'PR-DOI69')).toMatchObject({ suggestedKg: 1000, sourceShortageKg: 3500 });
    expect(rows.find((r) => r.materialCode === 'PR-PO')).toMatchObject({ suggestedKg: 600, sourceShortageKg: 3100 });
    const hg = (await suggestions('admin', `&factoryId=${FAKE_FACTORY_IDS.HG}&sort=sourceShortageKg&order=desc`)) as Row[];
    expect(hg.map((r) => r.materialCode).sort()).toEqual(['PR-DOI149', 'PR-PO']);
    expect(hg.map((r) => r.sourceShortageKg)).toEqual(hg.map((r) => r.sourceShortageKg).sort((x, y) => y! - x!));
  });

  it('AC-SUP-07.11: NCC điền sẵn = NCC của dòng PO Pending gần nhất (null khi chưa có); ngày cần = ngày hết hàng, không sớm hơn hôm nay', async () => {
    const rows = await suggestions('planner');
    const a = rows.find((r) => r.materialCode === 'PR-DOI69')!;
    expect(a).toMatchObject({ supplierId: 7, supplierName: 'NCC ảo 7', supplierShortName: 'N7' }); // AC-SUP-07.11: kèm tên viết tắt
    expect(rows.find((r) => r.materialCode === 'PR-DOI150')).toMatchObject({ supplierId: null, supplierName: null, supplierShortName: null });
    expect(a.stockoutDate).not.toBeNull();
    expect(a.needByDate >= FAKE_C).toBe(true);
    expect(a.needByDate).toBe(a.stockoutDate! > FAKE_C ? a.stockoutDate : FAKE_C);
  });

  it('lọc nhà máy, mức, tìm NL, sắp xếp, phân trang (all / 50 / 20 / 10)', async () => {
    const hg = await suggestions('planner', `&factoryId=${FAKE_FACTORY_IDS.HG}`);
    expect(hg.map((r) => r.materialCode).sort()).toEqual(['PR-DOI149', 'PR-PO']);
    const critical = await suggestions('planner', '&level=CRITICAL');
    expect(critical.every((r) => r.level === 'CRITICAL')).toBe(true);
    const byName = await suggestions('planner', '&search=doi149');
    expect(byName.map((r) => r.materialCode)).toEqual(['PR-DOI149']);
    const sorted = await suggestions('planner', '&sort=suggestedKg&order=desc');
    expect(sorted.map((r) => r.suggestedKg)).toEqual(sorted.map((r) => r.suggestedKg).sort((x, y) => y - x));
    const page = await http().get('/api/v1/purchase-requests/suggestions?pageSize=10&page=1').set(bearer(tok.planner)).expect(200);
    expect(page.body.meta).toMatchObject({ page: 1, pageSize: 10, totalItems: 6, totalPages: 1 });
    const two = await http().get('/api/v1/purchase-requests/suggestions?pageSize=10&page=2').set(bearer(tok.planner)).expect(200);
    expect(two.body.data).toEqual([]);
  });

  it('tham số sai → 400; ngày chốt chưa nạp → 404', async () => {
    await http().get('/api/v1/purchase-requests/suggestions?sort=khong-co').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/purchase-requests/suggestions?level=XYZ').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/purchase-requests/suggestions?snapshotDate=2020-01-01').set(bearer(tok.planner)).expect(404);
  });
});

describe('POST /purchase-requests (AC-SUP-07.2, AC-08.04)', () => {
  it('AC-SUP-07.2: tạo nhiều dòng → mỗi đề nghị có mã duy nhất, trạng thái SENT, ngày tạo = hôm nay; ghi nhật ký BR-53', async () => {
    const auditBefore = requests.audit.length;
    const res = await http()
      .post('/api/v1/purchase-requests')
      .set(bearer(tok.planner))
      .send({ lines: [line(P_691, 1000, { supplierId: 7, needByDate: '2026-10-11' }), line(P_149, 800), line(P_150, 800, { needByDate: FAKE_C })] })
      .expect(201);
    const data = res.body.data as { requestCode: string; requestStatus: string; requestDate: string; requestedQtyKg: number; supplierId: number | null }[];
    expect(data.map((r) => r.requestCode)).toEqual(['PR261005-001', 'PR261005-002', 'PR261005-003']);
    expect(new Set(data.map((r) => r.requestCode)).size).toBe(3);
    expect(data.every((r) => r.requestStatus === 'SENT' && r.requestDate === FAKE_C)).toBe(true);
    expect(data[0]).toMatchObject({ requestedQtyKg: 1000, supplierId: 7 });
    // Sau khi tạo, gợi ý của cặp đã SENT giảm theo (BR-25a).
    const after = await suggestions('planner');
    expect(after.find((r) => r.materialCode === 'PR-DOI69')).toBeUndefined(); // 1.000 − SENT 1.000 = 0 → không còn gợi ý
    expect(after.find((r) => r.materialCode === 'PR-DOI149')).toBeUndefined();

    const entries = requests.audit.slice(auditBefore);
    expect(entries.map((e) => e.action)).toEqual(Array(3).fill('purchase-request.create'));
    expect(JSON.parse(entries[0].detail!)).toMatchObject({ old: null, new: { requestCode: 'PR261005-001', requestedQtyKg: 1000, requestStatus: 'SENT' } });
  });

  it('AC-SUP-07.2: một dòng lỗi → 400 kèm lines[i].field, không ghi dòng nào', async () => {
    const before = requests.requests.length;
    const res = await http()
      .post('/api/v1/purchase-requests')
      .set(bearer(tok.planner))
      .send({ lines: [line(P_SENT, 500), line(P_PO, 0), line(P_PO, 100, { needByDate: '2020-01-01' })] })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = (res.body.error.details as { field: string }[]).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['lines[1].requestedQtyKg', 'lines[2].needByDate']));
    expect(requests.requests).toHaveLength(before);
  });

  it('AC-SUP-07.2: dòng hợp lệ ở DTO nhưng SP từ chối (cặp chưa gán) → 400, không ghi dòng nào', async () => {
    const before = requests.requests.length;
    const res = await http()
      .post('/api/v1/purchase-requests')
      .set(bearer(tok.planner))
      .send({ lines: [line(P_SENT, 500), { factoryId: 1, materialId: 99999, requestedQtyKg: 10 }] })
      .expect(400);
    expect(res.body.error.message).toContain('Dòng 2');
    expect(requests.requests).toHaveLength(before);
  });

  it('lines rỗng, thiếu, trường lạ → 400', async () => {
    await http().post('/api/v1/purchase-requests').set(bearer(tok.planner)).send({ lines: [] }).expect(400);
    await http().post('/api/v1/purchase-requests').set(bearer(tok.planner)).send({}).expect(400);
    await http().post('/api/v1/purchase-requests').set(bearer(tok.planner)).send({ lines: [line(P_PO, 10)], extra: 1 }).expect(400);
    await http().post('/api/v1/purchase-requests').set(bearer(tok.planner)).send({ lines: [{ ...line(P_PO, 10), status: 'MATCHED' }] }).expect(400);
  });
});

describe('GET /purchase-requests (danh sách)', () => {
  it('trả đề nghị với meta; lọc trạng thái, nhà máy, khoảng ngày; tìm mã; sắp xếp; phân trang', async () => {
    const all = await http().get('/api/v1/purchase-requests?pageSize=all').set(bearer(tok.planner)).expect(200);
    const total = all.body.meta.totalItems as number;
    expect(total).toBe(requests.requests.length);
    expect(all.body.data[0]).toMatchObject({ requestCode: expect.stringMatching(/^PR\d{6}-\d{3,}$/), requestStatus: expect.any(String) });

    const matched = await http().get('/api/v1/purchase-requests?status=MATCHED&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((matched.body.data as { requestCode: string; matchedPoNumber: string }[]).map((r) => [r.requestCode, r.matchedPoNumber])).toEqual([['PR260920-001', 'PO-OLD']]);

    const byDate = await http().get('/api/v1/purchase-requests?dateFrom=2026-10-02&dateTo=2026-10-02&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((byDate.body.data as { requestCode: string }[]).map((r) => r.requestCode)).toEqual(['PR261002-001']);

    const byCode = await http().get('/api/v1/purchase-requests?search=PR261005&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect(byCode.body.data.length).toBeGreaterThanOrEqual(3);

    const sorted = await http().get('/api/v1/purchase-requests?sort=requestedQtyKg&order=asc&pageSize=all').set(bearer(tok.planner)).expect(200);
    const kgs = (sorted.body.data as { requestedQtyKg: number }[]).map((r) => r.requestedQtyKg);
    expect(kgs).toEqual([...kgs].sort((x, y) => x - y));

    const small = await http().get('/api/v1/purchase-requests?pageSize=10&page=1').set(bearer(tok.planner)).expect(200);
    expect(small.body.meta).toMatchObject({ page: 1, pageSize: 10, totalItems: total });
    await http().get('/api/v1/purchase-requests?status=XYZ').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/purchase-requests?sort=khong-co').set(bearer(tok.planner)).expect(400);
  });
});

describe('PUT /purchase-requests/:id/status (AC-SUP-07.3, AC-SUP-07.4)', () => {
  const codeOf = (id: number) => requests.requests.find((r) => r.requestId === id)!;
  const sentIds = () => requests.requests.filter((r) => r.requestStatus === 'SENT').map((r) => r.requestId);

  it('AC-SUP-07.4, AC-08.05: MATCHED không có số PO (hoặc toàn khoảng trắng) → 400, trạng thái giữ nguyên', async () => {
    const id = sentIds()[0];
    const res = await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'MATCHED' }).expect(400);
    expect(res.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'poNumber' })]));
    await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'MATCHED', poNumber: '   ' }).expect(400);
    await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'SENT' }).expect(400);
    await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'CANCELLED', poNumber: 'PO-1' }).expect(400);
    expect(codeOf(id).requestStatus).toBe('SENT');
  });

  it('AC-SUP-07.3: SENT → MATCHED kèm số PO lưu được; ghi nhật ký cũ/mới (BR-53)', async () => {
    const id = sentIds()[0];
    const auditBefore = requests.audit.length;
    const res = await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'MATCHED', poNumber: '  PO-777 ' }).expect(200);
    expect(res.body.data).toMatchObject({ requestId: id, requestStatus: 'MATCHED', matchedPoNumber: 'PO-777' });
    const entry = requests.audit.slice(auditBefore)[0];
    expect(entry.action).toBe('purchase-request.status');
    expect(JSON.parse(entry.detail!)).toEqual({ old: { requestStatus: 'SENT', matchedPONumber: null }, new: { requestStatus: 'MATCHED', matchedPONumber: 'PO-777' } });
  });

  it('AC-SUP-07.3: SENT → EXPIRED và SENT → CANCELLED đổi tay được', async () => {
    const [a, b] = sentIds();
    await http().put(`/api/v1/purchase-requests/${a}/status`).set(bearer(tok.planner)).send({ status: 'EXPIRED' }).expect(200);
    await http().put(`/api/v1/purchase-requests/${b}/status`).set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(200);
    expect([codeOf(a).requestStatus, codeOf(b).requestStatus]).toEqual(['EXPIRED', 'CANCELLED']);
  });

  it('AC-SUP-07.4: từ trạng thái cuối (MATCHED, EXPIRED, CANCELLED) → 409, không ghi nhật ký', async () => {
    const finals = requests.requests.filter((r) => r.requestStatus !== 'SENT').map((r) => r.requestId);
    expect(finals.length).toBeGreaterThanOrEqual(3);
    const auditBefore = requests.audit.length;
    for (const id of finals) {
      const res = await http().put(`/api/v1/purchase-requests/${id}/status`).set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(409);
      expect(res.body.error.code).toBe('CONFLICT');
    }
    expect(requests.audit).toHaveLength(auditBefore);
  });

  it('không có đề nghị → 404; id không phải số → 400', async () => {
    const res = await http().put('/api/v1/purchase-requests/999999/status').set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await http().put('/api/v1/purchase-requests/abc/status').set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(400);
  });
});

describe('POST /purchase-requests/export (AC-08.04)', () => {
  const binary = (res: request.Response) => res.body as Buffer;
  const readSheet = (buffer: Buffer) => {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }) as (string | number)[][];
  };

  it('AC-08.04, AC-SUP-07.11: file xlsx đọc lại đúng số dòng và kg; cột mã, NM, NL, NCC, NCC viết tắt, kg, ngày cần', async () => {
    const created = await http()
      .post('/api/v1/purchase-requests')
      .set(bearer(tok.planner))
      .send({ lines: [line(P_PO, 600, { supplierId: 7, needByDate: '2026-10-09' }), line(P_151, 1234)] })
      .expect(201);
    const ids = (created.body.data as { requestId: number }[]).map((r) => r.requestId);
    const res = await http()
      .post('/api/v1/purchase-requests/export')
      .set(bearer(tok.planner))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ ids })
      .expect(200);
    expect(res.headers['content-type']).toContain(XLSX_TYPE);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="de-nghi-mua-2026-10-05\.xlsx"/);
    const rows = readSheet(binary(res));
    expect(rows[0]).toEqual(['Mã đề nghị', 'Nhà máy', 'Mã NL', 'Tên NL', 'NCC', 'NCC (viết tắt)', 'Số lượng (kg)', 'Ngày cần']);
    expect(rows).toHaveLength(1 + ids.length);
    const dataRows = rows.slice(1);
    expect(dataRows.map((r) => r[6])).toEqual([600, 1234]);
    expect(dataRows.reduce((t, r) => t + Number(r[6]), 0)).toBe(1834);
    expect(dataRows[0]).toEqual([expect.stringMatching(/^PR261005-/), 'HG', 'PR-PO', 'Nguyên liệu ảo PR-PO', 'NCC ảo 7', 'N7', 600, '2026-10-09']);
    expect(dataRows[1].slice(1, 3)).toEqual(['DN', 'PR-DOI151']);
    // Ghi nhật ký xuất.
    const exported = audit.entries.filter((e) => e.action === 'purchase-request.export');
    expect(exported).toHaveLength(1);
    expect(JSON.parse(exported[0].detail!)).toMatchObject({ count: 2 });
  });

  it('danh sách id sai → 400; có id không tồn tại → 404 (không xuất file thiếu dòng)', async () => {
    await http().post('/api/v1/purchase-requests/export').set(bearer(tok.planner)).send({ ids: [] }).expect(400);
    await http().post('/api/v1/purchase-requests/export').set(bearer(tok.planner)).send({}).expect(400);
    await http().post('/api/v1/purchase-requests/export').set(bearer(tok.planner)).send({ ids: [0] }).expect(400);
    await http().post('/api/v1/purchase-requests/export').set(bearer(tok.planner)).send({ ids: [1, 999999] }).expect(404);
  });
});

describe('Gửi đề nghị mua sang ERP (AC-SUP-07.21 → .27)', () => {
  const seedErp = (status: 'SENT' | 'CANCELLED' = 'SENT') =>
    requests.seed(toRequestPair(P_151), { requestCode: `PR261005-${700 + requests.requests.length}`, requestDate: FAKE_C, requestedQtyKg: 400, needByDate: '2026-10-12', supplierId: 7, requestStatus: status });

  it('AC-SUP-07.21, .22: POST tạo → 201, mỗi đề nghị kèm `erp`; ERP lỗi thì vẫn 201 và đề nghị đã ghi', async () => {
    erpGateway.configured = true;
    erpGateway.nextSend = { ok: false, code: 'ERP_UNREACHABLE', erpErrorCode: null, correlationId: null };
    const before = requests.requests.length;
    const res = await http()
      .post('/api/v1/purchase-requests')
      .set(bearer(tok.planner))
      .send({ lines: [line(P_151, 500, { supplierId: 7, needByDate: '2026-10-12' })] })
      .expect(201);
    expect(requests.requests).toHaveLength(before + 1);
    expect(res.body.data[0]).toMatchObject({ requestStatus: 'SENT', erp: { outcome: 'FAILED', code: 'ERP_UNREACHABLE', message: expect.stringContaining('Không kết nối được ERP') } });
    expect(JSON.stringify(res.body)).not.toMatch(/127\.0\.0\.1|X-API-Key/i);
  });

  it('AC-SUP-07.26: POST /:id/erp gửi lại → 200 SENT rồi REPLAY (cùng mã không tạo trùng); 404; 409 khi không còn SENT', async () => {
    erpGateway.configured = true;
    const r = seedErp();
    const first = await http().post(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok.planner)).expect(200);
    expect(first.body.data).toMatchObject({ outcome: 'SENT', erp: { requestCode: r.requestCode, status: 'RECEIVED' } });
    const again = await http().post(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok.planner)).expect(200);
    expect(again.body.data.outcome).toBe('REPLAY');
    await http().post('/api/v1/purchase-requests/999999/erp').set(bearer(tok.planner)).expect(404);
    const cancelled = seedErp('CANCELLED');
    await http().post(`/api/v1/purchase-requests/${cancelled.requestId}/erp`).set(bearer(tok.planner)).expect(409);
  });

  it('AC-SUP-07.25: GET /:id/erp → trạng thái phía ERP (NOT_FOUND, PO_CREATED kèm số PO, NOT_CONFIGURED); không đổi đề nghị trong V3', async () => {
    erpGateway.configured = true;
    const r = seedErp();
    expect((await http().get(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok.admin)).expect(200)).body.data.state).toBe('NOT_FOUND');
    erpGateway.received.set(r.requestCode, { requestCode: r.requestCode, status: 'PO_CREATED', poNo: 'PO-000777', receivedAt: null });
    expect((await http().get(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok.planner)).expect(200)).body.data).toMatchObject({ state: 'PO_CREATED', poNo: 'PO-000777' });
    expect(requests.requests.find((x) => x.requestId === r.requestId)!.requestStatus).toBe('SENT');
    erpGateway.configured = false;
    expect((await http().get(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok.planner)).expect(200)).body.data.state).toBe('NOT_CONFIGURED');
    erpGateway.configured = true;
  });

  it('AC-SUP-07.29: chưa đăng nhập → 401; thiếu purchase-request.create không gửi được (403, không gọi ERP); thiếu .view không xem được trạng thái ERP', async () => {
    const r = seedErp();
    await http().get(`/api/v1/purchase-requests/${r.requestId}/erp`).expect(401);
    await http().post(`/api/v1/purchase-requests/${r.requestId}/erp`).expect(401);
    const sentBefore = erpGateway.sent.length;
    for (const who of ['factory', 'viewer'] as const) {
      await http().post(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok[who])).expect(403);
    }
    expect(erpGateway.sent).toHaveLength(sentBefore);
    for (const who of ['factory', 'viewer'] as const) {
      await http().get(`/api/v1/purchase-requests/${r.requestId}/erp`).set(bearer(tok[who])).expect(403);
    }
  });
});
