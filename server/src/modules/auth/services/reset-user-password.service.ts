// Use case: đặt lại mật khẩu cho tài khoản khác (Q-052, đặc tả 3.3, 5.1; AC-T39.08).
// Kiểm: mật khẩu ≥ 8 ký tự (400) → không cho chính mình, dùng "Đổi mật khẩu" (400, đặc tả 3.4) → tài khoản có (404) →
// A7 (403). Chỉ lưu hash (BR-29); ghi + nhật ký một transaction trong SP. Sau đó thu hồi MỌI token của người đó phát tới
// lúc này (chủ dự án chốt 17/10/2026, plan TASK-B02 D3; cùng cơ chế D10 của bước 1): mật khẩu cũ và phiên cũ hết dùng.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { adminAccountError, checkPassword } from '../domain/userRules.js';
import {
  PASSWORD_HASHER,
  REFRESH_TOKEN_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  USER_ACCOUNT_REPOSITORY,
  type PasswordHasher,
  type RefreshTokenRepository,
  type TokenRevocationStore,
  type UserAccountRepository,
} from '../ports.js';
import { auditActor, denyWithAudit, requireAccount, type UserAdminActor } from './user-admin.support.js';

export interface ResetUserPasswordInput {
  actor: UserAdminActor;
  userId: number;
  newPassword: string;
}

export const OWN_PASSWORD_RESET = 'Không đặt lại mật khẩu cho chính mình; hãy dùng "Đổi mật khẩu"';

@Injectable()
export class ResetUserPasswordService {
  constructor(
    @Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async execute(input: ResetUserPasswordInput): Promise<void> {
    const details = checkPassword(input.newPassword, 'newPassword');
    if (details.length > 0) throw new ValidationError('Dữ liệu đặt lại mật khẩu không hợp lệ', details);
    if (input.actor.user.userId === input.userId) {
      throw new ValidationError(OWN_PASSWORD_RESET, [{ field: 'userId', message: OWN_PASSWORD_RESET }]);
    }

    const target = await requireAccount(this.accounts, input.userId);
    const forbidden = adminAccountError(input.actor.user.role, target.role);
    if (forbidden) await denyWithAudit(this.audit, input.actor, 'user.reset-password', String(target.userId), forbidden);

    await this.accounts.setPassword(input.userId, await this.hasher.hash(input.newPassword), auditActor(input.actor));
    const now = this.clock.now();
    this.revoked.revokeUserTokensUpTo(input.userId, now.getTime());
    // AC-ALL-03.5: refresh token của người đó cũng hết dùng, nếu không họ vẫn làm mới phiên được bằng cookie cũ.
    await this.refreshTokens.revokeAllForUser(input.userId, now);
  }
}
