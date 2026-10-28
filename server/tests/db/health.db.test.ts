// test:db cho dbo.usp_System_Health trên PremixTrack_V3 (G8): SP chỉ đọc nên không ghi gì; vẫn chạy trong withRollback cho đồng nhất.
// Chạy bằng login ứng dụng (DB_USER) để chứng minh SP đọc được với quyền EXECUTE, không cần thêm quyền; mặc định dùng login test.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sql, { type ConnectionPool } from 'mssql';
import { connect, dbConfig, dbConfigured, withRollback } from './dbSandbox.js';

describe.skipIf(!dbConfigured)('stored procedure usp_System_Health trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('SP có trong CSDL', async () => {
    const r = await pool.request().query<{ name: string }>(`SELECT name FROM sys.procedures WHERE name = N'usp_System_Health'`);
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_System_Health']);
  });

  it('trả đúng MỘT dòng, đúng hai cột DbName và CompatibilityLevel; CompatibilityLevel = 150 (G10)', () =>
    withRollback(pool, async (tx) => {
      const r = await new sql.Request(tx).execute<{ DbName: string; CompatibilityLevel: number }>('dbo.usp_System_Health');
      expect(r.recordset).toHaveLength(1);
      expect(Object.keys(r.recordset[0]).sort()).toEqual(['CompatibilityLevel', 'DbName']);
      expect(r.recordset[0].DbName).toBe(dbConfig.name);
      expect(r.recordset[0].CompatibilityLevel).toBe(150);
    }));

  it('login ứng dụng (chỉ EXECUTE) gọi được SP, không cần quyền đọc sys.databases', async () => {
    const appPool = await connect(dbConfig.user, dbConfig.password);
    try {
      const r = await appPool.request().execute<{ DbName: string; CompatibilityLevel: number }>('dbo.usp_System_Health');
      expect(r.recordset[0]).toEqual({ DbName: dbConfig.name, CompatibilityLevel: 150 });
    } finally {
      await appPool.close();
    }
  });
});
