// Một giá trị dùng chung cho cả trang, tự làm mới theo chu kỳ (số đếm thanh bên, độ mới dữ liệu; AC-ALL-09.4 → .6).
// File THUẦN: đồng hồ, bộ hẹn giờ và trạng thái tab được truyền vào qua `PollEnv`, test được ở server/tests/unit bằng đồng hồ giả.
//
// Hai loại lượt tải:
//   - thường (background = false): do người dùng làm gì đó (mở app, mở bảng, vừa ghi dữ liệu). 401 thì làm mới phiên như mọi API.
//   - nền (background = true): do bộ hẹn giờ. Gặp 401 thì BỎ QUA, không làm mới phiên: refresh token xoay vòng và được gia hạn mỗi lần
//     dùng, nên một tab bỏ quên mà tự làm mới thì phiên không bao giờ hết hạn.

export const LIVE_INTERVAL_MS = 60_000;
/** Bộ hẹn giờ KIỂM thường hơn chu kỳ: nếu hẹn đúng bằng chu kỳ thì lệch vài mili giây (hoặc vừa tải tay) là mất nguyên một lượt. */
export const LIVE_CHECK_MS = 5_000;

export interface PollEnv {
  now(): number;
  /** Gọi `tick` lặp lại mỗi `ms`; trả hàm dừng. */
  every(ms: number, tick: () => void): () => void;
  /** Tab đang ẩn thì không tải theo chu kỳ. */
  isHidden(): boolean;
  /** Gọi `handler` khi tab hiện trở lại; trả hàm gỡ. */
  onVisible(handler: () => void): () => void;
}

export interface LoadOptions {
  signal: AbortSignal;
  background: boolean;
}

export interface LiveResource<T> {
  /** Người đăng ký đầu tiên khởi động chu kỳ; người cuối cùng rời đi thì dừng. Chỉ tải ngay khi chưa tải hoặc bản đang giữ đã quá một chu kỳ. */
  subscribe(listener: () => void): () => void;
  getData(): T | null;
  /** Tải lại ngay; lượt đang bay (có thể bắt đầu TRƯỚC thao tác ghi) bị bỏ kết quả. Không ai đăng ký thì chỉ đánh dấu đã cũ. */
  refresh(): void;
  /** Bỏ sạch (đăng xuất, đổi người dùng): không tải gì, người đăng ký kế tiếp hoặc chu kỳ kế tiếp tải mới. */
  reset(): void;
}

export function createLiveResource<T>(options: {
  load: (o: LoadOptions) => Promise<T>;
  env: PollEnv;
  intervalMs?: number;
  /** Chạy sau mỗi lượt tải thành công; `prev` là bản trước đó (null ở lần đầu hoặc sau reset). */
  onData?: (next: T, prev: T | null, background: boolean) => void;
}): LiveResource<T> {
  const { load, env, onData } = options;
  const interval = options.intervalMs ?? LIVE_INTERVAL_MS;
  const listeners = new Set<() => void>();
  let data: T | null = null;
  let inflight: AbortController | null = null;
  let startedAt: number | null = null;
  let stop: (() => void) | null = null;

  const emit = () => listeners.forEach((l) => l());
  const isStale = () => startedAt === null || env.now() - startedAt >= interval;

  function cancel() {
    inflight?.abort();
    inflight = null;
  }

  function run(background: boolean) {
    cancel();
    const controller = new AbortController();
    inflight = controller;
    startedAt = env.now();
    load({ signal: controller.signal, background }).then(
      (next) => {
        if (inflight !== controller) return; // đã bị lượt mới hơn hoặc reset() thay
        inflight = null;
        const prev = data;
        data = next;
        emit();
        onData?.(next, prev, background);
      },
      () => {
        // Lỗi mạng, 4xx, 5xx: giữ bản cũ; chu kỳ sau thử lại.
        if (inflight === controller) inflight = null;
      },
    );
  }

  function poll() {
    if (!env.isHidden() && !inflight && isStale()) run(true);
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (!stop) {
        const stopTimer = env.every(LIVE_CHECK_MS, poll);
        const stopVisible = env.onVisible(poll);
        stop = () => {
          stopTimer();
          stopVisible();
        };
      }
      if (!inflight && isStale()) run(false);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stop?.();
          stop = null;
        }
      };
    },
    getData: () => data,
    refresh() {
      if (listeners.size > 0) {
        run(false);
        return;
      }
      cancel();
      startedAt = null;
    },
    reset() {
      cancel();
      startedAt = null;
      if (data === null) return;
      data = null;
      emit();
    },
  };
}
