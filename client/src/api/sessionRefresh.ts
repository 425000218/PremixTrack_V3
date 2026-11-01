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
