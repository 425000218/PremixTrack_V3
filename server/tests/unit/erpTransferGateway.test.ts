// Cổng ghi ERP (F09, US-SUP-14; Q-116, AC-SUP-14.2, .8 → .10, .13, .14) gọi một máy chủ HTTP giả chạy thật trên 127.0.0.1: không dùng MOCK_SV production.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FailedDependencyError } from '../../src/common/errors.js';
import { loadConfig, type ErpConfig } from '../../src/config/configuration.js';
import { ErpRejectedError } from '../../src/modules/transfer-request/domain/erpTransfer.js';
import { HttpErpTransferGateway } from '../../src/modules/transfer-request/infrastructure/http-erp-transfer-gateway.js';
import type { ErpTransferCommand } from '../../src/modules/transfer-request/ports.js';

const KEY = 'khoa-gia-chi-dung-trong-test';
const command: ErpTransferCommand = { requestCode: 'TR261121-001', fromFactoryCode: 'BD', toFactoryCode: 'DN', materialCode: 'M1', qtyKg: 600, plannedShipDate: '2026-11-23', plannedReceiveDate: '2026-11-25' };
const order = { toNo: 'HQ/TO/99000001', status: 'Created', from: 'BD', to: 'DN', createdDate: '2026-11-20', plannedShipDate: '2026-11-23', plannedReceiveDate: '2026-11-25', lines: [{ itemCode: 'M1', qty: 600 }] };
const created = { idempotentReplay: false, requestCode: 'TR261121-001', transactionDate: '2026-11-20', visibleInReportDate: '2026-11-21', to: order };

type Handler = (req: IncomingMessage, res: ServerResponse, body: string) => void;
const json = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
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
      const body = Buffer.concat(chunks).toString('utf8');
      calls.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body });
      handler(req, res, body);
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
  handler = (_req, res) => json(res, 201, created);
});

const config = (over: Partial<ErpConfig> = {}): ErpConfig => ({ sources: [{ id: 'erp-mock', label: 'Mock', baseUrl, apiKey: KEY }], timeoutMs: 400, writeSourceId: 'erp-mock', ...over });
const gateway = (over: Partial<ErpConfig> = {}) => new HttpErpTransferGateway(config(over));
const failure = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(FailedDependencyError);
  return err as FailedDependencyError;
};

describe('Nguồn ghi ERP_WRITE_SOURCE (Q-116)', () => {
  it('AC-SUP-14.14: trống hoặc không khớp nguồn nào → chưa cấu hình, không gọi mạng, không tự chọn nguồn đầu', async () => {
    for (const writeSourceId of [null, 'nguon-khac']) {
      const g = gateway({ writeSourceId });
      expect(g.isConfigured()).toBe(false);
      expect((await failure(g.createTransferOrder(command))).code).toBe('ERP_NOT_CONFIGURED');
      expect((await failure(g.findByRequestCode('TR261121-001'))).code).toBe('ERP_NOT_CONFIGURED');
    }
    expect(calls).toEqual([]);
  });

  it('AC-SUP-14.14: chỉ ghi vào đúng nguồn được chỉ định khi có nhiều nguồn', async () => {
    const g = gateway({ sources: [{ id: 'khac', label: 'K', baseUrl: 'http://127.0.0.1:1', apiKey: 'khoa-khac' }, { id: 'erp-mock', label: 'M', baseUrl, apiKey: KEY }] });
    await g.createTransferOrder(command);
    expect(calls).toHaveLength(1);
    expect(calls[0].headers['x-api-key']).toBe(KEY);
  });

  it('AC-SUP-14.14: loadConfig đọc ERP_WRITE_SOURCE, không đặt thì null, server vẫn khởi động được', () => {
    expect(loadConfig({}).erp.writeSourceId).toBeNull();
    expect(loadConfig({ ERP_WRITE_SOURCE: '  ERP-Mock ' }).erp.writeSourceId).toBe('erp-mock');
  });
});

