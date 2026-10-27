// test:db cho usp_Audit_List của F01c / M09 (bước 14) trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK.
// Dữ liệu thử dùng tiền tố hành động "zzaud." để tách khỏi nhật ký thật; bộ lọc hành động khớp phần đầu nên chỉ thấy dòng của ca này.
// Tên ca chứa mã AC (D4).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;

async function exec<T = Record<string, unknown>>(tx: Transaction, procedure: string, inputs: Inputs) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute<T>(`dbo.${procedure}`);
}

async function insertUser(tx: Transaction, username: string): Promise<number> {
  const r = await new sql.Request(tx)
    .input('u', sql.NVarChar(50), username)
    .query<{ UserID: number }>(
      `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID VALUES (@u, N'$2b$12$khongphaimatkhau', N'Tài khoản thử', N'VIEWER')`,
    );
  return r.recordset[0].UserID;
}

async function write(tx: Transaction, e: { userId: number | null; username: string; action: string; result?: string; entityType?: string; entityKey?: string; detail?: string | null }) {
  await exec(tx, 'usp_Audit_Write', {
    UserID: [sql.Int, e.userId],
    Username: [sql.NVarChar(50), e.username],
    Action: [sql.NVarChar(50), e.action],
    EntityType: [sql.NVarChar(50), e.entityType ?? null],
    EntityKey: [sql.NVarChar(100), e.entityKey ?? null],
    Result: [sql.NVarChar(10), e.result ?? 'SUCCESS'],
    Detail: [sql.NVarChar(1000), e.detail ?? null],
    IpAddress: [sql.NVarChar(45), '192.0.2.5'],
  });
}

interface AuditRow {
  AuditID: number;
  OccurredAt: Date;
  UserID: number | null;
  Username: string | null;
  Action: string;
  EntityType: string | null;
  EntityKey: string | null;
  Result: string;
  Detail: string | null;
  IpAddress: string | null;
}

async function list(tx: Transaction, inputs: Inputs) {
  const r = await exec<AuditRow>(tx, 'usp_Audit_List', { Action: [sql.NVarChar(50), 'zzaud'], ...inputs });
  const sets = r.recordsets as unknown as [{ TotalItems: number }[], AuditRow[]];
  return { total: sets[0][0].TotalItems, rows: sets[1] };
}

