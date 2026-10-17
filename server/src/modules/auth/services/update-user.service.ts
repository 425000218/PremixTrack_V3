// Use case: sửa họ tên, email, vai trò, khóa / mở khóa (đặc tả 5.1; FE UpdateUserService). Có hiệu lực ở request kế tiếp
// của người đó vì Guard đọc lại tài khoản mỗi request (A6). Thứ tự kiểm: dữ liệu (400) → tài khoản có (404) → vai trò có
// (400) → A7 (403) → không tự khóa, tự đổi vai trò, tự hạ ADMIN (403, đặc tả 3.4) → sang vai trò ASSIGNED khi chưa có
// nhà máy (400, AC-T39.03). Ghi + nhật ký (user.update / user.lock / user.unlock) một transaction trong SP.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ValidationError } from '../../../common/errors.js';
import { adminAccountError, checkFactoryScope, checkProfile, checkRole, selfChangeError } from '../domain/userRules.js';
import {
  ROLE_REPOSITORY,
  USER_ACCOUNT_REPOSITORY,
  type RoleRepository,
  type UserAccount,
  type UserAccountRepository,
} from '../ports.js';
import { auditActor, denyWithAudit, findRole, requireAccount, type UserAdminActor } from './user-admin.support.js';

export interface UpdateUserInput {
  actor: UserAdminActor;
  userId: number;
  fullName: string;
  email?: string | null;
  role: string;
  isActive: boolean;
}

export const ASSIGN_FACTORIES_FIRST = 'Gán nhà máy trước khi đổi sang vai trò chỉ thấy nhà máy được gán';

@Injectable()
export class UpdateUserService {
  constructor(
    @Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: UpdateUserInput): Promise<UserAccount> {
    const fullName = input.fullName.trim();
    const email = input.email?.trim() ? input.email.trim() : null;
    const details = [...checkProfile(fullName, email), ...checkRole(input.role)];
    if (details.length > 0) throw new ValidationError('Dữ liệu sửa tài khoản không hợp lệ', details);

    const current = await requireAccount(this.accounts, input.userId);
    const role = await findRole(this.roles, input.role);
    const action = current.isActive && !input.isActive ? 'user.lock' : !current.isActive && input.isActive ? 'user.unlock' : 'user.update';
    const forbidden =
      adminAccountError(input.actor.user.role, current.role, role.roleCode) ??
      selfChangeError(input.actor.user.userId, current, { role: role.roleCode, isActive: input.isActive });
    if (forbidden) await denyWithAudit(this.audit, input.actor, action, String(current.userId), forbidden);
    const scope = checkFactoryScope(role.factoryScope, current.factoryIds);
    if (scope.length > 0) throw new ValidationError(ASSIGN_FACTORIES_FIRST, scope);

    await this.accounts.update(input.userId, { fullName, email, role: role.roleCode, isActive: input.isActive }, auditActor(input.actor));
    return requireAccount(this.accounts, input.userId);
  }
}
