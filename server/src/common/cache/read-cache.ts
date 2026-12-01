// Cache đọc trong bộ nhớ tiến trình (chủ dự án duyệt 01/12/2026, tăng tốc màn Vị thế): server chạy MỘT bản nên Map trong tiến trình là đủ.
// - TTL ngắn + giới hạn số mục (bỏ mục cũ nhất khi đầy).
// - Request đồng thời cùng khóa khi cache trống chỉ tải MỘT lần (dùng chung Promise đang chạy); Promise lỗi không được giữ lại.
// - clear() tăng "thế hệ": lần tải bắt đầu TRƯỚC khi xóa (có thể đọc dữ liệu cũ) không được ghi vào cache khi xong, và request
//   đến SAU khi xóa không dùng chung Promise cũ. Nhờ vậy ghi thành công → lần đọc kế tiếp luôn tính lại.
// Không chứa công thức nghiệp vụ (G3): chỉ giữ kết quả do service đưa vào.

export interface ReadCacheOptions {
  /** Thời gian sống của một mục (ms); 0 = tắt cache (luôn tải). */
  ttlMs: number;
  /** Số mục tối đa. */
  maxEntries: number;
  /** Đồng hồ (ms); test truyền đồng hồ giả để kiểm TTL. */
  now?: () => number;
}

/** Kết quả lấy từ cache: `hit` = có sẵn, `shared` = chờ chung lần tải đang chạy, `miss` = tự tải, `off` = cache tắt. */
export type ReadCacheOutcome = 'hit' | 'shared' | 'miss' | 'off';

interface Entry<V> {
  value: V;
  expiresAt: number;
}

export class ReadCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly inflight = new Map<string, Promise<V>>();
  private generation = 0;
  private readonly now: () => number;

  constructor(private readonly options: ReadCacheOptions) {
    this.now = options.now ?? Date.now;
  }

  get enabled(): boolean {
    return this.options.ttlMs > 0;
  }

  /** Số mục đang giữ (cho test, đo). */
  get size(): number {
    return this.entries.size;
  }

  async get(key: string, load: () => Promise<V>): Promise<{ value: V; outcome: ReadCacheOutcome }> {
    if (!this.enabled) return { value: await load(), outcome: 'off' };

    const entry = this.entries.get(key);
    if (entry !== undefined) {
      if (entry.expiresAt > this.now()) return { value: entry.value, outcome: 'hit' };
      this.entries.delete(key);
    }
    const running = this.inflight.get(key);
    if (running !== undefined) return { value: await running, outcome: 'shared' };

    const generation = this.generation;
    const promise = load().then(
      (value) => {
        if (this.inflight.get(key) === promise) this.inflight.delete(key);
        if (generation === this.generation) this.store(key, value);
        return value;
      },
      (err: unknown) => {
        if (this.inflight.get(key) === promise) this.inflight.delete(key);
        throw err;
      },
    );
    this.inflight.set(key, promise);
    return { value: await promise, outcome: 'miss' };
  }

  /** Xóa toàn bộ (sau mọi thao tác ghi). */
  clear(): void {
    this.generation += 1;
    this.entries.clear();
    this.inflight.clear();
  }

  private store(key: string, value: V): void {
    this.entries.delete(key);
    while (this.entries.size >= this.options.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
    this.entries.set(key, { value, expiresAt: this.now() + this.options.ttlMs });
  }
}

/**
 * Đóng băng sâu (mảng, đối tượng thường, giá trị của Map) để kết quả dùng chung giữa các request không bị service nào sửa
 * (sửa → TypeError trong strict mode thay vì làm sai số của người khác). Map, Set vẫn gọi được set(): kiểu ReadonlyMap chặn ở biên dịch.
 */
export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  if (value instanceof Map) {
    for (const v of value.values()) deepFreeze(v);
    return value;
  }
  Object.freeze(value);
  for (const v of Object.values(value)) deepFreeze(v);
  return value;
}
