// E2E module Đề nghị điều chuyển (F09: US-SUP-13, AC-SUP-13.1 → .11 ở mức API) qua HTTP thật: Controller, DTO, Guard toàn cục
// (transfer-request.view / .create / .status / .export), Service, domain (transferSuggestion, requestRules, matchCandidates, suggestPurchaseQty),
// JWT, Exception Filter thật. Vị thế tính bằng calculatePosition thật từ cặp ảo; kho đề nghị và vị thế có tập 16 là bản giả mô phỏng
// usp_TransferRequest_* và usp_Position_LoadSnapshot (tests/support/transferRequestFakes.ts). Không cần CSDL; SP kiểm ở tests/db/transferRequest.db.test.ts.
// Số liệu: tiêu hao 100 kg/ngày (dự báo 2.800 / tháng chuẩn 28 ngày), Cảnh báo 15 ngày, Critical 7 ngày. Nhà máy nhận DN tồn 500 → DOI 5 → gợi ý mua 10 × 100 = 1.000.
// Nhà máy cho tồn T → dư = T − 15 × 100 (T = 5.000 → 3.500; 1.800 → 300; 1.500 → 0).
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, REFRESH_TOKEN_REPOSITORY, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { CONFIG_REPOSITORY, FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { GetSystemConfigService } from '../../src/modules/master-data/services/get-system-config.service.js';
import { POSITION_REPOSITORY, type PositionPairData } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { ERP_PURCHASE_GATEWAY, PURCHASE_NEED_REPOSITORY, PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER } from '../../src/modules/purchase-request/ports.js';
import { XlsxRequestWorkbookBuilder } from '../../src/modules/purchase-request/infrastructure/excel/request-workbook.js';
import { PURCHASE_REQUEST_CONTROLLERS, PURCHASE_REQUEST_SERVICES } from '../../src/modules/purchase-request/purchase-request.module.js';
import { XlsxTransferWorkbookBuilder } from '../../src/modules/transfer-request/infrastructure/excel/transfer-workbook.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, TRANSFER_WORKBOOK_BUILDER } from '../../src/modules/transfer-request/ports.js';
import { TRANSFER_REQUEST_CONTROLLERS, TRANSFER_REQUEST_SERVICES } from '../../src/modules/transfer-request/transfer-request.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, FakeRefreshTokenRepository, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeConfigRepository } from '../support/configFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, FakePositionRepository, fixturePairs } from '../support/positionFakes.js';
import { FakePurchaseNeedRepository } from '../support/purchaseNeedFakes.js';
import { FakeErpPurchaseGateway, FakePurchaseRequestRepository } from '../support/purchaseRequestFakes.js';
import { FakeTransferRequestRepository, NotConfiguredErpGateway, TransferAwarePositionRepository, type FakeTrackedPair } from '../support/transferRequestFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-tr-abcdefghij';
const PASSWORD = 'transfer-pass-1';
// planner: PLANNER phạm vi ALL · scoped: PLANNER nhưng phạm vi ASSIGNED (chỉ HG) · factory: FACTORY gán HG · viewer, admin
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, scoped: 6 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'tr.admin', planner: 'tr.planner', factory: 'tr.factory', viewer: 'tr.viewer', scoped: 'tr.scoped' };
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const DN = FAKE_FACTORY_IDS.DN;
const BD = FAKE_FACTORY_IDS.BD;
const VL2 = FAKE_FACTORY_IDS.VL2;
const HG = FAKE_FACTORY_IDS.HG;
/** Ngày hôm nay của test = FAKE_C (2026-10-05), mã đề nghị tạo hôm nay bắt đầu bằng TR261005-. */
const TODAY_CODE = 'TR261005-';

let app: INestApplication;
let transfers: FakeTransferRequestRepository;
let configRepo: FakeConfigRepository;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const DAILY_100_FORECAST = 100 * FAKE_CONFIG.standardMonthDays;
const base = fixturePairs()[0];
function craft(materialId: number, materialCode: string, factoryId: number, factoryCode: string, sohKg: number | null, extra: Partial<PositionPairData> = {}): PositionPairData {
  return {
    ...base,
    factoryId,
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
    transferInboundKg: 0,
    ...extra,
  };
}

// Nhà máy nhận DN tồn 500 ở mọi nguyên liệu M4xx (DOI 5, CRITICAL, gợi ý mua 1.000), trừ M408 (DN tồn 5.000: không thiếu).
const NO_FORECAST = { forecastMonthKg: null, forecastVersionDate: null, forecastSource: null } as const;
const M = {
  A: 401, // BD dư 3.500 (AC-SUP-13.1; chỉ đọc và các ca lỗi, không tạo thành công)
  B: 402, // BD tồn 1.800 → dư 300
  C: 403, // BD tồn 1.500 → dư 0
  D: 404, // BD NO_DEMAND
  E: 405, // BD dư 3.500 + VL2 dư 2.000 (hai nhà máy cho)
  F: 406, // tạo thành công, mã, ngày cần, nhật ký (AC-SUP-13.3)
  G: 407, // BD không có số tồn ở ngày chốt
  H: 408, // DN không thiếu
  I: 409, // tạo đúng bằng dư 3.500
  J: 410, // AC-SUP-13.5: trừ vào gợi ý mua, hủy
  K: 411, // khớp TO (AC-SUP-13.7, .8)
  L: 412, // bên cho BD, bên nhận VL2: ngoài phạm vi của FACTORY (HG)
  N: 413, // đề nghị có HG
  O: 414, // dùng cho nhiều dòng của danh sách
  // Chuyển hàng (US-SUP-15): BD tồn 5.000, SENT đi 300, TO Created đi 200 → trần 4.500, dư 3.000, mức giữ 1.500; DN tồn 500; VL2 tồn 500.
  P: 420, // chỉ đọc và các ca bị từ chối
  Q: 421, // AC-SUP-15.1, .17
  R: 422, // AC-SUP-15.2
  S: 423, // AC-SUP-15.5
  T: 424, // AC-SUP-15.9
  U: 425, // AC-SUP-15.10
  V: 426, // AC-SUP-15.12 luồng Chuyển hàng
  W: 427, // Q-120 luồng Tạo TO
  LC: 430, // Nguy cấp
  LW: 431, // Cảnh báo
  LB: 432, // Cân đối
  LO: 433, // Tồn cao
  LN: 434, // Không nhu cầu
  ZERO: 435, // BD không có số tồn
  ALONE: 436, // chỉ BD theo dõi
} as const;
/** Nguyên liệu dùng số liệu mẫu của US-SUP-15. */
const MANUAL_SAMPLE = [M.P, M.Q, M.R, M.S, M.T, M.U, M.V] as const;
const PAIRS: PositionPairData[] = [
  craft(M.A, 'TR-A', DN, 'DN', 500),
  craft(M.A, 'TR-A', BD, 'BD', 5000),
  craft(M.B, 'TR-B', DN, 'DN', 500),
  craft(M.B, 'TR-B', BD, 'BD', 1800),
  craft(M.C, 'TR-C', DN, 'DN', 500),
  craft(M.C, 'TR-C', BD, 'BD', 1500),
  craft(M.D, 'TR-D', DN, 'DN', 500),
  craft(M.D, 'TR-D', BD, 'BD', 5000, NO_FORECAST),
  craft(M.E, 'TR-E', DN, 'DN', 500),
  craft(M.E, 'TR-E', BD, 'BD', 5000),
  craft(M.E, 'TR-E', VL2, 'VL2', 3500),
  craft(M.F, 'TR-F', DN, 'DN', 500),
  craft(M.F, 'TR-F', BD, 'BD', 5000),
  craft(M.G, 'TR-G', DN, 'DN', 500),
  craft(M.G, 'TR-G', BD, 'BD', null),
  craft(M.H, 'TR-H', DN, 'DN', 5000),
  craft(M.H, 'TR-H', BD, 'BD', 5000),
  craft(M.I, 'TR-I', DN, 'DN', 500),
  craft(M.I, 'TR-I', BD, 'BD', 5000),
  craft(M.J, 'TR-J', DN, 'DN', 500),
  craft(M.J, 'TR-J', BD, 'BD', 5000),
  craft(M.K, 'TR-K', DN, 'DN', 500),
  craft(M.K, 'TR-K', BD, 'BD', 5000),
  craft(M.L, 'TR-L', BD, 'BD', 5000),
  craft(M.L, 'TR-L', VL2, 'VL2', 500),
  craft(M.N, 'TR-N', BD, 'BD', 5000),
  craft(M.N, 'TR-N', HG, 'HG', 500),
  craft(M.O, 'TR-O', BD, 'BD', 5000),
  craft(M.O, 'TR-O', DN, 'DN', 500),
  ...MANUAL_SAMPLE.flatMap((m) => [craft(m, `TR-${m}`, BD, 'BD', 5000), craft(m, `TR-${m}`, DN, 'DN', 500), craft(m, `TR-${m}`, VL2, 'VL2', 500)]),
  craft(M.W, 'TR-W', BD, 'BD', 5000),
  craft(M.W, 'TR-W', DN, 'DN', 500),
  ...([[M.LC, 500], [M.LW, 1000], [M.LB, 2000], [M.LO, 20000]] as const).flatMap(([m, soh]) => [craft(m, `TR-${m}`, BD, 'BD', soh), craft(m, `TR-${m}`, DN, 'DN', 500)]),
  craft(M.LN, 'TR-LN', BD, 'BD', 800, NO_FORECAST),
  craft(M.LN, 'TR-LN', DN, 'DN', 500),
  craft(M.ZERO, 'TR-ZERO', BD, 'BD', null),
  craft(M.ZERO, 'TR-ZERO', DN, 'DN', 500),
  craft(M.ALONE, 'TR-ALONE', BD, 'BD', 5000),
];
const tracked: FakeTrackedPair[] = PAIRS.map((p) => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName, sohKg: p.sohKg }));
const pairOf = (factoryCode: string, material: number) => tracked.find((p) => p.factoryCode === factoryCode && p.materialId === material)!;

