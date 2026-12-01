// Header Server-Timing (đo trước khi tối ưu, .agent/rules.md): mỗi request gom các mốc thời gian (tên + ms, không có dữ liệu,
// tham số hay câu SQL) rồi gắn vào header khi phản hồi được ghi. Dùng AsyncLocalStorage có sẵn của Node, không thư viện mới.
// Xem ở DevTools → Network → Timing. Mốc hiện có: sql (tổng thời gian chờ SP, cộng dồn nếu gọi song song), pos-load, pos-domain, pos-cache.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

interface Mark {
  ms: number;
  count: number;
  desc?: string;
}

class RequestTimings {
  private readonly marks = new Map<string, Mark>();

  add(name: string, ms: number): void {
    const m = this.marks.get(name);
    if (m) {
      m.ms += ms;
      m.count += 1;
    } else this.marks.set(name, { ms, count: 1 });
  }

  describe(name: string, desc: string): void {
    const m = this.marks.get(name);
    if (m) m.desc = desc;
    else this.marks.set(name, { ms: Number.NaN, count: 0, desc });
  }

  header(): string | null {
    if (this.marks.size === 0) return null;
    return [...this.marks.entries()]
      .map(([name, m]) => {
        const parts = [name];
        if (m.desc !== undefined) parts.push(`desc="${m.desc}"`);
        if (!Number.isNaN(m.ms)) parts.push(`dur=${m.ms.toFixed(1)}`);
        return parts.join(';');
      })
      .join(', ');
  }
}

const storage = new AsyncLocalStorage<RequestTimings>();
/** Tên mốc chỉ gồm chữ thường, số, '-' (token hợp lệ của Server-Timing); mô tả chỉ là từ cố định do code đặt. */
const TOKEN = /^[a-z0-9-]{1,32}$/;

/** Cộng thời gian (ms) vào mốc `name` của request hiện tại; ngoài request (job, test service) thì bỏ qua. */
export function recordTiming(name: string, ms: number): void {
  if (TOKEN.test(name)) storage.getStore()?.add(name, ms);
}

/** Gắn mô tả ngắn cho mốc (vd pos-cache: hit, miss, off). */
export function describeTiming(name: string, desc: string): void {
  if (TOKEN.test(name) && TOKEN.test(desc)) storage.getStore()?.describe(name, desc);
}

/** Chạy `work` và cộng thời gian của nó vào mốc `name` (kể cả khi lỗi). */
export async function timed<T>(name: string, work: () => Promise<T>): Promise<T> {
  const started = performance.now();
  try {
    return await work();
  } finally {
    recordTiming(name, performance.now() - started);
  }
}

/** Middleware Express: mở vùng đo cho request và gắn header ngay trước khi ghi phần đầu phản hồi. */
export function serverTiming(_req: Request, res: Response, next: NextFunction): void {
  const timings = new RequestTimings();
  const writeHead = res.writeHead;
  res.writeHead = function (this: Response, ...args: Parameters<Response['writeHead']>) {
    const value = timings.header();
    if (value !== null && !this.headersSent) this.setHeader('Server-Timing', value);
    return writeHead.apply(this, args);
  } as Response['writeHead'];
  storage.run(timings, next);
}
