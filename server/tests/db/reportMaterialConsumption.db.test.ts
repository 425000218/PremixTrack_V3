// test:db cho usp_Report_MaterialConsumption (R3 Tiêu hao, M15 mục 9; US-RPT-03, BR-74, BR-75, BR-78) trên PremixTrack_V3 (G8).
// SP chỉ đọc, nhưng dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày chốt thử là 2030-02-10 (lần nạp TRANSFER chèn trong transaction,
// luôn mới hơn dữ liệu thật); mọi nhà máy, nguyên liệu thử mang mã "ZZ" nên lọc theo @FactoryID, @MaterialID tách khỏi dữ liệu thật.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
type Row = Record<string, unknown>;

const C = '2030-02-10';
const bad = (e: unknown) => e as { number?: number; message: string };
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

/** Gọi SP, trả 4 tập kết quả. Khoảng mặc định 2030-01-20 → 2030-02-02 (ngày đầu khoảng nằm giữa tháng 1, khoảng vắt qua tháng 2). */
async function run(tx: Transaction, extra: Inputs = {}): Promise<Row[][]> {
  const req = new sql.Request(tx);
  const inputs: Inputs = { From: [sql.Date, '2030-01-20'], To: [sql.Date, '2030-02-02'], ...extra };
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_MaterialConsumption')).recordsets as unknown as Row[][];
}

/**
 * Hai nhà máy (f1 là nhà máy xem, f2 ngoài phạm vi), hai nguyên liệu khác Category, một người gán f1.
 * Movement của (f1, m1) theo số của US-RPT-03: 19/01 82.274, 20/01 91.656, 21/01 102.079, 31/01 300.500 (thiếu 22 → 30), 01/02 3.000, 02/02 9.000
 * (đổi tháng 10/11 của AC thành tháng 1/2 năm 2030 để không lẫn dữ liệu thật). (f1, m2) và (f2, m1) mỗi cặp vài dòng.
 */
async function seed(tx: Transaction) {
  const mat = (code: string, name: string, cat: string, group: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'${code}', N'${name}', N'${cat}', N'${group}')`);
  const m1 = await mat('ZZC1', 'ZZ Vitamin tiêu hao', 'ZZ Vitamin', 'Premix');
  const m2 = await mat('ZZC2', 'ZZ Khoáng tiêu hao', 'ZZ Khoáng', 'Ngoài premix');
  const fac = (code: string, wh: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'${code}', N'${wh}', N'${name}', N'SOUTH')`);
  const f1 = await fac('ZZCA', 'ZZCWA', 'ZZ Nhà máy A');
  const f2 = await fac('ZZCB', 'ZZCWB', 'ZZ Nhà máy B');
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_rpt_cons', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử tiêu hao', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, f1).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${C}', N'zz_report_consumption.xlsx', ${userId})`);
  const q = (text: string) => new sql.Request(tx).query(text);

  const mov = (date: string, f: number, m: number, wip: number) =>
    `('${date}', ${f}, ${m}, 0, 0, ${wip}, 0, 0, 0, 0, ${batchId})`;
  const rows = [
    mov('2030-01-19', f1, m1, 82274), mov('2030-01-20', f1, m1, 91656), mov('2030-01-21', f1, m1, 102079),
    mov('2030-01-31', f1, m1, 300500), mov('2030-02-01', f1, m1, 3000), mov('2030-02-02', f1, m1, 9000),
    mov('2030-02-05', f1, m1, 15000), // sau @To mặc định: không lấy
    mov('2030-01-21', f1, m2, 500), mov('2030-02-01', f1, m2, 40), // (f1, m2): chỉ hai dòng, dùng thử ngày chốt liền trước riêng của cặp
    mov('2030-01-20', f2, m1, 700), mov('2030-02-01', f2, m1, 60), // nhà máy ngoài phạm vi
  ];
  await q(`INSERT INTO dbo.fact_Inventory_Movement (SnapshotDate, FactoryID, MaterialID, BeginQtyKg, ReceiveQtyKg, WipIssueQtyKg, TransferInQtyKg, TransferOutQtyKg, AdjustQtyKg, ClosedQtyKg, BatchID)
    VALUES ${rows.join(', ')}`);

  // Dự báo: tháng 1/2030 hai phiên bản của f1/m1 (10/01 = 290.000, 18/01 = 300.000), tháng 2/2030 một phiên bản 280.000, tháng 12/2029 (ngoài khoảng).
  await q(`INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, FactoryID, MaterialID, ForecastQtyKg, BatchID) VALUES
    ('2030-01-01', '2030-01-10', ${f1}, ${m1}, 290000, ${batchId}), ('2030-01-01', '2030-01-18', ${f1}, ${m1}, 300000, ${batchId}),
    ('2030-02-01', '2030-01-18', ${f1}, ${m1}, 280000, ${batchId}), ('2029-12-01', '2029-12-05', ${f1}, ${m1}, 111, ${batchId}),
    ('2030-01-01', '2030-01-18', ${f1}, ${m2}, 5000, ${batchId}), ('2030-01-01', '2030-01-18', ${f2}, ${m1}, 7000, ${batchId})`);
  // Lựa chọn file chốt: f1 tháng 1 chọn phiên bản 10/01 từ ngày 25/01; f2 tháng 1; f1 tháng 12/2029 (ngoài khoảng).
  await q(`INSERT INTO dbo.cfg_Forecast_Selection (PeriodMonth, FactoryID, VersionDate, EffectiveDate, Reason, SelectedBy) VALUES
    ('2030-01-01', ${f1}, '2030-01-10', '2030-01-25', N'ZZ thử', ${userId}),
    ('2030-01-01', ${f2}, '2030-01-18', '2030-01-26', N'ZZ thử', ${userId}),
    ('2029-12-01', ${f1}, '2029-12-05', '2029-12-10', N'ZZ thử', ${userId})`);
  return { f1, f2, m1, m2, userId };
}

