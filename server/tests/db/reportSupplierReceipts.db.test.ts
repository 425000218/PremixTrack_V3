// test:db cho usp_Report_SupplierReceipts (R2, M15 mục 4, US-RPT-02) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong
// transaction rồi ROLLBACK. Mã thử bắt đầu bằng "ZZ" nên đúng cả khi bảng đã có dữ liệu thật; mọi truy vấn lọc theo NCC ZZ.
// Số liệu theo AC-RPT-02.2: NCC A tuần 02/11 4.000 kg (1 phiếu), tuần 16/11 9.500 kg (2 phiếu); NCC B 2.000 kg (1 phiếu).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;

interface ReceiptRow {
  ReceiptID: number; ReceiptNumber: string; PONumber: string; InventoryDate: Date;
  FactoryID: number; FactoryCode: string; FactoryName: string | null;
  SupplierID: number; SupplierCode: string; SupplierName: string;
  MaterialID: number; MaterialCode: string; MaterialName: string; ReceivedQtyKg: number;
}

async function exec(tx: Transaction, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute<ReceiptRow>('dbo.usp_Report_SupplierReceipts');
}

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

/** NM ZZR1, ZZR2; NCC ZZRA, ZZRB; 2 nguyên liệu; một người gán ZZR1; 6 dòng phiếu nhận. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZR_M1', N'ZZ Vitamin R2', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZR_M2', N'ZZ Khoáng R2', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR1', N'ZZRK1', N'ZZ R2 NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR2', N'ZZRK2', N'ZZ R2 NM 2', N'NORTH')`);
  const sa = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZRA', N'ZZ NCC A R2')`);
  const sb = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZRB', N'ZZ NCC B 100%')`);
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_r2_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử R2', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, f1).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'POR', '2026-11-18', N'zz_POR.xlsx', ${userId})`);
  const row = (no: string, po: string, fac: number, sup: number, mat: number, date: string, kg: number) =>
    new sql.Request(tx)
      .input('no', sql.NVarChar(30), no).input('po', sql.NVarChar(30), po).input('fac', sql.Int, fac).input('sup', sql.Int, sup)
      .input('mat', sql.Int, mat).input('d', sql.Date, date).input('kg', sql.Decimal(18, 0), kg).input('b', sql.Int, batchId)
      .query(`INSERT INTO dbo.fact_PO_Receipt (ReceiptNumber, PONumber, FactoryID, SupplierID, MaterialID, InventoryDate, ReceivedQtyKg, BatchID)
              VALUES (@no, @po, @fac, @sup, @mat, @d, @kg, @b)`);
  await row('ZZPOR-01', 'ZZPO-1', f1, sa, m1, '2026-11-03', 4000); // tuần 02/11 – 08/11
  await row('ZZPOR-02', 'ZZPO-1', f1, sa, m1, '2026-11-16', 5000); // tuần 16/11 – 22/11 (đầu khoảng của tuần)
  await row('ZZPOR-03', 'ZZPO-2', f2, sa, m2, '2026-11-18', 4500); // cuối khoảng, NM 2
  await row('ZZPOR-04', 'ZZPO-3', f1, sb, m2, '2026-11-17', 2000);
  await row('ZZPOR-05', 'ZZPO-4', f1, sa, m1, '2026-10-30', 700); // trước khoảng
  await row('ZZPOR-06', 'ZZPO-5', f1, sa, m1, '2026-11-19', 800); // sau khoảng
  return { f1, f2, sa, sb, m1, m2, userId };
}

const FROM = '2026-11-01';
const TO = '2026-11-18';
const base = (extra: Inputs = {}): Inputs => ({
  From: [sql.Date, FROM], To: [sql.Date, TO], Search: [sql.NVarChar(100), 'ZZR'], ...extra,
});

describe.skipIf(!dbConfigured)('usp_Report_SupplierReceipts trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('có SP usp_Report_SupplierReceipts', async () => {
    const r = await pool.request().query<{ name: string }>(`SELECT name FROM sys.procedures WHERE name = N'usp_Report_SupplierReceipts'`);
    expect(r.recordset).toHaveLength(1);
  });

  it('AC-RPT-02.1: một tập kết quả, đúng cột, mỗi dòng một phiếu nhận', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base());
    expect(r.recordsets).toHaveLength(1);
    expect(Object.keys(r.recordset[0]).sort()).toEqual([
      'FactoryCode', 'FactoryID', 'FactoryName', 'InventoryDate', 'MaterialCode', 'MaterialID', 'MaterialName',
      'PONumber', 'ReceiptID', 'ReceiptNumber', 'ReceivedQtyKg', 'SupplierCode', 'SupplierID', 'SupplierName',
    ]);
    expect(r.recordset).toHaveLength(4);
  }));

  it('AC-RPT-02.2: lọc khoảng ngày (cả hai đầu tính), số kg thô khớp đáp án tính tay', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base());
    const byNo = Object.fromEntries(r.recordset.map((x) => [x.ReceiptNumber, Number(x.ReceivedQtyKg)]));
    expect(byNo).toEqual({ 'ZZPOR-01': 4000, 'ZZPOR-02': 5000, 'ZZPOR-03': 4500, 'ZZPOR-04': 2000 });
    // NCC A tuần 16/11: 5.000 + 4.500 = 9.500 kg, 2 phiếu; NCC B 2.000 kg, 1 phiếu.
    const a = r.recordset.filter((x) => x.SupplierCode === 'ZZRA' && x.InventoryDate.toISOString().slice(0, 10) >= '2026-11-16');
    expect(a.reduce((s, x) => s + Number(x.ReceivedQtyKg), 0)).toBe(9500);
    expect(a).toHaveLength(2);
  }));

  it('khoảng một ngày chỉ lấy đúng ngày đó', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base({ From: [sql.Date, '2026-11-18'], To: [sql.Date, '2026-11-18'] }));
    expect(r.recordset.map((x) => x.ReceiptNumber)).toEqual(['ZZPOR-03']);
  }));

  it('lọc nhà máy, nguyên liệu, NCC', () => withRollback(pool, async (tx) => {
    const { f2, m1, sb } = await seed(tx);
    expect((await exec(tx, base({ FactoryID: [sql.Int, f2] }))).recordset.map((x) => x.ReceiptNumber)).toEqual(['ZZPOR-03']);
    expect((await exec(tx, base({ MaterialID: [sql.Int, m1] }))).recordset.map((x) => x.ReceiptNumber)).toEqual(['ZZPOR-01', 'ZZPOR-02']);
    expect((await exec(tx, base({ SupplierID: [sql.Int, sb] }))).recordset.map((x) => x.ReceiptNumber)).toEqual(['ZZPOR-04']);
  }));

  it('AC-RPT-02.4: tìm theo mã, tên NCC và nguyên liệu; ký tự % và _ được thoát, không thành ký tự đại diện', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const numbers = async (search: string) => (await exec(tx, base({ Search: [sql.NVarChar(100), search] }))).recordset.map((x) => x.ReceiptNumber);
    expect(await numbers('ZZRB')).toEqual(['ZZPOR-04']);
    expect(await numbers('ZZ NCC A')).toEqual(['ZZPOR-01', 'ZZPOR-02', 'ZZPOR-03']);
    expect(await numbers('ZZR_M2')).toEqual(['ZZPOR-04', 'ZZPOR-03']); // theo ngày: 17/11 rồi 18/11
    expect(await numbers('B 100%')).toEqual(['ZZPOR-04']); // "%" là ký tự thật trong tên NCC B
    expect(await numbers('B 1_0%')).toEqual([]); // "_" không phải ký tự đại diện
    expect(await numbers('B%0')).toEqual([]); // "%" giữa chuỗi không phải ký tự đại diện
    expect(await numbers('ZZR[M')).toEqual([]); // "[" không làm hỏng LIKE
  }));

  it('AC-RPT-02.5: @OnlyUserID chỉ thấy phiếu của nhà máy được gán', () => withRollback(pool, async (tx) => {
    const { userId } = await seed(tx);
    const r = await exec(tx, base({ OnlyUserID: [sql.Int, userId] }));
    expect(r.recordset.map((x) => x.ReceiptNumber)).toEqual(['ZZPOR-01', 'ZZPOR-02', 'ZZPOR-04']);
    expect(r.recordset.every((x) => x.FactoryCode === 'ZZR1')).toBe(true);
  }));

  it('AC-RPT-02.5: người dùng không gán nhà máy nào thì không có dòng', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base({ OnlyUserID: [sql.Int, 2147483000] }));
    expect(r.recordset).toHaveLength(0);
  }));

  it('AC-RPT-02.6: khoảng không có phiếu nhận trả tập rỗng, không lỗi', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base({ From: [sql.Date, '2026-01-01'], To: [sql.Date, '2026-01-31'] }));
    expect(r.recordsets).toHaveLength(1);
    expect(r.recordset).toHaveLength(0);
  }));

  it('khoảng sai (@From > @To hoặc thiếu) → THROW 50400', () => withRollback(pool, async (tx) => {
    await expect(exec(tx, { From: [sql.Date, '2026-11-18'], To: [sql.Date, '2026-11-01'] })).rejects.toMatchObject({ number: 50400 });
    await expect(exec(tx, { To: [sql.Date, '2026-11-01'] })).rejects.toMatchObject({ number: 50400 });
  }));
});
