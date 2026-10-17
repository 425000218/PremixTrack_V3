// test:db cho SP của F01a trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK, không để lại dữ liệu.
// Tài khoản thử của cả 4 vai trò (đặc tả mục 13) tạo trong transaction, hash giả (không phải mật khẩu thật, BR-30).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { toSessionUser, type SessionUserRow } from '../../src/modules/auth/repositories/sql-auth-user.repository.js';
import { SEED_ROLE_CODES, SEED_SCOPE, seedPermissions, type SeedRole } from '../fixtures/seedRoles.js';
import { connect, dbConfig, dbConfigured, testUser, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // chuỗi dạng bcrypt, không ứng với mật khẩu nào
const SQL_PERMISSION_DENIED = 229;

/** Mọi số lỗi SQL trong một lỗi của mssql (gồm precedingErrors). */
function sqlNumbers(err: unknown): number[] {
  const e = err as { number?: number; precedingErrors?: { number?: number }[] };
  return [e?.number, ...(e?.precedingErrors ?? []).map((p) => p.number)].filter((n): n is number => typeof n === 'number');
}

async function exec<T = Record<string, unknown>>(tx: Transaction, procedure: string, inputs: Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute<T>(`dbo.${procedure}`);
}

async function insertUser(tx: Transaction, username: string, role: SeedRole, isActive = true): Promise<number> {
  const r = await new sql.Request(tx)
    .input('u', sql.NVarChar(50), username)
    .input('h', sql.NVarChar(255), FAKE_HASH)
    .input('r', sql.NVarChar(30), role)
    .input('a', sql.Bit, isActive)
    .query<{ UserID: number }>(
      `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode, IsActive) OUTPUT INSERTED.UserID
       VALUES (@u, @h, N'Tài khoản thử', @r, @a)`,
    );
  return r.recordset[0].UserID;
}

async function insertFactory(tx: Transaction, code: string): Promise<number> {
  const r = await new sql.Request(tx)
    .input('c', sql.NVarChar(10), code)
    .query<{ FactoryID: number }>(
      `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, Region) OUTPUT INSERTED.FactoryID VALUES (@c, @c, N'SOUTH')`,
    );
  return r.recordset[0].FactoryID;
}

async function auditRows(tx: Transaction, action: string, entityKey: string) {
  return (
    await new sql.Request(tx)
      .input('a', sql.NVarChar(50), action)
      .input('k', sql.NVarChar(100), entityKey)
      .query<{ UserID: number | null; Username: string; Result: string; Detail: string | null; IpAddress: string | null }>(
        'SELECT UserID, Username, Result, Detail, IpAddress FROM dbo.sys_Audit_Log WHERE Action = @a AND EntityKey = @k',
      )
  ).recordset;
}

describe.skipIf(!dbConfigured)('stored procedure F01a trên PremixTrack_V3', () => {
  let pool: ConnectionPool;

  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 5 SP của bước 1', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Audit_Write', N'usp_Auth_GetUserForLogin', N'usp_Auth_GetCurrentUser',
         N'usp_Auth_ChangePassword', N'usp_Auth_CreateInitialAdmin') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual([
      'usp_Audit_Write',
      'usp_Auth_ChangePassword',
      'usp_Auth_CreateInitialAdmin',
      'usp_Auth_GetCurrentUser',
      'usp_Auth_GetUserForLogin',
    ]);
  });

  it('usp_Auth_GetUserForLogin: đúng 4 cột UserID, Username, PasswordHash, IsActive; tên không có → 0 dòng', async () => {
    await withRollback(pool, async (tx) => {
      const id = await insertUser(tx, 'zz_test_login', 'PLANNER', false);
      const r = await exec(tx, 'usp_Auth_GetUserForLogin', { Username: [sql.NVarChar(50), 'zz_test_login'] });
      expect(r.recordset).toEqual([{ UserID: id, Username: 'zz_test_login', PasswordHash: FAKE_HASH, IsActive: false }]);
      expect((await exec(tx, 'usp_Auth_GetUserForLogin', { Username: [sql.NVarChar(50), 'zz_khong_co'] })).recordset).toEqual([]);
    });
  });

  it.each(SEED_ROLE_CODES)('usp_Auth_GetCurrentUser (%s): không có hash; quyền, phạm vi đúng dữ liệu khởi tạo', async (role) => {
    await withRollback(pool, async (tx) => {
      const id = await insertUser(tx, `zz_test_${role.toLowerCase()}`, role);
      let factories: number[] = [];
      if (role === 'FACTORY') {
        factories = [await insertFactory(tx, 'ZZ9'), await insertFactory(tx, 'ZZ8')];
        for (const f of factories) {
          await new sql.Request(tx).input('u', sql.Int, id).input('f', sql.Int, f).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
        }
      }
      const r = await exec<SessionUserRow>(tx, 'usp_Auth_GetCurrentUser', { UserID: [sql.Int, id] });
      expect(r.recordset).toHaveLength(1);
      expect(Object.keys(r.recordset[0]).sort()).toEqual(
        ['Email', 'FactoryIds', 'FactoryScope', 'FullName', 'IsActive', 'Permissions', 'RoleCode', 'RoleName', 'UserID', 'Username'].sort(),
      );
      const user = toSessionUser(r.recordset[0])!;
      expect(user).toMatchObject({ userId: id, role, factoryScope: SEED_SCOPE[role], isActive: true });
      expect(user.permissions).toEqual(role === 'ADMIN' ? [...PERMISSIONS] : seedPermissions(role));
      expect(user.factoryIds).toEqual([...factories].sort((a, b) => a - b));
    });
  });

  it('usp_Auth_GetCurrentUser: UserID không có → 0 dòng', async () => {
    expect((await pool.request().input('UserID', sql.Int, -1).execute('dbo.usp_Auth_GetCurrentUser')).recordset).toEqual([]);
  });

  it('usp_Auth_ChangePassword: ghi hash mới + MỘT dòng nhật ký SUCCESS trong cùng transaction', async () => {
    await withRollback(pool, async (tx) => {
      const id = await insertUser(tx, 'zz_test_doimk', 'VIEWER');
      const newHash = FAKE_HASH.replace('abc', 'xyz');
      await exec(tx, 'usp_Auth_ChangePassword', {
        UserID: [sql.Int, id],
        PasswordHash: [sql.NVarChar(255), newHash],
        IpAddress: [sql.NVarChar(45), '192.0.2.9'],
      });
      const stored = await new sql.Request(tx).input('id', sql.Int, id).query<{ PasswordHash: string }>('SELECT PasswordHash FROM dbo.sys_User WHERE UserID = @id');
      expect(stored.recordset[0].PasswordHash).toBe(newHash);
      expect(await auditRows(tx, 'auth.change-password', String(id))).toEqual([
        { UserID: id, Username: 'zz_test_doimk', Result: 'SUCCESS', Detail: null, IpAddress: '192.0.2.9' },
      ]);
    });
  });

  it('usp_Auth_ChangePassword: tài khoản khóa → THROW 50401; hash rỗng → THROW 50400', async () => {
    const locked = await withRollback(pool, async (tx) => {
      const id = await insertUser(tx, 'zz_test_khoa', 'VIEWER', false);
      return exec(tx, 'usp_Auth_ChangePassword', { UserID: [sql.Int, id], PasswordHash: [sql.NVarChar(255), FAKE_HASH] }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(locked)).toContain(50401);
    const empty = await withRollback(pool, (tx) =>
      exec(tx, 'usp_Auth_ChangePassword', { UserID: [sql.Int, 1], PasswordHash: [sql.NVarChar(255), ''] }).catch((e: unknown) => e),
    );
    expect(sqlNumbers(empty)).toContain(50400);
  });

  it('usp_Audit_Write: thêm một dòng; Result lạ hoặc thiếu hành động → THROW 50400', async () => {
    await withRollback(pool, async (tx) => {
      await exec(tx, 'usp_Audit_Write', {
        UserID: [sql.Int, null],
        Username: [sql.NVarChar(50), 'zz_khong_ton_tai'],
        Action: [sql.NVarChar(50), 'auth.login'],
        EntityType: [sql.NVarChar(50), 'sys_User'],
        EntityKey: [sql.NVarChar(100), 'zz-test-key'],
        Result: [sql.NVarChar(10), 'FAILURE'],
        Detail: [sql.NVarChar(1000), 'Tên đăng nhập không tồn tại'],
      });
      expect(await auditRows(tx, 'auth.login', 'zz-test-key')).toEqual([
        { UserID: null, Username: 'zz_khong_ton_tai', Result: 'FAILURE', Detail: 'Tên đăng nhập không tồn tại', IpAddress: null },
      ]);
    });
    for (const [action, result] of [
      ['auth.login', 'OK'],
      ['  ', 'SUCCESS'],
    ]) {
      const err = await withRollback(pool, (tx) =>
        exec(tx, 'usp_Audit_Write', { Action: [sql.NVarChar(50), action], Result: [sql.NVarChar(10), result] }).catch((e: unknown) => e),
      );
      expect(sqlNumbers(err)).toContain(50400);
    }
  });

  it('usp_Auth_CreateInitialAdmin: chưa có ADMIN hoạt động → tạo + nhật ký; lần hai → 50409; trùng tên → 50409', async () => {
    await withRollback(pool, async (tx) => {
      // Trong transaction thử: tạm coi như chưa có ADMIN hoạt động (hoàn tác sau test).
      await new sql.Request(tx).query(`UPDATE dbo.sys_User SET IsActive = 0 WHERE RoleCode = N'ADMIN'`);
      const r = await exec<{ UserID: number }>(tx, 'usp_Auth_CreateInitialAdmin', {
        Username: [sql.NVarChar(50), 'zz_test_admin'],
        PasswordHash: [sql.NVarChar(255), FAKE_HASH],
        FullName: [sql.NVarChar(150), 'Quản trị thử'],
        Email: [sql.NVarChar(200), null],
      });
      const id = r.recordset[0].UserID;
      const row = await new sql.Request(tx).input('id', sql.Int, id).query('SELECT RoleCode, IsActive FROM dbo.sys_User WHERE UserID = @id');
      expect(row.recordset[0]).toEqual({ RoleCode: 'ADMIN', IsActive: true });
      expect(await auditRows(tx, 'user.create', String(id))).toEqual([
        { UserID: null, Username: 'zz_test_admin', Result: 'SUCCESS', Detail: 'Tạo ADMIN đầu tiên bằng CLI', IpAddress: null },
      ]);
    });
    const second = await withRollback(pool, async (tx) => {
      await new sql.Request(tx).query(`UPDATE dbo.sys_User SET IsActive = 0 WHERE RoleCode = N'ADMIN'`);
      await insertUser(tx, 'zz_test_admin_co_san', 'ADMIN');
      return exec(tx, 'usp_Auth_CreateInitialAdmin', {
        Username: [sql.NVarChar(50), 'zz_test_admin2'],
        PasswordHash: [sql.NVarChar(255), FAKE_HASH],
        FullName: [sql.NVarChar(150), 'Quản trị thử'],
      }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(second)).toContain(50409);
    const duplicate = await withRollback(pool, async (tx) => {
      await new sql.Request(tx).query(`UPDATE dbo.sys_User SET IsActive = 0 WHERE RoleCode = N'ADMIN'`);
      await insertUser(tx, 'zz_test_trung', 'VIEWER');
      return exec(tx, 'usp_Auth_CreateInitialAdmin', {
        Username: [sql.NVarChar(50), 'zz_test_trung'],
        PasswordHash: [sql.NVarChar(255), FAKE_HASH],
        FullName: [sql.NVarChar(150), 'Quản trị thử'],
      }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(duplicate)).toContain(50409);
  });

  it.skipIf(testUser === dbConfig.user)('login ứng dụng gọi được SP auth (EXECUTE) nhưng không đọc được sys_User trực tiếp', async () => {
    const app = await connect(dbConfig.user, dbConfig.password);
    try {
      await app.request().input('Username', sql.NVarChar(50), 'zz_khong_co').execute('dbo.usp_Auth_GetUserForLogin');
      const err = await app.request().query('SELECT TOP 1 PasswordHash FROM dbo.sys_User').catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(SQL_PERMISSION_DENIED);
    } finally {
      await app.close();
    }
  });
});
