// Cache kết quả tính vị thế (chủ dự án duyệt 01/12/2026, AC-POS-01.83 → .87): ReadCache, LoadPositionRowsService có cache,
// InvalidateReadCacheInterceptor. Không cần CSDL: repository giả đếm số lần chạy usp_Position_LoadSnapshot.
import { lastValueFrom, of, throwError } from 'rxjs';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InvalidateReadCacheInterceptor, isWriteMethod } from '../../src/common/cache/invalidate-read-cache.interceptor.js';
import { deepFreeze, ReadCache } from '../../src/common/cache/read-cache.js';
import { ReadCacheRegistry } from '../../src/common/cache/read-cache-registry.js';
import { ForbiddenError } from '../../src/common/errors.js';
import { loadConfig } from '../../src/config/configuration.js';
import { toAuthUser } from '../../src/modules/auth/ports.js';
import { LoadPositionRowsService, positionCacheKey } from '../../src/modules/position/services/load-position-rows.service.js';
import type { PositionRepository } from '../../src/modules/position/ports.js';
import { fakeUser, FakeClock } from '../support/authFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, FakePositionRepository } from '../support/positionFakes.js';

const admin = toAuthUser(fakeUser(1, 'pos.admin', 'ADMIN', 'x').user);
const planner = toAuthUser(fakeUser(3, 'pos.planner', 'PLANNER', 'x').user);
const hgUser = toAuthUser(fakeUser(4, 'pos.hg', 'FACTORY', 'x', [FAKE_FACTORY_IDS.HG]).user);
const otherUser = toAuthUser(fakeUser(6, 'pos.other', 'FACTORY', 'x', [FAKE_FACTORY_IDS.BD]).user);
const assigned = (userId: number) => (userId === 4 ? [FAKE_FACTORY_IDS.HG] : userId === 6 ? [FAKE_FACTORY_IDS.BD] : []);

/** Registry với TTL cho trước, không cần ConfigService thật. */
const registry = (ttlMs = 60_000) => new ReadCacheRegistry({ get: () => ({ positionCacheTtlMs: ttlMs }) } as never);
const setup = (ttlMs = 60_000, clockMs = Date.parse(`${FAKE_C}T03:00:00Z`)) => {
  const repo = new FakePositionRepository(undefined, undefined, assigned);
  const clock = new FakeClock(clockMs);
  const caches = registry(ttlMs);
  const service = new LoadPositionRowsService(repo, clock.asAppClock(), caches);
  return { repo, clock, caches, service };
};

/** Promise điều khiển được từ ngoài, để giữ một lần tải "đang chạy". */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

