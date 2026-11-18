// B3c (AC-SUP-04.32 → .39): Cloudflare Access Service Token cho nguồn ERP đứng sau cổng Zero Trust.
// Server `http.createServer` THẬT trong test (không cần Cloudflare, MOCK_SV). Bí mật thử là chuỗi dễ quét; mọi đầu ra không được chứa chúng.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FailedDependencyError } from '../../src/common/errors.js';
import { mapException } from '../../src/common/http/http-exception.filter.js';
import { loadConfig, parseErpSources, parseErpSourcesDetailed } from '../../src/config/configuration.js';
import { ErpExportClient, ErpSourceRegistry } from '../../src/modules/import/infrastructure/erp-export-client.js';
import { ErpDailySetService } from '../../src/modules/import/services/erp-daily-set.service.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { fakeUser } from '../support/authFakes.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { sha256Hex } from '../support/erpFakes.js';

const API_KEY = 'KHOA-X-API-KEY-CHI-DUNG-TRONG-TEST';
const CF_ID = 'CF-ID-BI-MAT-abc123.access';
const CF_SECRET = 'CF-SECRET-BI-MAT-xyz789';
const XLSX = validSetFiles()[0].content;
const SHA = sha256Hex(XLSX);
const DATE = '2026-11-17';
const SECRETS = [API_KEY, CF_ID, CF_SECRET];

type Seen = { url: string; headers: Record<string, string | string[] | undefined> };
type Handler = (req: IncomingMessage, res: ServerResponse) => void;
const servers: { server: Server; url: string; seen: Seen[]; handler: Handler }[] = [];

function makeServer(): Promise<(typeof servers)[number]> {
  const rec = { seen: [] as Seen[], handler: (() => undefined) as Handler, url: '', server: undefined as unknown as Server };
  rec.server = createServer((req, res) => {
    rec.seen.push({ url: req.url ?? '', headers: req.headers });
    rec.handler(req, res);
  });
  return new Promise((resolve) =>
    rec.server.listen(0, '127.0.0.1', () => {
      rec.url = `http://127.0.0.1:${(rec.server.address() as AddressInfo).port}`;
      servers.push(rec);
      resolve(rec);
    }),
  );
}

/** Máy chủ ERP giả đứng sau Access: chỉ trả dữ liệu khi có đúng token (nếu `requireToken`), và đúng X-API-Key. */
const erpHandler =
  (requireToken: boolean): Handler =>
  (req, res) => {
    const u = new URL(req.url ?? '', 'http://x');
    if (requireToken && (req.headers['cf-access-client-id'] !== CF_ID || req.headers['cf-access-client-secret'] !== CF_SECRET)) {
      res.statusCode = 302;
      res.setHeader('Location', 'https://team.cloudflareaccess.com/cdn-cgi/access/login/erp?kid=abc');
      return void res.end('<html>Access login</html>');
    }
    if (u.pathname.endsWith('/health')) return void res.end('{"status":"ok"}');
    if (req.headers['x-api-key'] !== API_KEY) {
      res.statusCode = 401;
      res.setHeader('content-type', 'application/json');
      return void res.end('{"error":"khoa sai","code":"UNAUTHORIZED"}');
    }
    if (u.pathname.endsWith('/exports')) {
      return void res.end(JSON.stringify(['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER'].map((type) => ({ type, fileName: `${type}.xlsx`, size: XLSX.byteLength, sha256: SHA }))));
    }
    res.end(Buffer.from(XLSX));
  };

let A: (typeof servers)[number]; // nguồn có token
let B: (typeof servers)[number]; // nguồn không có token
let C: (typeof servers)[number]; // nguồn có token khác
beforeAll(async () => {
  [A, B, C] = await Promise.all([makeServer(), makeServer(), makeServer()]);
});
afterAll(() =>
  Promise.all(
    servers.map(
      (s) =>
        new Promise<void>((resolve) => {
          s.server.closeAllConnections();
          s.server.close(() => resolve());
        }),
    ),
  ),
);
beforeEach(() => {
  for (const s of servers) {
    s.seen.length = 0;
  }
  A.handler = erpHandler(true);
  B.handler = erpHandler(false);
  C.handler = erpHandler(false);
});

