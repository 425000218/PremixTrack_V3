// Lớp 3: quản lý tài khoản (F01b) — chỉ gọi stored procedure usp_User_* qua ProcedureService (GV-03), tham số khai kiểu.
// Danh sách nhà máy gửi bằng table-valued parameter dbo.IdList. Không chứa quy tắc nghiệp vụ.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import { isFactoryScope } from '../domain/AuthUser.js';
import type {
  AuditActor,
  NewUserAccount,
  UserAccount,
  UserAccountChanges,
  UserAccountRepository,
  UserDataUsageRow,
  UserListFilter,
} from '../ports.js';
import { splitIds } from './sql-auth-user.repository.js';

export interface UserAccountRow {
  UserID: number;
  Username: string;
  FullName: string;
  Email: string | null;
  RoleCode: string;
  RoleName: string;
  FactoryScope: string;
  IsActive: boolean;
  CreatedAt: Date;
  UpdatedAt: Date;
  FactoryIds: string | null;
}

/** Dòng usp_User_List / usp_User_Get → UserAccount. Phạm vi lạ coi như ASSIGNED (hẹp nhất, mặc định từ chối — G5). */
export function toUserAccount(row: UserAccountRow): UserAccount {
  return {
    userId: row.UserID,
    username: row.Username,
    fullName: row.FullName,
    email: row.Email,
    role: row.RoleCode,
    roleName: row.RoleName,
    factoryScope: isFactoryScope(row.FactoryScope) ? row.FactoryScope : 'ASSIGNED',
    isActive: Boolean(row.IsActive),
    factoryIds: splitIds(row.FactoryIds),
    createdAt: new Date(row.CreatedAt).toISOString(),
    updatedAt: new Date(row.UpdatedAt).toISOString(),
  };
}

/** Bảng TVP dbo.IdList (Id INT NOT NULL PRIMARY KEY); bỏ trùng để không vi phạm khóa chính. */
export function idListTable(ids: readonly number[]): sql.Table {
  const table = new sql.Table('dbo.IdList');
  table.columns.add('Id', sql.Int, { nullable: false });
  for (const id of new Set(ids)) table.rows.add(id);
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
export class SqlUserAccountRepository implements UserAccountRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: UserListFilter): Promise<{ items: UserAccount[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_User_List', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      RoleCode: { type: sql.NVarChar(30), value: filter.role ?? null },
      IsActive: { type: sql.Bit, value: filter.isActive ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    });
    const totalItems = Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0);
    return { items: ((rows ?? []) as unknown as UserAccountRow[]).map(toUserAccount), totalItems };
  }

  async findById(userId: number): Promise<UserAccount | null> {
    const [row] = await this.procedures.query<UserAccountRow>('usp_User_Get', { UserID: { type: sql.Int, value: userId } });
    return row ? toUserAccount(row) : null;
  }

  async create(account: NewUserAccount, actor: AuditActor): Promise<number> {
    const [row] = await this.procedures.query<{ UserID: number }>('usp_User_Create', {
      Username: { type: sql.NVarChar(50), value: account.username },
      PasswordHash: { type: sql.NVarChar(255), value: account.passwordHash },
      FullName: { type: sql.NVarChar(150), value: account.fullName },
      Email: { type: sql.NVarChar(200), value: account.email },
      RoleCode: { type: sql.NVarChar(30), value: account.role },
      FactoryIds: { type: sql.TVP, value: idListTable(account.factoryIds) },
      ...actorParams(actor),
    });
    if (!row) throw new Error('usp_User_Create không trả UserID');
    return row.UserID;
  }

  async update(userId: number, changes: UserAccountChanges, actor: AuditActor): Promise<void> {
    await this.procedures.execute('usp_User_Update', {
      UserID: { type: sql.Int, value: userId },
      FullName: { type: sql.NVarChar(150), value: changes.fullName },
      Email: { type: sql.NVarChar(200), value: changes.email },
      RoleCode: { type: sql.NVarChar(30), value: changes.role },
      IsActive: { type: sql.Bit, value: changes.isActive },
      ...actorParams(actor),
    });
  }

  async setFactories(userId: number, factoryIds: number[], actor: AuditActor): Promise<void> {
    await this.procedures.execute('usp_User_SetFactories', {
      UserID: { type: sql.Int, value: userId },
      FactoryIds: { type: sql.TVP, value: idListTable(factoryIds) },
      ...actorParams(actor),
    });
  }

  async setPassword(userId: number, passwordHash: string, actor: AuditActor): Promise<void> {
    await this.procedures.execute('usp_User_SetPassword', {
      UserID: { type: sql.Int, value: userId },
      PasswordHash: { type: sql.NVarChar(255), value: passwordHash },
      ...actorParams(actor),
    });
  }

  async delete(userId: number, actor: AuditActor): Promise<UserDataUsageRow[]> {
    const rows = await this.procedures.query<{ Kind: string; RowCount: number }>('usp_User_Delete', {
      UserID: { type: sql.Int, value: userId },
      ...actorParams(actor),
    });
    return rows.map((r) => ({ kind: r.Kind, count: Number(r.RowCount) }));
  }
}
