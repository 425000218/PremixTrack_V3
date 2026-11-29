// E2E "Đồng ý tạo TO" (F09, US-SUP-14; AC-SUP-14.2, .4 → .15, .19, .25, .26) qua HTTP thật: Controller, DTO, Guard, Service, domain, cổng ERP THẬT (HttpErpTransferGateway)
// gọi một máy chủ ERP giả chạy trên 127.0.0.1, mô phỏng hợp đồng MOCK_SV (chống trùng theo requestCode). Kho đề nghị là bản giả mô phỏng SP (tests/support/transferRequestFakes.ts);
// SP thật kiểm ở tests/db/transferRequestErp.db.test.ts. Không gọi MOCK_SV production, không cần CSDL.
import 'reflect-metadata';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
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
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, REFRESH_TOKEN_REPOSITORY, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { CONFIG_REPOSITORY, FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { GetSystemConfigService } from '../../src/modules/master-data/services/get-system-config.service.js';
import { POSITION_REPOSITORY, type PositionPairData } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { ERP_PURCHASE_GATEWAY, PURCHASE_NEED_REPOSITORY, PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER } from '../../src/modules/purchase-request/ports.js';
import { XlsxRequestWorkbookBuilder } from '../../src/modules/purchase-request/infrastructure/excel/request-workbook.js';
import { PURCHASE_REQUEST_CONTROLLERS, PURCHASE_REQUEST_SERVICES } from '../../src/modules/purchase-request/purchase-request.module.js';
import { XlsxTransferWorkbookBuilder } from '../../src/modules/transfer-request/infrastructure/excel/transfer-workbook.js';
import { HttpErpTransferGateway } from '../../src/modules/transfer-request/infrastructure/http-erp-transfer-gateway.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, TRANSFER_WORKBOOK_BUILDER, type ErpTransferGateway, type TransferRequestRecord } from '../../src/modules/transfer-request/ports.js';
import { TRANSFER_REQUEST_CONTROLLERS, TRANSFER_REQUEST_SERVICES } from '../../src/modules/transfer-request/transfer-request.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, FakeRefreshTokenRepository, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeConfigRepository } from '../support/configFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, FakePositionRepository, fixturePairs } from '../support/positionFakes.js';
import { FakePurchaseNeedRepository } from '../support/purchaseNeedFakes.js';
import { FakeErpPurchaseGateway, FakePurchaseRequestRepository } from '../support/purchaseRequestFakes.js';
import { FakeTransferRequestRepository, NotConfiguredErpGateway, TransferAwarePositionRepository, type FakeTrackedPair } from '../support/transferRequestFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-to-abcdefghij';
const PASSWORD = 'approve-pass-1';
const ERP_KEY = 'khoa-erp-gia-trong-test';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, scoped: 6 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'to.admin', planner: 'to.planner', factory: 'to.factory', viewer: 'to.viewer', scoped: 'to.scoped' };
const DN = FAKE_FACTORY_IDS.DN;
const BD = FAKE_FACTORY_IDS.BD;
const HG = FAKE_FACTORY_IDS.HG;
const MATERIAL = 501;
/** Hôm nay của test = FAKE_C (05/10/2026). */
const SHIP = '2026-10-07';

/** ERP giả theo hợp đồng MOCK_SV `src/erpWrite.js`: chống trùng theo requestCode, lần đầu quyết định ngày (Q-109). */
class FakeErpServer {
  server!: Server;
  baseUrl = '';
  orders = new Map<string, Record<string, unknown>>();
  posts: Record<string, unknown>[] = [];
  gets: string[] = [];
  seq = 0;
  /** Thay hành vi của lần gọi kế tiếp; trả true = đã xử lý xong phản hồi. */
  onPost: ((res: ServerResponse, req: IncomingMessage, body: Record<string, unknown>) => boolean) | null = null;
  onGet: ((res: ServerResponse, req: IncomingMessage) => boolean) | null = null;
  delayMs = 0;

  reset() {
    this.posts = [];
    this.gets = [];
    this.onPost = null;
    this.onGet = null;
    this.delayMs = 0;
  }

