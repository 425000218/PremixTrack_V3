// test:db cho SP vai trò của F01c (bước 14) trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK.
// SP lỗi (THROW) tự ROLLBACK cả transaction ngoài, nên mỗi ca lỗi chạy trong một withRollback riêng.
// TVP dựng bằng chính permissionCodeTable của repository để kiểm luôn dạng kiểu dbo.PermissionCodeList. Dữ liệu ảo (BR-30).
// Tên ca chứa mã AC (D4).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { permissionCodeTable, toRoleSummary, type RoleRow } from '../../src/modules/auth/repositories/sql-role.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2';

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

const actor = (id: number): Inputs => ({
  ActorUserID: [sql.Int, id],
  ActorUsername: [sql.NVarChar(50), 'zz_actor'],
  IpAddress: [sql.NVarChar(45), '192.0.2.9'],
});

interface RoleArgs {
  code?: string;
  name?: string;
  description?: string | null;
  scope?: string;
  permissions?: string[];
}

function roleInputs(actorId: number, a: RoleArgs, withCode = true): Inputs {
  return {
    ...(withCode ? { RoleCode: [sql.NVarChar(30), a.code ?? 'ZZ_ROLE'] as Inputs[string] } : {}),
    RoleName: [sql.NVarChar(100), a.name ?? 'ZZ vai trò thử'],
    Description: [sql.NVarChar(250), a.description ?? null],
    FactoryScope: [sql.NVarChar(10), a.scope ?? 'ALL'],
    Permissions: [sql.TVP, permissionCodeTable(a.permissions ?? ['dashboard.view', 'position.view'])],
    ...actor(actorId),
  };
}

const createRole = (tx: Transaction, actorId: number, a: RoleArgs = {}) => exec(tx, 'usp_Role_Create', roleInputs(actorId, a));
const updateRole = (tx: Transaction, actorId: number, a: RoleArgs = {}) => exec(tx, 'usp_Role_Update', roleInputs(actorId, a));

async function getRole(tx: Transaction, code: string) {
  const r = await exec<RoleRow>(tx, 'usp_Role_Get', { RoleCode: [sql.NVarChar(30), code] });
  return r.recordset[0] ? toRoleSummary(r.recordset[0]) : null;
}

async function auditOf(tx: Transaction, code: string) {
  return (
    await new sql.Request(tx)
      .input('k', sql.NVarChar(100), code)
      .query<{ UserID: number; Action: string; Result: string; Detail: string | null }>(
        `SELECT UserID, Action, Result, Detail FROM dbo.sys_Audit_Log WHERE EntityType = N'sys_Role' AND EntityKey = @k ORDER BY AuditID`,
      )
  ).recordset;
}

