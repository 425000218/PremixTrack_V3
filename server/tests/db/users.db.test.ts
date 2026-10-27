// test:db cho SP của F01b trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK, không để lại dữ liệu.
// SP lỗi (THROW) tự ROLLBACK cả transaction ngoài, nên mỗi ca lỗi chạy trong một withRollback riêng.
// TVP dựng bằng chính idListTable của repository để kiểm luôn dạng kiểu dbo.IdList. Hash giả, dữ liệu ảo (BR-30).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USER_DATA_KIND_LABELS } from '../../src/modules/auth/domain/userDataUsage.js';
import { toRoleSummary, type RoleRow } from '../../src/modules/auth/repositories/sql-role.repository.js';
import { idListTable, toUserAccount, type UserAccountRow } from '../../src/modules/auth/repositories/sql-user-account.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // dạng bcrypt, không ứng với mật khẩu nào

function sqlNumbers(err: unknown): number[] {
  const e = err as { number?: number; precedingErrors?: { number?: number }[] };
  return [e?.number, ...(e?.precedingErrors ?? []).map((p) => p.number)].filter((n): n is number => typeof n === 'number');
}

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType) | typeof sql.TVP, unknown]>;

async function exec<T = Record<string, unknown>>(tx: Transaction, procedure: string, inputs: Inputs) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute<T>(`dbo.${procedure}`);
}