const cf = { clientId: CF_ID, clientSecret: CF_SECRET };
const cfg = (url: string, over: Partial<{ cfAccess: typeof cf | undefined }> = {}) => ({ id: 'x', label: 'X', baseUrl: url, apiKey: API_KEY, timeoutMs: 800, ...over });

describe('AC-SUP-04.32: cấu hình token Cloudflare Access', () => {
  const base = { ERP_SOURCES: 'cf', ERP_SOURCE_CF_URL: 'https://erp.example.com', ERP_SOURCE_CF_KEY: 'k' };

  it('AC-SUP-04.32: đủ hai biến + https → nguồn có cfAccess; không có hai biến → chạy như cũ (không cfAccess)', () => {
    const withToken = parseErpSources({ ...base, ERP_SOURCE_CF_CF_ACCESS_ID: 'id', ERP_SOURCE_CF_CF_ACCESS_SECRET: 'sec' });
    expect(withToken).toEqual([{ id: 'cf', label: 'cf', baseUrl: 'https://erp.example.com', apiKey: 'k', cfAccess: { clientId: 'id', clientSecret: 'sec' } }]);
    const plain = parseErpSources(base);
    expect(plain).toEqual([{ id: 'cf', label: 'cf', baseUrl: 'https://erp.example.com', apiKey: 'k' }]);
    expect('cfAccess' in plain[0]).toBe(false);
  });

  it('AC-SUP-04.32: thiếu một trong hai biến → BỎ nguồn, lý do nêu biến thiếu và KHÔNG chứa giá trị', () => {
    for (const [env, missing] of [
      [{ ...base, ERP_SOURCE_CF_CF_ACCESS_ID: CF_ID }, 'CF_ACCESS_SECRET'],
      [{ ...base, ERP_SOURCE_CF_CF_ACCESS_SECRET: CF_SECRET }, 'CF_ACCESS_ID'],
    ] as const) {
      const r = parseErpSourcesDetailed(env);
      expect(r.sources).toEqual([]);
      expect(r.issues).toHaveLength(1);
      expect(r.issues[0].id).toBe('cf');
      expect(r.issues[0].reason).toContain(`thiếu ${missing}`);
      expect(JSON.stringify(r.issues)).not.toMatch(new RegExp(`${CF_ID}|${CF_SECRET}`.replace(/\./g, '\\.')));
    }
  });

  it('AC-SUP-04.32: có hai biến mà URL là http:// → BỎ nguồn, lý do "chỉ gửi qua https", không giá trị', () => {
    const r = parseErpSourcesDetailed({ ...base, ERP_SOURCE_CF_URL: 'http://192.168.1.201:4100', ERP_SOURCE_CF_CF_ACCESS_ID: CF_ID, ERP_SOURCE_CF_CF_ACCESS_SECRET: CF_SECRET });
    expect(r.sources).toEqual([]);
    expect(r.issues).toEqual([{ id: 'cf', reason: 'token Cloudflare Access chỉ gửi qua https' }]);
    expect(JSON.stringify(r)).not.toMatch(/192\.168|CF-ID|CF-SECRET/); // cả URL lẫn token không vào lý do
  });

  it('AC-SUP-04.32: giá trị rỗng hoặc khoảng trắng tính là không có (một rỗng + một có → bỏ nguồn; cả hai rỗng → nguồn chạy như cũ)', () => {
    expect(parseErpSourcesDetailed({ ...base, ERP_SOURCE_CF_CF_ACCESS_ID: '  ', ERP_SOURCE_CF_CF_ACCESS_SECRET: 's' }).sources).toEqual([]);
    const both = parseErpSourcesDetailed({ ...base, ERP_SOURCE_CF_CF_ACCESS_ID: '', ERP_SOURCE_CF_CF_ACCESS_SECRET: '   ' });
    expect(both.issues).toEqual([]);
    expect(both.sources).toHaveLength(1);
    expect('cfAccess' in both.sources[0]).toBe(false);
  });

  it('AC-SUP-04.32: nguồn khác trong cùng danh sách không bị ảnh hưởng; nguồn default từ biến cũ chưa có token; loadConfig trả issues riêng', () => {
    const env = { ERP_BASE_URL: 'https://legacy.example.com', ERP_API_KEY: 'old', ...base, ERP_SOURCES: 'cf,ok', ERP_SOURCE_CF_CF_ACCESS_ID: 'x', ERP_SOURCE_OK_URL: 'http://ok:1', ERP_SOURCE_OK_KEY: 'k' };
    const r = parseErpSourcesDetailed(env);
    expect(r.sources.map((s) => s.id)).toEqual(['default', 'ok']);
    expect('cfAccess' in r.sources[0]).toBe(false);
    expect(loadConfig(env).erpIssues).toEqual(r.issues);
    expect(loadConfig(env).erp.sources.map((s) => s.id)).toEqual(['default', 'ok']);
  });

  it('AC-SUP-04.32: log lúc khởi động chỉ nêu mã nguồn và lý do (quét mã nguồn module)', () => {
    const mod = readFileSync(path.resolve(__dirname, '../../src/modules/import/import.module.ts'), 'utf8');
    expect(mod).toContain('for (const issue of app.erpIssues)');
    expect(mod).toContain('${issue.id}');
    expect(mod).toContain('${issue.reason}');
    expect(mod).not.toMatch(/cfAccess|clientSecret|CF_ACCESS/);
  });
});