  /** Tạo TO như ERP thật, không trả lời: mô phỏng mất phản hồi sau khi ERP đã ghi. */
  create(body: Record<string, unknown>) {
    const code = String(body.requestCode);
    const old = this.orders.get(code);
    if (old) return { replay: true, order: old };
    this.seq += 1;
    const lines = (body.lines as { itemCode: string; qty: number }[]).map((l) => ({ itemCode: l.itemCode, qty: l.qty }));
    const order = { toNo: `HQ/TO/${99000000 + this.seq}`, status: 'Created', from: body.from, to: body.to, createdDate: '2026-10-04', plannedShipDate: body.plannedShipDate, plannedReceiveDate: body.plannedReceiveDate, autoIssue: null, lines };
    this.orders.set(code, order);
    return { replay: false, order };
  }

  async start() {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const send = () => {
          if (req.method === 'POST') {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
            this.posts.push(body);
            if (this.onPost?.(res, req, body)) return;
            const { replay, order } = this.create(body);
            return reply(res, replay ? 200 : 201, { idempotentReplay: replay, requestCode: body.requestCode, transactionDate: '2026-10-04', visibleInReportDate: '2026-10-05', to: order });
          }
          this.gets.push(req.url ?? '');
          if (this.onGet?.(res, req)) return;
          const code = decodeURIComponent((req.url ?? '').split('/').pop() ?? '');
          const order = this.orders.get(code);
          return order ? reply(res, 200, { requestCode: code, type: 'TO', to: order }) : reply(res, 404, { error: 'Chưa có chứng từ', code: 'NOT_FOUND' });
        };
        if (this.delayMs > 0) setTimeout(send, this.delayMs);
        else send();
      });
    });
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.baseUrl = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop() {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }
}

function reply(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

/** Đổi được giữa cổng thật và trạng thái chưa cấu hình (AC-SUP-14.14). */
class SwitchableGateway implements ErpTransferGateway {
  constructor(public current: ErpTransferGateway) {}
  isConfigured() {
    return this.current.isConfigured();
  }
  createTransferOrder(c: Parameters<ErpTransferGateway['createTransferOrder']>[0]) {
    return this.current.createTransferOrder(c);
  }
  findByRequestCode(code: string) {
    return this.current.findByRequestCode(code);
  }
  findOrderHint(code: string) {
    return this.current.findOrderHint(code);
  }
}

let app: INestApplication;
let transfers: FakeTransferRequestRepository;
const erp = new FakeErpServer();
let realGateway: HttpErpTransferGateway;
const gateway = new SwitchableGateway(new NotConfiguredErpGateway());
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

const base = fixturePairs()[0];
const pairData = (factoryId: number, factoryCode: string, sohKg: number): PositionPairData => ({
  ...base,
  factoryId,
  factoryCode,
  factoryName: `Nhà máy ${factoryCode}`,
  materialId: MATERIAL,
  materialCode: 'TO-M',
  materialName: 'Nguyên liệu ảo TO-M',
  sohKg,
  forecastMonthKg: 100 * FAKE_CONFIG.standardMonthDays,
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
  plannedTransfers: [],
});
const PAIRS = [pairData(DN, 'DN', 500), pairData(BD, 'BD', 5000), pairData(HG, 'HG', 500)];
const tracked: FakeTrackedPair[] = PAIRS.map((p) => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName, sohKg: p.sohKg }));
const pairOf = (code: string) => tracked.find((p) => p.factoryCode === code)!;

let nextCode = 100;
const seedRequest = (over: Partial<Pick<TransferRequestRecord, 'requestStatus' | 'plannedShipDate' | 'matchedTransferNumber'>> = {}, to = 'DN') =>
  transfers.seed(pairOf('BD'), pairOf(to), { requestCode: `TR261005-${++nextCode}`, requestDate: FAKE_C, requestedQtyKg: 600, needByDate: '2026-10-09', ...over });
