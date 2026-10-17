// Use case: gán nhà máy cho tài khoản (đặc tả 5.1 "Gán nhà máy"; FE SetUserFactoriesService). Thay toàn bộ danh sách.
// Kiểm: tài khoản có (404) → A7 (403) → vai trò ASSIGNED không còn 0 nhà máy (400, A3). Nhà máy lạ: SP báo 400.
// Có hiệu lực ở request kế tiếp của người đó (A6).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ValidationError } from '../../../common/errors.js';
import { adminAccountError, checkFactoryScope } from '../domain/userRules.js';
import { USER_ACCOUNT_REPOSITORY, type UserAccount, type UserAccountRepository } from '../ports.js';
import { auditActor, denyWithAudit, requireAccount, type UserAdminActor } from './user-admin.support.js';

export interface SetUserFactoriesInput {
  actor: UserAdminActor;
  userId: number;
  factoryIds: number[];
}

@Injectable()
export class SetUserFactoriesService {
  constructor(
    @Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: SetUserFactoriesInput): Promise<UserAccount> {
    const factoryIds = [...new Set(input.factoryIds)];
    const current = await requireAccount(this.accounts, input.userId);
    const forbidden = adminAccountError(input.actor.user.role, current.role);
    if (forbidden) await denyWithAudit(this.audit, input.actor, 'user.set-factories', String(current.userId), forbidden);
    const scope = checkFactoryScope(current.factoryScope, factoryIds);
    if (scope.length > 0) throw new ValidationError('Dữ liệu gán nhà máy không hợp lệ', scope);

    await this.accounts.setFactories(input.userId, factoryIds, auditActor(input.actor));
    return requireAccount(this.accounts, input.userId);
  }
}