describe('AC-SUP-04.33: header chỉ tới đúng nguồn có token, kể cả /health', () => {
  it('AC-SUP-04.33: nguồn A (có token) nhận hai header ở /health, liệt kê, tải file; nguồn B (không token) không nhận', async () => {
    const a = new ErpExportClient(cfg(A.url, { cfAccess: cf }));
    const b = new ErpExportClient(cfg(B.url));
    expect(await a.health()).toBe(true);
    const [entry] = await a.list(DATE);
    await a.download(DATE, entry.type, entry);
    expect(await b.health()).toBe(true);
    await b.list(DATE);
    expect(A.seen.map((s) => s.url.split('?')[0])).toEqual(['/api/erp/v1/health', '/api/erp/v1/exports', '/api/erp/v1/exports/file']);
    for (const s of A.seen) {
      expect(s.headers['cf-access-client-id']).toBe(CF_ID);
      expect(s.headers['cf-access-client-secret']).toBe(CF_SECRET);
    }
    expect(A.seen[0].headers['x-api-key']).toBeUndefined(); // /health không gửi khóa ERP như cũ
    expect(A.seen[1].headers['x-api-key']).toBe(API_KEY);
    for (const s of B.seen) {
      expect(s.headers['cf-access-client-id']).toBeUndefined();
      expect(s.headers['cf-access-client-secret']).toBeUndefined();
    }
  });

  it('AC-SUP-04.33: registry nhiều nguồn: token của A không tới B và C; C có token riêng chỉ tới C', async () => {
    const reg = new ErpSourceRegistry({
      timeoutMs: 800,
      sources: [
        { id: 'a', label: 'A', baseUrl: A.url, apiKey: API_KEY, cfAccess: cf },
        { id: 'b', label: 'B', baseUrl: B.url, apiKey: API_KEY },
        { id: 'c', label: 'C', baseUrl: C.url, apiKey: API_KEY, cfAccess: { clientId: 'ID-C', clientSecret: 'SECRET-C' } },
      ],
    });
    for (const id of ['a', 'b', 'c']) await reg.find(id)!.health();
    expect(A.seen[0].headers['cf-access-client-id']).toBe(CF_ID);
    expect(B.seen[0].headers['cf-access-client-id']).toBeUndefined();
    expect(C.seen[0].headers['cf-access-client-id']).toBe('ID-C');
    const everything = JSON.stringify([...B.seen, ...C.seen]);
    expect(everything).not.toContain(CF_ID);
    expect(everything).not.toContain(CF_SECRET);
  });

  it('AC-SUP-04.33: không theo redirect nên token không đi theo Location sang host khác', async () => {
    A.handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('Location', `${B.url}/api/erp/v1/exports?date=${DATE}`);
      res.end();
    };
    await expect(new ErpExportClient(cfg(A.url, { cfAccess: cf })).list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(B.seen).toHaveLength(0);
  });

  it('AC-SUP-04.33: nguồn không khai token chạy y như trước: không có header CF, dữ liệu lấy bình thường', async () => {
    const list = await new ErpExportClient(cfg(B.url)).list(DATE);
    expect(list).toHaveLength(5);
    expect(Object.keys(B.seen[0].headers).filter((h) => h.startsWith('cf-'))).toEqual([]);
  });
});