describe('ReadCache (AC-POS-01.84, AC-POS-01.86)', () => {
  it('AC-POS-01.84: lần đầu miss, lần sau hit, không tải lại', async () => {
    const cache = new ReadCache<number>({ ttlMs: 1000, maxEntries: 5 });
    let loads = 0;
    const load = async () => ++loads;
    expect(await cache.get('k', load)).toEqual({ value: 1, outcome: 'miss' });
    expect(await cache.get('k', load)).toEqual({ value: 1, outcome: 'hit' });
    expect(loads).toBe(1);
  });

  it('AC-POS-01.84: hết TTL thì tải lại', async () => {
    let now = 0;
    const cache = new ReadCache<number>({ ttlMs: 1000, maxEntries: 5, now: () => now });
    let loads = 0;
    const load = async () => ++loads;
    await cache.get('k', load);
    now = 999;
    expect((await cache.get('k', load)).outcome).toBe('hit');
    now = 1000;
    expect(await cache.get('k', load)).toEqual({ value: 2, outcome: 'miss' });
  });

  it('AC-POS-01.84: TTL = 0 là tắt cache, luôn tải', async () => {
    const cache = new ReadCache<number>({ ttlMs: 0, maxEntries: 5 });
    let loads = 0;
    await cache.get('k', async () => ++loads);
    expect(await cache.get('k', async () => ++loads)).toEqual({ value: 2, outcome: 'off' });
    expect(cache.size).toBe(0);
  });

  it('AC-POS-01.84: đầy thì bỏ mục cũ nhất', async () => {
    const cache = new ReadCache<string>({ ttlMs: 1000, maxEntries: 2 });
    for (const k of ['a', 'b', 'c']) await cache.get(k, async () => k);
    expect(cache.size).toBe(2);
    expect((await cache.get('a', async () => 'a2')).outcome).toBe('miss');
    expect((await cache.get('c', async () => 'c2')).outcome).toBe('hit');
  });

  it('AC-POS-01.86: hai request đồng thời cùng khóa chỉ tải một lần', async () => {
    const cache = new ReadCache<number>({ ttlMs: 1000, maxEntries: 5 });
    const gate = deferred<number>();
    let loads = 0;
    const load = () => (loads++, gate.promise);
    const first = cache.get('k', load);
    const second = cache.get('k', load);
    gate.resolve(7);
    expect(await first).toEqual({ value: 7, outcome: 'miss' });
    expect(await second).toEqual({ value: 7, outcome: 'shared' });
    expect(loads).toBe(1);
  });

  it('AC-POS-01.86: lỗi không bị giữ, lần sau tải lại; người chờ chung cũng nhận lỗi', async () => {
    const cache = new ReadCache<number>({ ttlMs: 1000, maxEntries: 5 });
    const gate = deferred<number>();
    const first = cache.get('k', () => gate.promise);
    const second = cache.get('k', async () => 99);
    gate.reject(new Error('SQL timeout'));
    await expect(first).rejects.toThrow('SQL timeout');
    await expect(second).rejects.toThrow('SQL timeout');
    expect(cache.size).toBe(0);
    expect(await cache.get('k', async () => 5)).toEqual({ value: 5, outcome: 'miss' });
  });

  it('AC-POS-01.85: xóa cache trong lúc đang tải → kết quả cũ không được giữ, request sau không chờ chung lần tải cũ', async () => {
    const cache = new ReadCache<string>({ ttlMs: 1000, maxEntries: 5 });
    const gate = deferred<string>();
    const stale = cache.get('k', () => gate.promise);
    cache.clear(); // request ghi xong giữa chừng
    const fresh = cache.get('k', async () => 'mới');
    gate.resolve('cũ');
    expect((await stale).value).toBe('cũ'); // người đã hỏi trước khi ghi nhận số lúc hỏi
    expect(await fresh).toEqual({ value: 'mới', outcome: 'miss' });
    expect(await cache.get('k', async () => 'x')).toEqual({ value: 'mới', outcome: 'hit' });
  });

  it('AC-POS-01.87: deepFreeze đóng băng mảng, đối tượng lồng và giá trị trong Map', () => {
    const value = deepFreeze({ rows: [{ kg: 1, flags: ['A'] }], byKey: new Map([['x', { kg: 2 }]]) });
    expect(Object.isFrozen(value.rows)).toBe(true);
    expect(Object.isFrozen(value.rows[0].flags)).toBe(true);
    expect(Object.isFrozen(value.byKey.get('x'))).toBe(true);
    expect(() => (value.rows as { kg: number }[]).push({ kg: 3 })).toThrow(TypeError);
  });
});

