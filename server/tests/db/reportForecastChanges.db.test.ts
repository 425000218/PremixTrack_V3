// test:db cho usp_Report_ForecastMonths và usp_Report_ForecastChanges (R4 Biến động dự báo, M15 mục 9; US-RPT-04, BR-75, BR-79) trên PremixTrack_V3 (G8).
// SP chỉ đọc, nhưng dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày chốt thử là 2030-11-18 (lần nạp TRANSFER chèn trong transaction,
// luôn mới hơn dữ liệu thật); nhà máy, nguyên liệu thử mang mã "ZZ" nên lọc theo @FactoryID, @MaterialID tách khỏi dữ liệu thật.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
type Row = Record<string, unknown>;

const C = '2030-11-18';
const MONTH = '2030-11-01';
const bad = (e: unknown) => e as { number?: number; message: string };
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

async function runChanges(tx: Transaction, extra: Inputs = {}): Promise<Row[][]> {
  const req = new sql.Request(tx);
  const inputs: Inputs = { PeriodMonth: [sql.Date, MONTH], ...extra };
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_ForecastChanges')).recordsets as unknown as Row[][];
}

async function runMonths(tx: Transaction, extra: Inputs = {}): Promise<Row[]> {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(extra)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_ForecastMonths')).recordset as unknown as Row[];
}

/**
 * Số của US-RPT-04 (đổi tháng 11/2026 thành 11/2030): tháng 11 có ba phiên bản 01/10 (BD, LA), 15/10 (chỉ BD, BR-56), 01/11 (BD, LA).
 * BD·X: 1.000, 1.200, 900. LA·X: 01/10 500, 01/11 600. BD·Y: 01/10 400, 15/10 400, 01/11 không có dòng. Lựa chọn file chốt: BD chọn 01/10 từ 10/11.
 * Thêm tháng 10/2030 (một phiên bản của BD, một của LA) để thử danh sách tháng; nhà máy NA ngoài phạm vi có một dòng tháng 12/2030.
 */
async function seed(tx: Transaction) {
  const mat = (code: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'${code}', N'${name}', N'ZZ Dự báo', N'Premix')`);
  const mx = await mat('ZZFX', 'ZZ Vitamin X dự báo');
  const my = await mat('ZZFY', 'ZZ Khoáng Y dự báo');
  const fac = (code: string, wh: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'${code}', N'${wh}', N'${name}', N'SOUTH')`);
  const bd = await fac('ZZFBD', 'ZZFWBD', 'ZZ Bình Dương');
  const la = await fac('ZZFLA', 'ZZFWLA', 'ZZ Long An');
  const na = await fac('ZZFNA', 'ZZFWNA', 'ZZ Nhà máy ngoài');
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_rpt_fc', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử dự báo', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, bd).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${C}', N'zz_report_forecast.xlsx', ${userId})`);
  const q = (text: string) => new sql.Request(tx).query(text);

  const fc = (month: string, version: string, f: number, m: number, kg: number) => `('${month}', '${version}', ${f}, ${m}, ${kg}, ${batchId})`;
  await q(`INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, FactoryID, MaterialID, ForecastQtyKg, BatchID) VALUES
    ${[
      fc(MONTH, '2030-10-01', bd, mx, 1000), fc(MONTH, '2030-10-15', bd, mx, 1200), fc(MONTH, '2030-11-01', bd, mx, 900),
      fc(MONTH, '2030-10-01', la, mx, 500), fc(MONTH, '2030-11-01', la, mx, 600),
      fc(MONTH, '2030-10-01', bd, my, 400), fc(MONTH, '2030-10-15', bd, my, 400),
      fc('2030-10-01', '2030-09-20', bd, mx, 111), fc('2030-10-01', '2030-10-01', la, mx, 222),
      fc('2030-12-01', '2030-11-01', na, mx, 333),
    ].join(', ')}`);
  await q(`INSERT INTO dbo.cfg_Forecast_Selection (PeriodMonth, FactoryID, VersionDate, EffectiveDate, Reason, SelectedBy) VALUES
    ('${MONTH}', ${bd}, '2030-10-01', '2030-11-10', N'ZZ thử', ${userId}),
    ('2030-10-01', ${bd}, '2030-09-20', '2030-10-05', N'ZZ thử', ${userId}),
    ('2030-12-01', ${na}, '2030-11-01', '2030-12-02', N'ZZ thử', ${userId})`);
  return { bd, la, na, mx, my, userId };
}

