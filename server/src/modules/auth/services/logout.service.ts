// Use case: đăng xuất (đặc tả 5.1 "Hủy phiên", AC-01.07, AC-ALL-03.4). Hai việc độc lập:
// 1. Access token đang gửi: JWT Bearer không có phiên ở server, nên ghi vào danh sách thu hồi tới khi tự hết hạn (≤ 15 phút);
//    mọi request sau bằng token đó → 401.
// 2. Refresh token ở cookie: thu hồi hash trong CSDL (usp_Auth_RevokeRefreshToken) để /auth/refresh sau đó → 401, kể cả khi
//    access token đã hết hạn. Controller xóa cookie.
// Không có token nào hoặc token đã hỏng / hết hạn: không có gì để hủy, vẫn coi là đăng xuất xong (route không yêu cầu đăng nhập,
// đặc tả 3.4). Nhật ký auth.logout chỉ ghi khi biết người dùng từ access token còn hợp lệ.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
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
  type VerifiedToken,
} from '../ports.js';

export interface LogoutInput {
  bearerToken: string | null;
  refreshToken: string | null;
  ipAddress: string;
}

@Injectable()
export class LogoutService {
  constructor(
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: LogoutInput): Promise<void> {
    const access = this.verifyOrNull(input.bearerToken);
    if (access) this.revoked.revokeToken(access.tokenId, access.expiresAtMs);

    const hash = input.refreshToken ? this.tokens.hashRefreshToken(input.refreshToken) : null;
    if (hash) await this.refreshTokens.revoke(hash, this.clock.now());

    if (access) {
      const user = await this.users.findSessionUser(access.userId);
      await this.audit.write({
        userId: access.userId,
        username: user?.username ?? null,
        action: 'auth.logout',
        entityType: 'sys_User',
        entityKey: String(access.userId),
        result: 'SUCCESS',
        ipAddress: input.ipAddress,
      });
    }
  }

  private verifyOrNull(bearerToken: string | null): VerifiedToken | null {
    if (!bearerToken) return null;
    try {
      return this.tokens.verify(bearerToken);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
      return null;
    }
  }
}
