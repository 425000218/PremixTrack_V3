// B3b (AC-SUP-04.24, .25): nhiều nguồn ERP khai ở .env; mỗi nguồn khóa riêng, chống SSRF áp từng nguồn.
// Hai server `http.createServer` THẬT trong test (không cần MOCK_SV); nguồn "mất kết nối (demo)" trỏ host `.invalid` không phân giải được.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FailedDependencyError } from '../../src/common/errors.js';
import { loadConfig, MAX_ERP_SOURCES, parseErpSources } from '../../src/config/configuration.js';
import { ErpSourceRegistry } from '../../src/modules/import/infrastructure/erp-export-client.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { sha256Hex } from '../support/erpFakes.js';

const XLSX_BYTES = validSetFiles()[0].content;
const XLSX_SHA = sha256Hex(XLSX_BYTES);
const DATE = '2026-11-17';
const KEY_A = 'KHOA-NGUON-A-CHI-DUNG-TRONG-TEST';
const KEY_B = 'KHOA-NGUON-B-CHI-DUNG-TRONG-TEST';

describe('AC-SUP-04.24: đọc danh sách nguồn từ .env', () => {
  const full = {
    ERP_SOURCES: 'erp-mock, erp-offline',
    ERP_SOURCE_ERP_MOCK_LABEL: 'ERP mock (LXC 101)',
    ERP_SOURCE_ERP_MOCK_URL: 'http://erp-mock:4100/',
    ERP_SOURCE_ERP_MOCK_KEY: 'k1',
    ERP_SOURCE_ERP_OFFLINE_LABEL: 'ERP mất kết nối (demo)',
    ERP_SOURCE_ERP_OFFLINE_URL: 'http://erp-offline.invalid:4100',
    ERP_SOURCE_ERP_OFFLINE_KEY: 'khong-dung',
  };

  it('AC-SUP-04.24: nhiều nguồn: nhãn, URL chuẩn hóa, nguồn đầu là mặc định; id viết hoa, "-" thành "_" khi tìm biến', () => {
    expect(parseErpSources(full)).toEqual([
      { id: 'erp-mock', label: 'ERP mock (LXC 101)', baseUrl: 'http://erp-mock:4100', apiKey: 'k1' },
      { id: 'erp-offline', label: 'ERP mất kết nối (demo)', baseUrl: 'http://erp-offline.invalid:4100', apiKey: 'khong-dung' },
    ]);
    expect(loadConfig(full).erp.sources.map((s) => s.id)).toEqual(['erp-mock', 'erp-offline']);
  });

  it('AC-SUP-04.24: nguồn "ERP mất kết nối (demo)" (host .invalid) vẫn qua kiểm cấu hình; nhãn trống thì lấy id', () => {
    const env = { ERP_SOURCES: 'demo', ERP_SOURCE_DEMO_URL: 'http://erp-offline.invalid:4100', ERP_SOURCE_DEMO_KEY: 'x' };
    expect(parseErpSources(env)).toEqual([{ id: 'demo', label: 'demo', baseUrl: 'http://erp-offline.invalid:4100', apiKey: 'x' }]);
  });

  it('AC-SUP-04.24: nguồn thiếu khóa, thiếu URL, URL sai dạng (ftp, user:pass, query, hash), id sai dạng hoặc trùng → bị BỎ, không làm hỏng cả danh sách', () => {
    const env = {
      ERP_SOURCES: 'ok,thieu-khoa,thieu-url,ftp,userpass,query,HASH,Bad Id,ok,../etc,,a'.replace('HASH', 'hash'),
      ERP_SOURCE_OK_URL: 'http://ok:1',
      ERP_SOURCE_OK_KEY: 'k',
      ERP_SOURCE_THIEU_KHOA_URL: 'http://x:1',
      ERP_SOURCE_THIEU_URL_KEY: 'k',
      ERP_SOURCE_FTP_URL: 'ftp://x',
      ERP_SOURCE_FTP_KEY: 'k',
      ERP_SOURCE_USERPASS_URL: 'http://u:p@x:1',
      ERP_SOURCE_USERPASS_KEY: 'k',
      ERP_SOURCE_QUERY_URL: 'http://x:1?a=b',
      ERP_SOURCE_QUERY_KEY: 'k',
      ERP_SOURCE_HASH_URL: 'http://x:1#a',
      ERP_SOURCE_HASH_KEY: 'k',
    };
    expect(parseErpSources(env).map((s) => s.id)).toEqual(['ok']);
  });

  it('AC-SUP-04.24: tối đa 5 nguồn', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const env: Record<string, string> = { ERP_SOURCES: ids.join(',') };
    for (const id of ids) {
      env[`ERP_SOURCE_${id.toUpperCase()}_URL`] = `http://${id}:1`;
      env[`ERP_SOURCE_${id.toUpperCase()}_KEY`] = 'k';
    }
    expect(MAX_ERP_SOURCES).toBe(5);
    expect(parseErpSources(env).map((s) => s.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('AC-SUP-04.24: tương thích ngược: ERP_BASE_URL + ERP_API_KEY thành nguồn "default" đứng đầu; thiếu một biến hoặc sai dạng → không có', () => {
    const legacy = { ERP_BASE_URL: 'http://erp:4100/', ERP_API_KEY: 'k' };
    expect(parseErpSources(legacy)).toEqual([{ id: 'default', label: 'ERP', baseUrl: 'http://erp:4100', apiKey: 'k' }]);
    expect(parseErpSources({ ...legacy, ERP_LABEL: 'ERP chính' })[0].label).toBe('ERP chính');
    expect(parseErpSources({ ...legacy, ...full }).map((s) => s.id)).toEqual(['default', 'erp-mock', 'erp-offline']);
    expect(parseErpSources({ ERP_BASE_URL: 'http://erp:4100' })).toEqual([]);
    expect(parseErpSources({ ERP_API_KEY: 'k' })).toEqual([]);
    expect(parseErpSources({ ERP_BASE_URL: 'ftp://x', ERP_API_KEY: 'k' })).toEqual([]);
  });

  it('AC-SUP-04.24: ERP_SOURCES đã có id "default" thì nguồn từ biến cũ không chen vào (không trùng)', () => {
    const env = { ERP_BASE_URL: 'http://legacy:1', ERP_API_KEY: 'old', ERP_SOURCES: 'default', ERP_SOURCE_DEFAULT_URL: 'http://moi:1', ERP_SOURCE_DEFAULT_KEY: 'new' };
    expect(parseErpSources(env)).toEqual([{ id: 'default', label: 'default', baseUrl: 'http://moi:1', apiKey: 'new' }]);
  });

  it('AC-SUP-04.24: không có nguồn hợp lệ → danh sách rỗng (như chưa cấu hình, 503)', () => {
    expect(parseErpSources({})).toEqual([]);
    expect(loadConfig({}).erp).toEqual({ sources: [], timeoutMs: 15000, writeSourceId: null });
  });
});

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let a: Server;
let b: Server;
let urlA = '';
let urlB = '';
const seenA: { url: string; key?: string }[] = [];
const seenB: { url: string; key?: string }[] = [];
let handlerA: Handler;
let handlerB: Handler;
const listen = (s: Server) => new Promise<string>((resolve) => s.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));
const closeServer = (s: Server) =>
  new Promise<void>((resolve) => {
    s.closeAllConnections();
    s.close(() => resolve());
  });
const okHandler =
  (key: string): Handler =>
  (req, res) => {
    const u = new URL(req.url ?? '', 'http://x');
    if (u.pathname.endsWith('/health')) return void res.end('{"status":"ok"}');
    if (req.headers['x-api-key'] !== key) {
      res.statusCode = 401;
      return void res.end('{}');
    }
    if (u.pathname.endsWith('/exports')) return void res.end(JSON.stringify([{ type: 'ON_HAND', fileName: 'On Hand (Cut off 06h 171126).xlsx', size: XLSX_BYTES.byteLength, sha256: XLSX_SHA }]));
    res.end(Buffer.from(XLSX_BYTES));
  };

beforeAll(async () => {
  a = createServer((req, res) => {
    seenA.push({ url: req.url ?? '', key: req.headers['x-api-key'] as string | undefined });
    handlerA(req, res);
  });
  b = createServer((req, res) => {
    seenB.push({ url: req.url ?? '', key: req.headers['x-api-key'] as string | undefined });
    handlerB(req, res);
  });
  urlA = await listen(a);
  urlB = await listen(b);
});
afterAll(async () => {
  await closeServer(a);
  await closeServer(b);
});
beforeEach(() => {
  seenA.length = 0;
  seenB.length = 0;
  handlerA = okHandler(KEY_A);
  handlerB = okHandler(KEY_B);
});

const registry = () =>
  new ErpSourceRegistry({
    timeoutMs: 1500,
    sources: [
      { id: 'a', label: 'Nguồn A', baseUrl: urlA, apiKey: KEY_A },
      { id: 'b', label: 'Nguồn B', baseUrl: urlB, apiKey: KEY_B },
      { id: 'offline', label: 'ERP mất kết nối (demo)', baseUrl: 'http://erp-offline.invalid:4100', apiKey: 'khong-dung' },
    ],
  });

describe('AC-SUP-04.25: chọn nguồn, khóa riêng từng nguồn, SSRF từng nguồn', () => {
  it('AC-SUP-04.25: tra theo id; id lạ → null; nguồn đầu là mặc định; describe không có khóa', () => {
    const r = registry();
    expect(r.defaultId()).toBe('a');
    expect(r.find('b')?.describe()).toEqual({ id: 'b', label: 'Nguồn B', baseUrl: urlB, host: urlB.replace('http://', ''), zeroTrust: false });
    for (const id of ['x', '', 'A', '../a', 'a ', '__proto__', 'constructor']) expect(r.find(id), id).toBeNull();
    expect(JSON.stringify(r.all().map((c) => c.describe()))).not.toMatch(/KHOA|khong-dung/);
  });

  it('AC-SUP-04.25: khóa của nguồn A chỉ tới A, khóa của B chỉ tới B (không bao giờ chéo)', async () => {
    const r = registry();
    await r.find('a')!.list(DATE);
    await r.find('b')!.list(DATE);
    expect(seenA.map((s) => s.key)).toEqual([KEY_A]);
    expect(seenB.map((s) => s.key)).toEqual([KEY_B]);
  });

  it('AC-SUP-04.25: nhật ký lời gọi gắn đúng nguồn; hai nguồn tải được cùng file', async () => {
    const r = registry();
    for (const id of ['a', 'b']) {
      const src = r.find(id)!;
      const trace: Parameters<typeof src.list>[1] = [];
      const [entry] = await src.list(DATE, trace);
      const bytes = await src.download(DATE, 'ON_HAND', entry, trace);
      expect(Buffer.from(bytes).equals(Buffer.from(XLSX_BYTES))).toBe(true);
      expect(trace).toHaveLength(2);
    }
  });

  it('AC-SUP-04.25: redirect ở nguồn A sang nguồn B không được theo (B không bị gọi, khóa A không tới B)', async () => {
    handlerA = (_req, res) => {
      res.statusCode = 302;
      res.setHeader('Location', `${urlB}/api/erp/v1/exports?date=${DATE}`);
      res.end();
    };
    await expect(registry().find('a')!.list(DATE)).rejects.toBeInstanceOf(FailedDependencyError);
    expect(seenB).toHaveLength(0);
  });

  it('AC-SUP-04.25: giới hạn cỡ 20 MB và timeout áp riêng từng nguồn: nguồn A treo → 424 ERP_TIMEOUT trong khi nguồn B vẫn lấy được', async () => {
    handlerA = () => undefined;
    const r = new ErpSourceRegistry({ timeoutMs: 200, sources: [{ id: 'a', label: 'A', baseUrl: urlA, apiKey: KEY_A }, { id: 'b', label: 'B', baseUrl: urlB, apiKey: KEY_B }] });
    await expect(r.find('a')!.list(DATE)).rejects.toThrow('không trả lời kịp');
    await expect(r.find('b')!.list(DATE)).resolves.toHaveLength(1);
  });

  it('AC-SUP-04.25: nguồn "ERP mất kết nối (demo)" (host .invalid): reachable=false nhanh, lấy file → 424 ERP_UNREACHABLE thông báo chung, không lộ host hay khóa', async () => {
    const off = registry().find('offline')!;
    const t0 = Date.now();
    expect(await off.health()).toBe(false);
    const err = (await off.list(DATE).catch((e: unknown) => e)) as Error;
    expect(Date.now() - t0).toBeLessThan(8000);
    expect(err).toBeInstanceOf(FailedDependencyError);
    expect(err.message).toBe('Không kết nối được ERP');
    expect(`${err.message} ${err.stack}`).not.toMatch(/erp-offline|khong-dung/);
  });
});
