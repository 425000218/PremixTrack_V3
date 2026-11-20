// test:db cho usp_Report_PoTracking (R5, M15 mục 4, US-RPT-05) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi
// ROLLBACK. Mã thử bắt đầu bằng "ZZ" nên đúng cả khi bảng đã có dữ liệu thật; mọi truy vấn có @Search = 'ZZ'.
// Số liệu theo US-RPT-05 (AC-RPT-05.2, .4, .5): bản 18/11: P1 NCC A·BD·X còn 5.000; P2 NCC A·BD·Y 1.000; P3 NCC B·LA·X 4.000; P4 NCC B còn 0.
// Bản 16/11: P1 7.000, P2 1.000, P3 4.000 (tổng 12.000); bản 18/11 tổng 10.000. Kế hoạch: P1 18/11 3.000 và 20/11 2.000; P3 25/11 6.000.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;

async function exec(tx: Transaction, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute('dbo.usp_Report_PoTracking');
}

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

interface Row { PONumber: string; SupplierCode: string; RemainingQtyKg: number; PlannedQtyKg: number; DeliveryDate: Date; SnapshotDate: Date }
const day = (d: Date) => d.toISOString().slice(0, 10);

async function seed(tx: Transaction) {
  const mx = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZP_X', N'ZZ Vitamin X', N'ZZ Vitamin', N'Premix')`);
  const my = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZP_Y', N'ZZ Khoáng Y', N'ZZ Khoáng', N'Premix')`);
  const bd = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZPB', N'ZZPK1', N'ZZ R5 BD', N'SOUTH')`);
  const la = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZPL', N'ZZPK2', N'ZZ R5 LA', N'SOUTH')`);
  const sa = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZPA', N'ZZ NCC A R5')`);
  const sb = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZPB', N'ZZ NCC B 100%')`);
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_r5_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử R5', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, bd).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batch = (date: string) => insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'PO_PENDING', '${date}', N'zz_PO_${date}.xlsx', ${userId})`);
  const b16 = await batch('2026-11-16');
  const b18 = await batch('2026-11-18');
  const pending = (b: number, snap: string, po: string, fac: number, sup: number, mat: number, created: string, ordered: number, received: number, remaining: number) =>
    new sql.Request(tx)
      .input('s', sql.Date, snap).input('fac', sql.Int, fac).input('sup', sql.Int, sup).input('po', sql.NVarChar(30), po).input('mat', sql.Int, mat)
      .input('o', sql.Decimal(18, 0), ordered).input('r', sql.Decimal(18, 0), received).input('m', sql.Decimal(18, 0), remaining)
      .input('d', sql.Date, created).input('b', sql.Int, b)
      .query(`INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus, BatchID)
              VALUES (@s, @fac, @sup, N'PO', @po, @mat, @o, @r, @m, @d, N'Open Order', @b)`);
  await pending(b18, '2026-11-18', 'ZZP1', bd, sa, mx, '2026-08-10', 8000, 3000, 5000);
  await pending(b18, '2026-11-18', 'ZZP2', bd, sa, my, '2026-08-18', 2000, 1000, 1000);
  await pending(b18, '2026-11-18', 'ZZP3', la, sb, mx, '2026-08-19', 6000, 2000, 4000);
  await pending(b18, '2026-11-18', 'ZZP4', la, sb, my, '2026-09-01', 1000, 1000, 0);
  await pending(b16, '2026-11-16', 'ZZP1', bd, sa, mx, '2026-08-10', 8000, 1000, 7000);
  await pending(b16, '2026-11-16', 'ZZP2', bd, sa, my, '2026-08-18', 2000, 1000, 1000);
  await pending(b16, '2026-11-16', 'ZZP3', la, sb, mx, '2026-08-19', 6000, 2000, 4000);
  const plan = (date: string, po: string | null, fac: number, sup: number, mat: number, kg: number) =>
    new sql.Request(tx)
      .input('d', sql.Date, date).input('po', sql.NVarChar(30), po).input('fac', sql.Int, fac).input('sup', sql.Int, sup)
      .input('mat', sql.Int, mat).input('kg', sql.Decimal(18, 0), kg).input('u', sql.Int, userId)
      .query(`INSERT INTO dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PONumber, PlannedQtyKg, CreatedBy)
              VALUES (@d, @fac, @mat, @sup, @po, @kg, @u)`);
  await plan('2026-11-18', 'ZZP1', bd, sa, mx, 3000); // không sau S = 18/11
  await plan('2026-11-20', 'ZZP1', bd, sa, mx, 2000);
  await plan('2026-11-25', 'ZZP3', la, sb, mx, 6000);
  await plan('2026-11-20', null, bd, sa, my, 500); // không gắn số PO: không tính
  await plan('2026-11-21', 'ZZP9', bd, sa, mx, 100); // PO không có trong bản S: không tính
  return { mx, my, bd, la, sa, sb, userId };
}

