// Sửa 18/11/2026 (production 80f53e8): Cloudflare Tunnel thay phản hồi 5xx của máy gốc bằng trang HTML nên client không đọc được JSON.
// Mọi lỗi do nguồn ngoài (ERP, thư mục nạp ở máy chủ) phải là 424 Failed Dependency kèm mã chi tiết ổn định (AC-SUP-04.12, .20), KHÔNG BAO GIỜ 5xx.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FailedDependencyError, PayloadTooLargeError, type UpstreamErrorCode } from '../../src/common/errors.js';
import { mapException } from '../../src/common/http/http-exception.filter.js';
import { normalizeErpBaseUrl, parseErpSources } from '../../src/config/configuration.js';
import { ErpExportClient } from '../../src/modules/import/infrastructure/erp-export-client.js';
import { LocalDailyFolder } from '../../src/modules/import/infrastructure/local-daily-folder.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { sha256Hex } from '../support/erpFakes.js';

const KEY = 'KHOA-CHI-DUNG-TRONG-TEST-424';
const XLSX = validSetFiles()[0].content;
const DATE = '2026-11-17';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let server: Server;
let url = '';
let handler: Handler = () => undefined;
beforeAll(async () => {
  server = createServer((req, res) => handler(req, res));
  url = await new Promise<string>((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));
});
afterAll(
  () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
);
beforeEach(() => {
  handler = (_req, res) => void res.end('[]');
});

const client = (over: Partial<{ baseUrl: string | null; apiKey: string | null; timeoutMs: number }> = {}) =>
  new ErpExportClient({ id: 'default', label: 'ERP', baseUrl: url, apiKey: KEY, timeoutMs: 400, ...over });

/** Chạy một tình huống, trả lỗi bắt được. */
async function failure(run: () => Promise<unknown>): Promise<FailedDependencyError> {
  const err = await run().then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(FailedDependencyError);
  return err as FailedDependencyError;
}