const pairKey = (r: Row) => `${day(r.SnapshotDate)}`;

describe.skipIf(!dbConfigured)('usp_Report_MaterialConsumption trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('SP tồn tại', async () => {
    const r = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.procedures WHERE name = N'usp_Report_MaterialConsumption'`);
    expect(r.recordset[0].n).toBe(1);
  });

  it('AC-RPT-03.1: trả đúng 4 tập, đúng cột; ngày chốt C', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] });
    expect(sets).toHaveLength(4);
    expect(Object.keys(sets[0][0])).toEqual(['SnapshotDate']);
    expect(day(sets[0][0].SnapshotDate)).toBe(C);
    expect(Object.keys(sets[1][0])).toEqual([
      'SnapshotDate', 'FactoryID', 'FactoryCode', 'FactoryName', 'MaterialID', 'MaterialCode', 'MaterialName', 'Category', 'MaterialGroup', 'WipIssueQtyKg',
    ]);
    expect(Object.keys(sets[2][0])).toEqual(['PeriodMonth', 'VersionDate', 'FactoryID', 'MaterialID', 'ForecastQtyKg']);
    expect(Object.keys(sets[3][0])).toEqual(['SelectionID', 'PeriodMonth', 'FactoryID', 'VersionDate', 'EffectiveDate']);
  }));

  it('AC-RPT-03.4: ngày đầu khoảng 20/01 → có thêm dòng ngày chốt liền trước 19/01 cùng tháng; không có 05/02 (sau @To)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] });
    expect(sets[1].map((r) => [pairKey(r), Number(r.WipIssueQtyKg)])).toEqual([
      ['2030-01-19', 82274], ['2030-01-20', 91656], ['2030-01-21', 102079], ['2030-01-31', 300500], ['2030-02-01', 3000], ['2030-02-02', 9000],
    ]);
  }));

  it('AC-RPT-03.4: ngày chốt liền trước là ngày gần nhất, không phải mọi ngày trước (From = 25/01 → lấy 21/01, không lấy 19, 20)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { From: [sql.Date, '2030-01-25'], FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] });
    expect(sets[1].map((r) => pairKey(r))).toEqual(['2030-01-21', '2030-01-31', '2030-02-01', '2030-02-02']);
  }));

  it('AC-RPT-03.3: đầu khoảng ở đầu tháng 2 → không lấy ngày chốt tháng 1 (MTD đã về 0 khi sang tháng)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { From: [sql.Date, '2030-02-01'], FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] });
    expect(sets[1].map((r) => pairKey(r))).toEqual(['2030-02-01', '2030-02-02']);
    // Dự báo chỉ tháng 2 (From đầu tháng 2), không còn tháng 1.
    expect(new Set(sets[2].map((r) => day(r.PeriodMonth)))).toEqual(new Set(['2030-02-01']));
  }));

  it('AC-RPT-03.4: dòng ngày chốt liền trước tính riêng từng cặp (nhà máy, nguyên liệu)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    // (f1, m2) chỉ có 21/01 và 01/02; khoảng từ 22/01 → ngày liền trước của riêng cặp này là 21/01. (f2, m1) có 20/01: ngoài phạm vi lọc nhà máy.
    const sets = await run(tx, { From: [sql.Date, '2030-01-22'], FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m2] });
    expect(sets[1].map((r) => [pairKey(r), Number(r.WipIssueQtyKg)])).toEqual([['2030-01-21', 500], ['2030-02-01', 40]]);
  }));

  it('AC-RPT-03.2: dự báo trả mọi phiên bản của các tháng trong khoảng (01 và 02/2030), không có tháng 12/2029; lựa chọn file chốt cùng tháng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] });
    expect(sets[2].map((r) => [day(r.PeriodMonth), day(r.VersionDate), Number(r.ForecastQtyKg)])).toEqual([
      ['2030-01-01', '2030-01-10', 290000], ['2030-01-01', '2030-01-18', 300000], ['2030-02-01', '2030-01-18', 280000],
    ]);
    expect(sets[3].map((r) => [day(r.PeriodMonth), day(r.VersionDate), day(r.EffectiveDate)])).toEqual([['2030-01-01', '2030-01-10', '2030-01-25']]);
  }));

  it('AC-RPT-03.6: lọc Category, Nhóm, mã/tên nguyên liệu; thoát % _ [', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const byCat = await run(tx, { FactoryID: [sql.Int, s.f1], Category: [sql.NVarChar(50), 'ZZ Khoáng'] });
    expect(new Set(byCat[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZC2']));
    const byGroup = await run(tx, { FactoryID: [sql.Int, s.f1], MaterialGroup: [sql.NVarChar(20), 'Premix'] });
    expect(new Set(byGroup[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZC1']));
    const byCode = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'ZZC2'] });
    expect(new Set(byCode[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZC2']));
    expect(byCode[2].every((r) => r.MaterialID === s.m2)).toBe(true);
    const byName = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), 'Vitamin tiêu'] });
    expect(new Set(byName[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZC1']));
    for (const literal of ['%', '_', '[']) {
      const r = await run(tx, { FactoryID: [sql.Int, s.f1], Search: [sql.NVarChar(100), literal] });
      expect(r[1], `ký tự ${literal} phải khớp nghĩa đen`).toHaveLength(0);
      expect(r[2]).toHaveLength(0);
    }
  }));

  it('AC-RPT-03.7: @OnlyUserID chỉ giữ Movement, dự báo, lựa chọn của nhà máy gán; @FactoryID ngoài phạm vi → rỗng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { OnlyUserID: [sql.Int, s.userId], MaterialID: [sql.Int, s.m1] });
    expect(new Set(sets[1].map((r) => r.FactoryCode))).toEqual(new Set(['ZZCA']));
    expect(sets[2].every((r) => r.FactoryID === s.f1)).toBe(true);
    expect(sets[3].every((r) => r.FactoryID === s.f1)).toBe(true);
    const out = await run(tx, { OnlyUserID: [sql.Int, s.userId], FactoryID: [sql.Int, s.f2] });
    expect(out[1]).toHaveLength(0);
    expect(out[2]).toHaveLength(0);
    expect(out[3]).toHaveLength(0);
  }));

  it('AC-RPT-03.8: khoảng không có Movement → tập (2) rỗng, vẫn trả đủ 4 tập', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await run(tx, { From: [sql.Date, '2031-01-01'], To: [sql.Date, '2031-01-31'], FactoryID: [sql.Int, s.f1] });
    expect(sets).toHaveLength(4);
    expect(sets[1]).toHaveLength(0);
  }));

  it('AC-RPT-00.3: khoảng sai (from > to, thiếu ngày) → 50400', () => withRollback(pool, async (tx) => {
    const e1 = await run(tx, { From: [sql.Date, '2030-02-01'], To: [sql.Date, '2030-01-01'] }).catch((e: unknown) => e);
    expect(bad(e1).number).toBe(50400);
    const e2 = await run(tx, { To: [sql.Date, null] }).catch((e: unknown) => e);
    expect(bad(e2).number).toBe(50400);
  }));
});
