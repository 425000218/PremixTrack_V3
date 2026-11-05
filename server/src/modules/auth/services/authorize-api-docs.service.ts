// Use case: cho phép vào trang tài liệu API /api/docs (AC-DOC-01.x; chủ dự án đổi Q-005 ngày 05/11/2026: bắt buộc mật khẩu).
// Tên đăng nhập + mật khẩu của chính ứng dụng (Basic Auth) → so bcrypt → đọc lại quyền từ CSDL (A6) → cần `api-docs.view`.
// Thiếu / sai thông tin, tài khoản khóa → MỘT lỗi 401 chung (không lộ trạng thái khóa); đúng tài khoản nhưng thiếu quyền → 403.
// Giới hạn sai theo IP dùng chung cơ chế với đăng nhập nhưng KHÓA RIÊNG (`docs:<ip>`), để dò mật khẩu ở đây không khóa đăng nhập app.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, TooManyRequestsError, UnauthorizedError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { parseBasicAuthorization } from '../domain/basicAuth.js';
import { loginRetryAfterSeconds } from '../domain/loginThrottle.js';
import { hasPermission } from '../domain/permissions.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  type AuthUserRepository,
  type LoginAttemptStore,
  type PasswordHasher,
} from '../ports.js';
import { DUMMY_HASH, LOGIN_FAILED, LOGIN_THROTTLED } from './login.service.js';

export const API_DOCS_FORBIDDEN = 'Bạn không có quyền xem tài liệu API';

export interface ApiDocsAccessInput {
  /** Giá trị header Authorization (không log, không đưa vào lỗi). */
  authorization: string | undefined;
  ipAddress: string;
}

@Injectable()
export class AuthorizeApiDocsService {
  constructor(
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(LOGIN_ATTEMPT_STORE) private readonly attempts: LoginAttemptStore,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  execute(input: ApiDocsAccessInput): Promise<void> {
    const credentials = parseBasicAuthorization(input.authorization);
    // Chưa gửi thông tin: chỉ là lượt "hỏi mật khẩu" của trình duyệt, không tính lần sai và không cần khóa.
    if (!credentials) return Promise.reject(new UnauthorizedError(LOGIN_FAILED));
    const key = `docs:${input.ipAddress}`;
    return this.attempts.exclusive(key, () => this.attempt(key, credentials));
  }

  private async attempt(key: string, credentials: { username: string; password: string }): Promise<void> {
    const nowMs = this.clock.now().getTime();
    const retryAfter = loginRetryAfterSeconds(this.attempts.failures(key, nowMs), nowMs);
    if (retryAfter > 0) throw new TooManyRequestsError(LOGIN_THROTTLED, retryAfter);

    const found = await this.users.findCredentials(credentials.username);
    // Luôn so bcrypt (hash giả khi không có tài khoản) để thời gian phản hồi không lộ tên có tồn tại hay không.
    const passwordOk = await this.hasher.verify(credentials.password, found?.passwordHash ?? DUMMY_HASH);
    if (!found || !passwordOk || !found.isActive) {
      this.attempts.recordFailure(key, nowMs);
      throw new UnauthorizedError(LOGIN_FAILED);
    }
    // Quyền đọc lại từ CSDL mỗi request (A6); dữ liệu vai trò hỏng → từ chối (G5).
    const user = await this.users.findSessionUser(found.userId);
    if (!user || !user.isActive) throw new UnauthorizedError(LOGIN_FAILED);
    if (!hasPermission(user, 'api-docs.view')) throw new ForbiddenError(API_DOCS_FORBIDDEN);
  }
}