const approve = (id: number, body: Record<string, unknown> = { plannedShipDate: SHIP }, who: Who = 'planner') => http().post(`/api/v1/transfer-requests/${id}/approve`).set(bearer(who)).send(body);
const setStatus = (id: number, status: string) => http().put(`/api/v1/transfer-requests/${id}/status`).set(bearer('planner')).send({ status });
const find = (id: number) => transfers.requests.find((r) => r.transferRequestId === id)!;
const results = (id: number, result: string) => transfers.timelineAudit.filter((a) => a.transferRequestId === id && a.action === 'transfer-request.erp-result' && a.result === result);

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  await erp.start();
  realGateway = new HttpErpTransferGateway({ sources: [{ id: 'erp-test', label: 'ERP test', baseUrl: erp.baseUrl, apiKey: ERP_KEY }], timeoutMs: 400, writeSourceId: 'erp-test' });
  gateway.current = realGateway;

  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const scoped = fakeUser(ID.scoped, USERNAME.scoped, 'PLANNER', hash, [HG]);
  scoped.user.factoryScope = 'ASSIGNED';
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
    scoped,
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  transfers = new FakeTransferRequestRepository(tracked, assigned);
  const purchases = new FakePurchaseRequestRepository(PAIRS.map((p) => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName })), [], assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...TRANSFER_REQUEST_CONTROLLERS, ...PURCHASE_REQUEST_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: CONFIG_REPOSITORY, useValue: new FakeConfigRepository() },
      GetSystemConfigService,
      { provide: TRANSFER_REQUEST_REPOSITORY, useValue: transfers },
      { provide: TRANSFER_WORKBOOK_BUILDER, useClass: XlsxTransferWorkbookBuilder },
      { provide: ERP_TRANSFER_GATEWAY, useValue: gateway },
      { provide: PURCHASE_REQUEST_REPOSITORY, useValue: purchases },
      { provide: ERP_PURCHASE_GATEWAY, useValue: Object.assign(new FakeErpPurchaseGateway(), { configured: false }) },
      { provide: PURCHASE_NEED_REPOSITORY, useValue: new FakePurchaseNeedRepository([], assigned) },
      { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
      { provide: POSITION_REPOSITORY, useValue: new TransferAwarePositionRepository(new FakePositionRepository(undefined, PAIRS, assigned), transfers) },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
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
  class ApproveTestModule {}

  app = configureApp(await NestFactory.create(ApproveTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
  await erp.stop();
});

beforeEach(() => {
  erp.reset();
  gateway.current = realGateway;
});

describe('Đồng ý thành công', () => {
  it('AC-SUP-14.2: gọi ERP đúng một lần, trả 200 kèm số TO, đề nghị MATCHED, có dòng TO', async () => {
    const r = seedRequest();
    const res = await approve(r.transferRequestId).expect(200);
    expect(erp.posts).toHaveLength(1);
    expect(erp.posts[0]).toEqual({ requestCode: r.requestCode, from: 'BD', to: 'DN', lines: [{ itemCode: 'TO-M', qty: 600 }], plannedShipDate: SHIP, plannedReceiveDate: '2026-10-09' });
    expect(res.body.data).toMatchObject({ requestStatus: 'MATCHED', plannedShipDate: SHIP, idempotentReplay: false, plannedShipDateChanged: false });
    expect(res.body.data.matchedTransferNumber).toMatch(/^HQ\/TO\/99\d{6}$/);
    expect(transfers.erpTransfers.get(r.transferRequestId)?.transferNumber).toBe(res.body.data.matchedTransferNumber);
    expect(results(r.transferRequestId, 'SUCCESS')).toHaveLength(1);
  });

  it('AC-SUP-14.4: đúng hôm nay được nhận', async () => {
    await approve(seedRequest().transferRequestId, { plannedShipDate: FAKE_C }).expect(200);
  });

  it('AC-SUP-14.19: sau khi Đồng ý, gợi ý mua của cặp nhận và dư nhà máy cho không đổi so với lúc SENT', async () => {
    const before = await http().get('/api/v1/purchase-requests/suggestions?pageSize=all').set(bearer('planner')).expect(200);
    const baseline = (before.body.data as { factoryId: number; materialId: number; suggestedKg: number }[]).find((x) => x.factoryId === DN && x.materialId === MATERIAL)?.suggestedKg ?? 0;
    const sources = await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${HG}&materialId=${MATERIAL}`).set(bearer('planner')).expect(200);
    const surplus = (sources.body.data as { fromFactoryId: number; surplusKg: number }[]).find((x) => x.fromFactoryId === BD)?.surplusKg ?? 0;

    const r = seedRequest();
    const sent = await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${HG}&materialId=${MATERIAL}`).set(bearer('planner')).expect(200);
    const surplusSent = (sent.body.data as { fromFactoryId: number; surplusKg: number }[]).find((x) => x.fromFactoryId === BD)?.surplusKg ?? 0;
    expect(surplusSent).toBe(Math.max(0, surplus - 600));

    await approve(r.transferRequestId).expect(200);
    const after = await http().get('/api/v1/purchase-requests/suggestions?pageSize=all').set(bearer('planner')).expect(200);
    const row = (after.body.data as { factoryId: number; materialId: number; suggestedKg: number; plannedTransferInKg: number; inTransitKg: number }[]).find((x) => x.factoryId === DN && x.materialId === MATERIAL);
    expect(row?.suggestedKg ?? 0).toBe(Math.max(0, baseline - 600));
    const matched = await http().get(`/api/v1/transfer-requests/suggestions?factoryId=${HG}&materialId=${MATERIAL}`).set(bearer('planner')).expect(200);
    expect((matched.body.data as { fromFactoryId: number; surplusKg: number }[]).find((x) => x.fromFactoryId === BD)?.surplusKg ?? 0).toBe(surplusSent);
  });
});