describe('AC-SUP-04.34: cổng Zero Trust chặn → 424 ERP_GATEWAY_AUTH_REJECTED', () => {
  async function codeOf(source: ErpExportClient): Promise<{ err: FailedDependencyError; body: string }> {
    const err = (await source.list(DATE).catch((e: unknown) => e)) as FailedDependencyError;
    expect(err).toBeInstanceOf(FailedDependencyError);
    return { err, body: JSON.stringify(mapException(err).body) };
  }

  it('AC-SUP-04.34: 302 và 303 tới *.cloudflareaccess.com (token sai) → ERP_GATEWAY_AUTH_REJECTED, HTML của Access không lọt vào lỗi', async () => {
    for (const status of [302, 303]) {
      A.handler = (_req, res) => {
        res.statusCode = status;
        res.setHeader('Location', 'https://team.cloudflareaccess.com/cdn-cgi/access/login/erp');
        res.setHeader('content-type', 'text/html');
        res.end('<html><title>Sign in · Cloudflare Access</title>TRANG-HTML-CUA-ACCESS</html>');
      };
      const { err, body } = await codeOf(new ErpExportClient(cfg(A.url, { cfAccess: cf })));
      expect(err.code).toBe('ERP_GATEWAY_AUTH_REJECTED');
      expect(mapException(err).status).toBe(424);
      expect(body).not.toMatch(/TRANG-HTML|Sign in|cloudflareaccess|<html>/i);
    }
  });

  it('AC-SUP-04.34: 401 và 403 có thân HTML (trang của Access) → ERP_GATEWAY_AUTH_REJECTED', async () => {
    for (const status of [401, 403]) {
      A.handler = (_req, res) => {
        res.statusCode = status;
        res.setHeader('content-type', 'text/html; charset=UTF-8');
        res.end('<html><body>Forbidden TRANG-HTML-CUA-ACCESS</body></html>');
      };
      const { err, body } = await codeOf(new ErpExportClient(cfg(A.url, { cfAccess: cf })));
      expect(err.code, String(status)).toBe('ERP_GATEWAY_AUTH_REJECTED');
      expect(body).not.toContain('TRANG-HTML');
    }
  });

  it('AC-SUP-04.34: nguồn KHÔNG khai token mà bị Access chặn (302 sang cloudflareaccess.com) cũng ra mã cổng', async () => {
    A.handler = erpHandler(true);
    const { err } = await codeOf(new ErpExportClient(cfg(A.url)));
    expect(err.code).toBe('ERP_GATEWAY_AUTH_REJECTED');
  });

  it('AC-SUP-04.34: MOCK_SV từ chối X-API-Key bằng JSON 401/403 vẫn là ERP_AUTH_REJECTED (không nhầm với cổng)', async () => {
    for (const status of [401, 403]) {
      B.handler = (_req, res) => {
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        res.end('{"error":"khoa sai","code":"UNAUTHORIZED"}');
      };
      const { err } = await codeOf(new ErpExportClient(cfg(B.url)));
      expect(err.code, String(status)).toBe('ERP_AUTH_REJECTED');
    }
  });

  it('AC-SUP-04.34: redirect tới host khác Access (kể cả host giả danh, đường dẫn tương đối) vẫn là ERP_BAD_RESPONSE', async () => {
    for (const location of ['https://evil.example.com/login', 'https://evilcloudflareaccess.com/x', 'https://cloudflareaccess.com.evil.com/x', '/cdn-cgi/access/login', 'http://127.0.0.1:1/x']) {
      B.handler = (_req, res) => {
        res.statusCode = 302;
        res.setHeader('Location', location);
        res.end();
      };
      const { err } = await codeOf(new ErpExportClient(cfg(B.url)));
      expect(err.code, location).toBe('ERP_BAD_RESPONSE');
    }
  });

  it('AC-SUP-04.34: mã mới nằm trong tập mã lỗi nguồn ngoài của server và là 424 (không 5xx)', () => {
    const errors = readFileSync(path.resolve(__dirname, '../../src/common/errors.ts'), 'utf8');
    expect(/export type UpstreamErrorCode =([^;]+);/.exec(errors)![1]).toContain("'ERP_GATEWAY_AUTH_REJECTED'");
    expect(mapException(new FailedDependencyError('x', 'ERP_GATEWAY_AUTH_REJECTED')).status).toBe(424);
  });
});

