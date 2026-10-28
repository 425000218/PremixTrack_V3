// Kho trong bộ nhớ của tiến trình server (một máy chủ, không cần bảng mới):
//   - lần đăng nhập sai theo IP (rate limit 5 lần / 15 phút, quy tắc ở domain/loginThrottle.ts);
//   - token bị thu hồi: theo jti (đăng xuất) và theo mốc thời gian của từng người dùng (đổi mật khẩu).
// Giới hạn đã ghi ở plan TASK-B01 (D4, D5, D10; đọc bằng `git show 6efc713:docs/plans/TASK-B01-plan.md`): khởi động lại server thì các kho này rỗng.
import { Injectable } from '@nestjs/common';
import { LOGIN_WINDOW_MS, recentFailures } from '../domain/loginThrottle.js';
import type { LoginAttemptStore, TokenRevocationStore, VerifiedToken } from '../ports.js';

/** Dọn khóa cũ khi kho lớn hơn mức này, để kho không phình mãi. */
const PRUNE_THRESHOLD = 10_000;

@Injectable()
export class InMemoryLoginAttemptStore implements LoginAttemptStore {
  private readonly byIp = new Map<string, number[]>();

  failures(ip: string, nowMs: number): number[] {
    return recentFailures(this.byIp.get(ip) ?? [], nowMs);
  }

  recordFailure(ip: string, atMs: number): void {
    if (this.byIp.size > PRUNE_THRESHOLD) {
      for (const [key, times] of this.byIp) if (!times.some((t) => t > atMs - LOGIN_WINDOW_MS)) this.byIp.delete(key);
    }
    this.byIp.set(ip, [...recentFailures(this.byIp.get(ip) ?? [], atMs), atMs]);
  }

  private readonly tails = new Map<string, Promise<unknown>>();

  exclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const run = (this.tails.get(key) ?? Promise.resolve()).then(fn, fn);
    const tail = run.catch(() => undefined);
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return run;
  }
}

@Injectable()
export class InMemoryTokenRevocationStore implements TokenRevocationStore {
  private readonly expiresAtByTokenId = new Map<string, number>();
  /** Token của người dùng phát tại hoặc trước mốc này bị từ chối (số người dùng nhỏ, không cần dọn). */
  private readonly revokedUpToByUser = new Map<number, number>();

  revokeToken(tokenId: string, expiresAtMs: number): void {
    this.expiresAtByTokenId.set(tokenId, expiresAtMs);
  }

  revokeUserTokensUpTo(userId: number, atMs: number): void {
    this.revokedUpToByUser.set(userId, Math.max(atMs, this.revokedUpToByUser.get(userId) ?? 0));
  }

  revokedUpTo(userId: number): number | undefined {
    return this.revokedUpToByUser.get(userId);
  }

  isRevoked(token: VerifiedToken, nowMs: number): boolean {
    if (this.expiresAtByTokenId.size > PRUNE_THRESHOLD) {
      for (const [id, exp] of this.expiresAtByTokenId) if (exp <= nowMs) this.expiresAtByTokenId.delete(id);
    }
    if (this.expiresAtByTokenId.has(token.tokenId)) return true;
    const upTo = this.revokedUpToByUser.get(token.userId);
    return upTo !== undefined && token.issuedAtMs <= upTo;
  }
}
