// Giữ danh mục trong trang, làm mới khi ghi, số đếm và độ mới dùng chung (US-ALL-09, AC-ALL-09.x; AC-LAY-08.6, AC-LAY-09.6).
// Phần logic thuần của client (queryCache, liveResource, dataSync, newImport) và api/client.ts chạy thật với fetch giả;
// phần nối vào component đọc mã nguồn dạng văn bản (CI server không cài thư viện client). Đo trình duyệt thật: xem mô tả PR.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiGetCached, apiRequest, setAccessToken, setSessionRefresher, setUnauthorizedHandler } from '../../../client/src/api/client.js';
import { catalogCache, registerLive, setCacheOwner } from '../../../client/src/api/dataSync.js';
import { createLiveResource, LIVE_CHECK_MS, LIVE_INTERVAL_MS, type PollEnv } from '../../../client/src/api/liveResource.js';
import { createQueryCache } from '../../../client/src/api/queryCache.js';
import { hasNewImport } from '../../../client/src/data-freshness/newImport.js';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const read = (rel: string) => strip(readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n'));
const sources = (readdirSync(clientSrc, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.tsx?$/.test(f));

const flush = () => new Promise((r) => setTimeout(r, 0));

/** fetch giả: đếm theo "METHOD đường-dẫn", trả `status` đang đặt. */
let calls: string[] = [];
let status = 200;
beforeEach(() => {
  calls = [];
  status = 200;
  catalogCache.clear();
  setAccessToken('t1');
  vi.stubGlobal('fetch', async (url: string, init: { method: string }) => {
    calls.push(`${init.method} ${url.replace('/api/v1', '')}`);
    const n = calls.length;
    if (status === 204) return new Response(null, { status });
    const body = status < 400 ? { success: true, message: 'OK', data: [n] } : { success: false, error: { code: 'X', message: 'lỗi', details: [] } };
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
  setSessionRefresher(null);
  setUnauthorizedHandler(null);
});

describe('AC-ALL-09.1: kho danh mục', () => {
  it('nhiều nơi cùng hỏi một đường dẫn chỉ gửi MỘT request, lần sau lấy từ kho', async () => {
    const [a, b] = await Promise.all([apiGetCached<number[]>('/factories?pageSize=all'), apiGetCached<number[]>('/factories?pageSize=all')]);
    const c = await apiGetCached<number[]>('/factories?pageSize=all');
    expect([a.data, b.data, c.data]).toEqual([[1], [1], [1]]);
    expect(calls).toEqual(['GET /factories?pageSize=all']);
  });
  it('khóa gồm tham số query', async () => {
    await apiGetCached('/factory-materials?factoryId=1&pageSize=all');
    await apiGetCached('/factory-materials?factoryId=2&pageSize=all');
    expect(calls).toHaveLength(2);
  });
  it('lỗi không được giữ: hỏi lại thì gửi request mới', async () => {
    status = 500;
    await expect(apiGetCached('/suppliers')).rejects.toMatchObject({ status: 500 });
    status = 200;
    await expect(apiGetCached('/suppliers')).resolves.toMatchObject({ data: [2] });
  });
  it('một nơi bỏ chờ (component đã gỡ) không làm hỏng request của nơi khác', async () => {
    const gone = new AbortController();
    const first = apiGetCached('/position/snapshot-dates', gone.signal);
    const second = apiGetCached('/position/snapshot-dates');
    gone.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await expect(second).resolves.toMatchObject({ data: [1] });
    await expect(apiGetCached('/position/snapshot-dates', gone.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls).toHaveLength(1);
  });
  it('lượt tải cũ lỗi muộn (sau khi kho đã bị bỏ) không gỡ mục của lượt mới', async () => {
    const cache = createQueryCache();
    let failOld!: (e: Error) => void;
    const old = cache.get('k', () => new Promise<number>((_, reject) => (failOld = reject)));
    cache.clear();
    await cache.get('k', async () => 2);
    failOld(new Error('muộn'));
    await expect(old).rejects.toThrow('muộn');
    await expect(cache.get('k', async () => 3)).resolves.toBe(2);
  });
  it('chỉ GET danh mục đi qua kho; bảng nghiệp vụ và bảng màn Danh mục luôn tải mới', () => {
    const users = sources.filter((f) => f !== 'api/client.ts' && /\bapiGetCached\b/.test(read(f)));
    expect(users.sort()).toEqual(['catalog/catalogApi.ts', 'position/positionApi.ts', 'users/usersApi.ts']);
    expect([...read('catalog/catalogApi.ts').matchAll(/apiGetCached<[^(]+\('([^']+)'\)/g)].map((m) => m[1])).toEqual(['/materials/categories', '/factories?pageSize=all']);
    expect([...read('position/positionApi.ts').matchAll(/apiGetCached<[^(]+\('([^']+)'/g)].map((m) => m[1])).toEqual(['/position/snapshot-dates']);
    expect(read('users/usersApi.ts')).toMatch(/apiGetCached<FactoryOption\[\]>\('\/factories\?pageSize=all'\)/);
    expect(read('catalog/catalogApi.ts')).toMatch(/function listCatalog<[\s\S]{0,200}return apiGet</);
    // Ngoài bảng của màn Danh mục, không nơi nào gọi listCatalog trực tiếp (ô lọc, ô chọn dùng listCatalogOptions).
    expect(sources.filter((f) => f !== 'catalog/catalogApi.ts' && /\blistCatalog\(/.test(read(f)))).toEqual(['catalog/CatalogPage.tsx']);
    // listCatalogOptions chỉ dùng với danh sách đầy đủ.
    for (const f of sources) for (const m of read(f).matchAll(/listCatalogOptions\('[^']+', [`']([^`']*)[`']/g)) expect(m[1], f).toContain('pageSize=all');
  });
});

describe('AC-ALL-09.2: ghi thành công thì làm mới', () => {
  const fill = () => apiGetCached('/suppliers?pageSize=all');
  const resource = { refresh: vi.fn(), reset: vi.fn() };
  registerLive(resource);

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)('%s 2xx: bỏ kho và tải lại giá trị dùng chung trước khi trả về', async (method) => {
    await fill();
    resource.refresh.mockClear();
    await apiRequest(method, '/suppliers/1');
    expect(resource.refresh).toHaveBeenCalledTimes(1);
    await fill();
    expect(calls).toHaveLength(3);
  });
  it('204 cũng là ghi thành công', async () => {
    await fill();
    status = 204;
    await apiRequest('DELETE', '/users/9');
    status = 200;
    await fill();
    expect(calls).toHaveLength(3);
  });
  it('ghi lỗi, GET và /auth/* không bỏ kho', async () => {
    await fill();
    resource.refresh.mockClear();
    status = 409;
    await expect(apiRequest('PUT', '/suppliers/1')).rejects.toMatchObject({ status: 409 });
    status = 200;
    await apiGet('/position');
    await apiRequest('POST', '/auth/refresh', { sessionRequired: false });
    await fill();
    expect(resource.refresh).not.toHaveBeenCalled();
    expect(calls.filter((c) => c === 'GET /suppliers?pageSize=all')).toHaveLength(1);
  });
});

describe('AC-ALL-09.3: đổi người dùng thì bỏ sạch (G5)', () => {
  const user = { userId: 1, factoryScope: 'ASSIGNED', factoryIds: [1, 2], permissions: ['position.view', 'block.view'] };
  const resource = { refresh: vi.fn(), reset: vi.fn() };
  registerLive(resource);
  const ask = async () => (await apiGetCached<number[]>('/factories?pageSize=all')).data[0];

  beforeEach(() => {
    setCacheOwner(null);
    setCacheOwner(user);
    resource.refresh.mockClear();
    resource.reset.mockClear();
  });
  it('cùng người, cùng quyền và phạm vi (làm mới token) thì giữ', async () => {
    const first = await ask();
    setCacheOwner({ ...user, factoryIds: [2, 1], permissions: ['block.view', 'position.view'] });
    expect(await ask()).toBe(first);
    expect(resource.reset).not.toHaveBeenCalled();
  });
  it('đăng xuất: bỏ kho, xóa giá trị dùng chung và KHÔNG gọi API', async () => {
    const first = await ask();
    setCacheOwner(null);
    expect(resource.reset).toHaveBeenCalledTimes(1);
    expect(resource.refresh).not.toHaveBeenCalled();
    expect(await ask()).not.toBe(first);
  });
  it.each([
    ['người khác', { ...user, userId: 2 }],
    ['nhà máy được gán đổi', { ...user, factoryIds: [1] }],
    ['quyền đổi', { ...user, permissions: ['block.view'] }],
  ])('%s: bỏ kho', async (_, next) => {
    const first = await ask();
    setCacheOwner(next);
    expect(await ask()).not.toBe(first);
  });
  it('phiên hết hiệu lực (401 không làm mới được) cũng bỏ kho', async () => {
    await ask();
    status = 401;
    await expect(apiGet('/position')).rejects.toMatchObject({ status: 401 });
    expect(resource.reset).toHaveBeenCalledTimes(1);
  });
  it('authApi đặt chủ kho ở đăng nhập, làm mới phiên, đọc lại người dùng và đăng xuất', () => {
    const auth = read('auth/authApi.ts');
    expect(auth.match(/setCacheOwner\(res\.data\.user\)/g)).toHaveLength(2);
    expect(auth).toMatch(/fetchMe[\s\S]{0,200}setCacheOwner\(user\)/);
    expect(auth.match(/setCacheOwner\(null\)/g)).toHaveLength(2);
  });
});

/** Đồng hồ, bộ hẹn giờ và trạng thái tab giả. */
function fakeEnv() {
  const state = { time: 0, hidden: false, tick: null as null | (() => void), visible: null as null | (() => void), timers: 0, every: 0 };
  const env: PollEnv = {
    now: () => state.time,
    every: (ms, tick) => {
      state.every = ms;
      state.tick = tick;
      state.timers += 1;
      return () => {
        state.tick = null;
        state.timers -= 1;
      };
    },
    isHidden: () => state.hidden,
    onVisible: (handler) => {
      state.visible = handler;
      return () => (state.visible = null);
    },
  };
  /** Qua một chu kỳ rồi cho bộ hẹn giờ chạy. */
  const advance = () => {
    state.time += LIVE_INTERVAL_MS;
    state.tick?.();
  };
  return { env, state, advance };
}

function harness() {
  const fake = fakeEnv();
  const loads: { background: boolean; signal: AbortSignal; done: (v: number) => void; fail: () => void }[] = [];
  const resource = createLiveResource<number>({
    env: fake.env,
    load: ({ background, signal }) => new Promise<number>((done, reject) => loads.push({ background, signal, done, fail: () => reject(new Error('mạng')) })),
  });
  return { ...fake, loads, resource };
}

describe('AC-ALL-09.4: giá trị dùng chung (số đếm, độ mới dữ liệu)', () => {
  it('nhiều nơi đăng ký, kể cả StrictMode đăng ký lại: một request, một bộ hẹn giờ', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined)();
    const a = h.resource.subscribe(() => undefined);
    const b = h.resource.subscribe(() => undefined);
    expect(h.loads).toHaveLength(1);
    expect(h.state.timers).toBe(1);
    h.loads[0].done(5);
    await flush();
    expect(h.resource.getData()).toBe(5);
    a();
    b();
    expect(h.state.timers).toBe(0);
  });
  it('đăng ký lại trong chu kỳ (đổi màn) không tải; quá chu kỳ thì tải', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined);
    h.loads[0].done(1);
    await flush();
    h.resource.subscribe(() => undefined)();
    expect(h.loads).toHaveLength(1);
    h.state.time += LIVE_INTERVAL_MS;
    h.resource.subscribe(() => undefined);
    expect(h.loads).toHaveLength(2);
  });
  it('mỗi 60 giây một lượt NỀN; tab ẩn thì không tải, hiện lại thì tải ngay', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined);
    h.loads[0].done(1);
    await flush();
    expect(LIVE_INTERVAL_MS).toBe(60_000);
    h.advance();
    expect(h.loads.map((l) => l.background)).toEqual([false, true]);
    h.loads[1].done(2);
    await flush();
    h.state.hidden = true;
    h.advance();
    h.advance();
    expect(h.loads).toHaveLength(2);
    h.state.hidden = false;
    h.state.visible?.();
    expect(h.loads).toHaveLength(3);
  });
  it('bộ hẹn giờ kiểm thường hơn chu kỳ nên không lỡ lượt: chưa đủ 60 giây thì chờ, vừa đủ thì tải', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined);
    h.loads[0].done(1);
    await flush();
    expect(h.state.every).toBe(LIVE_CHECK_MS);
    expect(LIVE_CHECK_MS).toBeLessThanOrEqual(LIVE_INTERVAL_MS / 10);
    h.state.time = LIVE_INTERVAL_MS - 1;
    h.state.tick?.();
    expect(h.loads).toHaveLength(1);
    h.state.time = LIVE_INTERVAL_MS - 1 + LIVE_CHECK_MS;
    h.state.tick?.();
    expect(h.loads).toHaveLength(2);
  });
  it('refresh (sau khi ghi) bỏ kết quả lượt đang bay: số cũ không đè số mới', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined);
    h.resource.refresh();
    expect(h.loads).toHaveLength(2);
    expect(h.loads[0].signal.aborted).toBe(true);
    h.loads[1].done(9);
    h.loads[0].done(1);
    await flush();
    expect(h.resource.getData()).toBe(9);
  });
  it('lỗi thì giữ số cũ', async () => {
    const h = harness();
    h.resource.subscribe(() => undefined);
    h.loads[0].done(4);
    await flush();
    h.resource.refresh();
    h.loads[1].fail();
    await flush();
    expect(h.resource.getData()).toBe(4);
  });
  it('không ai đăng ký thì refresh không gọi API, người đăng ký kế tiếp tải mới', async () => {
    const h = harness();
    const off = h.resource.subscribe(() => undefined);
    h.loads[0].done(1);
    await flush();
    off();
    h.resource.refresh();
    expect(h.loads).toHaveLength(1);
    h.resource.subscribe(() => undefined);
    expect(h.loads).toHaveLength(2);
  });
  it('reset: xóa số, báo người nghe, không gọi API, bỏ kết quả đang bay', async () => {
    const h = harness();
    const seen: (number | null)[] = [];
    h.resource.subscribe(() => seen.push(h.resource.getData()));
    h.loads[0].done(7);
    await flush();
    h.resource.refresh();
    h.resource.reset();
    h.loads[1].done(8);
    await flush();
    expect(h.resource.getData()).toBeNull();
    expect(seen).toEqual([7, null]);
    expect(h.loads).toHaveLength(2);
  });
});

describe('AC-ALL-09.6: lượt tải nền không kéo dài phiên', () => {
  it('401 ở lượt nền: không làm mới phiên, không đăng xuất', async () => {
    const refresher = vi.fn(async () => true);
    const onUnauthorized = vi.fn();
    setSessionRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);
    status = 401;
    await expect(apiGet('/nav-counts', undefined, { background: true })).rejects.toMatchObject({ status: 401 });
    expect(refresher).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
    await expect(apiGet('/nav-counts')).rejects.toMatchObject({ status: 401 });
    expect(refresher).toHaveBeenCalledTimes(1);
  });
  it('cả hai kho chuyển cờ background xuống lời gọi API', () => {
    expect(read('layout/navCountsApi.ts')).toContain('getNavCounts(signal, background)');
    expect(read('data-freshness/dataFreshnessStore.ts')).toContain('getDataFreshness(signal, background)');
    for (const f of ['layout/navCountsApi.ts', 'data-freshness/dataFreshnessApi.ts']) expect(read(f), f).toContain('{ background }');
  });
});

describe('AC-ALL-09.5: phát hiện đợt nạp mới', () => {
  const at = (date: string, time: string) => ({ imports: [{ batchType: 'ONHAND', latestSnapshotDate: date, lastImportedAt: time }] });
  it('lần đọc đầu và lần đọc không đổi thì không; ngày chốt hoặc giờ nạp đổi thì có', () => {
    expect(hasNewImport(null, at('2026-11-18', 'a'))).toBe(false);
    expect(hasNewImport(at('2026-11-18', 'a'), at('2026-11-18', 'a'))).toBe(false);
    expect(hasNewImport(at('2026-11-18', 'a'), at('2026-11-19', 'a'))).toBe(true);
    expect(hasNewImport(at('2026-11-18', 'a'), at('2026-11-18', 'b'))).toBe(true);
  });
  it('có đợt mới thì bỏ kho danh mục; phát hiện ở lượt nền thì tải lại cả số đếm', () => {
    const store = read('data-freshness/dataFreshnessStore.ts');
    expect(store).toMatch(/if \(!hasNewImport\(prev, next\)\) return;\s*catalogCache\.clear\(\);/);
    expect(store).toContain('if (background) navCountsResource.refresh();');
  });
});

describe('AC-LAY-08.6: chip và thanh cảnh báo dùng chung một lượt tải', () => {
  it('chỉ kho gọi getDataFreshness; chip và thanh cảnh báo đọc qua useDataFreshness(allowed)', () => {
    expect(sources.filter((f) => f !== 'data-freshness/dataFreshnessApi.ts' && /getDataFreshness\(/.test(read(f)))).toEqual(['data-freshness/dataFreshnessStore.ts']);
    for (const f of ['layout/DataFreshnessChip.tsx', 'data-freshness/StaleDataBanner.tsx']) expect(read(f), f).toContain('useDataFreshness(allowed)');
  });
});