describe('POST /transfer-orders', () => {
  it('AC-SUP-14.2: gửi đúng đường dẫn, requestCode, nhà máy, nguyên liệu, số kg, hai ngày dự kiến; khóa chỉ ở header', async () => {
    const r = await gateway().createTransferOrder(command);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/erp/v1/transfer-orders' });
    expect(JSON.parse(calls[0].body)).toEqual({ requestCode: 'TR261121-001', from: 'BD', to: 'DN', lines: [{ itemCode: 'M1', qty: 600 }], plannedShipDate: '2026-11-23', plannedReceiveDate: '2026-11-25' });
    expect(calls[0].headers['x-api-key']).toBe(KEY);
    expect(calls[0].url + calls[0].body).not.toContain(KEY);
    expect(r).toMatchObject({ transactionDate: '2026-11-20', idempotentReplay: false, order: { transferNumber: 'HQ/TO/99000001', plannedShipDate: '2026-11-23' } });
  });

  it('AC-SUP-04.40: mỗi lời gọi (POST và GET tra cứu) gửi một X-Request-Id dạng UUID mới', async () => {
    const g = gateway();
    await g.createTransferOrder(command);
    handler = (_req, res) => json(res, 404, { code: 'NOT_FOUND' });
    await g.findByRequestCode('TR261121-001');
    const ids = calls.map((c) => c.headers['x-request-id']);
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('AC-SUP-14.11: 200 replay trả cùng số TO và cờ idempotentReplay', async () => {
    handler = (_req, res) => json(res, 200, { ...created, idempotentReplay: true });
    expect((await gateway().createTransferOrder(command)).idempotentReplay).toBe(true);
  });

  it('AC-SUP-14.8: mất kết nối → ERP_UNREACHABLE', async () => {
    handler = (req) => req.socket.destroy();
    expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_UNREACHABLE');
  });

  it('AC-SUP-14.8: quá ERP_TIMEOUT_MS → ERP_TIMEOUT, thông báo nói rõ chưa biết TO đã tạo hay chưa', async () => {
    handler = () => undefined;
    const err = await failure(gateway({ timeoutMs: 80 }).createTransferOrder(command));
    expect(err.code).toBe('ERP_TIMEOUT');
    expect(err.message).toContain('chưa biết TO đã được tạo hay chưa');
  });

  it('AC-SUP-14.8: ERP từ chối khóa 401, 403 → ERP_AUTH_REJECTED', async () => {
    for (const status of [401, 403]) {
      handler = (_req, res) => json(res, status, { error: 'Sai khóa', code: 'UNAUTHORIZED' });
      expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_AUTH_REJECTED');
    }
  });

  it('AC-SUP-14.9: 400 VALIDATION, 409 BUSINESS_RULE, 409 REQUEST_CODE_REUSED → ERP_REJECTED kèm mã của ERP', async () => {
    for (const [status, code] of [[400, 'VALIDATION'], [409, 'BUSINESS_RULE'], [409, 'REQUEST_CODE_REUSED']] as const) {
      handler = (_req, res) => json(res, status, { error: 'Chi tiết nội bộ của ERP', code });
      const err = await failure(gateway().createTransferOrder(command));
      expect(err).toBeInstanceOf(ErpRejectedError);
      expect(err.code).toBe('ERP_REJECTED');
      expect((err as ErpRejectedError).erpErrorCode).toBe(code);
      expect(err.message).not.toContain('Chi tiết nội bộ');
    }
  });

  it('AC-SUP-14.9: mã lỗi ERP sai dạng bị bỏ; thân không phải JSON vẫn là ERP_REJECTED', async () => {
    handler = (_req, res) => json(res, 409, { code: '<script>alert(1)</script>' });
    expect(((await failure(gateway().createTransferOrder(command))) as ErpRejectedError).erpErrorCode).toBeNull();
    handler = (_req, res) => void ((res.statusCode = 400), res.end('khong phai json'));
    expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_REJECTED');
  });

  it('AC-SUP-14.10: 2xx nhưng thiếu số TO, số TO sai dạng, thiếu ngày giao dịch, không phải JSON, thân quá lớn → ERP_BAD_RESPONSE', async () => {
    const cases: Handler[] = [
      (_q, res) => json(res, 201, { ...created, to: { ...order, toNo: undefined } }),
      (_q, res) => json(res, 201, { ...created, to: { ...order, toNo: 'TO-1' } }),
      (_q, res) => json(res, 201, { ...created, to: null }),
      (_q, res) => json(res, 201, { ...created, transactionDate: undefined }),
      (_q, res) => void ((res.statusCode = 201), res.end('<html>')),
      (_q, res) => void ((res.statusCode = 201), res.end('x'.repeat(300 * 1024))),
    ];
    for (const h of cases) {
      handler = h;
      expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_BAD_RESPONSE');
    }
  });

  it('AC-SUP-14.10: 5xx → ERP_BAD_RESPONSE, thông báo không có thân phản hồi', async () => {
    handler = (_req, res) => json(res, 500, { error: 'stack noi bo' });
    const err = await failure(gateway().createTransferOrder(command));
    expect(err.code).toBe('ERP_BAD_RESPONSE');
    expect(err.message).not.toContain('stack');
  });

  it('Chống SSRF: KHÔNG theo redirect, kể cả sang địa chỉ khác', async () => {
    handler = (req, res) => {
      if (req.url === '/bi-chuyen-huong') return json(res, 201, created);
      res.statusCode = 302;
      res.setHeader('location', `${baseUrl}/bi-chuyen-huong`);
      res.end();
    };
    expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_BAD_RESPONSE');
    expect(calls.map((c) => c.url)).toEqual(['/api/erp/v1/transfer-orders']);
  });

  it('AC-SUP-04.34: cổng Cloudflare Access chặn → ERP_GATEWAY_AUTH_REJECTED', async () => {
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('location', 'https://nhom.cloudflareaccess.com/cdn-cgi/access/login');
      res.end();
    };
    expect((await failure(gateway().createTransferOrder(command))).code).toBe('ERP_GATEWAY_AUTH_REJECTED');
  });

  it('Bảo mật: lỗi không chứa URL hay khóa, và lớp này không ghi gì ra console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    handler = (req) => req.socket.destroy();
    const err = await failure(gateway().createTransferOrder(command));
    expect(err.message).not.toContain('127.0.0.1');
    expect(err.message).not.toContain(KEY);
    for (const s of spies) {
      expect(s).not.toHaveBeenCalled();
      s.mockRestore();
    }
  });
});

