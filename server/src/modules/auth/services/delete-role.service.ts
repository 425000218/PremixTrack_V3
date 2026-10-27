// Use case: xóa vai trò chưa có người dùng (đặc tả 5.1 "Xóa vai trò", A4; AC-ADM-04.4, .5). ADMIN → 403 và nhật ký FAILURE.
// Còn người dùng → không xóa, 409 kèm số người (usp_Role_Delete trả UserCount). Dòng quyền xóa theo vai trò (CASCADE).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ConflictError, NotFoundError } from '../../../common/errors.js';
import { ADMIN_ROLE_LOCKED, isSystemRole } from '../domain/roleRules.js';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports.js';
import { auditActor, denyWithAudit, type UserAdminActor } from './user-admin.support.js';
import { ROLE_NOT_FOUND } from './update-role.service.js';

export interface DeleteRoleInput {
  actor: UserAdminActor;
  roleCode: string;
}

@Injectable()
export class DeleteRoleService {
  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: DeleteRoleInput): Promise<void> {
    const current = await this.roles.findByCode(input.roleCode);
    if (!current) throw new NotFoundError(ROLE_NOT_FOUND);
    if (current.isSystem || isSystemRole(input.roleCode)) {
      await denyWithAudit(this.audit, input.actor, 'role.delete', input.roleCode, ADMIN_ROLE_LOCKED, 'sys_Role');
    }
    const left = await this.roles.delete(input.roleCode, auditActor(input.actor));
    if (!left) return;

    const message = `Vai trò còn ${left.userCount} người dùng, hãy chuyển họ sang vai trò khác trước khi xóa`;
    await this.audit.write({
      userId: input.actor.user.userId,
      username: input.actor.user.username,
      action: 'role.delete',
      entityType: 'sys_Role',
      entityKey: input.roleCode,
      result: 'FAILURE',
      detail: message,
      ipAddress: input.actor.ipAddress,
    });
    throw new ConflictError(message, [{ field: 'userCount', message: String(left.userCount) }]);
  }
}
