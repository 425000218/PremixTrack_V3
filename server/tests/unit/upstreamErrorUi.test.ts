// Sửa 18/11/2026 (production 80f53e8): giao diện hiện câu theo mã lỗi nguồn ngoài (424) và phòng hộ phản hồi lỗi KHÔNG phải JSON
// (trang HTML của Cloudflare/proxy thay phản hồi 5xx của máy gốc). Gọi apiRequest THẬT của client với fetch giả; React kiểm bằng quét mã nguồn.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { ApiError, apiRequest, localizeApiMessage } from '../../../client/src/api/client.js';
import { MESSAGES } from '../../../client/src/i18n/dictionary.js';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');
const CODES = ['ERP_NOT_CONFIGURED', 'ERP_UNREACHABLE', 'ERP_TIMEOUT', 'ERP_BAD_RESPONSE', 'ERP_AUTH_REJECTED', 'ERP_GATEWAY_AUTH_REJECTED', 'ERP_REJECTED', 'FOLDER_UNAVAILABLE'];

afterEach(() => vitest.unstubAllGlobals());

const stubFetch = (res: Response) => vitest.stubGlobal('fetch', async () => res);
const html = (status: number) =>
  new Response('<!DOCTYPE html><html><head><title>dangbacnam.site | 502: Bad gateway</title></head><body>Bad gateway</body></html>', { status, headers: { 'content-type': 'text/html; charset=UTF-8' } });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Phản hồi lỗi không phải JSON → câu riêng thay vì "Không gọi được API (HTTP 502)"', () => {
  it('trang HTML 502/503/504 của proxy → "Máy chủ trung gian báo lỗi, thử lại sau", mã PROXY_ERROR', async () => {
    for (const status of [502, 503, 504]) {
      stubFetch(html(status));
      const err = (await apiRequest('POST', '/imports/erp/daily-set/preview', { body: { date: '2026-11-17' }, sessionRequired: false }).catch((e: unknown) => e)) as ApiError;
      expect(err).toBeInstanceOf(ApiError);
      expect(err.status).toBe(status);
      expect(err.code).toBe('PROXY_ERROR');
      expect(err.message).toBe(MESSAGES.vi.common.api.proxy);
      expect(err.message).not.toMatch(/HTTP \d{3}/);
    }
  });

  it('thân rỗng hoặc chữ thường mà 5xx cũng là máy chủ trung gian; 4xx không có JSON giữ câu HTTP cũ', async () => {
    stubFetch(new Response('', { status: 502 }));
    expect(((await apiRequest('GET', '/x', { sessionRequired: false }).catch((e: unknown) => e)) as ApiError).message).toBe(MESSAGES.vi.common.api.proxy);
    stubFetch(new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } }));
    expect(((await apiRequest('GET', '/x', { sessionRequired: false }).catch((e: unknown) => e)) as ApiError).message).toBe(MESSAGES.vi.common.api.http(404));
  });

  it('phản hồi JSON của API giữ nguyên mã và thông báo của server (kể cả 424)', async () => {
    stubFetch(json(424, { success: false, error: { code: 'ERP_UNREACHABLE', message: 'Không kết nối được ERP', details: [] } }));
    const err = (await apiRequest('POST', '/imports/erp/daily-set/preview', { body: {}, sessionRequired: false }).catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(424);
    expect(err.code).toBe('ERP_UNREACHABLE');
    expect(err.message).toBe('Không kết nối được ERP');
  });

  it('chữ phòng hộ có đủ VI/EN và được dịch lại khi đổi ngôn ngữ', () => {
    expect(MESSAGES.vi.common.api.proxy).toBe('Máy chủ trung gian báo lỗi, thử lại sau');
    expect(MESSAGES.en.common.api.proxy.length).toBeGreaterThan(10);
    expect(localizeApiMessage(MESSAGES.vi.common.api.proxy)).toBe(MESSAGES.vi.common.api.proxy); // ngôn ngữ mặc định vi
  });
});

describe('Câu theo mã lỗi nguồn ngoài (424)', () => {
  it('đủ 8 mã ở cả VI và EN, mỗi câu nói rõ "chưa ghi gì" hoặc hướng dẫn', () => {
    expect(Object.keys(vi.upstream).sort()).toEqual([...CODES].sort());
    expect(Object.keys(en.upstream).sort()).toEqual([...CODES].sort());
    for (const c of CODES) {
      expect(vi.upstream[c].length).toBeGreaterThan(20);
      expect(en.upstream[c].length).toBeGreaterThan(20);
    }
    expect(vi.upstream.ERP_UNREACHABLE).toContain('Không kết nối được ERP');
  });

  it('describeError dùng câu theo mã khi status 424; mã lạ giữ thông báo của server; mọi lỗi nguồn ngoài của server đều có câu', () => {
    const ui = src('imports/importUi.tsx');
    expect(ui).toContain('err.status === 424');
    expect(ui).toContain('currentMessages().imports.upstream[err.code]');
    const errors = readFileSync(path.resolve(__dirname, '../../src/common/errors.ts'), 'utf8');
    const serverCodes = /export type UpstreamErrorCode =([^;]+);/.exec(errors)![1].match(/'(\w+)'/g)!.map((c) => c.slice(1, -1));
    expect([...serverCodes].sort()).toEqual([...CODES].sort()); // thêm mã ở server mà quên câu ở giao diện sẽ đỏ ở đây
  });

  it('các tab nạp dùng describeError (ErrorAlert) cho lỗi của lấy từ ERP và thư mục', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect((tab.match(/describeError\(err\)/g) ?? []).length).toBeGreaterThanOrEqual(3); // ERP, thư mục, nạp file/ghi
  });
});