describe.skipIf(!dbConfigured)('usp_Audit_List trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('AC-ADM-03.1: hai tập (tổng, trang); đủ cột thời điểm, tài khoản, IP, hành động, đối tượng, kết quả, chi tiết; mới nhất trước', async () => {
    await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_a1');
      await write(tx, { userId: u, username: 'zz_a1', action: 'zzaud.first', entityType: 'sys_Role', entityKey: 'K1', detail: '{"added":["x"],"removed":[]}' });
      await write(tx, { userId: u, username: 'zz_a1', action: 'zzaud.second', result: 'FAILURE' });
      const r = await list(tx, {});
      expect(r.total).toBe(2);
      expect(r.rows.map((x) => x.Action)).toEqual(['zzaud.second', 'zzaud.first']);
      expect(r.rows[1]).toMatchObject({ UserID: u, Username: 'zz_a1', EntityType: 'sys_Role', EntityKey: 'K1', Result: 'SUCCESS', IpAddress: '192.0.2.5', Detail: '{"added":["x"],"removed":[]}' });
      expect(r.rows[1].OccurredAt).toBeInstanceOf(Date);
      expect(Object.keys(r.rows[0])).toEqual(['AuditID', 'OccurredAt', 'UserID', 'Username', 'Action', 'EntityType', 'EntityKey', 'Result', 'Detail', 'IpAddress']);
    });
  });

  it('AC-ADM-03.1: lọc người dùng, kết quả, đối tượng, tiền tố hành động', async () => {
    await withRollback(pool, async (tx) => {
      const a = await insertUser(tx, 'zz_a2');
      const b = await insertUser(tx, 'zz_b2');
      await write(tx, { userId: a, username: 'zz_a2', action: 'zzaud.user.create', entityType: 'sys_User' });
      await write(tx, { userId: b, username: 'zz_b2', action: 'zzaud.user.delete', entityType: 'sys_User', result: 'FAILURE' });
      await write(tx, { userId: b, username: 'zz_b2', action: 'zzaud.block.create', entityType: 'fact_Inventory_Block' });
      expect((await list(tx, { UserID: [sql.Int, b] })).total).toBe(2);
      expect((await list(tx, { Result: [sql.NVarChar(10), 'FAILURE'] })).rows.map((x) => x.Action)).toEqual(['zzaud.user.delete']);
      expect((await list(tx, { EntityType: [sql.NVarChar(50), 'fact_'] })).rows.map((x) => x.Action)).toEqual(['zzaud.block.create']);
      expect((await list(tx, { Action: [sql.NVarChar(50), 'zzaud.user'] })).total).toBe(2);
    });
  });

  it('AC-ADM-03.1: lọc khoảng thời điểm [từ, đến): trong khoảng thấy, ngoài khoảng không thấy', async () => {
    await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_a3');
      await write(tx, { userId: u, username: 'zz_a3', action: 'zzaud.time' });
      const now = (await new sql.Request(tx).query<{ t: Date }>(`SELECT SYSUTCDATETIME() AS t`)).recordset[0].t.getTime();
      const at = (ms: number) => new Date(now + ms);
      expect((await list(tx, { FromUtc: [sql.DateTime2(0), at(-3_600_000)], ToUtc: [sql.DateTime2(0), at(3_600_000)] })).total).toBe(1);
      expect((await list(tx, { FromUtc: [sql.DateTime2(0), at(3_600_000)] })).total).toBe(0);
      expect((await list(tx, { ToUtc: [sql.DateTime2(0), at(-3_600_000)] })).total).toBe(0);
    });
  });

  it('AC-ADM-03.1: tìm khớp tên đăng nhập, hành động, khóa đối tượng, chi tiết; thoát ký tự %, _, [', async () => {
    await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_a4');
      await write(tx, { userId: u, username: 'zz_a4', action: 'zzaud.search', entityKey: 'KEY-ZQ', detail: 'có 100% và a_b và [x]' });
      await write(tx, { userId: u, username: 'zz_a4', action: 'zzaud.other', detail: 'a-b có chữ x' });
      const search = async (s: string) => (await list(tx, { Search: [sql.NVarChar(100), s] })).rows.map((x) => x.Action);
      expect(await search('KEY-ZQ')).toEqual(['zzaud.search']);
      expect(await search('zz_a4')).toHaveLength(2);
      expect(await search('100%')).toEqual(['zzaud.search']);
      expect(await search('a_b')).toEqual(['zzaud.search']);
      expect(await search('[x]')).toEqual(['zzaud.search']);
      expect(await search('%')).toEqual(['zzaud.search']);
    });
  });

  it('AC-ADM-03.1: sắp xếp theo cột cho phép (hai chiều), cột lạ rơi về thời điểm; OFFSET/FETCH; Limit NULL = tất cả', async () => {
    await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_a5');
      for (const action of ['zzaud.b', 'zzaud.a', 'zzaud.c']) await write(tx, { userId: u, username: 'zz_a5', action });
      const actions = async (inputs: Inputs) => (await list(tx, inputs)).rows.map((x) => x.Action);
      expect(await actions({ SortColumn: [sql.NVarChar(20), 'action'], SortDesc: [sql.Bit, false] })).toEqual(['zzaud.a', 'zzaud.b', 'zzaud.c']);
      expect(await actions({ SortColumn: [sql.NVarChar(20), 'action'], SortDesc: [sql.Bit, true] })).toEqual(['zzaud.c', 'zzaud.b', 'zzaud.a']);
      expect(await actions({ SortColumn: [sql.NVarChar(20), 'khong_co'], SortDesc: [sql.Bit, false] })).toEqual(['zzaud.b', 'zzaud.a', 'zzaud.c']);
      const page = await list(tx, { SortColumn: [sql.NVarChar(20), 'action'], SortDesc: [sql.Bit, false], Offset: [sql.Int, 1], Limit: [sql.Int, 1] });
      expect(page).toMatchObject({ total: 3 });
      expect(page.rows.map((x) => x.Action)).toEqual(['zzaud.b']);
      expect(await actions({ Limit: [sql.Int, null] })).toHaveLength(3);
    });
  });

  it('AC-ADM-03.3: usp_Audit_List chỉ đọc — số dòng sys_Audit_Log không đổi sau khi gọi', async () => {
    await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_a6');
      await write(tx, { userId: u, username: 'zz_a6', action: 'zzaud.ro' });
      const count = async () => (await new sql.Request(tx).query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.sys_Audit_Log`)).recordset[0].n;
      const before = await count();
      await list(tx, {});
      await list(tx, { Search: [sql.NVarChar(100), 'a'] });
      expect(await count()).toBe(before);
    });
  });
});