describe('Dữ liệu và trạng thái sai', () => {
  it('AC-SUP-14.4: ngày trước hôm nay, sai dạng, bỏ trống → 400 theo trường, không gọi ERP, giữ SENT', async () => {
    const r = seedRequest();
    for (const body of [{ plannedShipDate: '2026-10-04' }, { plannedShipDate: '07/10/2026' }, {}]) {
      const res = await approve(r.transferRequestId, body).expect(400);
      expect(JSON.stringify(res.body.error.details)).toContain('plannedShipDate');
    }
    expect(erp.posts).toHaveLength(0);
    expect(find(r.transferRequestId).requestStatus).toBe('SENT');
  });

  it('AC-SUP-14.5: MATCHED, EXPIRED, CANCELLED → 409, không gọi ERP; không tồn tại → 404', async () => {
    for (const requestStatus of ['MATCHED', 'EXPIRED', 'CANCELLED'] as const) {
      await approve(seedRequest({ requestStatus, matchedTransferNumber: requestStatus === 'MATCHED' ? 'HQ/TO/99111111' : null }).transferRequestId).expect(409);
    }
    await approve(999999).expect(404);
    expect(erp.posts).toHaveLength(0);
  });
});

describe('Quyền và phạm vi', () => {
  it('AC-SUP-14.6: chưa đăng nhập → 401; FACTORY, VIEWER → 403; không gọi ERP, không ghi', async () => {
    const r = seedRequest();
    await http().post(`/api/v1/transfer-requests/${r.transferRequestId}/approve`).send({ plannedShipDate: SHIP }).expect(401);
    await approve(r.transferRequestId, { plannedShipDate: SHIP }, 'factory').expect(403);
    await approve(r.transferRequestId, { plannedShipDate: SHIP }, 'viewer').expect(403);
    expect(erp.posts).toHaveLength(0);
    expect(find(r.transferRequestId).plannedShipDate).toBeNull();
  });

  it('AC-SUP-14.7: đủ mã quyền nhưng phạm vi ASSIGNED, kể cả được gán đúng nhà máy nhận → 403', async () => {
    const r = seedRequest({}, 'HG');
    await approve(r.transferRequestId, { plannedShipDate: SHIP }, 'scoped').expect(403);
    expect(erp.posts).toHaveLength(0);
  });

  it('AC-SUP-14.7: dòng thời gian: ASSIGNED xem được đề nghị có nhà máy của mình; ngoài phạm vi → 403', async () => {
    const mine = seedRequest({}, 'HG');
    const other = seedRequest();
    await http().get(`/api/v1/transfer-requests/${mine.transferRequestId}/timeline`).set(bearer('factory')).expect(200);
    await http().get(`/api/v1/transfer-requests/${other.transferRequestId}/timeline`).set(bearer('factory')).expect(403);
    await http().get(`/api/v1/transfer-requests/${other.transferRequestId}/timeline`).expect(401);
    await http().get('/api/v1/transfer-requests/999999/timeline').set(bearer('planner')).expect(404);
  });
});

