// Logic thuần làm mới phiên ở giao diện (Q-012, US-ALL-03; AC-ALL-03.6): client/src/api/sessionRefresh.ts không import DOM nên chạy được ở đây.
// Quan trọng nhất là single-flight: refresh token xoay vòng, hai lần refresh SONG SONG cùng cookie bị server coi là "dùng lại token cũ"
// và đá cả người dùng ra. React 19 StrictMode chạy effect hai lần ở dev, nhiều API cùng nhận 401 khi access token hết hạn.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// File nằm ở client/, ngoài rootDir của server: nạp lúc chạy (import tĩnh làm `tsc` báo TS6059), kiểu khai lại ngắn gọn bên dưới.
// Nếu đổi chữ ký trong client/src/api/sessionRefresh.ts mà quên đổi ở đây, test này sẽ lỗi lúc chạy.
interface UnauthorizedContext {
  sessionRequired: boolean;
  alreadyRetried: boolean;
  hasRefresher: boolean;
  tokenSent: string | null;
  tokenNow: string | null;
}
interface SessionRefreshModule {
  singleFlight<T>(run: () => Promise<T>): () => Promise<T>;
  actionOnUnauthorized(context: UnauthorizedContext): 'retry-now' | 'refresh-then-retry' | 'give-up';
}
const modulePath = path.resolve(__dirname, '../../../client/src/api/sessionRefresh.ts');
const { singleFlight, actionOnUnauthorized } = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as SessionRefreshModule;

/** Promise bên ngoài điều khiển được. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('singleFlight', () => {
  it('AC-ALL-03.6: nhiều lời gọi đồng thời (StrictMode chạy effect hai lần) chỉ chạy MỘT lần và cùng nhận một kết quả', async () => {
    let runs = 0;
    const gate = deferred<string>();
    const refresh = singleFlight(() => {
      runs += 1;
      return gate.promise;
    });
    const calls = [refresh(), refresh(), refresh()];
    expect(runs).toBe(1);
    gate.resolve('ok');
    await expect(Promise.all(calls)).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(runs).toBe(1);
  });

  it('xong rồi thì lần gọi sau chạy lại (token đã xoay vòng, cần refresh mới ở 15 phút sau)', async () => {
    let runs = 0;
    const refresh = singleFlight(async () => ++runs);
    await expect(refresh()).resolves.toBe(1);
    await expect(refresh()).resolves.toBe(2);
  });

  it('lỗi cũng được chia sẻ cho mọi người đang chờ, rồi cho chạy lại (không kẹt ở trạng thái lỗi)', async () => {
    let runs = 0;
    const gate = deferred<number>();
    const refresh = singleFlight(() => {
      runs += 1;
      return runs === 1 ? gate.promise : Promise.resolve(42);
    });
    const a = refresh();
    const b = refresh();
    gate.reject(new Error('mất mạng'));
    await expect(a).rejects.toThrow('mất mạng');
    await expect(b).rejects.toThrow('mất mạng');
    expect(runs).toBe(1);
    await expect(refresh()).resolves.toBe(42);
    expect(runs).toBe(2);
  });

  it('lời gọi đến giữa chừng khi đang chạy vẫn dùng chung, không mở lần thứ hai', async () => {
    let runs = 0;
    const gate = deferred<void>();
    const refresh = singleFlight(() => {
      runs += 1;
      return gate.promise;
    });
    const first = refresh();
    await Promise.resolve();
    const late = refresh();
    gate.resolve();
    await Promise.all([first, late]);
    expect(runs).toBe(1);
  });
});

describe('actionOnUnauthorized', () => {
  const base: UnauthorizedContext = { sessionRequired: true, alreadyRetried: false, hasRefresher: true, tokenSent: 'T1', tokenNow: 'T1' };
  const act = (over: Partial<UnauthorizedContext>) => actionOnUnauthorized({ ...base, ...over });

  it('AC-ALL-03.6: API cần đăng nhập nhận 401 với token vẫn là token đã gửi → refresh rồi gửi lại', () => {
    expect(act({})).toBe('refresh-then-retry');
  });

  it('request gửi KHÔNG kèm token (chưa đăng nhập trong bộ nhớ) vẫn thử refresh, vì cookie có thể còn', () => {
    expect(act({ tokenSent: null, tokenNow: null })).toBe('refresh-then-retry');
  });

  it('token trong bộ nhớ đã đổi trong lúc request bay (một lần refresh khác vừa xong) → gửi lại ngay, không xoay vòng thêm một lần', () => {
    expect(act({ tokenSent: 'T1', tokenNow: 'T2' })).toBe('retry-now');
    expect(act({ tokenSent: null, tokenNow: 'T2' })).toBe('retry-now');
  });

  it('token đã bị bỏ (null) sau khi gửi → vẫn thử refresh, không gửi lại với token rỗng', () => {
    expect(act({ tokenSent: 'T1', tokenNow: null })).toBe('refresh-then-retry');
  });

  it('chỉ thử lại MỘT lần: request đã gửi lại mà vẫn 401 → bỏ cuộc (không lặp vô hạn)', () => {
    expect(act({ alreadyRetried: true })).toBe('give-up');
    expect(act({ alreadyRetried: true, tokenSent: 'T1', tokenNow: 'T2' })).toBe('give-up');
  });

  it('401 là kết quả bình thường của chính request (đăng nhập sai, chính /auth/refresh) → không refresh', () => {
    expect(act({ sessionRequired: false })).toBe('give-up');
    expect(act({ sessionRequired: false, tokenSent: 'T1', tokenNow: 'T2' })).toBe('give-up');
  });

  it('chưa đăng ký hàm làm mới → bỏ cuộc', () => {
    expect(act({ hasRefresher: false })).toBe('give-up');
  });
});