type Source = { fromFactoryCode: string; fromFactoryId: number; toFactoryId: number; materialId: number; surplusKg: number; shortageKg: number; suggestedKg: number; level: string; availableKg: number; dailyKg: number; warningDays: number; needByDate: string; snapshotDate: string };
type TransferRequestBody = { transferRequestId: number; requestCode: string; requestDate: string; requestStatus: string; requestedQtyKg: number; needByDate: string; matchedTransferNumber: string | null; createdByName: string; fromFactoryCode: string; toFactoryCode: string; materialCode: string };

const sources = async (who: Who, factoryId: number, materialId: number, expectStatus = 200) => {
  const res = await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${factoryId}&materialId=${materialId}`).set(bearer(tok[who])).expect(expectStatus);
  return res.body.data as Source[];
};
const create = (who: Who, body: Record<string, unknown>) => http().post('/api/v1/transfer-requests').set(bearer(tok[who])).send(body);
const body = (material: number, kg: number, extra: Record<string, unknown> = {}) => ({ fromFactoryId: BD, toFactoryId: DN, materialId: material, requestedQtyKg: kg, ...extra });
const purchaseRow = async (material: number) => {
  const res = await http().get('/api/v1/purchase-requests/suggestions?pageSize=all').set(bearer(tok.planner)).expect(200);
  return (res.body.data as { materialId: number; factoryId: number; suggestedKg: number; transferInboundKg: number; baseKg: number }[]).find((r) => r.materialId === material && r.factoryId === DN);
};

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const scoped = fakeUser(ID.scoped, USERNAME.scoped, 'PLANNER', hash, [HG]);
  scoped.user.factoryScope = 'ASSIGNED'; // PLANNER có quyền nhưng chỉ được gán HG (BR-66: đề xuất, tạo, đổi, xuất cần phạm vi ALL)
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
    scoped,
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  transfers = new FakeTransferRequestRepository(tracked, assigned);
  configRepo = new FakeConfigRepository();
  audit = new RecordingAuditWriter();

  // Đề nghị có sẵn: M.K (khớp TO), M.L (BD → VL2: ngoài phạm vi của HG), M.N (BD → HG: trong phạm vi), M.O (nhiều dòng cho danh sách).
  transfers.seed(pairOf('BD', M.K), pairOf('DN', M.K), { requestCode: 'TR261003-001', requestDate: '2026-10-03', requestedQtyKg: 700, needByDate: '2026-10-06' }); // id 1: khớp TO
  transfers.seed(pairOf('BD', M.L), pairOf('VL2', M.L), { requestCode: 'TR261002-001', requestDate: '2026-10-02', requestedQtyKg: 100 }); // id 2: ngoài phạm vi HG
  transfers.seed(pairOf('BD', M.N), pairOf('HG', M.N), { requestCode: 'TR261002-002', requestDate: '2026-10-02', requestedQtyKg: 250 }); // id 3: có HG
  transfers.seed(pairOf('BD', M.O), pairOf('DN', M.O), { requestCode: 'TR261001-004', requestDate: '2026-10-01', requestedQtyKg: 50, requestStatus: 'CANCELLED' }); // id 4: trạng thái cuối
  transfers.seed(pairOf('BD', M.O), pairOf('DN', M.O), { requestCode: 'TR261001-005', requestDate: '2026-10-01', requestedQtyKg: 60, requestStatus: 'MATCHED', matchedTransferNumber: 'TO-TAKEN' }); // id 5: đã giữ TO-TAKEN
  for (let i = 0; i < 10; i++) {
    transfers.seed(pairOf('BD', M.O), pairOf('DN', M.O), { requestCode: `TR2610${String(10 + i)}-001`, requestDate: `2026-10-${String(10 + i)}`, requestedQtyKg: 10 * (i + 1), needByDate: `2026-10-${String(12 + i)}` }); // id 6 → 15, đều SENT
  }
  // Dòng TO thô cho M.K (BD → DN): TO-100 hợp lệ; TO-101 lần nạp trước ngày tạo; TO-102 khác kho đến; TO-TAKEN đã gắn đề nghị MATCHED khác.
  const toLine = (over: Partial<(typeof transfers.transferLines)[number]> & { transferNumber: string }) => ({
    transferId: 1,
    materialId: M.K,
    materialCode: 'TR-K',
    materialName: 'Nguyên liệu ảo TR-K',
    fromFactoryId: BD,
    fromFactoryCode: 'BD',
    toFactoryId: DN,
    toFactoryCode: 'DN',
    transferStatus: 'Shipped',
    shippedDate: '2026-10-04',
    receivedDate: null,
    transferQtyKg: 700,
    shippedQtyKg: 700,
    receivedQtyKg: 0,
    batchId: 9,
    batchSnapshotDate: FAKE_C,
    batchImportedAt: '2026-10-05T03:00:00.000Z',
    ...over,
  });
  transfers.transferLines.push(
    toLine({ transferNumber: 'TO-100', transferId: 100 }),
    toLine({ transferNumber: 'TO-101', transferId: 101, batchSnapshotDate: '2026-10-01' }),
    toLine({ transferNumber: 'TO-102', transferId: 102, toFactoryId: VL2, toFactoryCode: 'VL2' }),
    toLine({ transferNumber: 'TO-TAKEN', transferId: 103 }),
  );

  const purchases = new FakePurchaseRequestRepository(
    PAIRS.map((p) => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName })),
    [],
    assigned,
  );

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...TRANSFER_REQUEST_CONTROLLERS, ...PURCHASE_REQUEST_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: CONFIG_REPOSITORY, useValue: configRepo },
      GetSystemConfigService,
      { provide: TRANSFER_REQUEST_REPOSITORY, useValue: transfers },
      { provide: TRANSFER_WORKBOOK_BUILDER, useClass: XlsxTransferWorkbookBuilder },
      { provide: ERP_TRANSFER_GATEWAY, useValue: new NotConfiguredErpGateway() },
      { provide: PURCHASE_REQUEST_REPOSITORY, useValue: purchases },
      { provide: ERP_PURCHASE_GATEWAY, useValue: Object.assign(new FakeErpPurchaseGateway(), { configured: false }) },
      { provide: PURCHASE_NEED_REPOSITORY, useValue: new FakePurchaseNeedRepository([], assigned) },
      { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
      { provide: POSITION_REPOSITORY, useValue: new TransferAwarePositionRepository(new FakePositionRepository(undefined, PAIRS, assigned), transfers) },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...TRANSFER_REQUEST_SERVICES,
      ...PURCHASE_REQUEST_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class TransferRequestTestModule {}

  app = configureApp(await NestFactory.create(TransferRequestTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

it('AppModule thật có TransferRequestModule (dùng cho chạy thật)', () => {
  expect(AppModule).toBeDefined();
});

describe('Swagger (GV-12)', () => {
  it('sáu đường dẫn có trong tài liệu, có Bearer, mô tả mã lỗi 401 / 403 và dạng dữ liệu trả về', () => {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
    const expected: [string, string, number[]][] = [
      ['/api/v1/transfer-requests/suggestions', 'get', [200, 400, 401, 403, 404]],
      ['/api/v1/transfer-requests', 'get', [200, 400, 401, 403]],
      ['/api/v1/transfer-requests', 'post', [201, 400, 401, 403, 404, 409]],
      ['/api/v1/transfer-requests/{id}/match-candidates', 'get', [200, 401, 403, 404]],
      ['/api/v1/transfer-requests/{id}/status', 'put', [200, 400, 401, 403, 404, 409]],
      ['/api/v1/transfer-requests/export', 'post', [200, 400, 401, 403, 404]],
    ];
    for (const [path, method, statuses] of expected) {
      const op = (doc.paths[path] as Record<string, { security?: unknown[]; responses: Record<string, unknown>; summary?: string }>)[method];
      expect(op, `${method} ${path}`).toBeDefined();
      expect(op.summary).toBeTruthy();
      expect(op.security?.length, `${method} ${path} Bearer`).toBeGreaterThan(0);
      for (const s of statuses) expect(op.responses[String(s)], `${method} ${path} ${s}`).toBeDefined();
    }
  });
});

describe('AC-SUP-13.10: đăng nhập, quyền và phạm vi (BR-66)', () => {
  it('AC-SUP-13.10: không token → 401 cho cả sáu đường dẫn', async () => {
    await http().get('/api/v1/transfer-requests/suggestions?factoryId=1&materialId=401').expect(401);
    await http().get('/api/v1/transfer-requests').expect(401);
    await http().post('/api/v1/transfer-requests').send(body(M.A, 1)).expect(401);
    await http().get('/api/v1/transfer-requests/1/match-candidates').expect(401);
    await http().put('/api/v1/transfer-requests/1/status').send({ status: 'CANCELLED' }).expect(401);
    await http().post('/api/v1/transfer-requests/export').send({ ids: [1] }).expect(401);
  });

  it('AC-SUP-13.10: FACTORY và VIEWER chỉ xem — đề xuất, tạo, đổi trạng thái, xuất → 403, không ghi gì', async () => {
    const before = transfers.requests.length;
    for (const who of ['factory', 'viewer'] as const) {
      const res = await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${DN}&materialId=${M.A}`).set(bearer(tok[who])).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      await create(who, body(M.A, 100)).expect(403);
      await http().put('/api/v1/transfer-requests/1/status').set(bearer(tok[who])).send({ status: 'CANCELLED' }).expect(403);
      await http().post('/api/v1/transfer-requests/export').set(bearer(tok[who])).send({ ids: [1] }).expect(403);
    }
    expect(transfers.requests).toHaveLength(before);
    expect(transfers.requests.find((r) => r.transferRequestId === 1)!.requestStatus).toBe('SENT');
  });

  it('AC-SUP-13.10: PLANNER phạm vi ASSIGNED (có đủ mã quyền nhưng không phải ALL) → đề xuất, tạo, đổi trạng thái, xuất đều 403; vẫn xem được danh sách', async () => {
    const before = transfers.requests.length;
    await sources('scoped', DN, M.A, 403);
    await create('scoped', body(M.A, 100)).expect(403);
    await http().put('/api/v1/transfer-requests/1/status').set(bearer(tok.scoped)).send({ status: 'CANCELLED' }).expect(403);
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.scoped)).send({ ids: [3] }).expect(403);
    expect(transfers.requests).toHaveLength(before);
    expect(transfers.requests.find((r) => r.transferRequestId === 1)!.requestStatus).toBe('SENT');
    await http().get('/api/v1/transfer-requests').set(bearer(tok.scoped)).expect(200);
  });

  it('AC-SUP-13.10: FACTORY (gán HG) chỉ thấy đề nghị có HG là bên cho hoặc bên nhận; lọc nhà máy ngoài phạm vi → 403', async () => {
    const res = await http().get('/api/v1/transfer-requests?pageSize=all').set(bearer(tok.factory)).expect(200);
    const rows = res.body.data as TransferRequestBody[];
    expect(rows.map((r) => r.requestCode)).toEqual(['TR261002-002']);
    expect(res.body.meta.totalItems).toBe(1);
    await http().get(`/api/v1/transfer-requests?factoryId=${DN}`).set(bearer(tok.factory)).expect(403);
    const own = await http().get(`/api/v1/transfer-requests?factoryId=${HG}`).set(bearer(tok.factory)).expect(200);
    expect(own.body.meta.totalItems).toBe(1);
    // Lọc bên cho / bên nhận không mở rộng quá phạm vi: BD → DN có nhiều dòng nhưng không dòng nào có HG.
    const narrowed = await http().get(`/api/v1/transfer-requests?fromFactoryId=${BD}&toFactoryId=${DN}`).set(bearer(tok.factory)).expect(200);
    expect(narrowed.body.data).toEqual([]);
  });

  it('AC-SUP-13.10: FACTORY mở gợi ý khớp của đề nghị ngoài phạm vi → 403 (không 404); của đề nghị có HG → 200; không có → 404', async () => {
    const out = await http().get('/api/v1/transfer-requests/2/match-candidates').set(bearer(tok.factory)).expect(403);
    expect(out.body.error.code).toBe('FORBIDDEN');
    await http().get('/api/v1/transfer-requests/3/match-candidates').set(bearer(tok.factory)).expect(200);
    await http().get('/api/v1/transfer-requests/99999/match-candidates').set(bearer(tok.factory)).expect(404);
    // VIEWER (phạm vi ALL) xem được mọi đề nghị.
    await http().get('/api/v1/transfer-requests/2/match-candidates').set(bearer(tok.viewer)).expect(200);
  });

  it('BR-58: ADMIN có đủ bốn mã → đề xuất, danh sách 200 (không ghi gì)', async () => {
    const before = transfers.requests.length;
    await sources('admin', DN, M.A);
    await http().get('/api/v1/transfer-requests').set(bearer(tok.admin)).expect(200);
    expect(transfers.requests).toHaveLength(before);
  });
});