describe('ERP lỗi: đề nghị giữ SENT, ghi FAILURE, trả 424', () => {
  const expectKept = (id: number) => {
    expect(find(id).requestStatus).toBe('SENT');
    expect(transfers.erpTransfers.has(id)).toBe(false);
    expect(results(id, 'FAILURE')).toHaveLength(1);
  };

  it('AC-SUP-14.8: mất kết nối → 424 ERP_UNREACHABLE, thông báo không lộ địa chỉ hay khóa', async () => {
    erp.onPost = (_res, req) => (req.socket.destroy(), true);
    const r = seedRequest();
    const res = await approve(r.transferRequestId).expect(424);
    expect(res.body.error.code).toBe('ERP_UNREACHABLE');
    expect(JSON.stringify(res.body)).not.toMatch(/127\.0\.0\.1|khoa-erp/);
    expectKept(r.transferRequestId);
  });

  it('AC-SUP-14.8: quá giờ → 424 ERP_TIMEOUT, nói rõ chưa biết ERP đã tạo TO hay chưa', async () => {
    erp.onPost = () => true;
    const r = seedRequest();
    const res = await approve(r.transferRequestId).expect(424);
    expect(res.body.error.code).toBe('ERP_TIMEOUT');
    expect(res.body.error.message).toContain('chưa biết TO đã được tạo hay chưa');
    expectKept(r.transferRequestId);
  });

  it('AC-SUP-14.8: ERP từ chối khóa → 424 ERP_AUTH_REJECTED', async () => {
    erp.onPost = (res) => (reply(res, 401, { error: 'Sai khóa', code: 'UNAUTHORIZED' }), true);
    const r = seedRequest();
    expect((await approve(r.transferRequestId).expect(424)).body.error.code).toBe('ERP_AUTH_REJECTED');
    expectKept(r.transferRequestId);
  });

  it.each([[400, 'VALIDATION'], [409, 'BUSINESS_RULE'], [409, 'REQUEST_CODE_REUSED']] as const)('AC-SUP-14.9: ERP trả %i %s → 424 ERP_REJECTED, nhật ký có mã của ERP', async (status, code) => {
    erp.onPost = (res) => (reply(res, status, { error: 'Chi tiết nội bộ', code }), true);
    const r = seedRequest();
    const res = await approve(r.transferRequestId).expect(424);
    expect(res.body.error.code).toBe('ERP_REJECTED');
    expect(JSON.stringify(res.body)).not.toContain('Chi tiết nội bộ');
    expectKept(r.transferRequestId);
    expect(results(r.transferRequestId, 'FAILURE')[0].detail).toContain(code);
  });

  const good = (body: Record<string, unknown>) => ({ toNo: 'HQ/TO/99888888', status: 'Created', from: body.from, to: body.to, createdDate: '2026-10-04', plannedShipDate: SHIP, plannedReceiveDate: '2026-10-09', lines: [{ itemCode: 'TO-M', qty: 600 }] });
  it.each([
    ['thiếu số TO', { toNo: undefined }],
    ['số TO sai dạng', { toNo: 'TO-123' }],
    ['khác nhà máy cho', { from: 'VL2' }],
    ['khác nhà máy nhận', { to: 'HG' }],
    ['khác nguyên liệu', { lines: [{ itemCode: 'KHAC', qty: 600 }] }],
    ['khác số kg', { lines: [{ itemCode: 'TO-M', qty: 601 }] }],
  ])('AC-SUP-14.10: phản hồi 2xx nhưng %s → 424 ERP_BAD_RESPONSE, không có dòng TO', async (_name, over) => {
    erp.onPost = (res, _req, body) => (reply(res, 201, { idempotentReplay: false, transactionDate: '2026-10-04', to: { ...good(body), ...over } }), true);
    const r = seedRequest();
    expect((await approve(r.transferRequestId).expect(424)).body.error.code).toBe('ERP_BAD_RESPONSE');
    expectKept(r.transferRequestId);
  });
});

