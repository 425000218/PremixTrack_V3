// Use case: tạo vai trò + quyền (đặc tả 5.1 "Tạo vai trò", A1 → A3; AC-ADM-04.1, .3). Quyền role.manage kiểm ở Guard.
// Kiểm mẫu mã (A2), tên, mô tả, phạm vi, mã quyền theo danh mục (A1) bằng domain/roleRules; vai trò + quyền + nhật ký
// role.create ghi trong MỘT transaction của usp_Role_Create. Trùng mã hoặc tên → 409 (SP, 50409).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { checkRoleCode, parseRoleFields } from '../domain/roleRules.js';
import { ROLE_REPOSITORY, type RoleRepository, type RoleSummary } from '../ports.js';
import { auditActor, type UserAdminActor } from './user-admin.support.js';

export interface CreateRoleInput {
  actor: UserAdminActor;
  roleCode: unknown;
  roleName: unknown;
  description?: unknown;
  factoryScope: unknown;
  permissions: unknown;
}

@Injectable()
export class CreateRoleService {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  async execute(input: CreateRoleInput): Promise<RoleSummary> {
    const { fields, details } = parseRoleFields(input);
    const all = [...checkRoleCode(input.roleCode), ...details];
    if (!fields || all.length > 0) throw new ValidationError('Dữ liệu vai trò không hợp lệ', all);
    const roleCode = input.roleCode as string;
    await this.roles.create({ roleCode, ...fields }, auditActor(input.actor));
    const created = await this.roles.findByCode(roleCode);
    if (!created) throw new Error('Vai trò vừa tạo không đọc lại được');
    return created;
  }
}