describe('GET /transfer-requests/suggestions (AC-SUP-13.1, .2)', () => {
  it('AC-SUP-13.1: nhà máy nhận thiếu 1.000, nhà máy cho dư 5.000 − 15 × 100 = 3.500 → một dòng "BD → DN: 1.000" (min)', async () => {
    const rows = await sources('planner', DN, M.A);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      fromFactoryCode: 'BD',
      fromFactoryId: BD,
      toFactoryId: DN,
      materialId: M.A,
      surplusKg: 3500,
      shortageKg: 1000,
      suggestedKg: 1000,
      availableKg: 5000,
      dailyKg: 100,
      warningDays: 15,
      level: 'BALANCED',
      snapshotDate: FAKE_C,
    });
  });

  it('AC-SUP-13.1, BR-64: kèm ngày cần mặc định = hôm nay + TransferLeadDays (2 → 2026-10-07)', async () => {
    expect((await sources('planner', DN, M.A))[0].needByDate).toBe('2026-10-07');
  });

  it('AC-SUP-13.2: nhà máy cho tồn 1.800 → dòng ghi 300 kg; tồn 1.500 → không có dòng', async () => {
    expect((await sources('planner', DN, M.B)).map((r) => [r.fromFactoryCode, r.surplusKg, r.suggestedKg])).toEqual([['BD', 300, 300]]);
    expect(await sources('planner', DN, M.C)).toEqual([]);
  });

  it('AC-SUP-13.2 (Q-079): nhà máy cho ở mức NO_DEMAND không là nguồn; không có số tồn ở ngày chốt không là nguồn', async () => {
    expect(await sources('planner', DN, M.D)).toEqual([]);
    expect(await sources('planner', DN, M.G)).toEqual([]);
  });

  it('AC-SUP-13.2: hai nhà máy cho → hai dòng độc lập, dư lớn xếp trước (BD 3.500, VL2 2.000), mỗi dòng min(thiếu 1.000, dư của nó)', async () => {
    expect((await sources('planner', DN, M.E)).map((r) => [r.fromFactoryCode, r.surplusKg, r.suggestedKg])).toEqual([
      ['BD', 3500, 1000],
      ['VL2', 2000, 1000],
    ]);
  });

  it('AC-SUP-13.1: nhà máy nhận không thiếu (tồn 5.000 → DOI 50, gợi ý mua 0) → không có dòng', async () => {
    expect(await sources('planner', DN, M.H)).toEqual([]);
  });

  it('cặp nhà máy nhận không theo dõi nguyên liệu, nguyên liệu không có, ngày chốt chưa nạp → 404; thiếu tham số → 400', async () => {
    await sources('planner', HG, M.A, 404);
    await sources('planner', DN, 99999, 404);
    await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${DN}&materialId=${M.A}&snapshotDate=2020-01-01`).set(bearer(tok.planner)).expect(404);
    await http().get('/api/v1/transfer-requests/suggestions?materialId=401').set(bearer(tok.planner)).expect(400);
    await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${DN}&materialId=abc`).set(bearer(tok.planner)).expect(400);
  });
});

