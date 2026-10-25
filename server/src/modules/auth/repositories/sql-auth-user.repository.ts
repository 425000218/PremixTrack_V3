// Lớp 3: tài khoản cho xác thực — chỉ gọi stored procedure usp_Auth_* qua ProcedureService (GV-03), tham số khai kiểu.
// Đổi dòng CSDL sang kiểu của ports.ts; quyền thật của vai trò tính bằng domain resolvePermissions (ADMIN bộ cố định, A4).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import { isFactoryScope } from '../domain/AuthUser.js';
import { resolvePermissions } from '../domain/permissions.js';
import type { AuthUserRepository, LoginCredentials, NewInitialAdmin, SessionUser } from '../ports.js';

interface CredentialsRow {
  UserID: number;
  Username: string;
  PasswordHash: string;
  IsActive: boolean;
}

export interface SessionUserRow {
  UserID: number;
  Username: string;
  FullName: string;
  Email: string | null;
  RoleCode: string;
  IsActive: boolean;
  RoleName: string;
  FactoryScope: string;
  FactoryIds: string | null;
  Permissions: string | null;
}

/** "1,3,2" (STRING_AGG) → [1, 2, 3]; bỏ phần không phải số nguyên dương. */
export function splitIds(value: string | null): number[] {
  if (!value) return [];
  return value
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
}

/** Dòng usp_Auth_GetCurrentUser → SessionUser. Phạm vi nhà máy lạ → null (mặc định từ chối, G5). */
export function toSessionUser(row: SessionUserRow): SessionUser | null {
  if (!isFactoryScope(row.FactoryScope)) return null;
  return {
    userId: row.UserID,
    username: row.Username,
    fullName: row.FullName,
    email: row.Email,
    role: row.RoleCode,
    roleName: row.RoleName,
    factoryScope: row.FactoryScope,
    isActive: Boolean(row.IsActive),
    factoryIds: splitIds(row.FactoryIds),
    permissions: resolvePermissions(row.RoleCode, row.Permissions ? row.Permissions.split(',') : []),
  };
}

@Injectable()
export class SqlAuthUserRepository implements AuthUserRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async findCredentials(username: string): Promise<LoginCredentials | null> {
    const [row] = await this.procedures.query<CredentialsRow>('usp_Auth_GetUserForLogin', {
      Username: { type: sql.NVarChar(50), value: username },
    });
    if (!row) return null;
    return { userId: row.UserID, username: row.Username, passwordHash: row.PasswordHash, isActive: Boolean(row.IsActive) };
  }

  async findSessionUser(userId: number): Promise<SessionUser | null> {
    const [row] = await this.procedures.query<SessionUserRow>('usp_Auth_GetCurrentUser', {
      UserID: { type: sql.Int, value: userId },
    });
    return row ? toSessionUser(row) : null;
  }

  async changePassword(userId: number, passwordHash: string, ipAddress: string | null): Promise<void> {
    await this.procedures.execute('usp_Auth_ChangePassword', {
      UserID: { type: sql.Int, value: userId },
      PasswordHash: { type: sql.NVarChar(255), value: passwordHash },
      IpAddress: { type: sql.NVarChar(45), value: ipAddress?.slice(0, 45) ?? null },
    });
  }

  async createInitialAdmin(admin: NewInitialAdmin): Promise<number> {
    const [row] = await this.procedures.query<{ UserID: number }>('usp_Auth_CreateInitialAdmin', {
      Username: { type: sql.NVarChar(50), value: admin.username },
      PasswordHash: { type: sql.NVarChar(255), value: admin.passwordHash },
      FullName: { type: sql.NVarChar(150), value: admin.fullName },
      Email: { type: sql.NVarChar(200), value: admin.email },
    });
    if (!row) throw new Error('usp_Auth_CreateInitialAdmin không trả UserID');
    return row.UserID;
  }
}
