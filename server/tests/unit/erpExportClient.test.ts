// B3 lớp hạ tầng: ErpExportClient gọi ERP giả lập qua `fetch` THẬT tới server `http.createServer` dựng trong test (không cần MOCK_SV chạy).
// Trọng tâm bảo mật (AC-SUP-04.10 → .12): host cố định, không theo redirect, giới hạn cỡ, timeout, khóa API không rò, thông báo lỗi chung.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FailedDependencyError, PayloadTooLargeError, ValidationError } from '../../src/common/errors.js';
import { normalizeErpBaseUrl, loadConfig } from '../../src/config/configuration.js';
import type { ErpCallRecord } from '../../src/modules/import/domain/erpExports.js';
import { ErpExportClient } from '../../src/modules/import/infrastructure/erp-export-client.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { sha256Hex } from '../support/erpFakes.js';

const KEY = 'KHOA-BI-MAT-CHI-DUNG-TRONG-TEST-123';
const XLSX_BYTES = validSetFiles()[0].content;
const XLSX_SHA = sha256Hex(XLSX_BYTES);
const DATE = '2026-11-17';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let erp: Server;
let other: Server;
let erpUrl = '';
let otherHits = 0;
let handler: Handler = () => undefined;
const seen: { url: string; key: string | undefined; requestId: string | undefined }[] = [];

function listen(s: Server): Promise<string> {
  return new Promise((resolve) => s.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));
}
const closeServer = (s: Server) =>
  new Promise<void>((resolve) => {
    s.closeAllConnections();
    s.close(() => resolve());
  });

beforeAll(async () => {
  erp = createServer((req, res) => {
    seen.push({ url: req.url ?? '', key: req.headers['x-api-key'] as string | undefined, requestId: req.headers['x-request-id'] as string | undefined });
    handler(req, res);
  });
  other = createServer((_req, res) => {
    otherHits += 1;
    res.end('host khac');
  });
  erpUrl = await listen(erp);
  await listen(other);
});
afterAll(async () => {
  await closeServer(erp);
  await closeServer(other);
});
beforeEach(() => {
  seen.length = 0;
  otherHits = 0;
  handler = (req, res) => {
    const u = new URL(req.url ?? '', 'http://x');
    if (u.pathname === '/api/erp/v1/health') return void res.end('{"status":"ok"}');
    if (req.headers['x-api-key'] !== KEY) {
      res.statusCode = 401;
      return void res.end(JSON.stringify({ error: `khoa sai: ${String(req.headers['x-api-key'])}`, code: 'UNAUTHORIZED' }));
    }
    if (u.pathname === '/api/erp/v1/exports') {
      return void res.end(JSON.stringify([{ type: 'ON_HAND', fileName: 'On Hand (Cut off 06h 171126).xlsx', size: XLSX_BYTES.byteLength, sha256: XLSX_SHA.toUpperCase() }]));
    }
    if (u.pathname === '/api/erp/v1/exports/file') return void res.end(Buffer.from(XLSX_BYTES));
    res.statusCode = 404;
    res.end('{}');
  };
});

const client = (over: Partial<{ apiKey: string | null; timeoutMs: number; baseUrl: string | null }> = {}, maxFileBytes?: number) =>
  new ErpExportClient({ id: 'default', label: 'ERP', baseUrl: erpUrl, apiKey: KEY, timeoutMs: 2000, ...over }, undefined, maxFileBytes);

describe('AC-SUP-04.8: gọi đúng hợp đồng MOCK_SV', () => {
  it('AC-SUP-04.8: liệt kê rồi tải file, đúng đường dẫn, tham số, header X-API-Key; sha256 chuẩn về chữ thường', async () => {
    const c = client();
    const list = await c.list(DATE);
    expect(list).toEqual([{ type: 'ON_HAND', fileName: 'On Hand (Cut off 06h 171126).xlsx', size: XLSX_BYTES.byteLength, sha256: XLSX_SHA }]);
    const content = await c.download(DATE, 'ON_HAND', list[0]);
    expect(Buffer.from(content).equals(Buffer.from(XLSX_BYTES))).toBe(true);
    expect(seen.map((s) => s.url)).toEqual([`/api/erp/v1/exports?date=${DATE}`, `/api/erp/v1/exports/file?date=${DATE}&type=ON_HAND`]);
    expect(seen.every((s) => s.key === KEY)).toBe(true);
  });

  it('AC-SUP-04.8: health không gửi khóa; ERP tắt → false, không ném lỗi', async () => {
    expect(await client().health()).toBe(true);
    expect(seen[0].key).toBeUndefined();
    expect(await client({ baseUrl: 'http://127.0.0.1:1' }).health()).toBe(false);
  });
});

