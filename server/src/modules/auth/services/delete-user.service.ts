// Use case: xóa tài khoản CHƯA có dữ liệu (D3, đặc tả 3.3, 5.1; AC-T39.07; FE DeleteUserService).
// Kiểm: không tự xóa (403) → tài khoản có (404) → A7 (403). usp_User_Delete đếm dữ liệu (gồm nhật ký thao tác — plan
// TASK-B02 D1) và xóa trong một transaction; có dữ liệu → không xóa, 409 kèm từng loại + số dòng, gợi ý khóa.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ConflictError } from '../../../common/errors.js';
import { dataUsageDetails, dataUsageMessage } from '../domain/userDataUsage.js';
import { adminAccountError } from '../domain/userRules.js';
import { USER_ACCOUNT_REPOSITORY, type UserAccountRepository } from '../ports.js';
import { auditActor, denyWithAudit, requireAccount, type UserAdminActor } from './user-admin.support.js';

export interface DeleteUserInput {
  actor: UserAdminActor;
  userId: number;
}

export const SELF_DELETE = 'Không thể tự xóa tài khoản của chính mình';

@Injectable()
export class DeleteUserService {
  constructor(
    @Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: DeleteUserInput): Promise<void> {
    const key = String(input.userId);
    if (input.actor.user.userId === input.userId) await denyWithAudit(this.audit, input.actor, 'user.delete', key, SELF_DELETE);
    const target = await requireAccount(this.accounts, input.userId);
    const forbidden = adminAccountError(input.actor.user.role, target.role);
    if (forbidden) await denyWithAudit(this.audit, input.actor, 'user.delete', key, forbidden);

    const usage = await this.accounts.delete(input.userId, auditActor(input.actor));
    if (usage.length === 0) return;

    const details = dataUsageDetails(usage);
    await this.audit.write({
      userId: input.actor.user.userId,
      username: input.actor.user.username,
      action: 'user.delete',
      entityType: 'sys_User',
      entityKey: key,
      result: 'FAILURE',
      detail: `Đã có dữ liệu: ${details.map((d) => d.message).join('; ')}`.slice(0, 1000),
      ipAddress: input.actor.ipAddress,
    });
    throw new ConflictError(dataUsageMessage(target.username), details);
  }
}
