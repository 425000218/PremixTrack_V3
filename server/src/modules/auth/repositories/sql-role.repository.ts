// Lớp 3: vai trò — chỉ gọi stored procedure usp_Role_* qua ProcedureService (GV-03). Quyền thật tính bằng domain
// resolvePermissions (ADMIN bộ cố định, bỏ qua dòng CSDL, A4). Danh sách mã quyền gửi bằng TVP dbo.PermissionCodeList.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import { isFactoryScope } from '../domain/AuthUser.js';
import { resolvePermissions } from '../domain/permissions.js';
import type { AuditActor, NewRole, RoleChanges, RoleListFilter, RoleRepository, RoleSummary } from '../ports.js';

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

/** Bảng TVP dbo.PermissionCodeList (Code NVARCHAR(50) NOT NULL PRIMARY KEY); bỏ trùng để không vi phạm khóa chính. */
export function permissionCodeTable(codes: readonly string[]): sql.Table {
  const table = new sql.Table('dbo.PermissionCodeList');
  table.columns.add('Code', sql.NVarChar(50), { nullable: false });
  for (const code of new Set(codes)) table.rows.add(code);
  return table;
}

function actorParams(actor: AuditActor): ProcParams {
  return {
    ActorUserID: { type: sql.Int, value: actor.userId },
    ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
    IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
  };
}

@Injectable()
export class SqlRoleRepository implements RoleRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async page(filter: RoleListFilter): Promise<{ items: RoleSummary[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_Role_List', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      FactoryScope: { type: sql.NVarChar(10), value: filter.factoryScope ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    });
    const totalItems = Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0);
    return { items: ((rows ?? []) as unknown as RoleRow[]).map(toRoleSummary), totalItems };
  }

  async findByCode(roleCode: string): Promise<RoleSummary | null> {
    const [row] = await this.procedures.query<RoleRow>('usp_Role_Get', { RoleCode: { type: sql.NVarChar(30), value: roleCode } });
    return row ? toRoleSummary(row) : null;
  }

  async create(role: NewRole, actor: AuditActor): Promise<void> {
    await this.procedures.execute('usp_Role_Create', {
      RoleCode: { type: sql.NVarChar(30), value: role.roleCode },
      RoleName: { type: sql.NVarChar(100), value: role.roleName },
      Description: { type: sql.NVarChar(250), value: role.description },
      FactoryScope: { type: sql.NVarChar(10), value: role.factoryScope },
      Permissions: { type: sql.TVP, value: permissionCodeTable(role.permissions) },
      ...actorParams(actor),
    });
  }

  async update(roleCode: string, changes: RoleChanges, actor: AuditActor): Promise<void> {
    await this.procedures.execute('usp_Role_Update', {
      RoleCode: { type: sql.NVarChar(30), value: roleCode },
      RoleName: { type: sql.NVarChar(100), value: changes.roleName },
      Description: { type: sql.NVarChar(250), value: changes.description },
      FactoryScope: { type: sql.NVarChar(10), value: changes.factoryScope },
      Permissions: { type: sql.TVP, value: permissionCodeTable(changes.permissions) },
      ...actorParams(actor),
    });
  }

  async delete(roleCode: string, actor: AuditActor): Promise<{ userCount: number } | null> {
    const rows = await this.procedures.query<{ UserCount: number }>('usp_Role_Delete', {
      RoleCode: { type: sql.NVarChar(30), value: roleCode },
      ...actorParams(actor),
    });
    return rows.length > 0 ? { userCount: Number(rows[0].UserCount) } : null;
  }
}
