// Kho giữ kết quả GET danh mục trong BỘ NHỚ của trang (AC-ALL-09.x). File THUẦN: không import React/DOM/fetch, test được ở server/tests/unit.
// Giữ chính Promise: nhiều nơi cùng hỏi một khóa trong lúc đang tải thì dùng chung một request; tải xong thì Promise đó là bản đã giữ.
// Lỗi KHÔNG được giữ (lần sau hỏi lại). F5 thì kho tự trống; không ghi localStorage.

export interface QueryCache {
  get<T>(key: string, load: () => Promise<T>): Promise<T>;
  clear(): void;
}

export function createQueryCache(): QueryCache {
  const entries = new Map<string, Promise<unknown>>();
  return {
    get<T>(key: string, load: () => Promise<T>): Promise<T> {
      const hit = entries.get(key);
      if (hit) return hit as Promise<T>;
      const pending: Promise<T> = load().catch((err: unknown) => {
        // Chỉ gỡ mục của CHÍNH lần tải này: sau clear() khóa có thể đã thuộc về lần tải mới.
        if (entries.get(key) === pending) entries.delete(key);
        throw err;
      });
      entries.set(key, pending);
      return pending;
    },
    /** Request đang bay vẫn trả cho người đã hỏi, nhưng người hỏi SAU clear() luôn nhận request mới. */
    clear() {
      entries.clear();
    },
  };
}

/**
 * Cho MỘT người gọi bỏ chờ (component đã gỡ) mà không hủy request dùng chung của người khác.
 * `signal` đã hủy → Promise lỗi với `signal.reason` (AbortError).
 */
export function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
