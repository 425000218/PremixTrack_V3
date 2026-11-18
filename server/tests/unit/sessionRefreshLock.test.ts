// Khóa liên tab khi làm mới phiên (US-ALL-03, AC-ALL-03.7, AC-ALL-03.8): client/src/api/sessionRefresh.ts không import DOM nên chạy được ở đây.
// Web Locks thật chỉ có ở trình duyệt; ở đây dùng khóa giả (hàng đợi + hủy bằng AbortSignal) có cùng hợp đồng với navigator.locks.request.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface LockManagerLike {
  request<T>(name: string, options: { signal?: AbortSignal }, callback: () => Promise<T>): Promise<T>;
}
interface LockModule {
  withCrossTabLock<T>(locks: LockManagerLike | null | undefined, run: () => Promise<T>, options?: { name?: string; waitMs?: number }): Promise<T>;
  REFRESH_LOCK_NAME: string;
  REFRESH_LOCK_WAIT_MS: number;
}
const modulePath = path.resolve(__dirname, '../../../client/src/api/sessionRefresh.ts');
const { withCrossTabLock, REFRESH_LOCK_NAME, REFRESH_LOCK_WAIT_MS } = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as LockModule;

/** Khóa giả: mỗi tên một hàng đợi, yêu cầu sau chờ yêu cầu trước xong; hỗ trợ hủy khi còn đang chờ (như navigator.locks). */
function fakeLocks() {
  const tails = new Map<string, Promise<unknown>>();
  const names: string[] = [];
  const locks: LockManagerLike = {
    request<T>(name: string, options: { signal?: AbortSignal }, callback: () => Promise<T>): Promise<T> {
      names.push(name);
      const prev = tails.get(name) ?? Promise.resolve();
      const result = new Promise<T>((resolve, reject) => {
        let granted = false;
        const onAbort = () => {
          if (!granted) reject(new DOMException('The request was aborted.', 'AbortError'));
        };
        options.signal?.addEventListener('abort', onAbort, { once: true });
        void prev.then(() => {
          if (options.signal?.aborted) return;
          granted = true;
          callback().then(resolve, reject);
        });
      });
      tails.set(name, result.catch(() => undefined));
      return result;
    },
  };
  return { locks, names };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('withCrossTabLock', () => {
  it('AC-ALL-03.7: hai tab cùng làm mới → chạy LẦN LƯỢT, tab sau chỉ bắt đầu sau khi tab trước đã nhận xong phản hồi', async () => {
    const { locks } = fakeLocks();
    const events: string[] = [];
    const gateA = deferred<void>();
    const tabA = withCrossTabLock(locks, async () => {
      events.push('A:gửi');
      await gateA.promise; // phản hồi của tab A chưa về
      events.push('A:nhận xong');
      return 'A';
    });
    const tabB = withCrossTabLock(locks, async () => {
      events.push('B:gửi');
      return 'B';
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(events).toEqual(['A:gửi']); // B vẫn đang xếp hàng, chưa gửi gì
    gateA.resolve();
    await expect(Promise.all([tabA, tabB])).resolves.toEqual(['A', 'B']);
    expect(events).toEqual(['A:gửi', 'A:nhận xong', 'B:gửi']);
  });

  it('AC-ALL-03.7: dùng đúng một tên khóa cố định cho mọi tab', async () => {
    const { locks, names } = fakeLocks();
    await withCrossTabLock(locks, async () => 1);
    await withCrossTabLock(locks, async () => 2);
    expect(names).toEqual([REFRESH_LOCK_NAME, REFRESH_LOCK_NAME]);
    expect(REFRESH_LOCK_NAME).toMatch(/\S/);
  });

  it('AC-ALL-03.8: trình duyệt không hỗ trợ Web Locks (undefined/null) → chạy thẳng, đúng một lần', async () => {
    let runs = 0;
    await expect(withCrossTabLock(undefined, async () => ++runs)).resolves.toBe(1);
    await expect(withCrossTabLock(null, async () => ++runs)).resolves.toBe(2);
  });

  it('AC-ALL-03.8: chờ khóa quá giới hạn (tab khác giữ khóa quá lâu) → chạy thẳng, đúng một lần, không treo', async () => {
    const { locks } = fakeLocks();
    const hold = deferred<void>();
    const holder = withCrossTabLock(locks, () => hold.promise); // tab khác giữ khóa mãi
    let runs = 0;
    const started = Date.now();
    await expect(withCrossTabLock(locks, async () => ++runs, { waitMs: 30 })).resolves.toBe(1);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(runs).toBe(1);
    hold.resolve();
    await holder;
    expect(runs).toBe(1); // khóa nhả ra sau đó không kích hoạt lần chạy thứ hai
  });

  it('AC-ALL-03.8: xin khóa bị từ chối ngay (ví dụ SecurityError) → chạy thẳng, đúng một lần', async () => {
    const refusing: LockManagerLike = { request: () => Promise.reject(new Error('SecurityError')) };
    let runs = 0;
    await expect(withCrossTabLock(refusing, async () => ++runs)).resolves.toBe(1);
    expect(runs).toBe(1);
  });

  it('AC-ALL-03.7: lỗi của chính lần làm mới được ném nguyên vẹn, KHÔNG bị nhầm là lỗi chờ khóa và KHÔNG chạy lại lần hai', async () => {
    const { locks } = fakeLocks();
    const boom = new Error('mất mạng');
    let runs = 0;
    await expect(
      withCrossTabLock(locks, async () => {
        runs += 1;
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(runs).toBe(1);
  });

  it('lỗi của lần làm mới không giữ khóa: lần sau (tab khác) vẫn chạy được', async () => {
    const { locks } = fakeLocks();
    await expect(withCrossTabLock(locks, async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(withCrossTabLock(locks, async () => 'ok')).resolves.toBe('ok');
  });

  it('đã có khóa thì hết giờ chờ không hủy lần làm mới đang chạy dở (chậm hơn giới hạn vẫn hoàn tất)', async () => {
    const { locks } = fakeLocks();
    let runs = 0;
    const slow = withCrossTabLock(
      locks,
      async () => {
        runs += 1;
        await new Promise((r) => setTimeout(r, 80));
        return 'xong';
      },
      { waitMs: 20 },
    );
    await expect(slow).resolves.toBe('xong');
    expect(runs).toBe(1);
  });

  it('giới hạn chờ mặc định là 10 giây', () => {
    expect(REFRESH_LOCK_WAIT_MS).toBe(10_000);
  });
});
