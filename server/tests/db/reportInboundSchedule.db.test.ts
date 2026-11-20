// test:db cho usp_Report_InboundSchedule (R1 Lịch nhập, M15 mục 9; US-RPT-01, BR-75, BR-76) trên PremixTrack_V3 (G8).
// SP chỉ đọc, nhưng dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày chốt thử là 2030-01-10 (lần nạp TRANSFER chèn trong transaction,
// luôn mới hơn dữ liệu thật) nên C = 2030-01-10 và dữ liệu thật không lẫn vào; mọi nhà máy, NCC, nguyên liệu thử mang mã "ZZ".
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
type Row = Record<string, unknown>;

const C = '2030-01-10';
const bad = (e: unknown) => e as { number?: number; message: string };
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

/** Gọi SP, trả 6 tập kết quả. Khoảng mặc định 2030-01-06 → 2030-01-26 (T1 = 06–12, T2 = 13–19, T3 = 20–26). */
async function run(tx: Transaction, extra: Inputs = {}): Promise<Row[][]> {
  const req = new sql.Request(tx);
  const inputs: Inputs = { From: [sql.Date, '2030-01-06'], To: [sql.Date, '2030-01-26'], ...extra };
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_InboundSchedule')).recordsets as unknown as Row[][];
}

/** Ba nhà máy (f1 là nhà máy xem; f2 bên cho; f3 bên nhận ngoài phạm vi), hai NCC, hai nguyên liệu, một người gán f1. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZR1', N'ZZ Vitamin R1', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZR2', N'ZZ Khoáng R1', N'ZZ Khoáng', N'Premix')`);
  const fac = (code: string, wh: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'${code}', N'${wh}', N'${name}', N'SOUTH')`);
  const f1 = await fac('ZZRA', 'ZZRWA', 'ZZ Nhà máy A');
  const f2 = await fac('ZZRB', 'ZZRWB', 'ZZ Nhà máy B');
  const f3 = await fac('ZZRC', 'ZZRWC', 'ZZ Nhà máy C');
  const sup = (code: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'${code}', N'${name}')`);
  const s1 = await sup('ZZS1', 'ZZ Nhà cung cấp một');
  const s2 = await sup('ZZS2', 'ZZ Nhà cung cấp hai');
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_rpt_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử báo cáo', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, f1).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${C}', N'zz_report_inbound.xlsx', ${userId})`);
  const q = (text: string) => new sql.Request(tx).query(text);

  // Kế hoạch giao: f1/s1 ngày 08 có hai dòng không PO (cộng thô 6.000 + 4.000), ngày 12 = 8.000; f2/s1 ngày 08 = 500; ngoài khoảng ngày 02.
  await q(`INSERT INTO dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PlannedQtyKg, CreatedBy) VALUES
    ('2030-01-08', ${f1}, ${m1}, ${s1}, 6000, ${userId}), ('2030-01-08', ${f1}, ${m2}, ${s1}, 4000, ${userId}),
    ('2030-01-12', ${f1}, ${m1}, ${s1}, 8000, ${userId}), ('2030-01-08', ${f2}, ${m1}, ${s1}, 500, ${userId}),
    ('2030-01-02', ${f1}, ${m1}, ${s1}, 999, ${userId})`);
  // Phiếu nhận: ngày 08 (s1, hai phiếu 9.000 + 500), ngày 09 (s2, 2.000), ngày 12 > C (loại), ngày 02 ngoài khoảng (loại).
  await q(`INSERT INTO dbo.fact_PO_Receipt (ReceiptNumber, PONumber, FactoryID, SupplierID, MaterialID, InventoryDate, ReceivedQtyKg, BatchID) VALUES
    (N'ZZPOR-1', N'ZZPO1', ${f1}, ${s1}, ${m1}, '2030-01-08', 9000, ${batchId}), (N'ZZPOR-2', N'ZZPO1', ${f1}, ${s1}, ${m1}, '2030-01-08', 500, ${batchId}),
    (N'ZZPOR-3', N'ZZPO2', ${f1}, ${s2}, ${m2}, '2030-01-09', 2000, ${batchId}), (N'ZZPOR-4', N'ZZPO1', ${f1}, ${s1}, ${m1}, '2030-01-12', 777, ${batchId}),
    (N'ZZPOR-5', N'ZZPO1', ${f1}, ${s1}, ${m1}, '2030-01-02', 100, ${batchId})`);
  // TO: A đã nhận 09 (f2→f1); B đã xuất 09 chưa nhận (f2→f1); C xuất 08 nhận 09 (f1→f3); D Created có đề nghị MATCHED, ngày xuất dự kiến 15 (f2→f1);
  // E Created không đề nghị (loại); F f2→f3 đã nhận 09 (không chạm f1); G xuất 2029-12-20 chưa nhận (đi đường, ngày xuất ngoài khoảng, f2→f1).
  const to = (no: string, mat: number, from: number, toF: number, st: string, ship: string | null, recv: string | null, qty: number) =>
    q(`INSERT INTO dbo.fact_Internal_Transfer (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate, TransferQtyKg, ShippedQtyKg, ReceivedQtyKg, PostedQtyKg, BatchID)
       VALUES (N'${no}', ${mat}, ${from}, ${toF}, N'${st}', ${ship ? `'${ship}'` : 'NULL'}, ${recv ? `'${recv}'` : 'NULL'}, ${qty}, ${st === 'Created' ? 0 : qty}, ${st === 'Received' ? qty : 0}, 0, ${batchId})`);
  await to('ZZTO-A', m1, f2, f1, 'Received', '2030-01-05', '2030-01-09', 3000);
  await to('ZZTO-B', m1, f2, f1, 'Shipped', '2030-01-09', null, 1500);
  await to('ZZTO-C', m1, f1, f3, 'Received', '2030-01-08', '2030-01-09', 1000);
  await to('ZZTO-D', m2, f2, f1, 'Created', null, null, 700);
  await to('ZZTO-E', m2, f2, f1, 'Created', null, null, 600);
  await to('ZZTO-F', m1, f2, f3, 'Received', '2030-01-07', '2030-01-09', 400);
  await to('ZZTO-G', m1, f2, f1, 'Shipped', '2029-12-20', null, 300);
  // Đề nghị: 1 SENT (f2→f1, cần 2030-01-25), 2 MATCHED gắn ZZTO-D (ngày xuất dự kiến 15), 3 CANCELLED.
  await q(`INSERT INTO dbo.fact_Transfer_Request (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, RequestStatus, MatchedTransferNumber, CreatedBy, PlannedShipDate) VALUES
    (N'ZZTR-1', '2030-01-05', ${f2}, ${f1}, ${m1}, 2500, '2030-01-25', N'SENT', NULL, ${userId}, NULL),
    (N'ZZTR-2', '2030-01-05', ${f2}, ${f1}, ${m2}, 700, '2030-01-20', N'MATCHED', N'ZZTO-D', ${userId}, '2030-01-15'),
    (N'ZZTR-3', '2030-01-05', ${f2}, ${f1}, ${m1}, 111, '2030-01-20', N'CANCELLED', NULL, ${userId}, NULL),
    (N'ZZTR-4', '2030-01-05', ${f2}, ${f3}, ${m1}, 222, '2030-01-20', N'SENT', NULL, ${userId}, NULL)`);
  // PO Pending bản C: f1 còn 6.000 + 4.000 = 10.000; f2 còn 3.000; bản khác ngày không tính.
  await q(`INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, BatchID) VALUES
    ('${C}', ${f1}, ${s1}, N'PO', N'ZZPO-P1', ${m1}, 7000, 1000, 6000, '2030-01-01', ${batchId}),
    ('${C}', ${f1}, ${s2}, N'PO', N'ZZPO-P2', ${m2}, 4000, 0, 4000, '2030-01-01', ${batchId}),
    ('${C}', ${f2}, ${s1}, N'PO', N'ZZPO-P3', ${m1}, 3000, 0, 3000, '2030-01-01', ${batchId}),
    ('2030-01-03', ${f1}, ${s1}, N'PO', N'ZZPO-P1', ${m1}, 7000, 0, 7000, '2030-01-01', ${batchId})`);
  return { f1, f2, f3, m1, m2, s1, s2, userId };
}

const only = (rows: Row[], key: string) => rows.map((r) => String(r[key])).sort();

describe.skipIf(!dbConfigured)('usp_Report_InboundSchedule trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('SP tồn tại', async () => {
    const r = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.procedures WHERE name = N'usp_Report_InboundSchedule'`);
    expect(r.recordset[0].n).toBe(1);
  });

  it('AC-RPT-01.1: trả đúng 6 tập, đúng cột; ngày chốt C; PO còn lại của nhà máy xem = 10.000', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1] });
    expect(sets).toHaveLength(6);
    expect(Object.keys(sets[0][0])).toEqual(['SnapshotDate']);
    expect(day(sets[0][0].SnapshotDate)).toBe(C);
    expect(Object.keys(sets[1][0])).toEqual(['PlanDate', 'FactoryID', 'FactoryCode', 'FactoryName', 'SupplierID', 'SupplierCode', 'SupplierName', 'PlannedQtyKg']);
    expect(Object.keys(sets[2][0])).toEqual(['InventoryDate', 'FactoryID', 'FactoryCode', 'FactoryName', 'SupplierID', 'SupplierCode', 'SupplierName', 'ReceivedQtyKg']);
    expect(Object.keys(sets[3][0])).toEqual([
      'TransferNumber', 'MaterialID', 'FromFactoryID', 'FromFactoryCode', 'FromFactoryName', 'ToFactoryID', 'ToFactoryCode', 'ToFactoryName',
      'TransferStatus', 'ShippedDate', 'ReceivedDate', 'TransferQtyKg', 'ShippedQtyKg', 'ReceivedQtyKg', 'PlannedShipDate',
    ]);
    expect(Object.keys(sets[4][0])).toEqual(['RequestCode', 'MaterialID', 'FromFactoryID', 'FromFactoryCode', 'FromFactoryName', 'ToFactoryID', 'ToFactoryCode', 'ToFactoryName', 'RequestedQtyKg', 'NeedByDate']);
    expect(Object.keys(sets[5][0])).toEqual(['FactoryID', 'FactoryCode', 'FactoryName', 'RemainingQtyKg']);
    expect(sets[5]).toHaveLength(1);
    expect(Number(sets[5][0].RemainingQtyKg)).toBe(10000);
  }));

  it('AC-RPT-01.2: kế hoạch cộng thô theo (ngày, nhà máy, NCC); phiếu nhận chỉ ngày <= C trong khoảng, mọi phiếu', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1] });
    expect(sets[1].map((r) => [day(r.PlanDate), Number(r.PlannedQtyKg)])).toEqual([['2030-01-08', 10000], ['2030-01-12', 8000]]);
    expect(sets[2].map((r) => [day(r.InventoryDate), r.SupplierCode, Number(r.ReceivedQtyKg)])).toEqual([
      ['2030-01-08', 'ZZS1', 9500],
      ['2030-01-09', 'ZZS2', 2000],
    ]);
  }));

  it('AC-RPT-01.3, AC-RPT-01.4: dòng TO liên quan, kèm ngày xuất dự kiến của đề nghị MATCHED; đề nghị chỉ lấy SENT', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1] });
    // A (nhận trong khoảng), B (đã xuất trong khoảng, chưa nhận), C (nhà máy xem là bên xuất), D (Created có ngày dự kiến), G (đi đường, xuất ngoài khoảng).
    expect(only(sets[3], 'TransferNumber')).toEqual(['ZZTO-A', 'ZZTO-B', 'ZZTO-C', 'ZZTO-D', 'ZZTO-G']);
    const d = sets[3].find((r) => r.TransferNumber === 'ZZTO-D')!;
    expect(day(d.PlannedShipDate)).toBe('2030-01-15');
    expect(Number(d.TransferQtyKg)).toBe(700);
    expect(sets[3].find((r) => r.TransferNumber === 'ZZTO-A')!.PlannedShipDate).toBeNull();
    expect(sets[4].map((r) => [r.RequestCode, day(r.NeedByDate), Number(r.RequestedQtyKg)])).toEqual([['ZZTR-1', '2030-01-25', 2500]]);
  }));

  it('lọc nguyên liệu: chỉ dòng của nguyên liệu đó ở cả kế hoạch, phiếu nhận, TO, đề nghị, PO còn lại', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m2] });
    expect(sets[1].map((r) => Number(r.PlannedQtyKg))).toEqual([4000]);
    expect(sets[2].map((r) => Number(r.ReceivedQtyKg))).toEqual([2000]);
    expect(only(sets[3], 'TransferNumber')).toEqual(['ZZTO-D']);
    expect(sets[4]).toHaveLength(0);
    expect(Number(sets[5][0].RemainingQtyKg)).toBe(4000);
  }));

  it('lọc loại nguồn và NCC: SUPPLIER bỏ dòng nội bộ, INTERNAL bỏ dòng NCC, @SupplierID bỏ dòng nội bộ', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sup = await run(tx, { FactoryID: [sql.Int, s.f1], SourceType: [sql.NVarChar(10), 'SUPPLIER'] });
    expect(sup[1].length).toBeGreaterThan(0);
    expect(sup[3]).toHaveLength(0);
    expect(sup[4]).toHaveLength(0);
    const int = await run(tx, { FactoryID: [sql.Int, s.f1], SourceType: [sql.NVarChar(10), 'INTERNAL'] });
    expect(int[1]).toHaveLength(0);
    expect(int[2]).toHaveLength(0);
    expect(int[3].length).toBeGreaterThan(0);
    const one = await run(tx, { FactoryID: [sql.Int, s.f1], SupplierID: [sql.Int, s.s2] });
    expect(one[2].map((r) => r.SupplierCode)).toEqual(['ZZS2']);
    expect(one[1]).toHaveLength(0);
    expect(one[3]).toHaveLength(0);
    expect(Number(one[5][0].RemainingQtyKg)).toBe(4000);
  }));

  it('AC-RPT-01.9: @OnlyUserID chỉ giữ dòng của nhà máy gán; TO có một đầu là nhà máy gán vẫn hiện kèm mã nhà máy bên kia', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { OnlyUserID: [sql.Int, s.userId] });
    expect(only(sets[1], 'FactoryCode')).toEqual(['ZZRA', 'ZZRA']);
    expect(only(sets[2], 'FactoryCode')).toEqual(['ZZRA', 'ZZRA']);
    // ZZTO-F (B → C) không chạm nhà máy gán nên không có; ZZTO-C (A → C) có vì A là bên xuất.
    expect(only(sets[3], 'TransferNumber')).toEqual(['ZZTO-A', 'ZZTO-B', 'ZZTO-C', 'ZZTO-D', 'ZZTO-G']);
    expect(sets[3].find((r) => r.TransferNumber === 'ZZTO-C')!.ToFactoryCode).toBe('ZZRC');
    expect(sets[4].map((r) => r.RequestCode)).toEqual(['ZZTR-1']);
    expect(sets[5].map((r) => r.FactoryCode)).toEqual(['ZZRA']);
  }));

  it('AC-RPT-01.9: @OnlyUserID cộng @FactoryID ngoài phạm vi → không trả dòng nào (service chặn 403 trước)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { OnlyUserID: [sql.Int, s.userId], FactoryID: [sql.Int, s.f2] });
    expect(sets[1]).toHaveLength(0);
    expect(sets[2]).toHaveLength(0);
    expect(sets[5]).toHaveLength(0);
  }));

  it('tìm kiếm: theo mã, tên NCC; theo nhà máy bên kia của dòng nội bộ; ký tự % _ [ thoát nghĩa đen', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const byCode = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'ZZS2'] });
    expect(byCode[2].map((r) => r.SupplierCode)).toEqual(['ZZS2']);
    expect(byCode[1]).toHaveLength(0);
    const byName = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'cung cấp một'] });
    expect(new Set(byName[2].map((r) => r.SupplierCode))).toEqual(new Set(['ZZS1']));
    // Nhà máy bên kia: xem ZZRA, tìm "ZZRC" → chỉ TO có ZZRC là bên đối diện (ZZTO-C); xem ZZRA, tìm "ZZRA" (chính nhà máy xem) → không khớp dòng nội bộ nào.
    const other = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'ZZRC'] });
    expect(only(other[3], 'TransferNumber')).toEqual(['ZZTO-C']);
    const self = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'ZZRA'] });
    expect(self[3]).toHaveLength(0);
    for (const literal of ['%', '_', '[']) {
      const r = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), literal] });
      expect(r[1].length + r[2].length + r[3].length + r[4].length, `ký tự ${literal} phải khớp nghĩa đen`).toBe(0);
    }
    // Ô PO còn lại không bị tìm kiếm chi phối.
    expect(Number(byCode[5][0].RemainingQtyKg)).toBe(10000);
  }));

  it('AC-RPT-01.10: khoảng không có dữ liệu → các tập dòng rỗng, ô PO còn lại vẫn có', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { From: [sql.Date, '2031-01-01'], To: [sql.Date, '2031-01-31'], FactoryID: [sql.Int, s.f1] });
    expect(sets[1]).toHaveLength(0);
    expect(sets[2]).toHaveLength(0);
    expect(Number(sets[5][0].RemainingQtyKg)).toBe(10000);
  }));

  it('AC-RPT-00.3: khoảng sai (from > to, thiếu ngày) và sourceType lạ → 50400', () => withRollback(pool, async (tx) => {
    const e1 = await run(tx, { From: [sql.Date, '2030-02-01'], To: [sql.Date, '2030-01-01'] }).catch((e: unknown) => e);
    expect(bad(e1).number).toBe(50400);
    const e2 = await run(tx, { From: [sql.Date, null] }).catch((e: unknown) => e);
    expect(bad(e2).number).toBe(50400);
    const e3 = await run(tx, { SourceType: [sql.NVarChar(10), 'OTHER'] }).catch((e: unknown) => e);
    expect(bad(e3).number).toBe(50400);
  }));
});