describe('LoadPositionRowsService có cache (AC-POS-01.84 → .87)', () => {
  it('AC-POS-01.84: bảng Vị thế, hàng tổng, Bảng điều khiển cùng phạm vi dùng chung một lần chạy SP', async () => {
    const { repo, service } = setup();
    const a = await service.execute({ user: admin, withSchedule: true }); // GET /position
    const b = await service.execute({ user: admin, withSchedule: true }); // GET /position/summary
    const c = await service.execute({ user: planner }); // GET /dashboard/summary, người ALL khác
    expect(repo.loads).toHaveLength(1);
    expect(b).toBe(a);
    expect(c).toBe(a);
    // Khi bật cache luôn tính kèm mốc dự phóng nên bảng Vị thế có đủ mốc dù lần đầu đến từ Bảng điều khiển.
    expect(a!.schedules.size).toBe(a!.rows.length);
  });

  it('AC-POS-01.84: tham số khác (ngày chốt, nhà máy, nguyên liệu, thiếu nguồn) là khóa khác', async () => {
    const { repo, service } = setup();
    await service.execute({ user: admin });
    await service.execute({ user: admin, snapshotDate: '2026-10-04' });
    await service.execute({ user: admin, factoryId: FAKE_FACTORY_IDS.HG });
    await service.execute({ user: admin, withSourceShortage: true });
    expect(repo.loads).toHaveLength(4);
  });

  it('AC-POS-01.84: sang ngày mới ("hôm nay" đổi) thì tính lại', async () => {
    const { repo, clock, service } = setup();
    await service.execute({ user: admin });
    clock.nowMs += 24 * 3600 * 1000;
    await service.execute({ user: admin });
    expect(repo.loads).toHaveLength(2);
    expect(positionCacheKey({ user: admin }, '2026-10-05')).not.toBe(positionCacheKey({ user: admin }, '2026-10-06'));
  });

  it('AC-POS-01.84: hết TTL thì tính lại; TTL = 0 không giữ gì và vẫn tôn trọng withSchedule', async () => {
    const short = setup(1);
    await short.service.execute({ user: admin });
    await new Promise((r) => setTimeout(r, 5));
    await short.service.execute({ user: admin });
    expect(short.repo.loads).toHaveLength(2);

    const off = setup(0);
    const loaded = await off.service.execute({ user: admin });
    await off.service.execute({ user: admin });
    expect(off.repo.loads).toHaveLength(2);
    expect(loaded!.schedules.size).toBe(0);
  });

  it('AC-POS-01.85: invalidateAll (request ghi) → lần đọc sau chạy lại SP', async () => {
    const { repo, caches, service } = setup();
    await service.execute({ user: admin });
    caches.invalidateAll();
    await service.execute({ user: admin });
    expect(repo.loads).toHaveLength(2);
  });

  it('AC-POS-01.86 (G5): hai người ASSIGNED khác nhà máy không thấy dòng của nhau, không dùng chung khóa với người ALL', async () => {
    const { repo, service } = setup();
    const all = await service.execute({ user: admin });
    const hg = await service.execute({ user: hgUser });
    const bd = await service.execute({ user: otherUser });
    expect(repo.loads).toHaveLength(3);
    expect(new Set(hg!.rows.map((r) => r.factoryId))).toEqual(new Set([FAKE_FACTORY_IDS.HG]));
    expect(new Set(bd!.rows.map((r) => r.factoryId))).toEqual(new Set([FAKE_FACTORY_IDS.BD]));
    expect(all!.rows.length).toBeGreaterThan(hg!.rows.length + bd!.rows.length);
    // Lần hai vẫn đúng phạm vi (lấy từ cache của chính người đó).
    const hgAgain = await service.execute({ user: hgUser });
    expect(hgAgain).toBe(hg);
    expect(repo.loads).toHaveLength(3);
  });

  it('AC-POS-01.86 (G5): người ASSIGNED đổi danh sách nhà máy được gán thì là khóa khác', () => {
    const moved = { ...hgUser, factoryIds: [FAKE_FACTORY_IDS.BD] };
    expect(positionCacheKey({ user: hgUser }, FAKE_C)).not.toBe(positionCacheKey({ user: moved }, FAKE_C));
    expect(positionCacheKey({ user: admin }, FAKE_C)).toBe(positionCacheKey({ user: planner }, FAKE_C));
  });

  it('AC-POS-01.86 (G5): nhà máy ngoài phạm vi vẫn 403 dù cache đang giữ dữ liệu nhà máy đó', async () => {
    const { repo, service } = setup();
    await service.execute({ user: admin, factoryId: FAKE_FACTORY_IDS.BD });
    await expect(service.execute({ user: hgUser, factoryId: FAKE_FACTORY_IDS.BD })).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.loads).toHaveLength(1);
  });

  it('AC-POS-01.86: hai request đồng thời cùng khóa chỉ chạy SP một lần; lỗi SP không bị giữ', async () => {
    const { repo, service } = setup();
    const [a, b] = await Promise.all([service.execute({ user: admin, withSchedule: true }), service.execute({ user: admin })]);
    expect(a).toBe(b);
    expect(repo.loads).toHaveLength(1);

    let fail = true;
    const flaky: PositionRepository = {
      listSnapshotDates: () => repo.listSnapshotDates(),
      loadSnapshot: async (d, f) => {
        if (fail) throw new Error('SQL timeout');
        return repo.loadSnapshot(d, f);
      },
    } as PositionRepository;
    const svc = new LoadPositionRowsService(flaky, new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)).asAppClock(), registry());
    await expect(svc.execute({ user: admin })).rejects.toThrow('SQL timeout');
    fail = false;
    expect((await svc.execute({ user: admin }))!.rows.length).toBeGreaterThan(0);
  });

  it('AC-POS-01.87: kết quả dùng chung đã đóng băng, service gọi sau không sửa được', async () => {
    const { service } = setup();
    const loaded = await service.execute({ user: admin });
    expect(Object.isFrozen(loaded!.rows)).toBe(true);
    expect(Object.isFrozen(loaded!.rows[0])).toBe(true);
    expect(() => {
      (loaded!.rows[0] as { sohKg: number }).sohKg = -1;
    }).toThrow(TypeError);
  });
});

