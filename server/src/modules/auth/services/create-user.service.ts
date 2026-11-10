// Use case: tạo tài khoản (đặc tả 5.1, AC-01.05; FE CreateUserService). Không có tự đăng ký (D4).
// Kiểm: dữ liệu (domain/userRules.ts) → vai trò có trong sys_Role (400) → A7 (403) → vai trò ASSIGNED có ≥ 1 nhà máy
// (400). Nhà máy lạ, trùng username: SP báo 400 / 409. Chỉ lưu hash (BR-29); tạo + nhà máy + nhật ký một transaction.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ValidationError } from '../../../common/errors.js';
import { adminAccountError, checkFactoryScope, checkPassword, checkProfile, checkRole, checkUsername } from '../domain/userRules.js';
import {
  PASSWORD_HASHER,
  ROLE_REPOSITORY,
  USER_ACCOUNT_REPOSITORY,
  type PasswordHasher,
  type RoleRepository,
  type UserAccount,
  type UserAccountRepository,
} from '../ports.js';
import { auditActor, denyWithAudit, findRole, requirePermissionsWithinActor, requireAccount, type UserAdminActor } from './user-admin.support.js';

export interface CreateUserInput {
  actor: UserAdminActor;
  username: string;
  fullName: string;
  email?: string | null;
  role: string;
  factoryIds?: number[];
  password: string;
}

@Injectable()
export class CreateUserService {
  constructor(
    @Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: CreateUserInput): Promise<UserAccount> {
    const username = input.username.trim();
    const fullName = input.fullName.trim();
    const email = input.email?.trim() ? input.email.trim() : null;
    const factoryIds = [...new Set(input.factoryIds ?? [])];
    const details = [
      ...checkUsername(username),
      ...checkProfile(fullName, email),
      ...checkRole(input.role),
      ...checkPassword(input.password),
    ];
    if (details.length > 0) throw new ValidationError('Dữ liệu tạo tài khoản không hợp lệ', details);

    const role = await findRole(this.roles, input.role);
    const forbidden = adminAccountError(input.actor.user.role, null, role.roleCode);
    if (forbidden) await denyWithAudit(this.audit, input.actor, 'user.create', username, forbidden);
    // BR-59 (AC-ADM-04.9): chỉ gán vai trò có tập quyền nằm trong quyền của người thao tác.
    await requirePermissionsWithinActor(this.audit, input.actor, 'user.create', username, role.permissions, 'sys_User');
    const scope = checkFactoryScope(role.factoryScope, factoryIds);
    if (scope.length > 0) throw new ValidationError('Dữ liệu tạo tài khoản không hợp lệ', scope);

    const userId = await this.accounts.create(
      { username, passwordHash: await this.hasher.hash(input.password), fullName, email, role: role.roleCode, factoryIds },
      auditActor(input.actor),
    );
    return requireAccount(this.accounts, userId);
  }
}
