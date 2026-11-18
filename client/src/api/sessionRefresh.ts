// Logic THUẦN của việc làm mới phiên (Q-012, US-ALL-03): không import DOM, React hay fetch, để test được ở server/tests/unit.
//
// Vì sao phải dùng chung MỘT lần refresh đang chạy (single-flight): refresh token xoay vòng mỗi lần dùng, nên hai lần refresh SONG SONG
// cùng một cookie sẽ bị server coi là "dùng lại token cũ" (reuse detection) và đá cả người dùng ra. Hai tình huống làm điều đó:
//   1. React 19 StrictMode chạy effect hai lần ở dev, nên hai lần khôi phục phiên lúc mở trang.
//   2. Nhiều API cùng nhận 401 khi access token hết hạn.

/** Gói `run` sao cho nhiều lời gọi đồng thời dùng chung một Promise đang chạy; xong (thành công hay lỗi) mới cho chạy lần mới. */
export function singleFlight<T>(run: () => Promise<T>): () => Promise<T> {
  let inflight: Promise<T> | null = null;
  return () => {
    if (!inflight) {
      inflight = run().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}

// Khóa LIÊN TAB (AC-ALL-03.7, 18/11/2026). singleFlight chỉ có tác dụng trong MỘT tab (mỗi tab một vùng nhớ JS riêng), nhưng cookie refresh
// thì dùng chung cho mọi tab cùng trình duyệt: hai tab cùng gọi /auth/refresh với cùng một cookie vẫn là "dùng lại token cũ" → server thu hồi
// mọi phiên (AC-ALL-03.3, giữ nguyên). Web Locks cho các tab xếp hàng: tab sau chỉ gửi request SAU KHI tab trước đã nhận xong phản hồi,
// tức là trình duyệt đã lưu Set-Cookie mới, nên request của tab sau mang cookie mới.

/** Phần của `navigator.locks` mà ta dùng; khai lại để hàm thuần này không phụ thuộc kiểu DOM và test được bằng khóa giả. */
export interface LockManagerLike {
  request<T>(name: string, options: { signal?: AbortSignal }, callback: () => Promise<T>): Promise<T>;
}

export const REFRESH_LOCK_NAME = 'premixtrack.auth.refresh';
/** Chờ khóa tối đa chừng này; quá thì chạy thẳng như trước khi có khóa (AC-ALL-03.8). */
export const REFRESH_LOCK_WAIT_MS = 10_000;

/**
 * Chạy `run` khi đã giữ khóa `name` (các tab cùng trình duyệt chạy lần lượt). Không có `locks` (trình duyệt cũ, ngữ cảnh không an toàn),
 * hoặc chờ khóa quá `waitMs`, hoặc xin khóa bị từ chối → chạy thẳng `run`, không treo trang.
 * `run` chạy ĐÚNG MỘT lần và lỗi của chính nó được ném nguyên vẹn: chỉ khi `run` CHƯA bắt đầu mới được coi là "không lấy được khóa".
 */
export async function withCrossTabLock<T>(
  locks: LockManagerLike | null | undefined,
  run: () => Promise<T>,
  options: { name?: string; waitMs?: number } = {},
): Promise<T> {
  if (!locks) return run();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.waitMs ?? REFRESH_LOCK_WAIT_MS);
  let started = false;
  try {
    return await locks.request(options.name ?? REFRESH_LOCK_NAME, { signal: controller.signal }, () => {
      started = true;
      clearTimeout(timer); // đã có khóa: hết giờ chờ không còn ý nghĩa, đừng hủy giữa chừng
      return run();
    });
  } catch (err) {
    if (started) throw err; // lỗi của chính lần làm mới
    return run(); // hết giờ chờ hoặc không xin được khóa
  } finally {
    clearTimeout(timer);
  }
}

export type UnauthorizedAction =
  /** Gửi lại ngay bằng access token hiện tại: token đã được đổi trong lúc request này bay (có lần refresh khác vừa xong). */
  | 'retry-now'
  /** Refresh (dùng chung một lần) rồi gửi lại đúng một lần. */
  | 'refresh-then-retry'
  /** Không thử nữa: coi là phiên hết hiệu lực (hoặc 401 là kết quả bình thường của chính request này). */
  | 'give-up';

export interface UnauthorizedContext {
  /** false: 401 là kết quả bình thường của chính request (đăng nhập sai, chính /auth/refresh). */
  sessionRequired: boolean;
  /** Request này đã là lần gửi lại sau refresh. */
  alreadyRetried: boolean;
  /** Đã có hàm làm mới phiên được đăng ký chưa. */
  hasRefresher: boolean;
  /** Access token request này đã gửi đi (null = không gửi Authorization). */
  tokenSent: string | null;
  /** Access token đang giữ trong bộ nhớ lúc nhận 401. */
  tokenNow: string | null;
}

/** Khi API trả 401: làm gì tiếp. Chỉ thử lại MỘT lần cho mỗi request để không lặp vô hạn. */
export function actionOnUnauthorized(c: UnauthorizedContext): UnauthorizedAction {
  if (!c.sessionRequired || c.alreadyRetried || !c.hasRefresher) return 'give-up';
  if (c.tokenNow !== null && c.tokenNow !== c.tokenSent) return 'retry-now';
  return 'refresh-then-retry';
}
