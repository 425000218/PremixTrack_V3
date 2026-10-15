// Chặn tạm đăng nhập sai (đặc tả 5.1, 6.2, mục 11; chủ dự án chốt 10/10/2026): quá 5 lần sai trong 15 phút từ một IP.
// Hàm thuần: thời điểm "bây giờ" và danh sách lần sai là tham số (domain không đọc giờ hệ thống). Kho lưu lần sai theo IP
// nằm ở lớp Repository (infrastructure/in-memory-login-attempts.ts).

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Các lần sai còn trong cửa sổ [now − window, now], tăng dần. */
export function recentFailures(failuresAtMs: readonly number[], nowMs: number, windowMs = LOGIN_WINDOW_MS): number[] {
  return failuresAtMs.filter((t) => t > nowMs - windowMs && t <= nowMs).sort((a, b) => a - b);
}

/**
 * Số giây phải chờ trước khi được thử đăng nhập tiếp; 0 = được thử.
 * Đã có ≥ max lần sai trong cửa sổ → chặn tới khi lần sai thứ (n − max + 1) tính từ cũ nhất ra khỏi cửa sổ,
 * tức là còn lại < max lần sai. Làm tròn lên, tối thiểu 1 giây khi đang bị chặn.
 */
export function loginRetryAfterSeconds(
  failuresAtMs: readonly number[],
  nowMs: number,
  maxFailures = LOGIN_MAX_FAILURES,
  windowMs = LOGIN_WINDOW_MS,
): number {
  const recent = recentFailures(failuresAtMs, nowMs, windowMs);
  if (recent.length < maxFailures) return 0;
  const unblockAtMs = recent[recent.length - maxFailures] + windowMs;
  return Math.max(1, Math.ceil((unblockAtMs - nowMs) / 1000));
}
