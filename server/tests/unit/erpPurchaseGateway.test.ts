// Cổng gửi đề nghị mua sang ERP (US-SUP-07; AC-SUP-07.21, .23 → .25, .27, .28; AC-SUP-04.40) gọi một máy chủ HTTP giả chạy thật trên 127.0.0.1,
// hợp đồng như MOCK_SV đã chốt 29/11/2026. Không dùng MOCK_SV production. Cổng không ném lỗi: mọi lỗi thành `ok: false` với mã chung.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ErpConfig } from '../../src/config/configuration.js';
import type { ErpPurchaseRequestBody } from '../../src/modules/purchase-request/domain/erpPurchaseRequest.js';
import { HttpErpPurchaseGateway } from '../../src/modules/purchase-request/infrastructure/http-erp-purchase-gateway.js';

const KEY = 'khoa-gia-chi-dung-trong-test-pr';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const body: ErpPurchaseRequestBody = {
  requestCode: 'PR261129-001',
  site: 'DN',
  vendorAccount: 'NCC7',
  lines: [{ itemCode: 'M1', qty: 1000 }],
  needDate: '2026-12-05',
};
const erpRequest = {
  requestCode: 'PR261129-001',
  status: 'RECEIVED',
  receivedAt: '2026-11-29T03:00:00.000Z',
  site: 'DN',
  vendorAccount: 'NCC7',
  lines: [{ itemCode: 'M1', qty: 1000 }],
  needDate: '2026-12-05',
  poNo: null,
};

type Handler = (req: IncomingMessage, res: ServerResponse, body: string) => void;
const json = (res: ServerResponse, status: number, payload: unknown) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(payload));
};

let server: Server;
let baseUrl: string;
let handler: Handler;
let calls: { method: string; url: string; headers: IncomingMessage['headers']; body: string }[];

beforeAll(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      calls.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: text });
      handler(req, res, text);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(() => {
  calls = [];
  handler = (_req, res) => json(res, 201, { request: erpRequest });
});

const config = (over: Partial<ErpConfig> = {}): ErpConfig => ({
  sources: [{ id: 'erp-mock', label: 'Mock', baseUrl, apiKey: KEY }],
  timeoutMs: 400,
  writeSourceId: 'erp-mock',
  ...over,
});
const gateway = (over: Partial<ErpConfig> = {}) => new HttpErpPurchaseGateway(config(over));
/** Mã lỗi của một kết quả thất bại (test fail nếu kết quả thành công). */
const codeOf = (r: { ok: boolean; code?: string }) => {
  expect(r.ok).toBe(false);
  return r.code;
};

describe('Nguồn ghi ERP_WRITE_SOURCE', () => {
  it('AC-SUP-07.23: trống hoặc không khớp nguồn nào → ERP_NOT_CONFIGURED, không gọi mạng, không có X-Request-Id', async () => {
    for (const writeSourceId of [null, 'nguon-khac']) {
      const g = gateway({ writeSourceId });
      expect(g.isConfigured()).toBe(false);
      const sent = await g.send(body);
      expect(sent).toEqual({ ok: false, code: 'ERP_NOT_CONFIGURED', erpErrorCode: null, correlationId: null });
      expect(codeOf(await g.find('PR261129-001'))).toBe('ERP_NOT_CONFIGURED');
    }
    expect(calls).toEqual([]);
  });

  it('AC-SUP-07.28: chỉ gửi vào đúng nguồn ghi khi có nhiều nguồn; khóa chỉ ở header', async () => {
    const g = gateway({
      sources: [
        { id: 'khac', label: 'K', baseUrl: 'http://127.0.0.1:1', apiKey: 'khoa-khac' },
        { id: 'erp-mock', label: 'M', baseUrl, apiKey: KEY },
      ],
    });
    expect((await g.send(body)).ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].headers['x-api-key']).toBe(KEY);
    expect(calls[0].url + calls[0].body).not.toContain(KEY);
  });
});

