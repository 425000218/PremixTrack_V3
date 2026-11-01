// Use case: làm mới phiên bằng refresh token ở cookie (Q-012, US-ALL-03; AC-ALL-03.2, .3, .6).
// 1. Cookie không có hoặc sai dạng → 401, không hỏi CSDL. 2. usp_Auth_RotateRefreshToken (một transaction): token còn hạn, chưa dùng,
// chưa thu hồi → đánh dấu đã dùng + lưu token mới. Token đã dùng bị trình lại → SP thu hồi mọi token của người đó, ghi nhật ký
// auth.refresh.reuse rồi từ chối. 3. Đọc lại người dùng + vai trò + quyền như mọi request (A6); tài khoản khóa → 401.
// Mọi lý do từ chối trả CÙNG MỘT thông báo (không cho biết token có tồn tại, đã dùng hay hết hạn). Refresh thành công không ghi nhật ký
// (tránh làm đầy sys_Audit_Log: mỗi người sẽ có hàng trăm dòng/ngày).
import { Inject, Injectable } from '@nestjs/common';
import { UnauthorizedError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import {
  AUTH_USER_REPOSITORY,
  REFRESH_TOKEN_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  type AuthUserRepository,
  type RefreshTokenRepository,
  type TokenRevocationStore,
  type TokenService,
} from '../ports.js';
import { SESSION_INVALID } from './authenticate-request.service.js';
import { issuedAfterForLogin, type SessionResult } from './login.service.js';

export interface RefreshSessionInput {
  /** Giá trị cookie refresh (null khi không có cookie). */
  refreshToken: string | null;
  ipAddress: string;
}

@Injectable()
export class RefreshSessionService {
  constructor(
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: RefreshSessionInput): Promise<SessionResult> {
    const oldHash = input.refreshToken ? this.tokens.hashRefreshToken(input.refreshToken) : null;
    if (!oldHash) throw new UnauthorizedError(SESSION_INVALID);

    const now = this.clock.now();
    const next = this.tokens.newRefreshToken(now);
    const userId = await this.refreshTokens.rotate(oldHash, next.hash, now, next.expiresAt, input.ipAddress);
    if (userId === null) throw new UnauthorizedError(SESSION_INVALID);

    const user = await this.users.findSessionUser(userId);
    if (!user || !user.isActive) {
      // SP đã kiểm IsActive nên hiếm khi vào đây (vai trò hỏng dữ liệu, G5): thu hồi hết để token vừa phát không dùng được.
      await this.refreshTokens.revokeAllForUser(userId, now);
      throw new UnauthorizedError(SESSION_INVALID);
    }

    const issued = this.tokens.issue(user.userId, issuedAfterForLogin(this.revoked.revokedUpTo(user.userId), now.getTime()));
    return {
      accessToken: issued.token,
      tokenType: 'Bearer',
      expiresIn: issued.expiresInSeconds,
      user,
      refresh: { token: next.token, expiresAt: next.expiresAt },
    };
  }
}
