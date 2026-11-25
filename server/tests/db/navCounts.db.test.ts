// test:db cho usp_Nav_Counts (B7, AC-LAY-09.x) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK.
// SP chỉ đọc. Số đếm của dữ liệu thật không biết trước, nên mỗi ca so với số đếm trước khi chèn (chênh lệch đúng bằng số dòng thử).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Counts = { SentPurchaseRequests: number | null; SentTransferRequests: number | null };

async function counts(tx: Transaction, onlyUserId: number | null, purchase = true, transfer = true): Promise<Counts> {
  const r = await new sql.Request(tx)
    .input('OnlyUserID', sql.Int, onlyUserId)
    .input('IncludePurchaseRequests', sql.Bit, purchase)
    .input('IncludeTransferRequests', sql.Bit, transfer)
    .execute('dbo.usp_Nav_Counts');
  return r.recordset[0] as Counts;
}

async function insertUser(tx: Transaction, username: string): Promise<number> {
  const r = await tx.request().input('u', sql.NVarChar(50), username).query<{ ID: number }>(`INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (@u, N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử', N'FACTORY')`);
  return r.recordset[0].ID;
}

async function pickFactories(tx: Transaction): Promise<[number, number, number]> {
  const rows = (await tx.request().query<{ FactoryID: number }>('SELECT TOP (3) FactoryID FROM dbo.dim_Factory ORDER BY FactoryID')).recordset;
  return [rows[0].FactoryID, rows[1].FactoryID, rows[2].FactoryID];
}

describe.skipIf(!dbConfigured)('usp_Nav_Counts (B7)', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('AC-LAY-09.2: cờ Include = 0 thì cột tương ứng trả NULL, cờ = 1 trả số ≥ 0', async () => {
    await withRollback(pool, async (tx) => {
      const none = await counts(tx, null, false, false);
      expect(none).toEqual({ SentPurchaseRequests: null, SentTransferRequests: null });
      const onlyPurchase = await counts(tx, null, true, false);
      expect(Number(onlyPurchase.SentPurchaseRequests)).toBeGreaterThanOrEqual(0);
      expect(onlyPurchase.SentTransferRequests).toBeNull();
    });
  });

  it('AC-LAY-09.3: người gán một nhà máy chỉ đếm đề nghị mua ở nhà máy đó, đề nghị điều chuyển có nhà máy cho HOẶC nhận là nhà máy gán; NULL đếm tất cả', async () => {
    await withRollback(pool, async (tx) => {
      const [fa, fb, fc] = await pickFactories(tx);
      const admin = (await tx.request().query<{ ID: number }>('SELECT TOP (1) UserID AS ID FROM dbo.sys_User ORDER BY UserID')).recordset[0].ID;
      const material = (await tx.request().query<{ ID: number }>('SELECT TOP (1) MaterialID AS ID FROM dbo.dim_Material ORDER BY MaterialID')).recordset[0].ID;
      const user = await insertUser(tx, 'zz_nav_user');
      await tx.request().input('u', sql.Int, user).input('f', sql.Int, fa).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
      const scopedBefore = await counts(tx, user);
      const allBefore = await counts(tx, null);

      // Đề nghị mua: 2 SENT ở nhà máy gán (fa), 1 SENT ở fb (ngoài phạm vi), 1 MATCHED ở fa (không tính vì không còn SENT).
      const purchases: [number, string, string | null][] = [[fa, 'SENT', null], [fa, 'SENT', null], [fb, 'SENT', null], [fa, 'MATCHED', 'PO-ZZ-NAV']];
      let n = 0;
      for (const [factory, status, po] of purchases) {
        await tx.request()
          .input('code', sql.NVarChar(30), `ZZNAV-PR-${n++}`).input('f', sql.Int, factory).input('m', sql.Int, material)
          .input('st', sql.NVarChar(10), status).input('po', sql.NVarChar(30), po).input('by', sql.Int, admin)
          .query(`INSERT INTO dbo.fact_Purchase_Request (RequestCode, RequestDate, FactoryID, MaterialID, RequestedQtyKg, NeedByDate, RequestStatus, MatchedPONumber, CreatedBy)
                  VALUES (@code, CAST(SYSUTCDATETIME() AS DATE), @f, @m, 1000, CAST(SYSUTCDATETIME() AS DATE), @st, @po, @by)`);
      }
      // Đề nghị điều chuyển: fa→fb SENT (tính, nhà máy cho là fa), fb→fa SENT (tính, nhà máy nhận là fa), fb→fc SENT (ngoài phạm vi), fa→fb MATCHED (không tính).
      const transfers: [number, number, string, string | null][] = [[fa, fb, 'SENT', null], [fb, fa, 'SENT', null], [fb, fc, 'SENT', null], [fa, fb, 'MATCHED', 'TO-ZZ-NAV']];
      for (const [from, to, status, to_no] of transfers) {
        await tx.request()
          .input('code', sql.NVarChar(30), `ZZNAV-TR-${n++}`).input('from', sql.Int, from).input('to', sql.Int, to).input('m', sql.Int, material)
          .input('st', sql.NVarChar(10), status).input('no', sql.NVarChar(30), to_no).input('by', sql.Int, admin)
          .query(`INSERT INTO dbo.fact_Transfer_Request (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, RequestStatus, MatchedTransferNumber, CreatedBy)
                  VALUES (@code, CAST(SYSUTCDATETIME() AS DATE), @from, @to, @m, 1000, CAST(SYSUTCDATETIME() AS DATE), @st, @no, @by)`);
      }

      const scoped = await counts(tx, user);
      expect(Number(scoped.SentPurchaseRequests) - Number(scopedBefore.SentPurchaseRequests)).toBe(2);
      expect(Number(scoped.SentTransferRequests) - Number(scopedBefore.SentTransferRequests)).toBe(2);
      const all = await counts(tx, null);
      expect(Number(all.SentPurchaseRequests) - Number(allBefore.SentPurchaseRequests)).toBe(3);
      expect(Number(all.SentTransferRequests) - Number(allBefore.SentTransferRequests)).toBe(3);
    });
  });
});
