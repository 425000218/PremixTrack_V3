// Use case: đăng nhập (đặc tả 5.1, User Flow 6.2; FE LoginService).
// 1. Quá 5 lần sai / 15 phút / IP → 429 (domain/loginThrottle.ts). 2. So hash bcrypt (BR-29).
// 3. Sai tên, sai mật khẩu hay tài khoản khóa → MỘT thông báo chung, không nói sai phần nào. 4. Ghi nhật ký đúng / sai.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { TooManyRequestsError, UnauthorizedError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { loginRetryAfterSeconds } from '../domain/loginThrottle.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  type AuthUserRepository,
  type LoginAttemptStore,
  type PasswordHasher,
  type SessionUser,
  type TokenRevocationStore,
  type TokenService,
} from '../ports.js';

export interface LoginInput {
  username: string;
  password: string;
  ipAddress: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: SessionUser;
}

/**
 * Mốc truyền cho TokenService.issue khi đăng nhập ngay sau lúc mọi token của người dùng bị thu hồi (đổi / đặt lại mật khẩu,
 * plan TASK-B01 D10, TASK-B02 D3). iat chỉ có độ phân giải giây: đăng nhập trong CÙNG GIÂY với mốc thu hồi thì token mới
 * có iat·1000 ≤ mốc và bị thu hồi nhầm, nên phải phát với iat là giây kế tiếp. Mốc ở giây trước thì không cần (trả
 * undefined), vì truyền mốc cũ sẽ làm iat, exp lùi về quá khứ.
 */
export function issuedAfterForLogin(revokedUpToMs: number | undefined, nowMs: number): number | undefined {
  if (revokedUpToMs === undefined) return undefined;
  return Math.floor(revokedUpToMs / 1000) >= Math.floor(nowMs / 1000) ? revokedUpToMs : undefined;
}

export const LOGIN_FAILED = 'Tên đăng nhập hoặc mật khẩu không đúng';
export const LOGIN_THROTTLED = 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau';

// Hash bcrypt hợp lệ của một chuỗi ngẫu nhiên (chép từ FE): so khi không có tài khoản để thời gian phản hồi tương đương.
const DUMMY_HASH = '$2b$12$ITYQJ211wqE/8dcXvMw27OBXrgeMGSfSQMXmCUIaTzifnWKLq8DYG';

@Injectable()
export class LoginService {
  constructor(
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(LOGIN_ATTEMPT_STORE) private readonly attempts: LoginAttemptStore,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
  ) {}

  /** RS-02: request cùng IP chạy lần lượt, nên 100 request song song không cùng thấy "0 lần sai" rồi cùng được thử mật khẩu. */
  execute(input: LoginInput): Promise<LoginResult> {
    return this.attempts.exclusive(input.ipAddress, () => this.attempt(input));
  }

  private async attempt(input: LoginInput): Promise<LoginResult> {
    const nowMs = this.clock.now().getTime();
    const retryAfter = loginRetryAfterSeconds(this.attempts.failures(input.ipAddress, nowMs), nowMs);
    // Lần bị chặn không ghi nhật ký: tránh bị dùng để làm đầy sys_Audit_Log (log truy cập vẫn có dòng 429).
    if (retryAfter > 0) throw new TooManyRequestsError(LOGIN_THROTTLED, retryAfter);

    const found = await this.users.findCredentials(input.username);
    const passwordOk = await this.hasher.verify(input.password, found?.passwordHash ?? DUMMY_HASH);
    if (!found || !passwordOk || !found.isActive) {
      this.attempts.recordFailure(input.ipAddress, nowMs);
      await this.audit.write({
        userId: found?.userId ?? null,
        username: input.username,
        action: 'auth.login',
        entityType: 'sys_User',
        entityKey: found ? String(found.userId) : null,
        result: 'FAILURE',
        // Chi tiết chỉ nằm trong nhật ký cho ADMIN, không trả ra client.
        detail: !found ? 'Tên đăng nhập không tồn tại' : !passwordOk ? 'Sai mật khẩu' : 'Tài khoản đang bị khóa',
        ipAddress: input.ipAddress,
      });
      throw new UnauthorizedError(LOGIN_FAILED);
    }

    // Đọc người dùng + vai trò + quyền như mọi request sau (A6); vai trò hỏng dữ liệu → từ chối (G5).
    const user = await this.users.findSessionUser(found.userId);
    if (!user || !user.isActive) throw new UnauthorizedError(LOGIN_FAILED);

    const issued = this.tokens.issue(user.userId, issuedAfterForLogin(this.revoked.revokedUpTo(user.userId), nowMs));
    await this.audit.write({
      userId: user.userId,
      username: user.username,
      action: 'auth.login',
      entityType: 'sys_User',
      entityKey: String(user.userId),
      result: 'SUCCESS',
      ipAddress: input.ipAddress,
    });
    return { accessToken: issued.token, tokenType: 'Bearer', expiresIn: issued.expiresInSeconds, user };
  }
}
