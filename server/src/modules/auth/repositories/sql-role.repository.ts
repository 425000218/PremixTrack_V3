// Lớp 3: vai trò (đọc) — gọi usp_Role_List qua ProcedureService (GV-03). Quyền thật tính bằng domain resolvePermissions
// (ADMIN đủ danh mục kể cả khi dòng CSDL thiếu, A4). Bước 14 thêm tạo, sửa, xóa vai trò.
import { Inject, Injectable } from '@nestjs/common';
import { ProcedureService } from '../../../database/procedure.service.js';
import { isFactoryScope } from '../domain/AuthUser.js';
import { resolvePermissions } from '../domain/permissions.js';
import type { RoleRepository, RoleSummary } from '../ports.js';

export interface RoleRow {
  RoleCode: string;
  RoleName: string;
  Description: string | null;
  FactoryScope: string;
  IsSystem: boolean;
  Permissions: string | null;
  UserCount: number;
}

export function toRoleSummary(row: RoleRow): RoleSummary {
  return {
    roleCode: row.RoleCode,
    roleName: row.RoleName,
    description: row.Description,
    factoryScope: isFactoryScope(row.FactoryScope) ? row.FactoryScope : 'ASSIGNED',
    isSystem: Boolean(row.IsSystem),
    permissions: resolvePermissions(row.RoleCode, row.Permissions ? row.Permissions.split(',') : []),
    userCount: Number(row.UserCount),
  };
}

@Injectable()
export class SqlRoleRepository implements RoleRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(): Promise<RoleSummary[]> {
    return (await this.procedures.query<RoleRow>('usp_Role_List')).map(toRoleSummary);
  }
}