describe.skipIf(!dbConfigured)('usp_Report_ForecastMonths / usp_Report_ForecastChanges trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('SP tồn tại', async () => {
    const r = await pool.request().query<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sys.procedures WHERE name IN (N'usp_Report_ForecastMonths', N'usp_Report_ForecastChanges')`);
    expect(r.recordset[0].n).toBe(2);
  });

  it('AC-RPT-04.1: ForecastMonths trả một tập, cột PeriodMonth và VersionCount, tháng mới nhất trước', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    // Phạm vi: chỉ tài khoản FACTORY gán BD, thấy tháng 11 (3 phiên bản BD: 01/10, 15/10, 01/11) và tháng 10 (1 phiên bản), không thấy tháng 12 của NA.
    const rows = await runMonths(tx, { OnlyUserID: [sql.Int, s.userId] });
    expect(Object.keys(rows[0])).toEqual(['PeriodMonth', 'VersionCount']);
    const mine = rows.filter((r) => ['2030-10-01', MONTH, '2030-12-01'].includes(String(day(r.PeriodMonth))));
    expect(mine.map((r) => [day(r.PeriodMonth), Number(r.VersionCount)])).toEqual([[MONTH, 3], ['2030-10-01', 1]]);
  }));

  it('AC-RPT-04.6: ForecastMonths không phạm vi (ADMIN) thấy cả tháng 12 của nhà máy khác; tháng sắp mới → cũ', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const rows = await runMonths(tx);
    const months = rows.map((r) => String(day(r.PeriodMonth)));
    expect(months).toEqual([...months].sort().reverse());
    const dec = rows.find((r) => day(r.PeriodMonth) === '2030-12-01');
    expect(Number(dec?.VersionCount)).toBe(1);
    // Tháng 11: ba VersionDate khác nhau cho mọi nhà máy (01/10, 15/10, 01/11), đếm khác biệt chứ không đếm dòng.
    expect(Number(rows.find((r) => day(r.PeriodMonth) === MONTH)?.VersionCount)).toBe(3);
  }));

  it('AC-RPT-04.1: ForecastChanges trả đúng 4 tập, đúng cột; ngày chốt C', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx, { FactoryID: [sql.Int, s.bd] });
    expect(sets).toHaveLength(4);
    expect(Object.keys(sets[0][0])).toEqual(['SnapshotDate']);
    expect(day(sets[0][0].SnapshotDate)).toBe(C);
    expect(Object.keys(sets[1][0])).toEqual([
      'PeriodMonth', 'VersionDate', 'FactoryID', 'FactoryCode', 'FactoryName', 'MaterialID', 'MaterialCode', 'MaterialName', 'ForecastQtyKg',
    ]);
    expect(Object.keys(sets[2][0])).toEqual(['SelectionID', 'PeriodMonth', 'FactoryID', 'VersionDate', 'EffectiveDate']);
    expect(Object.keys(sets[3][0])).toEqual(['FactoryID', 'VersionDate']);
  }));

  it('AC-RPT-04.2: trả mọi phiên bản của tháng 11 (7 dòng thử), không có tháng 10 và 12', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx);
    const mine = sets[1].filter((r) => [s.bd, s.la, s.na].includes(r.FactoryID as number));
    expect(mine.map((r) => [day(r.VersionDate), r.FactoryCode, r.MaterialCode, Number(r.ForecastQtyKg)])).toEqual([
      ['2030-10-01', 'ZZFBD', 'ZZFX', 1000], ['2030-10-01', 'ZZFBD', 'ZZFY', 400], ['2030-10-01', 'ZZFLA', 'ZZFX', 500],
      ['2030-10-15', 'ZZFBD', 'ZZFX', 1200], ['2030-10-15', 'ZZFBD', 'ZZFY', 400],
      ['2030-11-01', 'ZZFBD', 'ZZFX', 900], ['2030-11-01', 'ZZFLA', 'ZZFX', 600],
    ]);
    expect(new Set(mine.map((r) => day(r.PeriodMonth)))).toEqual(new Set([MONTH]));
  }));

  it('AC-RPT-04.4: lựa chọn file chốt chỉ của tháng đang xem', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx, { FactoryID: [sql.Int, s.bd] });
    expect(sets[2].map((r) => [day(r.PeriodMonth), day(r.VersionDate), day(r.EffectiveDate)])).toEqual([[MONTH, '2030-10-01', '2030-11-10']]);
  }));

  it('AC-RPT-04.3: tập (4) giữ phiên bản 01/11 của BD dù lọc nguyên liệu Y (Y không có dòng 01/11), không lọc theo nguyên liệu', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx, { FactoryID: [sql.Int, s.bd], MaterialID: [sql.Int, s.my] });
    expect(sets[1].map((r) => day(r.VersionDate))).toEqual(['2030-10-01', '2030-10-15']);
    expect(sets[3].map((r) => day(r.VersionDate))).toEqual(['2030-10-01', '2030-10-15', '2030-11-01']);
  }));

  it('AC-RPT-04.5: lọc nhà máy, nguyên liệu, mã/tên; thoát % _ [', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const byFac = await runChanges(tx, { FactoryID: [sql.Int, s.la] });
    expect(new Set(byFac[1].map((r) => r.FactoryCode))).toEqual(new Set(['ZZFLA']));
    const byMat = await runChanges(tx, { MaterialID: [sql.Int, s.my] });
    expect(new Set(byMat[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFY']));
    const byCode = await runChanges(tx, { Search: [sql.NVarChar(100), 'ZZFX'] });
    expect(new Set(byCode[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFX']));
    const byName = await runChanges(tx, { Search: [sql.NVarChar(100), 'Khoáng Y'] });
    expect(new Set(byName[1].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFY']));
    for (const literal of ['%', '_', '[']) {
      const r = await runChanges(tx, { Search: [sql.NVarChar(100), literal] });
      expect(r[1], `ký tự ${literal} phải khớp nghĩa đen`).toHaveLength(0);
    }
  }));

  it('AC-RPT-04.6: @OnlyUserID chỉ giữ dòng, lựa chọn, phiên bản của nhà máy gán; @FactoryID ngoài phạm vi → rỗng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx, { OnlyUserID: [sql.Int, s.userId] });
    expect(sets[1].length).toBeGreaterThan(0);
    expect(sets[1].every((r) => r.FactoryID === s.bd)).toBe(true);
    expect(sets[2].every((r) => r.FactoryID === s.bd)).toBe(true);
    expect(sets[3].every((r) => r.FactoryID === s.bd)).toBe(true);
    const out = await runChanges(tx, { OnlyUserID: [sql.Int, s.userId], FactoryID: [sql.Int, s.la] });
    expect(out[1]).toHaveLength(0);
    expect(out[2]).toHaveLength(0);
    expect(out[3]).toHaveLength(0);
  }));

  it('AC-RPT-04.7: tháng không có dự báo → các tập rỗng nhưng vẫn đủ 4 tập', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const sets = await runChanges(tx, { PeriodMonth: [sql.Date, '2031-07-01'], FactoryID: [sql.Int, s.bd] });
    expect(sets).toHaveLength(4);
    expect(sets[1]).toHaveLength(0);
    expect(sets[2]).toHaveLength(0);
    expect(sets[3]).toHaveLength(0);
  }));

  it('AC-RPT-00.3: tháng thiếu hoặc không phải ngày 1 → 50400', () => withRollback(pool, async (tx) => {
    const e1 = await runChanges(tx, { PeriodMonth: [sql.Date, '2030-11-15'] }).catch((e: unknown) => e);
    expect(bad(e1).number).toBe(50400);
    const e2 = await runChanges(tx, { PeriodMonth: [sql.Date, null] }).catch((e: unknown) => e);
    expect(bad(e2).number).toBe(50400);
  }));
});