describe('Bấm lại và chạy song song', () => {
  it('AC-SUP-14.11: lần trước quá giờ nhưng ERP đã tạo TO; bấm lại nhận replay, một TO, nhật ký giữ FAILURE và SUCCESS', async () => {
    erp.onPost = (_res, _req, body) => (erp.create(body), true); // ERP ghi xong nhưng không trả lời
    const r = seedRequest();
    await approve(r.transferRequestId).expect(424);
    expect(find(r.transferRequestId).requestStatus).toBe('SENT');
    const before = erp.orders.size;

    erp.onPost = null;
    const res = await approve(r.transferRequestId).expect(200);
    expect(res.body.data.idempotentReplay).toBe(true);
    expect(erp.orders.size).toBe(before);
    expect(res.body.data.matchedTransferNumber).toBe(erp.orders.get(r.requestCode)!.toNo);
    expect(results(r.transferRequestId, 'FAILURE')).toHaveLength(1);
    expect(results(r.transferRequestId, 'SUCCESS')).toHaveLength(1);
  });

  it('AC-SUP-14.11: bấm lại với ngày khác: V3 lưu ngày ERP giữ từ lần đầu và báo cho người dùng', async () => {
    erp.onPost = (_res, _req, body) => (erp.create(body), true);
    const r = seedRequest();
    await approve(r.transferRequestId, { plannedShipDate: SHIP }).expect(424);
    erp.onPost = null;
    const res = await approve(r.transferRequestId, { plannedShipDate: '2026-10-08' }).expect(200);
    expect(res.body.data).toMatchObject({ plannedShipDate: SHIP, requestedPlannedShipDate: '2026-10-08', plannedShipDateChanged: true });
    expect(find(r.transferRequestId).plannedShipDate).toBe(SHIP);
  });

  it('AC-SUP-14.12: hai người bấm cùng lúc: một TO, một người 200, người còn lại 409 kèm số TO', async () => {
    erp.delayMs = 40;
    const r = seedRequest();
    const before = erp.orders.size;
    const [a, b] = await Promise.all([approve(r.transferRequestId), approve(r.transferRequestId, { plannedShipDate: SHIP }, 'admin')]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(erp.orders.size).toBe(before + 1);
    const loser = a.status === 409 ? a : b;
    const toNo = erp.orders.get(r.requestCode)!.toNo;
    expect(loser.body.error.details).toEqual([{ field: 'transferNumber', message: toNo }]);
    expect(find(r.transferRequestId)).toMatchObject({ requestStatus: 'MATCHED', matchedTransferNumber: toNo });
    expect(results(r.transferRequestId, 'SUCCESS')).toHaveLength(1);
    expect(results(r.transferRequestId, 'FAILURE')).toHaveLength(0);
  });

  it('Q-108: ERP đã có TO nhưng đề nghị vừa bị hủy trong lúc chờ: 409, ghi FAILURE kèm số TO để xử lý tay', async () => {
    const r = seedRequest();
    erp.onPost = (res, _req, body) => {
      const { order } = erp.create(body);
      find(r.transferRequestId).requestStatus = 'CANCELLED'; // Hủy chạy đúng lúc đang chờ ERP
      reply(res, 201, { idempotentReplay: false, transactionDate: '2026-10-04', to: order });
      return true;
    };
    const res = await approve(r.transferRequestId).expect(409);
    const toNo = String(erp.orders.get(r.requestCode)!.toNo);
    expect(res.body.error.details[0].message).toBe(toNo);
    const failure = results(r.transferRequestId, 'FAILURE')[0];
    expect(failure.detail).toContain('ERP_TRANSFER_CONFLICT');
    expect(failure.detail).toContain(toNo);
  });
});

describe('Hủy, Hết hạn đề nghị đã từng gửi ERP (Q-108)', () => {
  it('AC-SUP-14.15: chưa từng gửi ERP → hủy như F09, không gọi ERP', async () => {
    const r = seedRequest();
    const res = await setStatus(r.transferRequestId, 'CANCELLED').expect(200);
    expect(res.body.data.requestStatus).toBe('CANCELLED');
    expect(erp.gets).toHaveLength(0);
  });

  it('AC-SUP-14.15: đề nghị MATCHED gọi hủy → 409, số TO không đổi', async () => {
    const r = seedRequest({ requestStatus: 'MATCHED', matchedTransferNumber: 'HQ/TO/99222222', plannedShipDate: SHIP });
    await setStatus(r.transferRequestId, 'CANCELLED').expect(409);
    expect(find(r.transferRequestId).matchedTransferNumber).toBe('HQ/TO/99222222');
    expect(erp.gets).toHaveLength(0);
  });

  it.each(['CANCELLED', 'EXPIRED'])('AC-SUP-14.13: ERP có TO → không đổi sang %s, đồng bộ MATCHED, trả 409 kèm số TO', async (status) => {
    const r = seedRequest({ plannedShipDate: SHIP });
    const { order } = erp.create({ requestCode: r.requestCode, from: 'BD', to: 'DN', lines: [{ itemCode: 'TO-M', qty: 600 }], plannedShipDate: SHIP, plannedReceiveDate: '2026-10-09' });
    const res = await setStatus(r.transferRequestId, status).expect(409);
    expect(res.body.error.details).toEqual([{ field: 'transferNumber', message: order.toNo }]);
    expect(find(r.transferRequestId)).toMatchObject({ requestStatus: 'MATCHED', matchedTransferNumber: order.toNo });
    expect(transfers.erpTransfers.has(r.transferRequestId)).toBe(true);
  });

  it('AC-SUP-14.13: ERP trả 404 → hủy được', async () => {
    const r = seedRequest({ plannedShipDate: SHIP });
    await setStatus(r.transferRequestId, 'CANCELLED').expect(200);
    expect(erp.gets).toEqual([`/api/erp/v1/requests/${r.requestCode}`]);
    expect(find(r.transferRequestId).requestStatus).toBe('CANCELLED');
  });

  it('AC-SUP-14.13: ERP không phản hồi → 424, đề nghị giữ SENT', async () => {
    erp.onGet = (_res, req) => (req.socket.destroy(), true);
    const r = seedRequest({ plannedShipDate: SHIP });
    expect((await setStatus(r.transferRequestId, 'CANCELLED').expect(424)).body.error.code).toBe('ERP_UNREACHABLE');
    expect(find(r.transferRequestId).requestStatus).toBe('SENT');
  });

  it.each(['CANCELLED', 'EXPIRED'])('AC-SUP-14.14 (Q-108): đã từng gửi ERP mà nay chưa cấu hình nguồn ghi → đổi sang %s trả 424 ERP_NOT_CONFIGURED, giữ SENT', async (status) => {
    gateway.current = new NotConfiguredErpGateway();
    const r = seedRequest({ plannedShipDate: SHIP });
    expect((await setStatus(r.transferRequestId, status).expect(424)).body.error.code).toBe('ERP_NOT_CONFIGURED');
    expect(find(r.transferRequestId)).toMatchObject({ requestStatus: 'SENT', matchedTransferNumber: null });
  });
});

describe('Chưa cấu hình nguồn ghi (Q-116)', () => {
  it('AC-SUP-14.14: gọi Đồng ý → 424 ERP_NOT_CONFIGURED, không ghi gì; danh sách báo erpWriteConfigured = false', async () => {
    gateway.current = new NotConfiguredErpGateway();
    const r = seedRequest();
    const logged = transfers.timelineAudit.length;
    expect((await approve(r.transferRequestId).expect(424)).body.error.code).toBe('ERP_NOT_CONFIGURED');
    expect(transfers.timelineAudit).toHaveLength(logged);
    expect(find(r.transferRequestId).plannedShipDate).toBeNull();
    const list = await http().get('/api/v1/transfer-requests?pageSize=10').set(bearer('planner')).expect(200);
    expect(list.body.meta.erpWriteConfigured).toBe(false);
  });

  it.each(['CANCELLED', 'EXPIRED'])('AC-SUP-14.14: chưa từng gửi ERP, chưa cấu hình nguồn ghi → đổi sang %s vẫn được, không gọi ERP', async (status) => {
    gateway.current = new NotConfiguredErpGateway();
    const r = seedRequest();
    expect((await setStatus(r.transferRequestId, status).expect(200)).body.data.requestStatus).toBe(status);
    expect(erp.gets).toHaveLength(0);
  });

  it('AC-SUP-14.14: danh sách báo đã cấu hình nguồn ghi, không lộ địa chỉ ERP', async () => {
    const list = await http().get('/api/v1/transfer-requests?pageSize=10').set(bearer('planner')).expect(200);
    expect(list.body.meta.erpWriteConfigured).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain('127.0.0.1');
  });

  it('AC-SUP-14.3: dòng SENT có ngày điền sẵn theo Q-117; dòng khác không có', async () => {
    const r = seedRequest();
    const res = await http().get(`/api/v1/transfer-requests?pageSize=all&materialId=${MATERIAL}&status=SENT`).set(bearer('planner')).expect(200);
    const row = (res.body.data as { transferRequestId: number; defaultPlannedShipDate: string | null; plannedShipDate: string | null }[]).find((x) => x.transferRequestId === r.transferRequestId)!;
    expect(row.defaultPlannedShipDate).toBe('2026-10-07'); // cần 09/10 − L 2
    expect(row.plannedShipDate).toBeNull();
  });
});

describe('Dòng thời gian', () => {
  type Step = { step: string; state: string; actor: string | null; date: string | null; attempt: number | null; errorCode: string | null; errorMessage: { vi: string; en: string } | null };
  const timeline = async (id: number, who: Who = 'planner') => (await http().get(`/api/v1/transfer-requests/${id}/timeline`).set(bearer(who)).expect(200)).body.data as { steps: Step[]; autoIssue: { kind: string } | null };

  it('AC-SUP-14.25: đề nghị đi hết quy trình: tạo → đồng ý → gửi ERP → nhận số TO → đã xuất → đã nhận', async () => {
    const r = seedRequest();
    await approve(r.transferRequestId).expect(200);
    Object.assign(transfers.erpTransfers.get(r.transferRequestId)!, { shippedDate: SHIP, receivedDate: '2026-10-09' });
    const { steps } = await timeline(r.transferRequestId);
    expect(steps.map((s) => s.step)).toEqual(['CREATED', 'APPROVED', 'ERP_SEND', 'TO_RECEIVED', 'SHIPPED', 'RECEIVED']);
    expect(steps.every((s) => s.state === 'DONE')).toBe(true);
    expect(steps.at(-1)).toMatchObject({ actor: 'ERP', date: '2026-10-09' });
  });

  it('AC-SUP-14.26: lần gửi lỗi rồi gửi lại: mỗi lần một mục, mã lỗi đã dịch; không lộ IP, URL, khóa, Detail', async () => {
    erp.onPost = () => true;
    const r = seedRequest();
    await approve(r.transferRequestId).expect(424);
    erp.onPost = null;
    await approve(r.transferRequestId).expect(200);
    const res = await http().get(`/api/v1/transfer-requests/${r.transferRequestId}/timeline`).set(bearer('viewer')).expect(200);
    const sends = (res.body.data.steps as Step[]).filter((s) => s.step === 'ERP_SEND');
    expect(sends.map((s) => [s.attempt, s.state, s.errorCode])).toEqual([[1, 'FAILED', 'ERP_TIMEOUT'], [2, 'DONE', null]]);
    expect(sends[0].errorMessage?.en.length).toBeGreaterThan(10);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/ipAddress|"detail"|127\.0\.0\.1|khoa-erp|x-api-key/i);
  });

  it('AC-SUP-14.25: ERP báo không tự xuất được → hiện loại cảnh báo, không có nguyên văn số tồn', async () => {
    const r = seedRequest();
    await approve(r.transferRequestId).expect(200);
    erp.orders.get(r.requestCode)!.autoIssue = 'Không tự xuất được ngày 2026-10-07: thiếu tồn TO-M tại BD (cần 600, còn 12)';
    const data = await timeline(r.transferRequestId);
    expect(data.autoIssue?.kind).toBe('AUTO_SHIP_BLOCKED');
    expect(JSON.stringify(data)).not.toContain('còn 12');
  });

  it('AC-SUP-14.25: ERP mất kết nối vẫn xem được dòng thời gian', async () => {
    const r = seedRequest();
    await approve(r.transferRequestId).expect(200);
    erp.onGet = (_res, req) => (req.socket.destroy(), true);
    expect((await timeline(r.transferRequestId)).autoIssue).toBeNull();
  });
});
