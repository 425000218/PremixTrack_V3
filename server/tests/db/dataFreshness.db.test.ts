// test:db cho usp_DataFreshness_Get (BR-48) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK.
// Ngày thử 2999-12-31 (sau mọi ngày thật) nên đúng cả khi bảng đã có dữ liệu.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

async function insertBatch(tx: Transaction, userId: number, type: string, snapshot: string) {
  await new sql.Request(tx)
    .input('type', sql.NVarChar(12), type).input('snap', sql.Date, snapshot).input('u', sql.Int, userId)
    .query(`INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) VALUES (@type, @snap, N'zz_freshness.xlsx', @u)`);
}

async function insertUser(tx: Transaction): Promise<number> {
  const r = await tx.request().query<{ ID: number }>(`INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_fresh_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử', N'VIEWER')`);
  return r.recordset[0].ID;
}

async function run(tx: Transaction) {
  const rows = (await new sql.Request(tx).execute('dbo.usp_DataFreshness_Get')).recordset as { LatestSnapshotDate: Date | null; StaleDataDays: number }[];
  return rows;
}

describe.skipIf(!dbConfigured)('usp_DataFreshness_Get (BR-48)', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('trả đúng một dòng, có StaleDataDays đúng giá trị cfg_System', async () => {
    await withRollback(pool, async (tx) => {
      const rows = await run(tx);
      expect(rows).toHaveLength(1);
      const cfg = (await tx.request().query<{ n: number }>('SELECT StaleDataDays AS n FROM dbo.cfg_System WHERE ConfigID = 1')).recordset[0].n;
      expect(Number(rows[0].StaleDataDays)).toBe(cfg);
    });
  });

  it('ngày chốt mới nhất = ngày lớn nhất trong bộ 5 file', async () => {
    await withRollback(pool, async (tx) => {
      const user = await insertUser(tx);
      for (const type of ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']) {
        await insertBatch(tx, user, type, '2999-12-30');
      }
      await insertBatch(tx, user, 'POR', '2999-12-31');
      expect((await run(tx))[0].LatestSnapshotDate?.toISOString().slice(0, 10)).toBe('2999-12-31');
    });
  });

  it('nạp Master không tính vào ngày chốt (kể cả ngày lớn hơn)', async () => {
    await withRollback(pool, async (tx) => {
      const user = await insertUser(tx);
      await insertBatch(tx, user, 'TRANSFER', '2999-12-30');
      await insertBatch(tx, user, 'MASTER', '2999-12-31');
      expect((await run(tx))[0].LatestSnapshotDate?.toISOString().slice(0, 10)).toBe('2999-12-30');
    });
  });
});