describe('InvalidateReadCacheInterceptor (AC-POS-01.85)', () => {
  const ctx = (method: string) => ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => ({ method }) }) }) as unknown as ExecutionContext;
  const counting = () => {
    const caches = registry();
    const cache = caches.create<number>(5);
    return { caches, cache, interceptor: new InvalidateReadCacheInterceptor(caches) };
  };

  it('AC-POS-01.85: POST/PUT/PATCH/DELETE là request ghi; GET, HEAD, OPTIONS không', () => {
    expect(['POST', 'put', 'PATCH', 'DELETE'].every(isWriteMethod)).toBe(true);
    expect(['GET', 'HEAD', 'OPTIONS', undefined].some(isWriteMethod)).toBe(false);
  });

  it('AC-POS-01.85: request ghi thành công xóa cache trước khi trả phản hồi', async () => {
    const { cache, interceptor } = counting();
    await cache.get('k', async () => 1);
    await lastValueFrom(interceptor.intercept(ctx('POST'), { handle: () => of({ ok: true }) }));
    expect(cache.size).toBe(0);
  });

  it('AC-POS-01.85: request ghi lỗi (4xx/5xx) cũng xóa cache (có thể đã ghi một phần) và vẫn ném lỗi như cũ', async () => {
    const { cache, interceptor } = counting();
    await cache.get('k', async () => 1);
    await expect(lastValueFrom(interceptor.intercept(ctx('PATCH'), { handle: () => throwError(() => new Error('409')) }))).rejects.toThrow('409');
    expect(cache.size).toBe(0);
  });

  it('AC-POS-01.85: request đọc không xóa cache', async () => {
    const { cache, interceptor } = counting();
    await cache.get('k', async () => 1);
    await lastValueFrom(interceptor.intercept(ctx('GET'), { handle: () => of([]) }));
    expect(cache.size).toBe(1);
  });
});

describe('Cấu hình POSITION_CACHE_TTL_MS (AC-POS-01.84)', () => {
  it('AC-POS-01.84: mặc định 60000 ms, 0 = tắt, số âm hoặc chữ bị từ chối', () => {
    expect(loadConfig({}).positionCacheTtlMs).toBe(60_000);
    expect(loadConfig({ POSITION_CACHE_TTL_MS: '0' }).positionCacheTtlMs).toBe(0);
    expect(loadConfig({ POSITION_CACHE_TTL_MS: '15000' }).positionCacheTtlMs).toBe(15_000);
    expect(() => loadConfig({ POSITION_CACHE_TTL_MS: '-1' })).toThrow(/POSITION_CACHE_TTL_MS/);
    expect(() => loadConfig({ POSITION_CACHE_TTL_MS: 'abc' })).toThrow(/POSITION_CACHE_TTL_MS/);
  });
});