describe.skipIf(!dbConfigured)('stored procedure vai trò F01c trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 5 SP vai trò, usp_Audit_List và kiểu dbo.PermissionCodeList của bước 14', async () => {
    const r = await pool
      .request()
      .query<{ name: string }>(`SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]Role[_]%' OR name = N'usp_Audit_List' ORDER BY name COLLATE Latin1_General_BIN`);
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_Audit_List', 'usp_Role_Create', 'usp_Role_Delete', 'usp_Role_Get', 'usp_Role_List', 'usp_Role_Update']);
    const t = await pool
      .request()
      .query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.table_types WHERE name = N'PermissionCodeList' AND SCHEMA_NAME(schema_id) = N'dbo'`);
    expect(t.recordset[0].n).toBe(1);
  });

  it('AC-ADM-04.1: usp_Role_Create ghi vai trò, quyền, nhật ký role.create (BR-53 added/removed) cùng transaction', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { description: 'Mô tả thử', scope: 'ASSIGNED', permissions: ['position.view', 'dashboard.view'] });
      expect(await getRole(tx, 'ZZ_ROLE')).toMatchObject({
        roleCode: 'ZZ_ROLE',
        roleName: 'ZZ vai trò thử',
        description: 'Mô tả thử',
        factoryScope: 'ASSIGNED',
        isSystem: false,
        permissions: ['dashboard.view', 'position.view'],
        userCount: 0,
      });
      const audit = await auditOf(tx, 'ZZ_ROLE');
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ UserID: adminId, Action: 'role.create', Result: 'SUCCESS' });
      expect(JSON.parse(audit[0].Detail!)).toEqual({ added: ['dashboard.view', 'position.view'], removed: [] });
    });
  });

  it('AC-ADM-04.1: danh mục đủ 31 mã quyền vẫn nằm trong 1000 ký tự của Detail', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { permissions: [...PERMISSIONS] });
      const audit = await auditOf(tx, 'ZZ_ROLE');
      expect(audit[0].Detail!.length).toBeLessThanOrEqual(1000);
      expect(JSON.parse(audit[0].Detail!).added).toHaveLength(PERMISSIONS.length);
    });
  });

  it.each([
    ['mã bắt đầu bằng số', { code: '1ABC' }],
    ['mã chữ thường', { code: 'abc' }],
    ['mã quá ngắn', { code: 'A' }],
    ['mã có dấu gạch ngang', { code: 'AB-CD' }],
    ['tên rỗng', { name: '   ' }],
    ['phạm vi lạ', { scope: 'SOME' }],
    ['mã quyền sai dạng (chữ hoa)', { permissions: ['Dashboard.View'] }],
    ['mã quyền có dấu cách', { permissions: ['dash board'] }],
  ])('AC-ADM-04.3: usp_Role_Create %s → 50400', async (_name, args) => {
    const err = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return createRole(tx, adminId, args).catch((e: unknown) => e);
    });
    expect(sqlNumbers(err)).toContain(50400);
  });

  it('AC-ADM-04.3: usp_Role_Create trùng mã → 50409; trùng tên (không phân biệt hoa thường) → 50409', async () => {
    const dupCode = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return createRole(tx, adminId, { code: 'PLANNER', name: 'ZZ tên khác' }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(dupCode)).toContain(50409);
    const dupName = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { code: 'ZZ_A', name: 'ZZ tên trùng' });
      return createRole(tx, adminId, { code: 'ZZ_B', name: 'zz TÊN TRÙNG' }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(dupName)).toContain(50409);
  });

  it('AC-ADM-04.2: usp_Role_Update đổi tên, mô tả, phạm vi, quyền; nhật ký role.update chỉ ghi quyền thêm, bớt (BR-53)', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { permissions: ['dashboard.view', 'position.view'] });
      const userId = await insertUser(tx, 'zz_member', 'ZZ_ROLE');
      await updateRole(tx, adminId, { name: 'ZZ tên mới', description: 'Mô tả mới', scope: 'ALL', permissions: ['position.view', 'block.view'] });
      expect(await getRole(tx, 'ZZ_ROLE')).toMatchObject({
        roleName: 'ZZ tên mới',
        description: 'Mô tả mới',
        factoryScope: 'ALL',
        permissions: ['position.view', 'block.view'].sort((a, b) => PERMISSIONS.indexOf(a as never) - PERMISSIONS.indexOf(b as never)),
        userCount: 1,
      });
      // A6: quyền của người dùng thuộc vai trò đọc từ CSDL ở request kế tiếp (usp_Auth_GetCurrentUser).
      const me = await exec<{ Permissions: string | null }>(tx, 'usp_Auth_GetCurrentUser', { UserID: [sql.Int, userId] });
      expect(me.recordset[0].Permissions!.split(',').sort()).toEqual(['block.view', 'position.view']);
      const audit = await auditOf(tx, 'ZZ_ROLE');
      expect(audit.map((a) => a.Action)).toEqual(['role.create', 'role.update']);
      expect(JSON.parse(audit[1].Detail!)).toEqual({ added: ['block.view'], removed: ['dashboard.view'] });
      expect(audit[1]).toMatchObject({ UserID: adminId, Result: 'SUCCESS' });
    });
  });

  it('AC-ADM-04.2: usp_Role_Update bỏ hết quyền → added rỗng, removed đủ; giữ tên cũ của chính vai trò không báo trùng', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { permissions: ['dashboard.view', 'position.view'] });
      await updateRole(tx, adminId, { permissions: [] });
      expect((await getRole(tx, 'ZZ_ROLE'))!.permissions).toEqual([]);
      const audit = await auditOf(tx, 'ZZ_ROLE');
      expect(JSON.parse(audit[1].Detail!)).toEqual({ added: [], removed: ['dashboard.view', 'position.view'] });
    });
  });

  it('AC-ADM-04.3: usp_Role_Update trùng tên vai trò khác → 50409; tên rỗng, phạm vi lạ, mã quyền sai dạng → 50400', async () => {
    const dup = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { code: 'ZZ_A', name: 'ZZ vai A' });
      await createRole(tx, adminId, { code: 'ZZ_B', name: 'ZZ vai B' });
      return updateRole(tx, adminId, { code: 'ZZ_B', name: 'ZZ vai A' }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(dup)).toContain(50409);
    for (const bad of [{ name: '' }, { scope: 'X' }, { permissions: ['A B'] }]) {
      const err = await withRollback(pool, async (tx) => {
        const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
        await createRole(tx, adminId);
        return updateRole(tx, adminId, bad).catch((e: unknown) => e);
      });
      expect(sqlNumbers(err)).toContain(50400);
    }
  });

  it('AC-ADM-04.4: sửa hoặc xóa ADMIN → 50403 (A4); vai trò không có → 50404', async () => {
    const edit = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return updateRole(tx, adminId, { code: 'ADMIN', name: 'Quản trị', scope: 'ALL', permissions: [] }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(edit)).toContain(50403);
    const del = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return exec(tx, 'usp_Role_Delete', { RoleCode: [sql.NVarChar(30), 'ADMIN'], ...actor(adminId) }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(del)).toContain(50403);
    const missingEdit = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return updateRole(tx, adminId, { code: 'ZZ_KHONG_CO' }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(missingEdit)).toContain(50404);
    const missingDel = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      return exec(tx, 'usp_Role_Delete', { RoleCode: [sql.NVarChar(30), 'ZZ_KHONG_CO'], ...actor(adminId) }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(missingDel)).toContain(50404);
  });

  it('A3: usp_Role_Update đổi sang ASSIGNED khi còn tài khoản chưa gán nhà máy → 50400 nêu tên; đã gán thì được', async () => {
    const err = await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { scope: 'ALL' });
      await insertUser(tx, 'zz_khong_nha_may', 'ZZ_ROLE');
      return updateRole(tx, adminId, { scope: 'ASSIGNED' }).catch((e: unknown) => e);
    });
    expect(sqlNumbers(err)).toContain(50400);
    expect((err as Error).message).toContain('zz_khong_nha_may');

    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { scope: 'ALL' });
      const member = await insertUser(tx, 'zz_co_nha_may', 'ZZ_ROLE');
      const f = await insertFactory(tx, 'ZZR1');
      await new sql.Request(tx).input('u', sql.Int, member).input('f', sql.Int, f).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
      await updateRole(tx, adminId, { scope: 'ASSIGNED' });
      expect((await getRole(tx, 'ZZ_ROLE'))!.factoryScope).toBe('ASSIGNED');
    });
  });

  it('AC-ADM-04.5: usp_Role_Delete khi còn người dùng không xóa, trả UserCount; không ghi nhật ký role.delete', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId);
      await insertUser(tx, 'zz_m1', 'ZZ_ROLE');
      await insertUser(tx, 'zz_m2', 'ZZ_ROLE');
      const r = await exec<{ UserCount: number }>(tx, 'usp_Role_Delete', { RoleCode: [sql.NVarChar(30), 'ZZ_ROLE'], ...actor(adminId) });
      expect(r.recordset).toEqual([{ UserCount: 2 }]);
      expect(await getRole(tx, 'ZZ_ROLE')).toMatchObject({ userCount: 2 });
      expect((await auditOf(tx, 'ZZ_ROLE')).map((a) => a.Action)).toEqual(['role.create']);
    });
  });

  it('AC-ADM-04.5: usp_Role_Delete khi không còn người dùng xóa vai trò, dòng quyền xóa theo, nhật ký role.delete (BR-53)', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { permissions: ['dashboard.view', 'block.view'] });
      const r = await exec(tx, 'usp_Role_Delete', { RoleCode: [sql.NVarChar(30), 'ZZ_ROLE'], ...actor(adminId) });
      expect(r.recordset ?? []).toHaveLength(0);
      expect(await getRole(tx, 'ZZ_ROLE')).toBeNull();
      const perms = await new sql.Request(tx).query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.sys_Role_Permission WHERE RoleCode = N'ZZ_ROLE'`);
      expect(perms.recordset[0].n).toBe(0);
      const audit = await auditOf(tx, 'ZZ_ROLE');
      expect(audit.map((a) => a.Action)).toEqual(['role.create', 'role.delete']);
      expect(JSON.parse(audit[1].Detail!)).toEqual({ added: [], removed: ['block.view', 'dashboard.view'] });
    });
  });

  it('usp_Role_List: hai tập (tổng, trang); lọc phạm vi; tìm thoát ký tự %, _; sắp xếp userCount; OFFSET; mặc định ADMIN đầu', async () => {
    await withRollback(pool, async (tx) => {
      const adminId = await insertUser(tx, 'zz_admin', 'ADMIN');
      await createRole(tx, adminId, { code: 'ZZ_L_A', name: 'ZZ lọc a%', scope: 'ALL' });
      await createRole(tx, adminId, { code: 'ZZ_L_B', name: 'ZZ lọc b', scope: 'ASSIGNED' });
      await insertUser(tx, 'zz_l1', 'ZZ_L_B');
      await insertUser(tx, 'zz_l2', 'ZZ_L_B');
      const list = async (inputs: Inputs) => {
        const r = await exec<RoleRow>(tx, 'usp_Role_List', inputs);
        const sets = r.recordsets as unknown as [{ TotalItems: number }[], RoleRow[]];
        return { total: sets[0][0].TotalItems, codes: sets[1].map((x) => x.RoleCode) };
      };
      const search = (s: string): Inputs => ({ Search: [sql.NVarChar(100), s] });
      expect(await list(search('ZZ_L_'))).toEqual({ total: 2, codes: ['ZZ_L_A', 'ZZ_L_B'] });
      expect(await list(search('a%'))).toEqual({ total: 1, codes: ['ZZ_L_A'] });
      expect(await list({ ...search('ZZ_L_'), FactoryScope: [sql.NVarChar(10), 'ASSIGNED'] })).toEqual({ total: 1, codes: ['ZZ_L_B'] });
      expect(await list({ ...search('ZZ_L_'), SortColumn: [sql.NVarChar(20), 'userCount'], SortDesc: [sql.Bit, true] })).toEqual({
        total: 2,
        codes: ['ZZ_L_B', 'ZZ_L_A'],
      });
      expect(await list({ ...search('ZZ_L_'), Offset: [sql.Int, 1], Limit: [sql.Int, 1] })).toEqual({ total: 2, codes: ['ZZ_L_B'] });
      expect((await list({})).codes[0]).toBe('ADMIN');
    });
  });
});