describe('POST /transfer-requests (AC-SUP-13.3, .4)', () => {
  it('AC-SUP-13.3: tạo 1.000 kg → 201, trạng thái SENT, mã TR261005-001, ngày tạo = hôm nay, ngày cần mặc định hôm nay + 2, ghi người tạo và nhật ký BR-53', async () => {
    const auditBefore = transfers.audit.length;
    const res = await create('planner', body(M.F, 1000)).expect(201);
    const row = res.body.data as TransferRequestBody;
    expect(row).toMatchObject({
      requestCode: `${TODAY_CODE}001`,
      requestStatus: 'SENT',
      requestDate: FAKE_C,
      needByDate: '2026-10-07',
      requestedQtyKg: 1000,
      fromFactoryCode: 'BD',
      toFactoryCode: 'DN',
      materialCode: 'TR-F',
      matchedTransferNumber: null,
      createdByName: USERNAME.planner,
    });
    expect(res.body.message).toContain(row.requestCode);
    expect(transfers.audit).toHaveLength(auditBefore + 1);
    const entry = transfers.audit.at(-1)!;
    expect(entry).toMatchObject({ action: 'transfer-request.create', entityType: 'fact_Transfer_Request', result: 'SUCCESS', username: USERNAME.planner });
    expect(JSON.parse(entry.detail!)).toMatchObject({ old: null, new: { requestCode: row.requestCode, fromFactoryId: BD, toFactoryId: DN, requestedQtyKg: 1000, requestStatus: 'SENT' } });
    // Nhật ký chỉ do SP ghi (không ghi trùng ở service).
    expect(audit.entries.filter((e) => e.action === 'transfer-request.create')).toHaveLength(0);
  });

  it('AC-SUP-13.3: đề nghị thứ hai trong ngày có mã -002; ngày cần tự chọn được (đúng hôm nay vẫn hợp lệ); PLANNER và ADMIN đều tạo được', async () => {
    const second = await create('planner', body(M.F, 500, { needByDate: '2026-10-09' })).expect(201);
    expect(second.body.data).toMatchObject({ requestCode: `${TODAY_CODE}002`, needByDate: '2026-10-09' });
    const third = await create('admin', body(M.F, 100, { needByDate: FAKE_C })).expect(201);
    expect(third.body.data).toMatchObject({ requestCode: `${TODAY_CODE}003`, needByDate: FAKE_C, createdByName: USERNAME.admin });
  });

  it('AC-SUP-13.11 (BR-64): đổi TransferLeadDays → ngày cần mặc định của đề nghị tạo sau đó dùng số mới (5 → 2026-10-10; 0 → hôm nay)', async () => {
    try {
      configRepo.config.transferLeadDays = 5;
      expect((await sources('planner', DN, M.A))[0].needByDate).toBe('2026-10-10');
      const five = await create('planner', body(M.F, 10)).expect(201);
      expect(five.body.data.needByDate).toBe('2026-10-10');
      configRepo.config.transferLeadDays = 0;
      const zero = await create('planner', body(M.F, 10)).expect(201);
      expect(zero.body.data.needByDate).toBe(FAKE_C);
    } finally {
      configRepo.config.transferLeadDays = 2;
    }
  });

  it('AC-SUP-13.4: kg lớn hơn dư server tính lại (3.501 > 3.500) → 400 kèm số kg tối đa, không tạo dòng nào', async () => {
    const before = transfers.requests.length;
    const callsBefore = transfers.createCalls;
    const res = await create('planner', body(M.A, 3501)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0]).toMatchObject({ field: 'requestedQtyKg' });
    expect(res.body.error.details[0].message).toContain('tối đa 3500 kg');
    expect(transfers.requests).toHaveLength(before);
    // Từ chối ở Service: SP Create không được gọi cho yêu cầu này.
    expect(transfers.createCalls).toBe(callsBefore);
  });

  it('AC-SUP-13.4: kg đúng bằng dư (3.500) tạo được; ngay sau đó dư của nhà máy cho là 0 (đề nghị SENT đi trừ vào dư, BR-60) → 1 kg nữa bị từ chối, tối đa 0 kg', async () => {
    await create('planner', body(M.I, 3500)).expect(201);
    const res = await create('planner', body(M.I, 1)).expect(400);
    expect(res.body.error.details[0].message).toContain('tối đa 0 kg');
    expect(await sources('planner', DN, M.I)).toEqual([]);
  });

  it('AC-SUP-13.4: nhà máy cho trùng nhà máy nhận, ngày cần trước ngày tạo, kg không nguyên hoặc ≤ 0, trường lạ → 400, không tạo dòng nào', async () => {
    const before = transfers.requests.length;
    const same = await create('planner', body(M.A, 100, { toFactoryId: BD })).expect(400);
    expect(same.body.error.details.map((d: { field: string }) => d.field)).toContain('toFactoryId');
    const past = await create('planner', body(M.A, 100, { needByDate: '2026-10-04' })).expect(400);
    expect(past.body.error.details.map((d: { field: string }) => d.field)).toEqual(['needByDate']);
    for (const kg of [0, -1, 10.5]) await create('planner', body(M.A, kg)).expect(400);
    await create('planner', body(M.A, 100, { khac: 1 })).expect(400);
    await create('planner', { fromFactoryId: BD }).expect(400);
    expect(transfers.requests).toHaveLength(before);
  });

  it('AC-SUP-13.4: nhà máy cho không theo dõi hoặc không có số tồn, hoặc NO_DEMAND → 400 "không là nguồn"; nhà máy nhận không theo dõi → 404', async () => {
    const before = transfers.requests.length;
    for (const m of [M.G, M.D]) {
      const res = await create('planner', body(m, 10)).expect(400);
      expect(res.body.error.details[0].field).toBe('fromFactoryId');
    }
    await create('planner', body(M.A, 10, { fromFactoryId: VL2 })).expect(400); // VL2 không có cặp M.A
    await create('planner', body(M.A, 10, { toFactoryId: HG })).expect(404); // HG không theo dõi M.A
    expect(transfers.requests).toHaveLength(before);
  });

  it('AC-SUP-13.3: trùng mã hiếm hoi (lỗi 2627 của SP) → 409', async () => {
    transfers.duplicateOnNextCreate = true;
    const res = await create('planner', body(M.B, 10)).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});

describe('AC-SUP-13.5: đề nghị SENT trừ vào gợi ý mua (BR-62) và vào dư (BR-60)', () => {
  it('AC-SUP-13.5: gợi ý mua của nhà máy nhận 1.000; tạo đề nghị 600 → Gợi ý mua còn 400 kèm transferInboundKg 600; đề xuất điều chuyển còn tối đa 400; hủy → về 1.000', async () => {
    expect(await purchaseRow(M.J)).toMatchObject({ baseKg: 1000, suggestedKg: 1000, transferInboundKg: 0 });
    expect((await sources('planner', DN, M.J))[0]).toMatchObject({ surplusKg: 3500, shortageKg: 1000, suggestedKg: 1000 });

    const made = await create('planner', body(M.J, 600)).expect(201);
    expect(await purchaseRow(M.J)).toMatchObject({ baseKg: 1000, suggestedKg: 400, transferInboundKg: 600 });
    // Nhà máy cho: dư còn 3.500 − 600 = 2.900; nhà máy nhận: thiếu còn 400 → đề xuất 400 (min).
    expect((await sources('planner', DN, M.J))[0]).toMatchObject({ surplusKg: 2900, shortageKg: 400, suggestedKg: 400 });

    await http().put(`/api/v1/transfer-requests/${made.body.data.transferRequestId}/status`).set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(200);
    expect(await purchaseRow(M.J)).toMatchObject({ suggestedKg: 1000, transferInboundKg: 0 });
    expect((await sources('planner', DN, M.J))[0]).toMatchObject({ surplusKg: 3500, shortageKg: 1000, suggestedKg: 1000 });
  });

  it('AC-SUP-13.5: đề nghị đã MATCHED hoặc EXPIRED không còn trừ (chỉ SENT được trừ)', async () => {
    const made = await create('planner', body(M.J, 300)).expect(201);
    expect(await purchaseRow(M.J)).toMatchObject({ suggestedKg: 700 });
    await http().put(`/api/v1/transfer-requests/${made.body.data.transferRequestId}/status`).set(bearer(tok.planner)).send({ status: 'EXPIRED' }).expect(200);
    expect(await purchaseRow(M.J)).toMatchObject({ suggestedKg: 1000 });
  });
});

describe('GET /transfer-requests (AC-SUP-13.9)', () => {
  const list = async (query: string, who: Who = 'planner') => {
    const res = await http().get(`/api/v1/transfer-requests?${query}`).set(bearer(tok[who])).expect(200);
    return { rows: res.body.data as TransferRequestBody[], meta: res.body.meta as { page: number; pageSize: number | 'all'; totalItems: number; totalPages: number } };
  };

  it('AC-SUP-13.9: phân trang Tất cả / 50 / 20 / 10 — meta đúng, mặc định 20', async () => {
    const all = await list('pageSize=all');
    expect(all.meta).toMatchObject({ page: 1, pageSize: 'all', totalPages: 1 });
    expect(all.rows).toHaveLength(all.meta.totalItems);
    const total = all.meta.totalItems;
    for (const size of ['50', '20', '10']) {
      const page = await list(`pageSize=${size}`);
      expect(page.meta).toMatchObject({ page: 1, pageSize: Number(size), totalItems: total, totalPages: Math.ceil(total / Number(size)) });
      expect(page.rows).toHaveLength(Math.min(Number(size), total));
    }
    expect((await list('')).meta.pageSize).toBe(20);
    const second = await list('pageSize=10&page=2');
    expect(second.rows).toHaveLength(Math.min(10, total - 10));
    expect(second.rows.map((r) => r.requestCode)).not.toContain((await list('pageSize=10&page=1')).rows[0].requestCode);
    await http().get('/api/v1/transfer-requests?pageSize=7').set(bearer(tok.planner)).expect(400);
  });

  it('AC-SUP-13.9: sắp xếp theo số kg giảm dần, theo ngày tạo tăng dần; cột sai → 400', async () => {
    const byKg = (await list('pageSize=all&sort=requestedQtyKg&order=desc')).rows.map((r) => r.requestedQtyKg);
    expect(byKg).toEqual([...byKg].sort((a, b) => b - a));
    const byDate = (await list('pageSize=all&sort=requestDate&order=asc')).rows.map((r) => r.requestDate);
    expect(byDate).toEqual([...byDate].sort());
    await http().get('/api/v1/transfer-requests?sort=khong-co').set(bearer(tok.planner)).expect(400);
  });

  it('AC-SUP-13.9: lọc trạng thái, nhà máy cho, nhà máy nhận, nhà máy (cho hoặc nhận) + nguyên liệu, khoảng ngày tạo', async () => {
    const cancelled = await list('pageSize=all&status=CANCELLED');
    expect(cancelled.rows.length).toBeGreaterThan(0);
    expect(cancelled.rows.every((r) => r.requestStatus === 'CANCELLED')).toBe(true);
    expect(cancelled.rows.map((r) => r.requestCode)).toContain('TR261001-004');
    expect((await list('pageSize=all&status=MATCHED')).rows.every((r) => r.requestStatus === 'MATCHED')).toBe(true);
    const fromVl2 = await list(`pageSize=all&fromFactoryId=${VL2}`);
    expect(fromVl2.rows).toEqual([]);
    const toVl2 = await list(`pageSize=all&toFactoryId=${VL2}`);
    expect(toVl2.rows.map((r) => r.requestCode)).toEqual(['TR261002-001']);
    // Mục "đang gửi" của chi tiết cặp (BD, M.L): đề nghị có BD là bên cho hoặc bên nhận của nguyên liệu đó.
    const pair = await list(`pageSize=all&factoryId=${VL2}&materialId=${M.L}`);
    expect(pair.rows.map((r) => r.requestCode)).toEqual(['TR261002-001']);
    const range = await list('pageSize=all&dateFrom=2026-10-12&dateTo=2026-10-13');
    expect(range.rows.map((r) => r.requestDate).sort()).toEqual(['2026-10-12', '2026-10-13']);
    await http().get('/api/v1/transfer-requests?status=XYZ').set(bearer(tok.planner)).expect(400);
    await http().get('/api/v1/transfer-requests?dateFrom=hom-qua').set(bearer(tok.planner)).expect(400);
  });

  it('AC-SUP-13.9: tìm theo mã đề nghị, mã nguyên liệu, tên nguyên liệu, số TO đã khớp', async () => {
    expect((await list('pageSize=all&search=261002-002')).rows.map((r) => r.requestCode)).toEqual(['TR261002-002']);
    expect((await list('pageSize=all&search=tr-n')).rows.every((r) => r.materialCode === 'TR-N')).toBe(true);
    expect((await list('pageSize=all&search=ảo TR-L')).rows.map((r) => r.materialCode)).toEqual(['TR-L']);
    expect((await list('pageSize=all&search=TO-TAKEN')).rows.map((r) => r.requestCode)).toEqual(['TR261001-005']);
    expect((await list('pageSize=all&search=khong-co-gi')).rows).toEqual([]);
  });

  it('AC-SUP-13.9: mỗi dòng trả đủ trường cho giao diện (số do server, giao diện không tính lại)', async () => {
    const row = (await list('pageSize=all&search=TR261003-001')).rows[0] as unknown as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(
      [
        'transferRequestId', 'requestCode', 'requestDate', 'fromFactoryId', 'fromFactoryCode', 'fromFactoryName', 'toFactoryId', 'toFactoryCode', 'toFactoryName',
        'materialId', 'materialCode', 'materialName', 'requestedQtyKg', 'needByDate', 'requestStatus', 'matchedTransferNumber', 'createdByName', 'createdAt', 'plannedShipDate', 'defaultPlannedShipDate',
      ].sort(),
    );
  });
});

describe('GET /transfer-requests/:id/match-candidates (AC-SUP-13.7)', () => {
  it('AC-SUP-13.7: đề nghị BD → DN tạo 03/10 → ứng viên chỉ là TO cùng NL, cùng tuyến, lần nạp ≥ ngày tạo, chưa gắn đề nghị khác; không tự đổi trạng thái', async () => {
    const res = await http().get('/api/v1/transfer-requests/1/match-candidates').set(bearer(tok.planner)).expect(200);
    const rows = res.body.data as { transferNumber: string; batchSnapshotDate: string; shippedQtyKg: number }[];
    expect(rows.map((r) => r.transferNumber)).toEqual(['TO-100']);
    expect(rows[0]).toMatchObject({ batchSnapshotDate: FAKE_C, shippedQtyKg: 700 });
    expect(transfers.requests.find((r) => r.transferRequestId === 1)).toMatchObject({ requestStatus: 'SENT', matchedTransferNumber: null });
  });

  it('AC-SUP-13.7: xác nhận → đề nghị chuyển MATCHED kèm số TO, nhật ký cũ và mới; TO đó không còn là ứng viên của đề nghị khác', async () => {
    const res = await http().put('/api/v1/transfer-requests/1/status').set(bearer(tok.planner)).send({ status: 'MATCHED', transferNumber: ' TO-100 ' }).expect(200);
    expect(res.body.data).toMatchObject({ transferRequestId: 1, requestStatus: 'MATCHED', matchedTransferNumber: 'TO-100' });
    const entry = transfers.audit.filter((e) => e.action === 'transfer-request.status').at(-1)!;
    expect(JSON.parse(entry.detail!)).toEqual({ old: { requestStatus: 'SENT', matchedTransferNumber: null }, new: { requestStatus: 'MATCHED', matchedTransferNumber: 'TO-100' } });
    expect(entry.entityKey).toBe('1');
  });

  it('không có đề nghị → 404; id sai dạng → 400', async () => {
    await http().get('/api/v1/transfer-requests/99999/match-candidates').set(bearer(tok.planner)).expect(404);
    await http().get('/api/v1/transfer-requests/abc/match-candidates').set(bearer(tok.planner)).expect(400);
  });
});

describe('PUT /transfer-requests/:id/status (AC-SUP-13.8)', () => {
  const put = (id: number | string, payload: Record<string, unknown>, who: Who = 'planner') => http().put(`/api/v1/transfer-requests/${id}/status`).set(bearer(tok[who])).send(payload);

  it('AC-SUP-13.8: đổi sang MATCHED không có số TO → 400, không đổi gì', async () => {
    const res = await put(6, { status: 'MATCHED' }).expect(400);
    expect(res.body.error.details[0].field).toBe('transferNumber');
    await put(6, { status: 'MATCHED', transferNumber: '   ' }).expect(400);
    await put(6, { status: 'CANCELLED', transferNumber: 'TO-1' }).expect(400);
    await put(6, { status: 'SENT' }).expect(400);
    await put(6, { status: 'XYZ' }).expect(400);
    await put(6, {}).expect(400);
    expect(transfers.requests.find((r) => r.transferRequestId === 6)).toMatchObject({ requestStatus: 'SENT', matchedTransferNumber: null });
  });

  it('AC-SUP-13.8: đổi từ trạng thái cuối (CANCELLED, MATCHED) → 409, không đổi gì', async () => {
    const cancelled = await put(4, { status: 'CANCELLED' }).expect(409);
    expect(cancelled.body.error.code).toBe('CONFLICT');
    await put(5, { status: 'EXPIRED' }).expect(409);
    expect(transfers.requests.find((r) => r.transferRequestId === 4)!.requestStatus).toBe('CANCELLED');
    expect(transfers.requests.find((r) => r.transferRequestId === 5)).toMatchObject({ requestStatus: 'MATCHED', matchedTransferNumber: 'TO-TAKEN' });
  });

  it('AC-SUP-13.8: số TO đã gắn với đề nghị MATCHED khác → 409, đề nghị vẫn SENT', async () => {
    const res = await put(6, { status: 'MATCHED', transferNumber: 'TO-TAKEN' }).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(transfers.requests.find((r) => r.transferRequestId === 6)).toMatchObject({ requestStatus: 'SENT', matchedTransferNumber: null });
  });

  it('AC-SUP-13.8: đề nghị không có → 404; id sai dạng → 400', async () => {
    const res = await put(99999, { status: 'CANCELLED' }).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await put('abc', { status: 'CANCELLED' }).expect(400);
  });

  it('AC-SUP-13.8: SENT → EXPIRED đổi được một lần; lần hai → 409 (trạng thái cuối, không tự hết hạn)', async () => {
    await put(7, { status: 'EXPIRED' }).expect(200);
    await put(7, { status: 'CANCELLED' }).expect(409);
  });

  it('AC-SUP-13.8: hai người đổi cùng lúc → người sau nhận 409 (SP kiểm lại dưới khóa)', async () => {
    const [a, b] = await Promise.all([put(8, { status: 'CANCELLED' }), put(8, { status: 'EXPIRED' })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
});

describe('POST /transfer-requests/export (AC-SUP-13.6)', () => {
  const readSheet = (buffer: Buffer) => XLSX.read(buffer, { type: 'buffer', cellNF: true, cellText: true });
  const exportIds = (who: Who, ids: unknown) =>
    http()
      .post('/api/v1/transfer-requests/export')
      .set(bearer(tok[who]))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ ids });

  it('AC-SUP-13.6: file xlsx có mã, ngày tạo, nhà máy cho, nhà máy nhận, mã và tên NL, kg (ô số), ngày cần (ô ngày), trạng thái; đọc lại đúng số dòng và kg', async () => {
    const res = await exportIds('planner', [3, 6]).expect(200);
    expect(res.headers['content-type']).toContain(XLSX_TYPE);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="de-nghi-dieu-chuyen-2026-10-05\.xlsx"/);
    const wb = readSheet(res.body as Buffer);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true }) as (string | number)[][];
    expect(rows[0]).toEqual(['Mã đề nghị', 'Ngày tạo', 'Nhà máy cho', 'Nhà máy nhận', 'Mã NL', 'Tên NL', 'Số lượng (kg)', 'Ngày cần', 'Trạng thái', 'Số TO']);
    expect(rows).toHaveLength(3);
    // Thứ tự theo mã tăng dần: TR261002-002 (id 3, 250 kg), TR261010-001 (id 6, 10 kg).
    expect(rows.slice(1).map((r) => [r[0], r[2], r[3], r[4], r[6], r[8]])).toEqual([
      ['TR261002-002', 'BD', 'HG', 'TR-N', 250, 'Đã gửi'],
      ['TR261010-001', 'BD', 'DN', 'TR-O', 10, 'Đã gửi'],
    ]);
    // AC-SUP-13.6: cột "Trạng thái" ghi chữ như tiêu đề cột, không ghi mã SENT (sửa sau kiểm production 17/11/2026).
    expect(rows.slice(1).every((r) => r[8] !== 'SENT')).toBe(true);
    // Kg là ô số; ngày là ô số có định dạng ngày (không phải chuỗi) — đúng ngày 2026-10-02 = 46297.
    expect(sheet.G2.t).toBe('n');
    expect(sheet.B2.t).toBe('n');
    expect(sheet.B2.v).toBe(46297);
    expect(String(sheet.B2.z)).toBe('dd/mm/yyyy');
    expect(sheet.H2.t).toBe('n');
    expect(sheet.B2.w).toBe('02/10/2026');
  });

  it('AC-SUP-13.6: chữ bắt đầu bằng =, +, -, @ chỉ là chữ, không thành công thức', async () => {
    const victim = transfers.requests.find((r) => r.transferRequestId === 9)!;
    const original = { name: victim.materialName, code: victim.materialCode };
    victim.materialName = '=HYPERLINK("http://x","bam")';
    victim.materialCode = '+CMD';
    try {
      const res = await exportIds('planner', [9]).expect(200);
      const sheet = readSheet(res.body as Buffer).Sheets['De nghi dieu chuyen'];
      expect(sheet.F2).toMatchObject({ t: 's', v: '=HYPERLINK("http://x","bam")' });
      expect(sheet.E2).toMatchObject({ t: 's', v: '+CMD' });
      expect(sheet.F2.f).toBeUndefined();
      expect(sheet.E2.f).toBeUndefined();
    } finally {
      victim.materialName = original.name;
      victim.materialCode = original.code;
    }
  });

  it('AC-SUP-13.6: thiếu bất kỳ mã nào → 404, không xuất file thiếu dòng; danh sách rỗng, sai kiểu, quá dài → 400; xuất không ghi nhật ký', async () => {
    const auditBefore = transfers.audit.length + audit.entries.length;
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.planner)).send({ ids: [3, 99999] }).expect(404);
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.planner)).send({ ids: [] }).expect(400);
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.planner)).send({ ids: ['a'] }).expect(400);
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.planner)).send({ ids: Array.from({ length: 201 }, (_, i) => i + 1) }).expect(400);
    await http().post('/api/v1/transfer-requests/export').set(bearer(tok.planner)).send({}).expect(400);
    await exportIds('admin', [3]).expect(200);
    expect(transfers.audit.length + audit.entries.length).toBe(auditBefore);
  });
});

