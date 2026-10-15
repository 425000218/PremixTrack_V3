// Use case: xác thực một request (Guard đăng nhập gọi mỗi request; FE requireAuth + GetCurrentUserService).
// Bearer token → kiểm chữ ký, hạn, chưa đăng xuất → đọc lại người dùng + vai trò + phạm vi + quyền từ CSDL (A6).
// Thiếu token, token sai, tài khoản khóa hoặc đã xóa → 401. Mặc định từ chối (G5).
import { Inject, Injectable } from '@nestjs/common';
import { UnauthorizedError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import {
  AUTH_USER_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  type AuthUserRepository,
  type SessionUser,
  type TokenRevocationStore,
  type TokenService,
  type VerifiedToken,
} from '../ports.js';

export interface AuthenticatedSession {
  user: SessionUser;
  token: VerifiedToken;
}

export const LOGIN_REQUIRED = 'Yêu cầu đăng nhập';
export const SESSION_INVALID = 'Phiên đăng nhập không còn hiệu lực';

@Injectable()
export class AuthenticateRequestService {
  constructor(
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(bearerToken: string | null): Promise<AuthenticatedSession> {
    if (!bearerToken) throw new UnauthorizedError(LOGIN_REQUIRED);
    const token = this.tokens.verify(bearerToken);
    if (this.revoked.isRevoked(token, this.clock.now().getTime())) throw new UnauthorizedError(SESSION_INVALID);
    const user = await this.users.findSessionUser(token.userId);
    if (!user || !user.isActive) throw new UnauthorizedError(SESSION_INVALID);
    return { user, token };
  }
}