const base = (extra: Inputs = {}): Inputs => ({
  SnapshotDate: [sql.Date, '2026-11-18'], Search: [sql.NVarChar(100), 'ZZ'], ...extra,
});
const trend = (extra: Inputs = {}): Inputs => base({ TrendFrom: [sql.Date, '2026-11-16'], TrendTo: [sql.Date, '2026-11-18'], ...extra });

describe.skipIf(!dbConfigured)('usp_Report_PoTracking trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('có SP usp_Report_PoTracking', async () => {
    const r = await pool.request().query<{ name: string }>(`SELECT name FROM sys.procedures WHERE name = N'usp_Report_PoTracking'`);
    expect(r.recordset).toHaveLength(1);
  });

  it('AC-RPT-05.1: bốn tập kết quả, đúng cột từng tập', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, trend());
    expect(r.recordsets).toHaveLength(4);
    const sets = r.recordsets as unknown as Record<string, unknown>[][];
    expect(Object.keys(sets[0][0])).toEqual(['SnapshotDate']);
    expect(Object.keys(sets[1][0]).sort()).toEqual([
      'DeliveryDate', 'DocType', 'FactoryCode', 'FactoryID', 'FactoryName', 'LineStatus', 'MaterialCode', 'MaterialID', 'MaterialName',
      'OrderedQtyKg', 'PONumber', 'ReceivedQtyKg', 'RemainingQtyKg', 'SnapshotDate', 'SupplierCode', 'SupplierID', 'SupplierName',
    ]);
    expect(Object.keys(sets[2][0]).sort()).toEqual(['FactoryID', 'MaterialID', 'PONumber', 'PlannedQtyKg']);
    expect(Object.keys(sets[3][0]).sort()).toEqual(['RemainingQtyKg', 'SnapshotDate', 'SupplierCode', 'SupplierID', 'SupplierName']);
  }));

  it('AC-RPT-05.2: dòng PO Pending bản S (kể cả còn lại 0) và kế hoạch sau S khớp đáp án tính tay', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base());
    const sets = r.recordsets as unknown as Row[][];
    expect(day(sets[0][0].SnapshotDate)).toBe('2026-11-18');
    expect(sets[1].map((x) => [x.PONumber, Number(x.RemainingQtyKg), day(x.DeliveryDate)])).toEqual([
      ['ZZP1', 5000, '2026-08-10'], ['ZZP2', 1000, '2026-08-18'], ['ZZP3', 4000, '2026-08-19'], ['ZZP4', 0, '2026-09-01'],
    ]);
    // Kế hoạch sau S: P1 chỉ có 20/11 = 2.000 (18/11 không sau S); P3 6.000; không có dòng kế hoạch NULL số PO hay PO ZZP9.
    expect(sets[2].map((x) => [x.PONumber, Number(x.PlannedQtyKg)])).toEqual([['ZZP1', 2000], ['ZZP3', 6000]]);
  }));

  it('AC-RPT-05.5: chọn S = 16/11 dùng bản 16/11 và kế hoạch sau 16/11 (gồm cả kế hoạch 18/11 của P1)', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base({ SnapshotDate: [sql.Date, '2026-11-16'] }));
    const sets = r.recordsets as unknown as Row[][];
    expect(day(sets[0][0].SnapshotDate)).toBe('2026-11-16');
    expect(sets[1].map((x) => [x.PONumber, Number(x.RemainingQtyKg)])).toEqual([['ZZP1', 7000], ['ZZP2', 1000], ['ZZP3', 4000]]);
    expect(sets[2].map((x) => [x.PONumber, Number(x.PlannedQtyKg)])).toEqual([['ZZP1', 5000], ['ZZP3', 6000]]); // 3.000 + 2.000
  }));

  it('AC-RPT-05.4: xu hướng theo (ngày chốt, NCC), chỉ ngày có bản, không nội suy', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, trend());
    const rows = (r.recordsets as unknown as Row[][])[3];
    expect(rows.map((x) => [day(x.SnapshotDate), x.SupplierCode, Number(x.RemainingQtyKg)])).toEqual([
      ['2026-11-16', 'ZZPA', 8000], ['2026-11-16', 'ZZPB', 4000], ['2026-11-18', 'ZZPA', 6000], ['2026-11-18', 'ZZPB', 4000],
    ]); // 16/11 tổng 12.000, 18/11 tổng 10.000, không có 17/11
  }));

  it('không truyền khoảng xu hướng thì tập (4) rỗng', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base());
    expect((r.recordsets as unknown as unknown[][])[3]).toHaveLength(0);
  }));

  it('lọc nhà máy, NCC, nguyên liệu áp cho cả bốn tập', () => withRollback(pool, async (tx) => {
    const { la, mx, sa } = await seed(tx);
    const run = async (extra: Inputs) => (await exec(tx, trend(extra))).recordsets as unknown as Row[][];
    const byFac = await run({ FactoryID: [sql.Int, la] });
    expect(byFac[1].map((x) => x.PONumber)).toEqual(['ZZP3', 'ZZP4']);
    expect(byFac[2].map((x) => x.PONumber)).toEqual(['ZZP3']);
    expect(new Set(byFac[3].map((x) => x.SupplierCode))).toEqual(new Set(['ZZPB']));
    const bySup = await run({ SupplierID: [sql.Int, sa] });
    expect(bySup[1].map((x) => x.PONumber)).toEqual(['ZZP1', 'ZZP2']);
    const byMat = await run({ MaterialID: [sql.Int, mx] });
    expect(byMat[1].map((x) => x.PONumber)).toEqual(['ZZP1', 'ZZP3']);
  }));

  it('AC-RPT-05.6: tìm theo số PO, mã và tên NCC, nguyên liệu; ký tự % _ [ được thoát', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const pos = async (search: string) => ((await exec(tx, base({ Search: [sql.NVarChar(100), search] }))).recordsets as unknown as Row[][])[1].map((x) => x.PONumber);
    expect(await pos('ZZP3')).toEqual(['ZZP3']);
    expect(await pos('ZZPB')).toEqual(['ZZP3', 'ZZP4']); // mã NCC B
    expect(await pos('ZZ NCC A')).toEqual(['ZZP1', 'ZZP2']);
    expect(await pos('ZZP_Y')).toEqual(['ZZP2', 'ZZP4']);
    expect(await pos('B 100%')).toEqual(['ZZP3', 'ZZP4']); // "%" là ký tự thật trong tên NCC B
    expect(await pos('B 1_0%')).toEqual([]); // "_" không phải ký tự đại diện
    expect(await pos('B%0')).toEqual([]); // "%" giữa chuỗi không phải ký tự đại diện
    expect(await pos('ZZP[')).toEqual([]); // "[" không làm hỏng LIKE
  }));

  it('AC-RPT-05.7: @OnlyUserID chỉ thấy nhà máy được gán ở cả bốn tập', () => withRollback(pool, async (tx) => {
    const { userId } = await seed(tx);
    const sets = (await exec(tx, trend({ OnlyUserID: [sql.Int, userId] }))).recordsets as unknown as Row[][];
    expect(sets[1].map((x) => x.PONumber)).toEqual(['ZZP1', 'ZZP2']);
    expect(sets[2].map((x) => x.PONumber)).toEqual(['ZZP1']);
    expect(new Set(sets[3].map((x) => x.SupplierCode))).toEqual(new Set(['ZZPA'])); // NCC B không lộ qua xu hướng
  }));

  it('AC-RPT-05.7: người dùng không gán nhà máy nào thì không có dòng nào', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const sets = (await exec(tx, trend({ OnlyUserID: [sql.Int, 2147483000] }))).recordsets as unknown as unknown[][];
    expect(sets[1]).toHaveLength(0);
    expect(sets[2]).toHaveLength(0);
    expect(sets[3]).toHaveLength(0);
  }));

  it('AC-RPT-05.8: bộ lọc không khớp dòng nào trả tập rỗng, không lỗi', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await exec(tx, base({ Search: [sql.NVarChar(100), 'ZZ-KHONG-CO'] }));
    expect(r.recordsets).toHaveLength(4);
    expect((r.recordsets as unknown as unknown[][])[1]).toHaveLength(0);
  }));

  it('AC-RPT-05.5: @SnapshotDate không có bản PO Pending → THROW 50404', () => withRollback(pool, async (tx) => {
    await seed(tx);
    await expect(exec(tx, base({ SnapshotDate: [sql.Date, '2001-01-01'] }))).rejects.toMatchObject({ number: 50404 });
  }));

  it('khoảng xu hướng sai (thiếu một đầu hoặc đảo) → THROW 50400', () => withRollback(pool, async (tx) => {
    await seed(tx);
    await expect(exec(tx, base({ TrendFrom: [sql.Date, '2026-11-18'], TrendTo: [sql.Date, '2026-11-16'] }))).rejects.toMatchObject({ number: 50400 });
    await expect(exec(tx, base({ TrendFrom: [sql.Date, '2026-11-16'] }))).rejects.toMatchObject({ number: 50400 });
    await expect(exec(tx, base({ TrendTo: [sql.Date, '2026-11-16'] }))).rejects.toMatchObject({ number: 50400 });
  }));
});
