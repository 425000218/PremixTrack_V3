// Use case: người dùng đổi mật khẩu của mình (đặc tả 5.1, AC-01.06; FE ChangePasswordService).
// Mật khẩu mới ≥ 8 ký tự (domain/userRules.ts). Mật khẩu cũ sai → 400, hash giữ nguyên, ghi nhật ký FAILURE.
// Đúng → usp_Auth_ChangePassword ghi hash mới + nhật ký SUCCESS trong một transaction. Chỉ lưu hash (BR-29).
// Sau đó thu hồi MỌI token của người dùng phát tới lúc này (kể cả ở máy khác) và trả token mới cho phiên hiện tại
// (chủ dự án chốt 16/10/2026, plan D10).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { TooManyRequestsError, UnauthorizedError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { loginRetryAfterSeconds } from '../domain/loginThrottle.js';
import { checkPassword } from '../domain/userRules.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  REFRESH_TOKEN_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  type AuthUserRepository,
  type LoginAttemptStore,
  type PasswordHasher,
  type RefreshCookieValue,
  type RefreshTokenRepository,
  type SessionUser,
  type TokenRevocationStore,
  type TokenService,
} from '../ports.js';
import { SESSION_INVALID } from './authenticate-request.service.js';

export interface ChangePasswordInput {
  user: SessionUser;
  currentPassword: string;
  newPassword: string;
  ipAddress: string;
}

/** Phần trả ra body (không có refresh token, Q-012). */
export interface ChangePasswordResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** Kết quả của service: body + refresh token MỚI cho phiên hiện tại (cookie cũ đã bị thu hồi cùng mọi token khác). */
export interface ChangePasswordOutcome extends ChangePasswordResult {
  refresh: RefreshCookieValue;
}

export const CHANGE_PASSWORD_THROTTLED = 'Nhập sai mật khẩu hiện tại quá nhiều lần, vui lòng thử lại sau';
export const WRONG_CURRENT_PASSWORD = 'Mật khẩu hiện tại không đúng';

@Injectable()
export class ChangePasswordService {
  constructor(
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(LOGIN_ATTEMPT_STORE) private readonly attempts: LoginAttemptStore,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  /** RS-07: cùng giới hạn 5 lần sai / 15 phút như đăng nhập, theo người dùng (token bị đánh cắp không dò được mật khẩu hiện tại). */
  execute(input: ChangePasswordInput): Promise<ChangePasswordOutcome> {
    return this.attempts.exclusive(`user:${input.user.userId}`, () => this.change(input));
  }

  private async change(input: ChangePasswordInput): Promise<ChangePasswordOutcome> {
    const details = checkPassword(input.newPassword, 'newPassword');
    if (details.length > 0) throw new ValidationError('Dữ liệu đổi mật khẩu không hợp lệ', details);

    const key = `user:${input.user.userId}`;
    const nowMs = this.clock.now().getTime();
    const retryAfter = loginRetryAfterSeconds(this.attempts.failures(key, nowMs), nowMs);
    if (retryAfter > 0) throw new TooManyRequestsError(CHANGE_PASSWORD_THROTTLED, retryAfter);

    const credentials = await this.users.findCredentials(input.user.username);
    if (!credentials || credentials.userId !== input.user.userId || !credentials.isActive) {
      throw new UnauthorizedError(SESSION_INVALID);
    }
    if (!(await this.hasher.verify(input.currentPassword, credentials.passwordHash))) {
      this.attempts.recordFailure(key, nowMs);
      await this.audit.write({
        userId: input.user.userId,
        username: input.user.username,
        action: 'auth.change-password',
        entityType: 'sys_User',
        entityKey: String(input.user.userId),
        result: 'FAILURE',
        detail: 'Sai mật khẩu hiện tại',
        ipAddress: input.ipAddress,
      });
      throw new ValidationError(WRONG_CURRENT_PASSWORD, [{ field: 'currentPassword', message: WRONG_CURRENT_PASSWORD }]);
    }
    await this.users.changePassword(input.user.userId, await this.hasher.hash(input.newPassword), input.ipAddress);

    const changedAt = this.clock.now();
    const changedAtMs = changedAt.getTime();
    this.revoked.revokeUserTokensUpTo(input.user.userId, changedAtMs);
    // AC-ALL-03.5: thu hồi MỌI refresh token (máy khác cũng mất phiên), rồi phát một token mới cho phiên đang đổi mật khẩu để người
    // dùng này không bị đẩy ra trang đăng nhập khi access token hết hạn.
    await this.refreshTokens.revokeAllForUser(input.user.userId, changedAt);
    const refresh = this.tokens.newRefreshToken(changedAt);
    await this.refreshTokens.issue(input.user.userId, refresh.hash, changedAt, refresh.expiresAt, input.ipAddress);
    const issued = this.tokens.issue(input.user.userId, changedAtMs);
    return {
      accessToken: issued.token,
      tokenType: 'Bearer',
      expiresIn: issued.expiresInSeconds,
      refresh: { token: refresh.token, expiresAt: refresh.expiresAt },
    };
  }
}