describe('AC-SUP-04.35: không lộ bí mật ở bất kỳ đầu ra nào', () => {
  const admin: SessionUser = { ...fakeUser(1, 'thu.admin', 'ADMIN', 'x').user, permissions: ['import.view', 'import.run', 'system-config.edit'] };
  const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;

  function service(reg: ErpSourceRegistry) {
    const analysis = { snapshotDate: '2026-11-16', setErrors: [], files: [], canCommit: true, backfill: null };
    return new ErpDailySetService(
      reg,
      { today: () => '2026-11-17' } as never,
      { execute: async () => analysis } as never,
      { execute: async () => ({ snapshotDate: '2026-11-16', batches: [] }) } as never,
    );
  }
  const registry = () =>
    new ErpSourceRegistry({
      timeoutMs: 800,
      sources: [
        { id: 'a', label: 'Nguồn A (Zero Trust)', baseUrl: A.url, apiKey: API_KEY, cfAccess: cf },
        { id: 'b', label: 'Nguồn B', baseUrl: B.url, apiKey: API_KEY },
      ],
    });
  const leaks = (value: unknown) => SECRETS.filter((s) => JSON.stringify(value).includes(s));

  it('AC-SUP-04.35: status, xem trước, ghi, connection (cả người có và không có quyền) không chứa token, khóa', async () => {
    const svc = service(registry());
    const out = [
      await svc.status(planner),
      await svc.status(admin),
      await svc.preview({ user: admin, date: DATE, sourceId: 'a' }),
      await svc.preview({ user: planner, date: DATE, sourceId: 'a' }),
      await svc.import({ user: admin, ipAddress: null, date: DATE, sourceId: 'a', confirmBackfill: false, checksums: Object.fromEntries(['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER'].map((t) => [t, SHA])) }),
    ];
    expect(leaks(out)).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/CF-Access|cf-access|clientId|clientSecret/i);
  });

  it('AC-SUP-04.35: mọi lỗi (Access chặn, mất kết nối, 5xx, timeout) và thông báo của bộ lọc không chứa token, khóa', async () => {
    const errors: unknown[] = [];
    A.handler = erpHandler(true);
    const wrong = new ErpExportClient(cfg(A.url, { cfAccess: { clientId: CF_ID, clientSecret: 'SAI-SECRET' } }));
    errors.push(await wrong.list(DATE).catch((e: unknown) => e));
    errors.push(await new ErpExportClient(cfg('http://127.0.0.1:1', { cfAccess: cf })).list(DATE).catch((e: unknown) => e));
    A.handler = (_req, res) => void ((res.statusCode = 500), res.end(`LOI ${CF_SECRET}`));
    errors.push(await new ErpExportClient(cfg(A.url, { cfAccess: cf })).list(DATE).catch((e: unknown) => e));
    A.handler = () => undefined;
    errors.push(await new ErpExportClient({ ...cfg(A.url, { cfAccess: cf }), timeoutMs: 150 }).list(DATE).catch((e: unknown) => e));
    for (const e of errors) {
      expect(e).toBeInstanceOf(FailedDependencyError);
      const dump = JSON.stringify(mapException(e).body) + (e as Error).message + String((e as Error).stack);
      for (const s of SECRETS) expect(dump).not.toContain(s);
    }
  });

  it('AC-SUP-04.35: nhật ký lời gọi (connection.calls) không có header, khóa, token; client không ghi log', async () => {
    const trace: Parameters<ErpExportClient['list']>[1] = [];
    const src = new ErpExportClient(cfg(A.url, { cfAccess: cf }));
    const [entry] = await src.list(DATE, trace);
    await src.download(DATE, entry.type, entry, trace);
    expect(leaks(trace)).toEqual([]);
    const code = readFileSync(path.resolve(__dirname, '../../src/modules/import/infrastructure/erp-export-client.ts'), 'utf8');
    expect(code).not.toMatch(/console\.|Logger|logger/);
  });

  it('AC-SUP-04.35: mã nguồn Swagger/DTO/controller/service/giao diện không nhắc token; .env.example để trống giá trị', () => {
    const root = path.resolve(__dirname, '../../..');
    const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
    for (const f of [
      'server/src/modules/import/dto/erp-import.dto.ts',
      'server/src/modules/import/controllers/erp-import.controller.ts',
      'server/src/modules/import/services/erp-daily-set.service.ts',
      'client/src/imports/DailySetTab.tsx',
      'client/src/imports/ErpPullCard.tsx',
      'client/src/imports/ErpConnectionDetails.tsx',
      'client/src/imports/importsApi.ts',
    ]) {
      expect(read(f), f).not.toMatch(/CF-Access|cfAccess|CF_ACCESS|clientSecret/);
    }
    const env = read('server/.env.example');
    for (const line of env.split('\n').filter((l) => /CF_ACCESS_(ID|SECRET)=/.test(l))) expect(line.replace(/^#\s*/, '')).toMatch(/=\s*$/);
  });
});

describe('AC-SUP-04.36: cờ Zero Trust ở Chi tiết kết nối', () => {
  const admin: SessionUser = { ...fakeUser(1, 'thu.admin', 'ADMIN', 'x').user, permissions: ['import.view', 'import.run', 'system-config.edit'] };
  const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
  const svc = () =>
    new ErpDailySetService(
      new ErpSourceRegistry({
        timeoutMs: 800,
        sources: [
          { id: 'a', label: 'A', baseUrl: A.url, apiKey: API_KEY, cfAccess: cf },
          { id: 'b', label: 'B', baseUrl: B.url, apiKey: API_KEY },
        ],
      }),
      { today: () => '2026-11-17' } as never,
      { execute: async () => ({ snapshotDate: '2026-11-16', setErrors: [], files: [], canCommit: true, backfill: null }) } as never,
      { execute: async () => ({}) } as never,
    );

  it('AC-SUP-04.36: connection.zeroTrust = true cho nguồn có token, false cho nguồn không có; người thiếu quyền không có connection', async () => {
    const s = svc();
    expect((await s.preview({ user: admin, date: DATE, sourceId: 'a' })).connection?.zeroTrust).toBe(true);
    expect((await s.preview({ user: admin, date: DATE, sourceId: 'b' })).connection?.zeroTrust).toBe(false);
    expect('connection' in (await s.preview({ user: planner, date: DATE, sourceId: 'a' }))).toBe(false);
  });

  it('AC-SUP-04.36: giao diện hiện "Qua cổng Zero Trust: có/không", không hiện Client ID, Secret hay tên header; chữ VI/EN đủ khóa', async () => {
    const { en, vi } = await import('../../../client/src/i18n/messages/imports.js');
    expect(vi.daily.erp.connection.zeroTrust).toBe('Qua cổng Zero Trust');
    expect([vi.daily.erp.connection.yes, vi.daily.erp.connection.no]).toEqual(['có', 'không']);
    expect(Object.keys(en.daily.erp.connection).sort()).toEqual(Object.keys(vi.daily.erp.connection).sort());
    const ui = readFileSync(path.resolve(__dirname, '../../../client/src/imports/ErpConnectionDetails.tsx'), 'utf8');
    expect(ui).toContain('connection.zeroTrust ? c.yes : c.no');
    expect(ui).not.toMatch(/clientId|clientSecret|CF-Access/);
  });
});

describe('AC-SUP-04.37: trạng thái nguồn qua cổng Zero Trust', () => {
  it('AC-SUP-04.37: /health có gửi header token: token đúng → reachable = true; token sai hoặc thiếu (Access chặn) → reachable = false', async () => {
    const ok = new ErpExportClient(cfg(A.url, { cfAccess: cf }));
    const wrong = new ErpExportClient(cfg(A.url, { cfAccess: { clientId: CF_ID, clientSecret: 'SAI' } }));
    const missing = new ErpExportClient(cfg(A.url));
    expect(await ok.health()).toBe(true);
    expect(await wrong.health()).toBe(false);
    expect(await missing.health()).toBe(false);
  });

  it('AC-SUP-04.37: status chỉ {id, label, host, reachable}, không cờ hay giá trị token cho người có import.run', async () => {
    const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
    const svc = new ErpDailySetService(
      new ErpSourceRegistry({ timeoutMs: 800, sources: [{ id: 'a', label: 'A', baseUrl: A.url, apiKey: API_KEY, cfAccess: cf }] }),
      { today: () => '2026-11-17' } as never,
      {} as never,
      {} as never,
    );
    const st = await svc.status(planner);
    expect(st.sources).toEqual([{ id: 'a', label: 'A', host: A.url.replace('http://', ''), reachable: true }]);
    expect(Object.keys(st.sources[0]).sort()).toEqual(['host', 'id', 'label', 'reachable']);
  });
});

describe('AC-SUP-04.38: chữ lỗi mới', () => {
  it('AC-SUP-04.38: ERP_GATEWAY_AUTH_REJECTED có câu riêng VI/EN, khác câu ERP_AUTH_REJECTED, nói rõ Service Token/Service Auth và "chưa ghi gì"', async () => {
    const { en, vi } = await import('../../../client/src/i18n/messages/imports.js');
    expect(vi.upstream.ERP_GATEWAY_AUTH_REJECTED).toContain('Cloudflare Access');
    expect(vi.upstream.ERP_GATEWAY_AUTH_REJECTED).toContain('Service Token');
    expect(vi.upstream.ERP_GATEWAY_AUTH_REJECTED).toContain('Chưa ghi gì');
    expect(en.upstream.ERP_GATEWAY_AUTH_REJECTED).toContain('Cloudflare Access');
    expect(en.upstream.ERP_GATEWAY_AUTH_REJECTED).not.toBe(en.upstream.ERP_AUTH_REJECTED);
    expect(vi.upstream.ERP_GATEWAY_AUTH_REJECTED).not.toBe(vi.upstream.ERP_AUTH_REJECTED);
  });
});