describe('AC-SUP-04.10: chống SSRF', () => {
  it('AC-SUP-04.10: ERP_BASE_URL chỉ nhận http(s), không user:pass, không query/hash; sai → null (chưa cấu hình)', () => {
    expect(normalizeErpBaseUrl('http://erp.local:4100/')).toBe('http://erp.local:4100');
    expect(normalizeErpBaseUrl('https://erp.local/gốc/')).toBe('https://erp.local/g%E1%BB%91c');
    for (const bad of ['', '   ', 'ftp://erp', 'file:///etc/passwd', 'javascript:alert(1)', 'http://u:p@erp:4100', 'http://erp?x=1', 'http://erp#a', 'erp.local', undefined]) {
      expect(normalizeErpBaseUrl(bad), String(bad)).toBeNull();
    }
    expect(loadConfig({ ERP_BASE_URL: 'http://erp:4100' }).erp).toEqual({ sources: [], timeoutMs: 15000, writeSourceId: null }); // thiếu khóa = chưa cấu hình
    expect(loadConfig({ ERP_BASE_URL: 'ftp://erp', ERP_API_KEY: 'k' }).erp.sources).toEqual([]);
    expect(loadConfig({ ERP_BASE_URL: 'http://erp:4100/', ERP_API_KEY: 'k', ERP_TIMEOUT_MS: '3000' }).erp).toEqual({ sources: [{ id: 'default', label: 'ERP', baseUrl: 'http://erp:4100', apiKey: 'k' }], timeoutMs: 3000, writeSourceId: null });
  });

  it('AC-SUP-04.10: chưa cấu hình → 424 ERP_NOT_CONFIGURED, không gọi ra ngoài', async () => {
    await expect(client({ baseUrl: null }).list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    await expect(client({ apiKey: null }).list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(seen).toHaveLength(0);
  });

  it('AC-SUP-04.10: ERP trả 302 sang host lạ → lỗi, host lạ KHÔNG bị gọi', async () => {
    const otherUrl = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('Location', `${otherUrl}/steal`);
      res.end();
    };
    const err = await client().list(DATE).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FailedDependencyError);
    expect(otherHits).toBe(0);
    expect(seen).toHaveLength(1); // đúng một lời gọi, không theo Location
  });

  it('AC-SUP-04.10: redirect về chính host ERP cũng không được theo (Q-092)', async () => {
    handler = (_req, res) => {
      res.statusCode = 307;
      res.setHeader('Location', `${erpUrl}/api/erp/v1/exports?date=${DATE}`);
      res.end();
    };
    await expect(client().list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(seen).toHaveLength(1);
  });

  it('AC-SUP-04.10: tham số đi qua mã hóa URL, không chèn được tham số hay đường dẫn khác', async () => {
    const evil = '2026-11-17&type=ON_HAND#../../admin';
    await client().list(evil);
    const u = new URL(seen[0].url, 'http://x');
    expect(u.pathname).toBe('/api/erp/v1/exports');
    expect([...u.searchParams.keys()]).toEqual(['date']);
    expect(u.searchParams.get('date')).toBe(evil);
  });

  it('AC-SUP-04.10: loại file ngoài 5 loại → 400 trước khi gọi mạng', async () => {
    for (const type of ['../../etc/passwd', 'on_hand', 'ON_HAND&x=1', '']) {
      await expect(client().download(DATE, type, { size: 10, sha256: XLSX_SHA })).rejects.toBeInstanceOf(ValidationError);
    }
    expect(seen).toHaveLength(0);
  });
});

describe('AC-SUP-04.11: khóa API không lộ', () => {
  it('AC-SUP-04.11: ERP trả 401 (thân có chép lại khóa) → thông báo chung, không có khóa hay thân ERP trong lỗi', async () => {
    const err = (await client({ apiKey: 'KHOA-SAI-NHUNG-DA-GUI' }).list(DATE).catch((e: unknown) => e)) as FailedDependencyError;
    expect(err).toBeInstanceOf(FailedDependencyError);
    expect(err.message).toBe('ERP từ chối khóa truy cập');
    const dump = JSON.stringify({ message: err.message, details: err.details, stack: err.stack });
    expect(dump).not.toContain('KHOA-SAI-NHUNG-DA-GUI');
    expect(dump).not.toContain('khoa sai');
    expect(dump).not.toContain(erpUrl);
  });

  it('AC-SUP-04.11: lỗi kết nối, 5xx cũng không chứa khóa, địa chỉ hay thân phản hồi', async () => {
    handler = (_req, res) => {
      res.statusCode = 500;
      res.end('LOI NOI BO: stack trace + SELECT * FROM secrets');
    };
    const a = (await client().list(DATE).catch((e: unknown) => e)) as Error;
    const b = (await client({ baseUrl: 'http://127.0.0.1:1' }).list(DATE).catch((e: unknown) => e)) as Error;
    for (const e of [a, b]) {
      expect(e).toBeInstanceOf(FailedDependencyError);
      const dump = `${e.message} ${e.stack}`;
      expect(dump).not.toContain(KEY);
      expect(dump).not.toContain('LOI NOI BO');
      expect(dump).not.toContain('SELECT');
    }
    expect(a.message).toBe('ERP trả lỗi');
    expect(b.message).toBe('Không kết nối được ERP');
  });
});

describe('AC-SUP-04.12: giới hạn cỡ, timeout, file bất thường', () => {
  it('AC-SUP-04.12: ERP khai size > giới hạn → 413 và không tải', async () => {
    await expect(client({}, 1000).download(DATE, 'ON_HAND', { size: 1001, sha256: XLSX_SHA })).rejects.toBeInstanceOf(PayloadTooLargeError);
    expect(seen).toHaveLength(0);
  });

  it('AC-SUP-04.12: Content-Length lớn hơn giới hạn → 413', async () => {
    await expect(client({}, 1000).download(DATE, 'ON_HAND', { size: 10, sha256: XLSX_SHA })).rejects.toBeInstanceOf(PayloadTooLargeError); // xlsx thật > 1000 byte
  });

  it('AC-SUP-04.12: ERP khai nhỏ nhưng gửi chunked vượt giới hạn (không Content-Length) → ngắt giữa chừng, 413', async () => {
    handler = (_req, res) => {
      res.write(Buffer.alloc(600));
      res.write(Buffer.alloc(600));
      res.end(Buffer.alloc(600));
    };
    await expect(client({}, 1000).download(DATE, 'ON_HAND', { size: 10, sha256: XLSX_SHA })).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it('AC-SUP-04.12: ERP không trả lời → 424 ERP_TIMEOUT sau timeout', async () => {
    handler = () => undefined; // treo
    const t0 = Date.now();
    await expect(client({ timeoutMs: 200 }).list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it('AC-SUP-04.12: ERP gửi một phần rồi treo → 424 ERP_TIMEOUT (timeout bao cả lúc đọc thân)', async () => {
    handler = (_req, res) => {
      res.write(Buffer.from(XLSX_BYTES.slice(0, 50)));
    };
    await expect(client({ timeoutMs: 300 }).download(DATE, 'ON_HAND', { size: XLSX_BYTES.byteLength, sha256: XLSX_SHA })).rejects.toBeInstanceOf(FailedDependencyError);
  });

  it('AC-SUP-04.12: thân không phải .xlsx → 424 ERP_BAD_RESPONSE; SHA-256 khác ERP khai → 424 ERP_BAD_RESPONSE', async () => {
    const text = Buffer.from('khong phai zip');
    handler = (_req, res) => void res.end(text);
    await expect(client().download(DATE, 'ON_HAND', { size: text.length, sha256: sha256Hex(text) })).rejects.toThrow('không phải file Excel');
    handler = (_req, res) => void res.end(Buffer.from(XLSX_BYTES));
    await expect(client().download(DATE, 'ON_HAND', { size: XLSX_BYTES.byteLength, sha256: 'a'.repeat(64) })).rejects.toThrow('SHA-256 không khớp');
  });

  it('AC-SUP-04.12: danh sách không phải JSON mảng → 424 ERP_BAD_RESPONSE; ERP 404 ngày ngoài khoảng → 400', async () => {
    handler = (_req, res) => void res.end('<html>');
    await expect(client().list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    handler = (_req, res) => void res.end('{"a":1}');
    await expect(client().list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    handler = (_req, res) => {
      res.statusCode = 404;
      res.end('{"code":"DATE_OUT_OF_RANGE"}');
    };
    await expect(client().list(DATE)).rejects.toBeInstanceOf(ValidationError);
  });
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('AC-SUP-04.40: mã tương quan X-Request-Id', () => {
  it('AC-SUP-04.40: mỗi lời gọi (kể cả /health) gửi một UUID mới; nhật ký lời gọi ghi đúng mã đã gửi', async () => {
    const c = client();
    const trace: ErpCallRecord[] = [];
    await c.health();
    const list = await c.list(DATE, trace);
    await c.download(DATE, 'ON_HAND', list[0], trace);
    expect(seen).toHaveLength(3);
    for (const s of seen) expect(s.requestId).toMatch(UUID_RE);
    expect(new Set(seen.map((s) => s.requestId)).size).toBe(3);
    expect(trace.map((r) => r.requestId)).toEqual([seen[1].requestId, seen[2].requestId]);
  });
});

describe('AC-SUP-04.28: nhật ký lời gọi (chi tiết kết nối)', () => {
  it('AC-SUP-04.28: ghi phương thức, đường dẫn đầy đủ kèm query, mã HTTP, ms, kích thước, SHA-256 (chỉ tải file) theo thứ tự gọi', async () => {
    const c = client();
    const trace: ErpCallRecord[] = [];
    const list = await c.list(DATE, trace);
    await c.download(DATE, 'ON_HAND', list[0], trace);
    expect(trace).toHaveLength(2);
    expect(trace[0]).toMatchObject({ method: 'GET', path: `/api/erp/v1/exports?date=${DATE}`, status: 200 });
    expect(trace[0].sha256).toBeUndefined();
    expect(trace[0].size).toBeGreaterThan(10);
    expect(trace[1]).toMatchObject({ method: 'GET', path: `/api/erp/v1/exports/file?date=${DATE}&type=ON_HAND`, status: 200, size: XLSX_BYTES.byteLength, sha256: XLSX_SHA });
    for (const r of trace) {
      expect(Number.isInteger(r.ms) && r.ms >= 0).toBe(true);
      expect(Object.keys(r).sort()).toEqual(r.sha256 ? ['method', 'ms', 'path', 'requestId', 'sha256', 'size', 'status'] : ['method', 'ms', 'path', 'requestId', 'size', 'status']);
    }
  });

  it('AC-SUP-04.28: nhật ký không chứa khóa, header, thân phản hồi, host', async () => {
    const c = client();
    const trace: ErpCallRecord[] = [];
    const list = await c.list(DATE, trace);
    await c.download(DATE, 'ON_HAND', list[0], trace);
    const dump = JSON.stringify(trace);
    expect(dump).not.toContain(KEY);
    expect(dump).not.toMatch(/x-api-key|127\.0\.0\.1|localhost|On Hand/i);
  });

  it('AC-SUP-04.28: lời gọi lỗi không vào nhật ký (chỉ lần chạy thành công có chi tiết)', async () => {
    handler = (_req, res) => {
      res.statusCode = 500;
      res.end('x');
    };
    const trace: ErpCallRecord[] = [];
    await expect(client().list(DATE, trace)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(trace).toEqual([]);
  });
});