describe('POST /purchase-requests', () => {
  it('AC-SUP-07.21: 201 → gửi đúng đường dẫn và thân hợp đồng, kết quả RECEIVED, replay=false; X-Request-Id là UUID và trả lại làm correlationId', async () => {
    const r = await gateway().send(body);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/erp/v1/purchase-requests' });
    expect(calls[0].headers['content-type']).toBe('application/json');
    expect(JSON.parse(calls[0].body)).toEqual(body);
    expect(calls[0].headers['x-request-id']).toMatch(UUID_RE);
    expect(r).toEqual({
      ok: true,
      correlationId: calls[0].headers['x-request-id'],
      value: {
        replay: false,
        request: {
          requestCode: 'PR261129-001',
          status: 'RECEIVED',
          poNo: null,
          receivedAt: '2026-11-29T03:00:00.000Z',
        },
      },
    });
  });

  it('AC-SUP-07.27: 200 idempotentReplay → replay=true; 200 không có cờ replay → phản hồi sai', async () => {
    handler = (_req, res) => json(res, 200, { idempotentReplay: true, request: erpRequest });
    const replay = await gateway().send(body);
    expect(replay.ok && replay.value.replay).toBe(true);
    handler = (_req, res) => json(res, 200, { request: erpRequest });
    expect(codeOf(await gateway().send(body))).toBe('ERP_BAD_RESPONSE');
  });

  it('AC-SUP-07.24: 409 REQUEST_CODE_REUSED → mã riêng, giữ mã ERP cho nhật ký; 409/400 khác → ERP_REJECTED', async () => {
    handler = (_req, res) => json(res, 409, { error: 'Mã đã dùng với nội dung khác', code: 'REQUEST_CODE_REUSED' });
    expect(await gateway().send(body)).toMatchObject({
      ok: false,
      code: 'REQUEST_CODE_REUSED',
      erpErrorCode: 'REQUEST_CODE_REUSED',
    });
    handler = (_req, res) =>
      json(res, 400, { error: 'Thiếu site', code: 'VALIDATION_ERROR', details: [{ field: 'site' }] });
    expect(await gateway().send(body)).toMatchObject({
      ok: false,
      code: 'ERP_REJECTED',
      erpErrorCode: 'VALIDATION_ERROR',
    });
    handler = (_req, res) => json(res, 400, { code: 'mã <script>' });
    expect(await gateway().send(body)).toMatchObject({ ok: false, code: 'ERP_REJECTED', erpErrorCode: null });
  });

  it('AC-SUP-07.24: 401 JSON → ERP_AUTH_REJECTED; 403 HTML (cổng Zero Trust) → ERP_GATEWAY_AUTH_REJECTED; 500 → ERP_BAD_RESPONSE', async () => {
    handler = (_req, res) => json(res, 401, { error: 'Sai khóa', code: 'UNAUTHORIZED' });
    expect(codeOf(await gateway().send(body))).toBe('ERP_AUTH_REJECTED');
    handler = (_req, res) => {
      res.statusCode = 403;
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<html>Access denied</html>');
    };
    expect(codeOf(await gateway().send(body))).toBe('ERP_GATEWAY_AUTH_REJECTED');
    handler = (_req, res) => json(res, 500, { error: 'boom' });
    expect(codeOf(await gateway().send(body))).toBe('ERP_BAD_RESPONSE');
  });

  it('AC-SUP-07.24: quá giờ → ERP_TIMEOUT kèm correlationId; không kết nối được → ERP_UNREACHABLE', async () => {
    handler = (_req, res) => setTimeout(() => json(res, 201, { request: erpRequest }), 300);
    const slow = await gateway({ timeoutMs: 100 }).send(body);
    expect(slow).toMatchObject({ ok: false, code: 'ERP_TIMEOUT' });
    expect(slow.correlationId).toMatch(UUID_RE);
    const down = await gateway({
      sources: [{ id: 'erp-mock', label: 'M', baseUrl: 'http://127.0.0.1:1', apiKey: KEY }],
    }).send(body);
    expect(codeOf(down)).toBe('ERP_UNREACHABLE');
  });

  it('AC-SUP-07.28: timeout truyền vào không vượt ERP_TIMEOUT_MS', async () => {
    handler = (_req, res) => setTimeout(() => json(res, 201, { request: erpRequest }), 300);
    expect(codeOf(await gateway({ timeoutMs: 100 }).send(body, 5000))).toBe('ERP_TIMEOUT');
  });

  it('AC-SUP-07.28: phản hồi sai (JSON hỏng, mã đề nghị khác, trạng thái lạ, số PO sai dạng, quá lớn) → ERP_BAD_RESPONSE', async () => {
    const bad: Handler[] = [
      (_q, res) => res.end('khong phai json'),
      (_q, res) => json(res, 201, { request: { ...erpRequest, requestCode: 'PR261129-002' } }),
      (_q, res) => json(res, 201, { request: { ...erpRequest, status: 'APPROVED' } }),
      (_q, res) => json(res, 201, { request: { ...erpRequest, poNo: '<img src=x>' } }),
      (_q, res) => json(res, 201, { request: erpRequest, pad: 'x'.repeat(300 * 1024) }),
      (_q, res) => json(res, 201, [erpRequest]),
    ];
    for (const h of bad) {
      handler = h;
      expect(codeOf(await gateway().send(body))).toBe('ERP_BAD_RESPONSE');
    }
  });

  it('AC-SUP-07.28: không theo redirect (3xx thường → phản hồi sai; 302 sang Cloudflare Access → cổng chặn)', async () => {
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('location', 'http://127.0.0.1:1/khac');
      res.end();
    };
    expect(codeOf(await gateway().send(body))).toBe('ERP_BAD_RESPONSE');
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('location', 'https://team.cloudflareaccess.com/cdn-cgi/access/login');
      res.end();
    };
    expect(codeOf(await gateway().send(body))).toBe('ERP_GATEWAY_AUTH_REJECTED');
    expect(calls).toHaveLength(2);
  });

  it('AC-SUP-07.28: mã đề nghị sai dạng → không gọi mạng', async () => {
    expect(codeOf(await gateway().send({ ...body, requestCode: '../../admin' }))).toBe('ERP_BAD_RESPONSE');
    expect(codeOf(await gateway().find('PR1/../x'))).toBe('ERP_BAD_RESPONSE');
    expect(calls).toEqual([]);
  });
});

