// test:db cho SP module TO (plan TASK-TO) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK.
// Số TO thử bắt đầu bằng "ZZTO", nguyên liệu và nhà máy có mã "ZZ", nên đúng cả khi bảng đã có dữ liệu thật.
// Cặp kiểm: điều kiện "đang đi đường" của SP khớp hàm domain lineDisplayStatus (BR-43) trên cùng ngày chốt SP trả về.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lineDisplayStatus } from '../../src/modules/transfer/domain/transferStatus.js';
import { TRANSFER_SORT_COLUMNS } from '../../src/modules/transfer/ports.js';
import { toTransferLine, type TransferRow as TransferLineRow } from '../../src/modules/transfer/repositories/sql-transfer.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;

async function exec(tx: Transaction, procedure: string, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute(`dbo.${procedure}`);
}

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

/** Hai nhà máy, hai nguyên liệu, một người dùng gán nhà máy thứ hai, một lần nạp TRANSFER ngày 2026-10-05 và năm dòng TO. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ11', N'ZZ Vitamin TO', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ12', N'ZZ Khoáng TO', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZT1', N'ZZTK1', N'ZZ TO NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZT2', N'ZZTK2', N'ZZ TO NM 2', N'NORTH')`);
  const f3 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZT3', N'ZZTK3', N'ZZ TO NM 3', N'NORTH')`);
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_to_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử TO', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, f2).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '2026-10-05', N'zz_TransferOrderInquiry.xlsx', ${userId})`);
  const row = (no: string, mat: number, from: number, to: number, status: string, shipped: string | null, received: string | null) =>
    new sql.Request(tx)
      .input('no', sql.NVarChar(30), no).input('mat', sql.Int, mat).input('from', sql.Int, from).input('to', sql.Int, to)
      .input('st', sql.NVarChar(10), status).input('sd', sql.Date, shipped).input('rd', sql.Date, received).input('b', sql.Int, batchId)
      .query(`INSERT INTO dbo.fact_Internal_Transfer (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate, TransferQtyKg, ShippedQtyKg, ReceivedQtyKg, PostedQtyKg, BatchID)
              VALUES (@no, @mat, @from, @to, @st, @sd, @rd, 1000, 500, 0, 0, @b)`);
  await row('ZZTO-001', m1, f1, f2, 'Shipped', '2026-09-28', null);
  await row('ZZTO-001', m2, f1, f2, 'Shipped', '2026-10-03', null);
  await row('ZZTO-002', m1, f1, f2, 'Received', '2026-10-01', '2026-10-02');
  await row('ZZTO-003', m2, f2, f1, 'Created', null, null);
  await row('ZZTO-004', m2, f2, f1, 'Received', '2026-10-03', '2026-10-06');
  // ZZTO-005 không chạm NM 2: tài khoản gán NM 2 không được thấy.
  await row('ZZTO-005', m1, f3, f1, 'Created', null, null);
  return { f1, f2, f3, userId };
}

const search = (extra: Inputs = {}): Inputs => ({ Search: [sql.NVarChar(100), 'ZZTO'], ...extra });

describe.skipIf(!dbConfigured)('stored procedure module TO trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 2 SP của module TO', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Transfer_List', N'usp_Transfer_GetByNumber') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_Transfer_GetByNumber', 'usp_Transfer_List']);
  });

  it('danh sách: đủ 6 dòng ZZ, trả ngày chốt và ngưỡng đi lâu (cấu hình mặc định 7)', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, 'usp_Transfer_List', search());
    const [head, rows] = r.recordsets as unknown as [{ TotalItems: number; SnapshotDate: Date | null; TransitAlertDays: number }[], unknown[]];
    expect(head[0].TotalItems).toBe(6);
    expect(rows).toHaveLength(6);
    expect(Number(head[0].TransitAlertDays)).toBeGreaterThanOrEqual(1);
  }));

  it('lọc đang đi đường khớp hàm domain BR-43 trên cùng ngày chốt SP trả về', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const all = await exec(tx, 'usp_Transfer_List', search());
    const [head, allRows] = all.recordsets as unknown as [{ SnapshotDate: Date }[], TransferLineRow[]];
    const snapshot = head[0].SnapshotDate.toISOString().slice(0, 10);
    const expected = (allRows as TransferLineRow[])
      .map(toTransferLine)
      .filter((l) => lineDisplayStatus(l, snapshot) === 'IN_TRANSIT')
      .map((l) => `${l.transferNumber}/${l.materialCode}`)
      .sort();
    const transit = await exec(tx, 'usp_Transfer_List', search({ InTransitOnly: [sql.Bit, 1] }));
    const [, rows] = transit.recordsets as unknown as [unknown, TransferLineRow[]];
    const actual = (rows as TransferLineRow[]).map((r) => `${r.TransferNumber}/${r.MaterialCode}`).sort();
    expect(actual).toEqual(expected);
  }));

  it('phạm vi nhà máy: tài khoản gán NM 2 chỉ thấy TO chạm NM 2', () => withRollback(pool, async (tx) => {
    const { userId } = await seed(tx);
    const r = await exec(tx, 'usp_Transfer_List', search({ OnlyUserID: [sql.Int, userId] }));
    const [, rows] = r.recordsets as unknown as [unknown, TransferLineRow[]];
    // Có 6 dòng ZZ; chỉ 5 dòng chạm NM 2 (ZZTO-005 đi NM 3 → NM 1 bị loại).
    const [head] = r.recordsets as unknown as [{ TotalItems: number }[], unknown[]];
    expect(head[0].TotalItems).toBe(5);
    expect((rows as TransferLineRow[]).every((x) => x.ToFactoryCode === 'ZZT2' || x.FromFactoryCode === 'ZZT2')).toBe(true);
  }));

  it.each(TRANSFER_SORT_COLUMNS)('sắp xếp theo %s không lỗi, cả hai chiều', (column) => withRollback(pool, async (tx) => {
    await seed(tx);
    for (const desc of [0, 1]) {
      const r = await exec(tx, 'usp_Transfer_List', search({ SortColumn: [sql.NVarChar(20), column], SortDesc: [sql.Bit, desc] }));
      const [, rows] = r.recordsets as unknown as [unknown, unknown[]];
      expect(rows).toHaveLength(6);
    }
  }));

  it('phân trang: Offset/Limit cắt đúng, TotalItems không đổi', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, 'usp_Transfer_List', search({ Offset: [sql.Int, 4], Limit: [sql.Int, 2] }));
    const [head, rows] = r.recordsets as unknown as [{ TotalItems: number }[], unknown[]];
    expect(head[0].TotalItems).toBe(6);
    expect(rows).toHaveLength(2);
  }));

  it('chi tiết: đúng các dòng của số TO; số không có → tập dòng rỗng', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const one = await exec(tx, 'usp_Transfer_GetByNumber', { TransferNumber: [sql.NVarChar(30), 'ZZTO-001'] });
    const [, rows] = one.recordsets as unknown as [unknown, TransferLineRow[]];
    expect((rows as TransferLineRow[]).map((x) => x.MaterialCode).sort()).toEqual(['ZZ11', 'ZZ12']);
    const none = await exec(tx, 'usp_Transfer_GetByNumber', { TransferNumber: [sql.NVarChar(30), 'ZZTO-999'] });
    const [, empty] = none.recordsets as unknown as [unknown, unknown[]];
    expect(empty).toHaveLength(0);
  }));
});