describe('GET /requests/{mã} (Q-108)', () => {
  it('AC-SUP-14.13: ERP có TO → trả TO, ngày giao dịch lấy từ ngày tạo TO', async () => {
    handler = (_req, res) => json(res, 200, { requestCode: 'TR261121-001', type: 'TO', to: order });
    const r = await gateway().findByRequestCode('TR261121-001');
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/api/erp/v1/requests/TR261121-001' });
    expect(r).toMatchObject({ transactionDate: '2026-11-20', order: { transferNumber: 'HQ/TO/99000001' } });
  });

  it('AC-SUP-14.13: ERP trả 404 → null', async () => {
    handler = (_req, res) => json(res, 404, { error: 'Chưa có chứng từ', code: 'NOT_FOUND' });
    expect(await gateway().findByRequestCode('TR261121-001')).toBeNull();
  });

  it('AC-SUP-14.13: ERP không phản hồi → 424', async () => {
    handler = (req) => req.socket.destroy();
    expect((await failure(gateway().findByRequestCode('TR261121-001'))).code).toBe('ERP_UNREACHABLE');
  });

  it('Chống SSRF: mã đề nghị sai dạng không đi vào đường dẫn', async () => {
    for (const code of ['../../admin', 'TR261121-001/../x', 'TR261121-001?a=1']) await failure(gateway().findByRequestCode(code));
    expect(calls).toEqual([]);
  });

  it('AC-SUP-14.25: findOrderHint không bao giờ ném lỗi, kể cả khi chưa cấu hình', async () => {
    handler = (req) => req.socket.destroy();
    expect(await gateway().findOrderHint('TR261121-001')).toBeNull();
    expect(await gateway({ writeSourceId: null }).findOrderHint('TR261121-001')).toBeNull();
  });
});