describe('GET /requests/{mã}', () => {
  it('AC-SUP-07.25: 200 → trạng thái và số PO; 404 → null (ERP chưa có); có X-Request-Id', async () => {
    handler = (_req, res) => json(res, 200, { request: { ...erpRequest, status: 'PO_CREATED', poNo: 'PO-000123' } });
    const found = await gateway().find('PR261129-001');
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/api/erp/v1/requests/PR261129-001' });
    expect(calls[0].headers['x-request-id']).toMatch(UUID_RE);
    expect(found).toMatchObject({ ok: true, value: { status: 'PO_CREATED', poNo: 'PO-000123' } });
    handler = (_req, res) => json(res, 404, { error: 'Không có', code: 'NOT_FOUND' });
    expect(await gateway().find('PR261129-001')).toMatchObject({ ok: true, value: null });
  });

  it('AC-SUP-07.25: tra cứu dùng timeout ngắn (≤ 3 s) dù ERP_TIMEOUT_MS lớn', async () => {
    handler = (_req, res) => setTimeout(() => json(res, 200, { request: erpRequest }), 3500);
    const t0 = Date.now();
    expect(codeOf(await gateway({ timeoutMs: 30_000 }).find('PR261129-001'))).toBe('ERP_TIMEOUT');
    expect(Date.now() - t0).toBeLessThan(3400);
  }, 10_000);
});