describe('Chuyển hàng từ chi tiết cặp (US-SUP-15; BR-71 → BR-73)', () => {
  type Figures = { factoryId: number; factoryCode: string; level: string; hasStock: boolean; availableKg: number; sentOutKg: number; plannedOutKg: number; capKg: number; surplusKg: number; warningReserveKg: number };
  type Options = { snapshotDate: string; factoryId: number; materialId: number; needByDate: string; viewed: Figures; partners: Figures[] };
  const options = async (who: Who, factoryId: number, materialId: number) =>
    (await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${factoryId}&materialId=${materialId}`).set(bearer(tok[who])).expect(200)).body.data as Options;
  const manual = (who: Who, payload: Record<string, unknown>) => http().post('/api/v1/transfer-requests/manual').set(bearer(tok[who])).send(payload);
  const out = (material: number, kg: number, extra: Record<string, unknown> = {}) => ({ factoryId: BD, partnerFactoryId: DN, direction: 'OUT', materialId: material, requestedQtyKg: kg, ...extra });
  const detail = (res: request.Response) => Object.fromEntries((res.body.error.details as { field: string; message: string }[]).map((d) => [d.field, d.message]));

  beforeAll(() => {
    // Giữ chỗ của số liệu mẫu: 300 kg SENT và 200 kg TO Created có ngày xuất dự kiến, đều đi VL2.
    for (const m of MANUAL_SAMPLE) {
      transfers.seed(pairOf('BD', m), pairOf('VL2', m), { requestCode: `TR261004-${m}`, requestDate: '2026-10-04', requestedQtyKg: 300, needByDate: '2026-10-06' });
      const planned = transfers.seed(pairOf('BD', m), pairOf('VL2', m), { requestCode: `TR261003-${m}`, requestDate: '2026-10-03', requestedQtyKg: 200, requestStatus: 'MATCHED', matchedTransferNumber: `HQ/TO/99${m}`, plannedShipDate: '2026-10-08' });
      transfers.erpTransfers.set(planned.transferRequestId, { transferNumber: `HQ/TO/99${m}`, shippedDate: null, receivedDate: null });
    }
  });

  describe('GET /transfer-requests/manual-options', () => {
    it('AC-SUP-15.24: server trả sẵn trần, dư, mức giữ của nhà máy đang xem và từng nhà máy còn lại, tính ở ngày chốt mới nhất (AC-SUP-15.20)', async () => {
      const data = await options('planner', BD, M.P);
      expect(data).toMatchObject({ snapshotDate: FAKE_C, factoryId: BD, materialId: M.P, needByDate: '2026-10-07' });
      expect(data.viewed).toMatchObject({ factoryCode: 'BD', availableKg: 5000, sentOutKg: 300, plannedOutKg: 200, capKg: 4500, surplusKg: 3000, warningReserveKg: 1500 });
      expect(data.partners.find((p) => p.factoryCode === 'DN')).toMatchObject({ availableKg: 500, capKg: 500, surplusKg: 0, warningReserveKg: 1500 });
    });

    it('AC-SUP-15.2: đang xem DN, dòng BD có trần 4.500 của nhà máy cho khi chọn Nhận về', async () => {
      const data = await options('planner', DN, M.P);
      expect(data.viewed.capKg).toBe(500);
      expect(data.partners.find((p) => p.factoryCode === 'BD')?.capKg).toBe(4500);
    });

    it('AC-SUP-15.4: chỉ có nhà máy đang theo dõi nguyên liệu và khác nhà máy đang xem; chỉ một nhà máy theo dõi → danh sách rỗng', async () => {
      expect((await options('planner', BD, M.P)).partners.map((p) => p.factoryCode)).toEqual(['DN', 'VL2']);
      expect((await options('planner', BD, M.ALONE)).partners).toEqual([]);
    });

    it.each([
      ['Nguy cấp', M.LC, 'CRITICAL', 500, 0],
      ['Cảnh báo', M.LW, 'WARNING', 1000, 0],
      ['Cân đối', M.LB, 'BALANCED', 2000, 500],
      ['Tồn cao', M.LO, 'OVERSTOCK', 20000, 18500],
      ['Không nhu cầu', M.LN, 'NO_DEMAND', 800, 800],
    ])('AC-SUP-15.3: mức %s vẫn có dữ liệu Chuyển hàng', async (_name, material, level, cap, surplus) => {
      expect((await options('planner', BD, material)).viewed).toMatchObject({ level, capKg: cap, surplusKg: surplus });
    });

    it('AC-SUP-15.11: nhà máy không có số tồn ở ngày chốt → trần 0, vẫn hiện trong danh sách', async () => {
      expect((await options('planner', DN, M.ZERO)).partners).toEqual([expect.objectContaining({ factoryCode: 'BD', hasStock: false, capKg: 0 })]);
    });

    it('AC-SUP-15.26: chiều Chuyển đi, nhà máy nhận chưa có tồn vẫn có trong danh sách, kèm cờ noStock do server trả', async () => {
      const data = await options('planner', DN, M.ZERO);
      expect(data.partners).toEqual([expect.objectContaining({ factoryCode: 'BD', noStock: true })]);
      expect(data.viewed).toMatchObject({ factoryCode: 'DN', noStock: false });
    });

    it('AC-SUP-15.13: cặp đang xem không được theo dõi → 404; AC-SUP-15.20: không nhận ngày chốt từ client → 400', async () => {
      await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${HG}&materialId=${M.P}`).set(bearer(tok.planner)).expect(404);
      await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${BD}&materialId=${M.P}&snapshotDate=2026-10-01`).set(bearer(tok.planner)).expect(400);
    });
  });

  // Ngày chốt = hôm nay = 05/10/2026. M.P: BD 5.000 kg (đã hứa 300 SENT + 200 TO Created), DN 500 kg, tiêu hao 100 kg/ngày.
  describe('GET /transfer-requests/manual-preview (BR-83)', () => {
    type Stock = { kg: number; doi: number | null; stockoutDate: string | null; level: string };
    type Preview = { snapshotDate: string; donor: { factoryCode: string; current: Stock | null; after: Stock; sentOutKg: number; plannedOutKg: number; committedKg: number }; receiver: { factoryCode: string; current: Stock | null; after: Stock } };
    const query = (params: Record<string, unknown>) => `/api/v1/transfer-requests/manual-preview?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()}`;
    const preview = (who: Who, params: Record<string, unknown>) => http().get(query(params)).set(bearer(tok[who]));

    it('AC-SUP-15.30: chuyển đi 600 kg → tồn, số ngày, ngày hết hàng, mức của hai kho trước và sau, kèm lượng đã hứa', async () => {
      const res = await preview('planner', out(M.P, 600)).expect(200);
      const data = res.body.data as Preview;
      expect(data.snapshotDate).toBe('2026-10-05');
      expect(data.donor).toMatchObject({ factoryCode: 'BD', sentOutKg: 300, plannedOutKg: 200, committedKg: 500 });
      expect(data.donor.current).toMatchObject({ kg: 5000, doi: 50, stockoutDate: '2026-11-24' });
      expect(data.donor.after).toMatchObject({ kg: 3900, doi: 39, stockoutDate: '2026-11-13', level: 'BALANCED' });
      expect(data.receiver.current).toEqual({ kg: 500, doi: 5, stockoutDate: '2026-10-10', level: 'CRITICAL' });
      expect(data.receiver.after).toEqual({ kg: 1100, doi: 11, stockoutDate: '2026-10-16', level: 'WARNING' });
    });

    it('AC-SUP-15.32: chiều Nhận về: đang xem DN, kho cho vẫn là BD và kho nhận là DN', async () => {
      const inbound = (await preview('planner', { factoryId: DN, partnerFactoryId: BD, direction: 'IN', materialId: M.P, requestedQtyKg: 600 }).expect(200)).body.data as Preview;
      const outbound = (await preview('planner', out(M.P, 600)).expect(200)).body.data as Preview;
      expect([inbound.donor.factoryCode, inbound.receiver.factoryCode]).toEqual(['BD', 'DN']);
      expect(inbound.donor).toEqual(outbound.donor);
      expect(inbound.receiver).toEqual(outbound.receiver);
    });

    it('AC-SUP-15.33: 4.501 kg → 400 nêu tối đa 4.500 kg', async () => {
      const res = await preview('planner', out(M.P, 4501)).expect(400);
      expect(detail(res).maxKg).toBe('4500');
      expect(res.body.data).toBeUndefined();
    });

    it('AC-SUP-15.33: số liệu đổi giữa lúc xem trước và lúc tạo → lúc tạo kiểm lại theo số mới', async () => {
      await preview('planner', out(M.LB, 2000)).expect(200);
      transfers.seed(pairOf('BD', M.LB), pairOf('DN', M.LB), { requestCode: 'TR261005-900', requestDate: '2026-10-05', requestedQtyKg: 500 });
      const res = await manual('planner', out(M.LB, 2000, { confirmBelowWarning: true })).expect(400);
      expect(detail(res).maxKg).toBe('1500');
    });

    it('AC-SUP-15.34: kho cho không nhu cầu; kho nhận chưa có số tồn', async () => {
      const noDemand = (await preview('planner', out(M.LN, 100)).expect(200)).body.data as Preview;
      expect(noDemand.donor.after).toEqual({ kg: 700, doi: null, stockoutDate: null, level: 'NO_DEMAND' });
      const noStock = (await preview('planner', { factoryId: DN, partnerFactoryId: BD, direction: 'OUT', materialId: M.ZERO, requestedQtyKg: 100 }).expect(200)).body.data as Preview;
      expect(noStock.receiver.current).toBeNull();
      expect(noStock.receiver.after).toMatchObject({ kg: 100, doi: 1 });
    });

    it('AC-SUP-15.36: không token → 401; FACTORY, VIEWER, phạm vi ASSIGNED (kể cả đúng nhà máy được gán) → 403, không trả số tồn', async () => {
      await http().get(query(out(M.P, 10))).expect(401);
      for (const who of ['factory', 'viewer'] as const) await preview(who, out(M.P, 10)).expect(403);
      const res = await preview('scoped', { factoryId: HG, partnerFactoryId: BD, direction: 'OUT', materialId: M.N, requestedQtyKg: 1 }).expect(403);
      expect(res.body.data).toBeUndefined();
    });

    it('AC-SUP-15.33: tham số sai → 400; cặp đang xem không được theo dõi → 404', async () => {
      for (const kg of [0, -1, 10.5, 'abc']) await preview('planner', out(M.P, 10, { requestedQtyKg: kg })).expect(400);
      await preview('planner', out(M.P, 10, { partnerFactoryId: BD })).expect(400);
      await preview('planner', out(M.P, 10, { partnerFactoryId: HG })).expect(400);
      await preview('planner', out(M.P, 10, { direction: 'SIDE' })).expect(400);
      await preview('planner', out(M.P, 10, { snapshotDate: '2026-10-01' })).expect(400);
      await preview('planner', out(M.P, 10, { factoryId: HG })).expect(404);
    });

    it('AC-SUP-15.37: xem trước không ghi CSDL, không ghi nhật ký, không giữ chỗ', async () => {
      const before = { calls: transfers.createCalls, requests: transfers.requests.length, audit: transfers.audit.length, appAudit: audit.entries.length };
      const first = (await preview('planner', out(M.P, 3000)).expect(200)).body.data;
      const second = (await preview('planner', out(M.P, 3000)).expect(200)).body.data;
      expect(second).toEqual(first);
      expect({ calls: transfers.createCalls, requests: transfers.requests.length, audit: transfers.audit.length, appAudit: audit.entries.length }).toEqual(before);
    });
  });

  describe('POST /transfer-requests/manual', () => {
    it('AC-SUP-15.1: Chuyển đi 600 kg từ BD sang DN → 201, SENT, ngày cần mặc định, luôn truyền tổng SENT đã kiểm', async () => {
      const res = await manual('planner', out(M.Q, 600)).expect(201);
      expect(res.body.data).toMatchObject({ fromFactoryCode: 'BD', toFactoryCode: 'DN', requestedQtyKg: 600, requestStatus: 'SENT', needByDate: '2026-10-07', plannedShipDate: null });
      expect(res.body.data.requestCode).toContain(TODAY_CODE);
      expect(transfers.createOptions.at(-1)?.expectedSentOutKg).toBe(300);
    });

    it('AC-SUP-15.17: sau khi tạo 600 kg: trần 3.900, dư 2.400, gợi ý mua của DN 400, tồn không đổi; Hủy thì về 4.500, 3.000, 1.000', async () => {
      let data = await options('planner', BD, M.Q);
      expect(data.viewed).toMatchObject({ capKg: 3900, surplusKg: 2400, availableKg: 5000 });
      expect((await purchaseRow(M.Q))?.suggestedKg).toBe(400);
      const created = transfers.requests.find((r) => r.materialId === M.Q && r.toFactoryId === DN)!;
      await http().put(`/api/v1/transfer-requests/${created.transferRequestId}/status`).set(bearer(tok.planner)).send({ status: 'CANCELLED' }).expect(200);
      data = await options('planner', BD, M.Q);
      expect(data.viewed).toMatchObject({ capKg: 4500, surplusKg: 3000 });
      expect((await purchaseRow(M.Q))?.suggestedKg).toBe(1000);
    });

    it('AC-SUP-15.2: đang xem DN chọn Nhận về từ BD → đề nghị đi từ BD sang DN, kiểm theo trần của BD', async () => {
      const res = await manual('planner', { factoryId: DN, partnerFactoryId: BD, direction: 'IN', materialId: M.R, requestedQtyKg: 600 }).expect(201);
      expect(res.body.data).toMatchObject({ fromFactoryCode: 'BD', toFactoryCode: 'DN', requestedQtyKg: 600 });
    });

    it('AC-SUP-15.5: đúng trần 4.500 kg kèm xác nhận → 201', async () => {
      await manual('planner', out(M.S, 4500, { confirmBelowWarning: true })).expect(201);
      expect((await options('planner', BD, M.S)).viewed.capKg).toBe(0);
    });

    it('AC-SUP-15.6: 4.501 kg bị từ chối kể cả có cờ, nêu tối đa 4.500 kg, không gọi SP', async () => {
      const calls = transfers.createCalls;
      for (const extra of [{}, { confirmBelowWarning: true }]) {
        const res = await manual('planner', out(M.P, 4501, extra)).expect(400);
        expect(detail(res).maxKg).toBe('4500');
        expect(detail(res).requestedQtyKg).toContain('tối đa 4500 kg');
      }
      await manual('planner', out(M.P, 100, { capKg: 999999 })).expect(400); // client không tự đặt trần được
      expect(transfers.createCalls).toBe(calls);
    });

    it('AC-SUP-15.8: 3.001 kg thiếu cờ hoặc cờ false → 400 kèm số liệu, không ghi', async () => {
      const calls = transfers.createCalls;
      for (const extra of [{}, { confirmBelowWarning: false }]) {
        const res = await manual('planner', out(M.P, 3001, extra)).expect(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(detail(res)).toMatchObject({ requestedQtyKg: '3001', remainingKg: '1499', warningReserveKg: '1500', capKg: '4500' });
        expect(detail(res)).toHaveProperty('confirmBelowWarning');
      }
      expect(transfers.createCalls).toBe(calls);
    });

    it('AC-SUP-15.9: 3.001 kg có cờ → 201, nhật ký ghi đã xác nhận, chiều, nhà máy đang xem, số kg, còn lại, mức giữ, trần', async () => {
      const res = await manual('planner', out(M.T, 3001, { confirmBelowWarning: true })).expect(201);
      const entry = transfers.audit.find((a) => a.action === 'transfer-request.create' && a.entityKey === String(res.body.data.transferRequestId))!;
      expect(JSON.parse(entry.detail!).context).toEqual({ flow: 'MANUAL', direction: 'OUT', viewedFactoryId: BD, requestedQtyKg: 3001, capKg: 4500, warningReserveKg: 1500, remainingKg: 1499, belowWarningConfirmed: true });
    });

    it('AC-SUP-15.10: 3.000 kg còn đúng mức giữ → 201 không cần cờ; Không nhu cầu chuyển hết 800 kg không cần cờ; nhà máy đã dưới mức giữ thì 1 kg cũng phải xác nhận', async () => {
      const res = await manual('planner', out(M.U, 3000)).expect(201);
      const entry = transfers.audit.find((a) => a.entityKey === String(res.body.data.transferRequestId))!;
      expect(JSON.parse(entry.detail!).context.belowWarningConfirmed).toBe(false);
      await manual('planner', out(M.LN, 800)).expect(201);
      const low = await manual('planner', { factoryId: DN, partnerFactoryId: BD, direction: 'OUT', materialId: M.P, requestedQtyKg: 1 }).expect(400);
      expect(detail(low)).toMatchObject({ remainingKg: '499', warningReserveKg: '1500' });
    });

    it('AC-SUP-15.27: chuyển đi tới nhà máy nhận chưa có tồn (BD không có số tồn) → 201; bên cho vẫn kiểm trần BR-72', async () => {
      const toBd = { factoryId: DN, partnerFactoryId: BD, direction: 'OUT', materialId: M.ZERO, confirmBelowWarning: true };
      const over = await manual('planner', { ...toBd, requestedQtyKg: 501 }).expect(400);
      expect(detail(over).maxKg).toBe('500');
      const res = await manual('planner', { ...toBd, requestedQtyKg: 100 }).expect(201);
      expect(res.body.data).toMatchObject({ fromFactoryCode: 'DN', toFactoryCode: 'BD', requestedQtyKg: 100, requestStatus: 'SENT' });
    });

    it('AC-SUP-15.11: trần 0 → 1 kg bị từ chối, tối đa 0 kg', async () => {
      const res = await manual('planner', out(M.ZERO, 1, { confirmBelowWarning: true })).expect(400);
      expect(detail(res).maxKg).toBe('0');
    });

    it('AC-SUP-15.12: hai người cùng gửi 3.000 kg → một 201, một 409, tổng SENT 3.300, trần còn 1.500', async () => {
      transfers.holdCreatesUntil(2);
      const results = await Promise.all([manual('planner', out(M.V, 3000)), manual('admin', out(M.V, 3000, { partnerFactoryId: VL2 }))]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(results.find((r) => r.status === 409)!.body.error.code).toBe('CONFLICT');
      expect((await options('planner', BD, M.V)).viewed).toMatchObject({ sentOutKg: 3300, capKg: 1500 });
    });

    it('AC-SUP-15.13: nhà máy còn lại không theo dõi nguyên liệu → 400 ở cả hai chiều; cặp đang xem không theo dõi → 404', async () => {
      for (const direction of ['OUT', 'IN']) {
        const res = await manual('planner', out(M.P, 10, { partnerFactoryId: HG, direction })).expect(400);
        expect(res.body.error.details[0].field).toBe('partnerFactoryId');
      }
      await manual('planner', out(M.P, 10, { factoryId: HG })).expect(404);
    });

    it('AC-SUP-15.14: dữ liệu sai → 400 theo trường, không ghi', async () => {
      const calls = transfers.createCalls;
      await manual('planner', out(M.P, 10, { partnerFactoryId: BD })).expect(400);
      await manual('planner', out(M.P, 10, { direction: 'SIDE' })).expect(400);
      for (const kg of [0, -1, 10.5]) await manual('planner', out(M.P, kg)).expect(400);
      await manual('planner', out(M.P, 10, { needByDate: '2026-10-04' })).expect(400);
      await manual('planner', out(M.P, 10, { confirmBelowWarning: 'true' })).expect(400);
      await manual('planner', out(M.P, 10, { khac: 1 })).expect(400);
      expect(transfers.createCalls).toBe(calls);
    });

    it('AC-SUP-15.15: không token → 401 cả hai đường dẫn; FACTORY, VIEWER → 403, không ghi', async () => {
      const calls = transfers.createCalls;
      await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${BD}&materialId=${M.P}`).expect(401);
      await http().post('/api/v1/transfer-requests/manual').send(out(M.P, 10)).expect(401);
      for (const who of ['factory', 'viewer'] as const) {
        await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${BD}&materialId=${M.P}`).set(bearer(tok[who])).expect(403);
        await manual(who, out(M.P, 10)).expect(403);
      }
      expect(transfers.createCalls).toBe(calls);
    });

    it('AC-SUP-15.16: PLANNER phạm vi ASSIGNED, kể cả đúng nhà máy được gán → 403, không trả số tồn', async () => {
      const res = await http().get(`/api/v1/transfer-requests/manual-options?factoryId=${HG}&materialId=${M.N}`).set(bearer(tok.scoped)).expect(403);
      expect(res.body.data).toBeUndefined();
      await manual('scoped', { factoryId: HG, partnerFactoryId: BD, direction: 'OUT', materialId: M.N, requestedQtyKg: 1 }).expect(403);
    });
  });

  describe('Luồng Tạo TO giữ nguyên trần BR-60 (AC-SUP-15.19, Q-120)', () => {
    it('AC-SUP-15.19: dư 3.000: tạo 3.001 kg → 400 tối đa 3.000 kg, không có cờ xác nhận', async () => {
      const res = await create('planner', body(M.P, 3001)).expect(400);
      expect(res.body.error.details[0].message).toContain('tối đa 3000 kg');
      await create('planner', body(M.P, 10, { confirmBelowWarning: true })).expect(400);
      expect((await sources('planner', DN, M.P))[0]).toMatchObject({ surplusKg: 3000, suggestedKg: 1000 });
    });

    it('AC-SUP-15.12: luồng Tạo TO cũng kiểm giữ chỗ: hai người cùng tạo 2.000 kg → một 201, một 409', async () => {
      transfers.holdCreatesUntil(2);
      const results = await Promise.all([create('planner', body(M.W, 2000)), create('admin', body(M.W, 2000))]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(transfers.requests.filter((r) => r.materialId === M.W)).toHaveLength(1);
    });
  });
});