describe('AC-SUP-04.12: mọi lỗi ERP là 424 + mã chi tiết ổn định', () => {
  const cases: [string, UpstreamErrorCode, () => Promise<unknown>, () => void][] = [
    ['không kết nối được (cổng đóng)', 'ERP_UNREACHABLE', () => client({ baseUrl: 'http://127.0.0.1:1' }).list(DATE), () => undefined],
    ['host không phân giải (.invalid)', 'ERP_UNREACHABLE', () => client({ baseUrl: 'http://erp-offline.invalid:4100' }).list(DATE), () => undefined],
    ['không trả lời kịp (timeout)', 'ERP_TIMEOUT', () => client({ timeoutMs: 150 }).list(DATE), () => (handler = () => undefined)],
    [
      'ERP trả 5xx',
      'ERP_BAD_RESPONSE',
      () => client().list(DATE),
      () =>
        (handler = (_req, res) => {
          res.statusCode = 503;
          res.end('LOI NOI BO');
        }),
    ],
    [
      'ERP chuyển hướng (302)',
      'ERP_BAD_RESPONSE',
      () => client().list(DATE),
      () =>
        (handler = (_req, res) => {
          res.statusCode = 302;
          res.setHeader('Location', 'http://127.0.0.1:1/x');
          res.end();
        }),
    ],
    ['ERP từ chối khóa (401)', 'ERP_AUTH_REJECTED', () => client().list(DATE), () => (handler = (_req, res) => void ((res.statusCode = 401), res.end('{}')))],
    ['ERP từ chối khóa (403)', 'ERP_AUTH_REJECTED', () => client().list(DATE), () => (handler = (_req, res) => void ((res.statusCode = 403), res.end('{}')))],
    ['danh sách không phải JSON', 'ERP_BAD_RESPONSE', () => client().list(DATE), () => (handler = (_req, res) => void res.end('<html>'))],
    [
      'file không phải .xlsx',
      'ERP_BAD_RESPONSE',
      () => client().download(DATE, 'ON_HAND', { size: 5, sha256: sha256Hex(Buffer.from('khong zip')) }),
      () => (handler = (_req, res) => void res.end('khong zip')),
    ],
    [
      'SHA-256 lệch',
      'ERP_BAD_RESPONSE',
      () => client().download(DATE, 'ON_HAND', { size: XLSX.byteLength, sha256: 'a'.repeat(64) }),
      () => (handler = (_req, res) => void res.end(Buffer.from(XLSX))),
    ],
    ['chưa cấu hình (thiếu URL)', 'ERP_NOT_CONFIGURED', () => client({ baseUrl: null }).list(DATE), () => undefined],
    ['chưa cấu hình (thiếu khóa)', 'ERP_NOT_CONFIGURED', () => client({ apiKey: null }).list(DATE), () => undefined],
  ];

  for (const [name, code, run, arrange] of cases) {
    it(`AC-SUP-04.12: ${name} → 424 ${code}, thân JSON, thông báo chung`, async () => {
      arrange();
      const err = await failure(run);
      expect(err.code).toBe(code);
      const mapped = mapException(err);
      expect(mapped.status).toBe(424); // không bao giờ 5xx: Cloudflare sẽ thay bằng trang HTML
      expect(mapped.body.error.code).toBe(code);
      expect(mapped.unexpected).toBe(false); // không ghi log lỗi hệ thống kèm stack
      const dump = JSON.stringify(mapped.body);
      expect(dump).not.toContain(KEY);
      expect(dump).not.toMatch(/LOI NOI BO|127\.0\.0\.1|erp-offline|<html>/);
    });
  }

  it('AC-SUP-04.12: 413 giữ nguyên (quá 20 MB) và không phải 424', () => {
    const mapped = mapException(new PayloadTooLargeError('File từ ERP lớn hơn 20 MB'));
    expect(mapped.status).toBe(413);
  });

  it('AC-SUP-04.12: tập mã chi tiết ổn định: ERP_NOT_CONFIGURED, ERP_UNREACHABLE, ERP_TIMEOUT, ERP_BAD_RESPONSE, ERP_AUTH_REJECTED, ERP_GATEWAY_AUTH_REJECTED (B3c), ERP_REJECTED (AC-SUP-14.9), FOLDER_UNAVAILABLE', () => {
    const errors = readFileSync(path.resolve(__dirname, '../../src/common/errors.ts'), 'utf8');
    const union = /export type UpstreamErrorCode =([^;]+);/.exec(errors)![1].match(/'(\w+)'/g)!.map((c) => c.slice(1, -1));
    expect(union.sort()).toEqual(['ERP_AUTH_REJECTED', 'ERP_BAD_RESPONSE', 'ERP_GATEWAY_AUTH_REJECTED', 'ERP_NOT_CONFIGURED', 'ERP_REJECTED', 'ERP_TIMEOUT', 'ERP_UNREACHABLE', 'FOLDER_UNAVAILABLE']);
  });

  it('AC-SUP-04.12: mã nguồn không còn dùng 502/503/504 cho nguồn ngoài (bộ lọc lỗi, client ERP, thư mục, service)', () => {
    const src = (f: string) => readFileSync(path.resolve(__dirname, '../../src', f), 'utf8');
    expect(src('common/http/http-exception.filter.ts')).not.toMatch(/BAD_GATEWAY|SERVICE_UNAVAILABLE|GATEWAY_TIMEOUT/);
    for (const f of [
      'modules/import/infrastructure/erp-export-client.ts',
      'modules/import/infrastructure/local-daily-folder.ts',
      'modules/import/services/erp-daily-set.service.ts',
      'modules/import/services/folder-daily-set.service.ts',
    ]) {
      expect(src(f), f).not.toMatch(/BadGatewayError|GatewayTimeoutError|ServiceUnavailableError|BAD_GATEWAY|SERVICE_UNAVAILABLE|GATEWAY_TIMEOUT/);
    }
    for (const f of ['modules/import/controllers/erp-import.controller.ts', 'modules/import/controllers/folder-import.controller.ts']) {
      expect(src(f), f).not.toMatch(/@ApiError\(50[234]/);
    }
  });
});

describe('AC-SUP-04.20: thư mục nạp không đọc được → 424 FOLDER_UNAVAILABLE', () => {
  it('AC-SUP-04.20: gốc không tồn tại → 424, mã FOLDER_UNAVAILABLE, thông báo chung không lộ đường dẫn', async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), 'pt-424-'));
    try {
      const missing = path.join(base, 'khong-co');
      for (const run of [() => new LocalDailyFolder(missing).listDates(), () => new LocalDailyFolder(missing).read('2026-10-06')]) {
        const err = await failure(run);
        expect(err.code).toBe('FOLDER_UNAVAILABLE');
        const mapped = mapException(err);
        expect(mapped.status).toBe(424);
        expect(JSON.stringify(mapped.body)).not.toContain(base);
      }
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe('AC-SUP-04.24: cấu hình nguồn chấp nhận IP nội bộ và https có host thường', () => {
  it('AC-SUP-04.24: IP LAN http://192.168.1.201:4100, https với host thường, https có đường dẫn gốc → hợp lệ', () => {
    expect(normalizeErpBaseUrl('http://192.168.1.201:4100')).toBe('http://192.168.1.201:4100');
    expect(normalizeErpBaseUrl('http://192.168.1.201:4100/')).toBe('http://192.168.1.201:4100');
    expect(normalizeErpBaseUrl('https://erp.example.com')).toBe('https://erp.example.com');
    expect(normalizeErpBaseUrl('https://erp-mock.example.com:8443/')).toBe('https://erp-mock.example.com:8443');
    expect(normalizeErpBaseUrl('https://erp.example.com/gateway/')).toBe('https://erp.example.com/gateway');
  });

  it('AC-SUP-04.24: khai ba nguồn (Docker, LAN, Cloudflare Tunnel https) đều qua kiểm cấu hình, mỗi nguồn khóa riêng', () => {
    const env = {
      ERP_SOURCES: 'erp-mock,erp-lan,erp-tunnel',
      ERP_SOURCE_ERP_MOCK_URL: 'http://erp-mock:4100',
      ERP_SOURCE_ERP_MOCK_KEY: 'k1',
      ERP_SOURCE_ERP_LAN_URL: 'http://192.168.1.201:4100',
      ERP_SOURCE_ERP_LAN_KEY: 'k2',
      ERP_SOURCE_ERP_TUNNEL_URL: 'https://erp.example.com',
      ERP_SOURCE_ERP_TUNNEL_KEY: 'k3',
    };
    expect(parseErpSources(env).map((s) => [s.id, s.baseUrl, s.apiKey])).toEqual([
      ['erp-mock', 'http://erp-mock:4100', 'k1'],
      ['erp-lan', 'http://192.168.1.201:4100', 'k2'],
      ['erp-tunnel', 'https://erp.example.com', 'k3'],
    ]);
  });

  it('AC-SUP-04.33: header Cloudflare Access chỉ được thêm khi nguồn có cấu hình token (đã hỗ trợ ở B3c, test chi tiết ở erpCloudflareAccess.test.ts)', () => {
    const client = readFileSync(path.resolve(__dirname, '../../src/modules/import/infrastructure/erp-export-client.ts'), 'utf8');
    expect(client).toContain('this.config.cfAccess ? {');
    expect(client).toContain("'X-API-Key': apiKey");
  });
});