async function insertUser(tx: Transaction, username: string, role: string): Promise<number> {
  const r = await new sql.Request(tx)
    .input('u', sql.NVarChar(50), username)
    .input('h', sql.NVarChar(255), FAKE_HASH)
    .input('r', sql.NVarChar(30), role)
    .query<{ UserID: number }>(
      `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID VALUES (@u, @h, N'Tài khoản thử', @r)`,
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

async function auditRows(tx: Transaction, entityKey: string) {
  return (
    await new sql.Request(tx)
      .input('k', sql.NVarChar(100), entityKey)
      .query<{ UserID: number; Action: string; Result: string; Detail: string | null }>(
        `SELECT UserID, Action, Result, Detail FROM dbo.sys_Audit_Log WHERE EntityType = N'sys_User' AND EntityKey = @k ORDER BY AuditID`,
      )
  ).recordset;
}

const actor = (id: number): Inputs => ({
  ActorUserID: [sql.Int, id],
  ActorUsername: [sql.NVarChar(50), 'zz_actor'],
  IpAddress: [sql.NVarChar(45), '192.0.2.7'],
});

async function createUser(tx: Transaction, actorId: number, username: string, role: string, factoryIds: number[]) {
  const r = await exec<{ UserID: number }>(tx, 'usp_User_Create', {
    Username: [sql.NVarChar(50), username],
    PasswordHash: [sql.NVarChar(255), FAKE_HASH],
    FullName: [sql.NVarChar(150), 'Người thử'],
    Email: [sql.NVarChar(200), null],
    RoleCode: [sql.NVarChar(30), role],
    FactoryIds: [sql.TVP, idListTable(factoryIds)],
    ...actor(actorId),
  });
  return r.recordset[0].UserID;
}

describe.skipIf(!dbConfigured)('stored procedure F01b trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 9 SP và kiểu dbo.IdList của bước 2', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]User[_]%' OR name IN (N'usp_Role_List', N'usp_Factory_List') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual([
      'usp_Factory_List',
      'usp_Role_List',
      'usp_User_Create',
      'usp_User_Delete',
      'usp_User_Get',
      'usp_User_List',
      'usp_User_SetFactories',
      'usp_User_SetPassword',
      'usp_User_Update',
    ]);
    const t = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.table_types WHERE name = N'IdList' AND SCHEMA_NAME(schema_id) = N'dbo'`);
    expect(t.recordset[0].n).toBe(1);
  });

  it('usp_User_Create + usp_User_Get: tạo tài khoản, nhà máy, nhật ký user.create cùng transaction; không có hash', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const [f1, f2] = [await insertFactory(tx, 'ZZ1'), await insertFactory(tx, 'ZZ2')];
      const id = await createUser(tx, adminId, 'zz_moi', 'FACTORY', [f2, f1]);
      const got = await exec<UserAccountRow>(tx, 'usp_User_Get', { UserID: [sql.Int, id] });
      expect(Object.keys(got.recordset[0])).not.toContain('PasswordHash');
      expect(toUserAccount(got.recordset[0])).toMatchObject({ userId: id, username: 'zz_moi', role: 'FACTORY', factoryScope: 'ASSIGNED', isActive: true, factoryIds: [f1, f2].sort((a, b) => a - b) });
      expect(await auditRows(tx, String(id))).toEqual([{ UserID: adminId, Action: 'user.create', Result: 'SUCCESS', Detail: 'Tạo tài khoản zz_moi, vai trò FACTORY' }]);
    });
  });

  it.each([
    ['vai trò lạ → 50400', 'KHONG_CO', [] as number[], 50400],
    ['FACTORY không có nhà máy → 50400', 'FACTORY', [], 50400],
    ['nhà máy không tồn tại → 50400', 'PLANNER', [2_000_000_000], 50400],
  ])('usp_User_Create: %s', async (_name, role, factories, expected) => {
    const err = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return createUser(tx, adminId, 'zz_loi', role, factories).catch((e: unknown) => e);
    });
    expect(sqlNumbers(err)).toContain(expected);
  });

  it('usp_User_Create: trùng username → 50409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await insertUser(tx, 'zz_trung', 'VIEWER');
      return createUser(tx, adminId, 'zz_trung', 'VIEWER', []).catch((e: unknown) => e);
    });
    expect(sqlNumbers(err)).toContain(50409);
  });

  it('usp_User_List: hai tập kết quả (tổng, trang); lọc vai trò, nhà máy, trạng thái; tìm thoát ký tự %, _; sắp xếp, OFFSET', async () => {
    await withRollback(pool, async (tx) => {
      const f = await insertFactory(tx, 'ZZ3');
      const a = await insertUser(tx, 'zz_l_a%', 'PLANNER');
      const b = await insertUser(tx, 'zz_l_b', 'PLANNER');
      await insertUser(tx, 'zz_l_c', 'VIEWER');
      await new sql.Request(tx).input('u', sql.Int, b).input('f', sql.Int, f).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
      const list = async (inputs: Inputs) => {
        const r = await exec(tx, 'usp_User_List', inputs);
        const sets = r.recordsets as unknown as [{ TotalItems: number }[], UserAccountRow[]];
        return { total: sets[0][0].TotalItems, names: sets[1].map((x) => x.Username) };
      };
      const search = (s: string): Inputs => ({ Search: [sql.NVarChar(100), s] });
      expect(await list({ ...search('zz_l_'), RoleCode: [sql.NVarChar(30), 'PLANNER'] })).toEqual({ total: 2, names: ['zz_l_a%', 'zz_l_b'] });
      expect(await list({ ...search('zz_l_'), FactoryID: [sql.Int, f] })).toEqual({ total: 1, names: ['zz_l_b'] });
      expect(await list(search('a%'))).toEqual({ total: 1, names: ['zz_l_a%'] }); // % là chữ, không phải ký tự đại diện
      expect(await list({ ...search('zz_l_'), SortColumn: [sql.NVarChar(20), 'username'], SortDesc: [sql.Bit, true], Offset: [sql.Int, 1], Limit: [sql.Int, 1] })).toEqual({
        total: 3,
        names: ['zz_l_b'],
      });
      expect(await list({ ...search('zz_l_'), Offset: [sql.Int, 10], Limit: [sql.Int, 10] })).toEqual({ total: 3, names: [] });
      expect(await list({ ...search('zz_l_'), IsActive: [sql.Bit, false] })).toEqual({ total: 0, names: [] });
      expect(a).toBeGreaterThan(0);
    });
  });

  it('usp_User_Update: khóa → nhật ký user.lock kèm trường đổi; sang FACTORY khi chưa có nhà máy → 50400; không có → 50404', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const id = await insertUser(tx, 'zz_sua', 'PLANNER');
      await exec(tx, 'usp_User_Update', {
        UserID: [sql.Int, id],
        FullName: [sql.NVarChar(150), 'Tên mới'],
        Email: [sql.NVarChar(200), null],
        RoleCode: [sql.NVarChar(30), 'VIEWER'],
        IsActive: [sql.Bit, false],
        ...actor(adminId),
      });
      const got = toUserAccount((await exec<UserAccountRow>(tx, 'usp_User_Get', { UserID: [sql.Int, id] })).recordset[0]);
      expect(got).toMatchObject({ fullName: 'Tên mới', role: 'VIEWER', isActive: false });
      expect(await auditRows(tx, String(id))).toEqual([
        { UserID: adminId, Action: 'user.lock', Result: 'SUCCESS', Detail: 'Đổi: fullName, role PLANNER -> VIEWER, isActive 1 -> 0' },
      ]);
    });
    const update = (role: string) => (tx: Transaction, id: number, adminId: number) =>
      exec(tx, 'usp_User_Update', {
        UserID: [sql.Int, id],
        FullName: [sql.NVarChar(150), 'X'],
        RoleCode: [sql.NVarChar(30), role],
        IsActive: [sql.Bit, true],
        ...actor(adminId),
      }).catch((e: unknown) => e);
    const scopeErr = await withRollback(pool, async (tx) => update('FACTORY')(tx, await insertUser(tx, 'zz_sua2', 'PLANNER'), await insertUser(tx, 'zz_admin', 'ADMIN')));
    expect(sqlNumbers(scopeErr)).toContain(50400);
    const missing = await withRollback(pool, async (tx) => update('VIEWER')(tx, -1, await insertUser(tx, 'zz_admin', 'ADMIN')));
    expect(sqlNumbers(missing)).toContain(50404);
  });

  it('usp_User_SetFactories: thay danh sách + nhật ký; FACTORY với danh sách rỗng → 50400', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const [f1, f2] = [await insertFactory(tx, 'ZZ4'), await insertFactory(tx, 'ZZ5')];
      const id = await createUser(tx, adminId, 'zz_nm', 'FACTORY', [f1]);
      await exec(tx, 'usp_User_SetFactories', { UserID: [sql.Int, id], FactoryIds: [sql.TVP, idListTable([f2])], ...actor(adminId) });
      const got = toUserAccount((await exec<UserAccountRow>(tx, 'usp_User_Get', { UserID: [sql.Int, id] })).recordset[0]);
      expect(got.factoryIds).toEqual([f2]);
      expect((await auditRows(tx, String(id))).map((r) => [r.Action, r.Detail])).toEqual([
        ['user.create', 'Tạo tài khoản zz_nm, vai trò FACTORY'],
        ['user.set-factories', `Nhà máy gán: ${f2}`],
      ]);
    });
    const err = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const id = await createUser(tx, adminId, 'zz_nm', 'FACTORY', [await insertFactory(tx, 'ZZ6')]);
      return exec(tx, 'usp_User_SetFactories', { UserID: [sql.Int, id], FactoryIds: [sql.TVP, idListTable([])], ...actor(adminId) }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(err)).toContain(50400);
  });

  it('usp_User_SetPassword: ghi hash mới + nhật ký user.reset-password (không có hash trong Detail); không có → 50404', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const id = await insertUser(tx, 'zz_mk', 'VIEWER');
      const newHash = FAKE_HASH.replace('abc', 'xyz');
      await exec(tx, 'usp_User_SetPassword', { UserID: [sql.Int, id], PasswordHash: [sql.NVarChar(255), newHash], ...actor(adminId) });
      const stored = await new sql.Request(tx).input('id', sql.Int, id).query<{ PasswordHash: string }>('SELECT PasswordHash FROM dbo.sys_User WHERE UserID = @id');
      expect(stored.recordset[0].PasswordHash).toBe(newHash);
      expect(await auditRows(tx, String(id))).toEqual([{ UserID: adminId, Action: 'user.reset-password', Result: 'SUCCESS', Detail: null }]);
    });
    const err = await withRollback(pool, async (tx) =>
      exec(tx, 'usp_User_SetPassword', { UserID: [sql.Int, -1], PasswordHash: [sql.NVarChar(255), FAKE_HASH], ...actor(await insertUser(tx, 'zz_admin', 'ADMIN')) }).catch((e: unknown) => e),
    );
    expect(sqlNumbers(err)).toContain(50404);
  });

  it('usp_User_Delete: chưa có dữ liệu → xóa cả nhà máy gán, nhật ký user.delete, tập kết quả rỗng', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const id = await createUser(tx, adminId, 'zz_xoa', 'FACTORY', [await insertFactory(tx, 'ZZ7')]);
      const r = await exec<{ Kind: string; RowCount: number }>(tx, 'usp_User_Delete', { UserID: [sql.Int, id], ...actor(adminId) });
      expect(r.recordset).toEqual([]);
      const left = await new sql.Request(tx)
        .input('id', sql.Int, id)
        .query<{ u: number; f: number }>('SELECT (SELECT COUNT(*) FROM dbo.sys_User WHERE UserID = @id) AS u, (SELECT COUNT(*) FROM dbo.sys_User_Factory WHERE UserID = @id) AS f');
      expect(left.recordset[0]).toEqual({ u: 0, f: 0 });
      expect((await auditRows(tx, String(id))).map((a) => a.Action)).toEqual(['user.create', 'user.delete']);
    });
  });

  it('usp_User_Delete: tài khoản đã có nhật ký (đã đăng nhập) → trả AUDIT_LOG + số dòng, KHÔNG xóa (plan D1)', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      const id = await insertUser(tx, 'zz_dadung', 'VIEWER');
      await exec(tx, 'usp_Audit_Write', {
        UserID: [sql.Int, id],
        Username: [sql.NVarChar(50), 'zz_dadung'],
        Action: [sql.NVarChar(50), 'auth.login'],
        Result: [sql.NVarChar(10), 'SUCCESS'],
      });
      const r = await exec<{ Kind: string; RowCount: number }>(tx, 'usp_User_Delete', { UserID: [sql.Int, id], ...actor(adminId) });
      expect(r.recordset).toEqual([{ Kind: 'AUDIT_LOG', RowCount: 1 }]);
      expect(Object.keys(USER_DATA_KIND_LABELS)).toContain(r.recordset[0].Kind);
      const still = await new sql.Request(tx).input('id', sql.Int, id).query<{ n: number }>('SELECT COUNT(*) AS n FROM dbo.sys_User WHERE UserID = @id');
      expect(still.recordset[0].n).toBe(1);
    });
  });

  it('usp_Role_List: 4 vai trò khởi tạo, ADMIN đầu tiên, có UserCount; usp_Factory_List: @OnlyUserID chỉ trả nhà máy gán', async () => {
    await withRollback(pool, async (tx) => {
      const id = await insertUser(tx, 'zz_dem', 'VIEWER');
      // Từ bước 14 (F01c) usp_Role_List trả HAI tập: TotalItems, rồi các dòng của trang.
      const roleSets = (await exec<RoleRow>(tx, 'usp_Role_List', {})).recordsets as unknown as [unknown, RoleRow[]];
      const roles = roleSets[1].map(toRoleSummary);
      expect(roles[0]).toMatchObject({ roleCode: 'ADMIN', isSystem: true });
      expect(roles.map((r) => r.roleCode)).toEqual(expect.arrayContaining(['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER']));
      expect(roles.find((r) => r.roleCode === 'VIEWER')!.userCount).toBeGreaterThanOrEqual(1);

      const [f1] = [await insertFactory(tx, 'ZZA'), await insertFactory(tx, 'ZZB')];
      await new sql.Request(tx).input('u', sql.Int, id).input('f', sql.Int, f1).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
      const r = await exec(tx, 'usp_Factory_List', { OnlyUserID: [sql.Int, id] });
      const sets = r.recordsets as unknown as [{ TotalItems: number }[], { FactoryID: number }[]];
      expect(sets[0][0].TotalItems).toBe(1);
      expect(sets[1].map((x) => x.FactoryID)).toEqual([f1]);
    });
  });
});
