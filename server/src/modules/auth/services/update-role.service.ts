// Use case: sửa tên, mô tả, phạm vi, quyền của vai trò (đặc tả 5.1 "Sửa vai trò", A3, A4; AC-ADM-04.2 → .4).
// Mã vai trò là khóa, không đổi (A2). ADMIN → 403 và nhật ký FAILURE (A4). Có hiệu lực ở request kế tiếp của người
// thuộc vai trò vì quyền đọc từ CSDL mỗi request (A6). Đổi sang ASSIGNED khi còn tài khoản chưa gán nhà máy → 400 (SP).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { NotFoundError, ValidationError } from '../../../common/errors.js';
import { ADMIN_ROLE_LOCKED, isSystemRole, parseRoleFields } from '../domain/roleRules.js';
import { ROLE_REPOSITORY, type RoleRepository, type RoleSummary } from '../ports.js';
import { auditActor, denyWithAudit, requirePermissionsWithinActor, type UserAdminActor } from './user-admin.support.js';

export const ROLE_NOT_FOUND = 'Không có vai trò này';

export interface UpdateRoleInput {
  actor: UserAdminActor;
  roleCode: string;
  roleName: unknown;
  description?: unknown;
  factoryScope: unknown;
  permissions: unknown;
}

@Injectable()
export class UpdateRoleService {
  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: UpdateRoleInput): Promise<RoleSummary> {
    const current = await this.roles.findByCode(input.roleCode);
    if (!current) throw new NotFoundError(ROLE_NOT_FOUND);
    if (current.isSystem || isSystemRole(input.roleCode)) {
      await denyWithAudit(this.audit, input.actor, 'role.update', input.roleCode, ADMIN_ROLE_LOCKED, 'sys_Role');
    }
    const { fields, details } = parseRoleFields(input);
    if (!fields) throw new ValidationError('Dữ liệu vai trò không hợp lệ', details);
    // BR-59: quyền gán ⊆ quyền người thao tác (AC-ADM-04.8), kể cả khi sửa vai trò của chính mình.
    await requirePermissionsWithinActor(this.audit, input.actor, 'role.update', input.roleCode, fields.permissions, 'sys_Role');
    await this.roles.update(input.roleCode, fields, auditActor(input.actor));
    const updated = await this.roles.findByCode(input.roleCode);
    if (!updated) throw new Error('Vai trò vừa sửa không đọc lại được');
    return updated;
  }
}
