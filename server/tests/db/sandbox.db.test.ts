// G8: test ghi CSDL chạy trong transaction rồi hoàn tác; ràng buộc của schema thật sự chặn dữ liệu sai.
// GV-03: login ứng dụng (DB_USER) chỉ EXECUTE SP, không đọc/ghi bảng trực tiếp.
import sql, { type ConnectionPool } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfig, dbConfigured, testUser, withRollback } from './dbSandbox.js';

const SQL_CHECK_OR_FK_VIOLATION = 547;
const SQL_PERMISSION_DENIED = 229;

describe.skipIf(!dbConfigured)('sandbox transaction trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  const roleCount = async (code: string) =>
    (await pool.request().input('c', sql.NVarChar(30), code).query<{ n: number }>('SELECT COUNT(*) AS n FROM dbo.sys_Role WHERE RoleCode = @c'))
      .recordset[0].n;

  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('ghi trong withRollback thấy được bên trong, không còn sau khi hoàn tác', async () => {
    const inside = await withRollback(pool, async (tx) => {
      await new sql.Request(tx)
        .input('c', sql.NVarChar(30), 'ZZ_TEST')
        .input('n', sql.NVarChar(100), 'Vai trò thử (sẽ hoàn tác)')
        .query('INSERT INTO dbo.sys_Role (RoleCode, RoleName) VALUES (@c, @n)');
      return (await new sql.Request(tx).query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.sys_Role WHERE RoleCode = 'ZZ_TEST'`))
        .recordset[0].n;
    });
    expect(inside).toBe(1);
    expect(await roleCount('ZZ_TEST')).toBe(0);
  });

  it('CHECK mã vai trò so nhị phân: chữ thường bị chặn dù collation không phân biệt hoa thường (Phụ lục B)', async () => {
    const err = await withRollback(pool, (tx) =>
      new sql.Request(tx).query(`INSERT INTO dbo.sys_Role (RoleCode, RoleName) VALUES (N'admin_x', N'thử')`),
    ).catch((e: { number?: number }) => e);
    expect((err as { number?: number }).number).toBe(SQL_CHECK_OR_FK_VIOLATION);
  });

  it('CHECK thứ tự ngưỡng cfg_System (BR-12): Critical ≥ Warning bị chặn', async () => {
    const err = await withRollback(pool, (tx) => new sql.Request(tx).query('UPDATE dbo.cfg_System SET CriticalDays = 20 WHERE ConfigID = 1')).catch(
      (e: { number?: number }) => e,
    );
    expect((err as { number?: number }).number).toBe(SQL_CHECK_OR_FK_VIOLATION);
  });

  it.skipIf(testUser === dbConfig.user)('login ứng dụng không đọc, ghi bảng trực tiếp (GV-03)', async () => {
    const app = await connect(dbConfig.user, dbConfig.password);
    try {
      const err = await app.request().query('SELECT TOP 1 * FROM dbo.dim_Factory').catch((e: { number?: number }) => e);
      expect((err as { number?: number }).number).toBe(SQL_PERMISSION_DENIED);
    } finally {
      await app.close();
    }
  });
});
