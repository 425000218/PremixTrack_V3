// test:db cho usp_Report_ForecastVersions và usp_Report_ForecastChanges (R4 Biến động dự báo, M15 mục 9; US-RPT-04, BR-75, BR-79, Q-131) trên PremixTrack_V3 (G8).
// SP chỉ đọc, nhưng dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày nạp thử nằm trong năm 2030 (luôn mới hơn dữ liệu thật); nhà máy, nguyên liệu thử
// mang mã "ZZ" nên lọc theo @FactoryID, @MaterialID tách khỏi dữ liệu thật.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
type Row = Record<string, unknown>;

const V1 = '2030-10-01';
const V2 = '2030-10-15';
const V3 = '2030-11-01';
const V4 = '2030-12-03';
const ALL3 = `${V3},${V2},${V1}`;
const bad = (e: unknown) => e as { number?: number; message: string };
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

async function runChanges(tx: Transaction, extra: Inputs = {}): Promise<Row[]> {
  const req = new sql.Request(tx);
  const inputs: Inputs = { VersionDates: [sql.NVarChar(sql.MAX), ALL3], ...extra };
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_ForecastChanges')).recordsets as unknown as Row[];
}

async function runVersions(tx: Transaction, extra: Inputs = {}): Promise<Row[]> {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(extra)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Report_ForecastVersions')).recordset as unknown as Row[];
}

/**
 * Số thử (BR-56: mỗi nhà máy một file riêng): lần nạp 01/10 (BD, LA; dự báo T10), 15/10 (chỉ BD; T10), 01/11 (BD, LA; T11 và BD còn một dòng T12 để thử
 * "tháng sớm nhất"), 03/12 (chỉ NA, nhà máy ngoài phạm vi). BD·X 1.000, 1.200, 900 (+7.777 ở T12, phải bị bỏ); LA·X 500, —, 600; BD·Y 400, 400, —;
 * BD·W (Ngoài premix) —, —, 50. Tài khoản FACTORY thử chỉ được gán BD.
 */
async function seed(tx: Transaction) {
  const mat = (code: string, name: string, group: string, category: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'${code}', N'${name}', N'${category}', N'${group}')`);
  const mx = await mat('ZZFX', 'ZZ Vitamin X dự báo', 'Premix', 'ZZ Vitamin');
  const my = await mat('ZZFY', 'ZZ Khoáng Y dự báo', 'Premix', 'ZZ Khoáng');
  const mw = await mat('ZZFW', 'ZZ Muối W dự báo', 'Ngoài premix', 'ZZ Muối');
  const fac = (code: string, wh: string, name: string) =>
    insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'${code}', N'${wh}', N'${name}', N'SOUTH')`);
  const bd = await fac('ZZFBD', 'ZZFWBD', 'ZZ Bình Dương');
  const la = await fac('ZZFLA', 'ZZFWLA', 'ZZ Long An');
  const na = await fac('ZZFNA', 'ZZFWNA', 'ZZ Nhà máy ngoài');
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_rpt_fc', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử dự báo', N'FACTORY')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, bd).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  const batchId = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '2030-11-18', N'zz_report_forecast.xlsx', ${userId})`);

  const fc = (month: string, version: string, f: number, m: number, kg: number) => `('${month}', '${version}', ${f}, ${m}, ${kg}, ${batchId})`;
  await new sql.Request(tx).query(`INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, FactoryID, MaterialID, ForecastQtyKg, BatchID) VALUES
    ${[
      fc('2030-10-01', V1, bd, mx, 1000), fc('2030-10-01', V1, bd, my, 400), fc('2030-10-01', V1, la, mx, 500),
      fc('2030-10-01', V2, bd, mx, 1200), fc('2030-10-01', V2, bd, my, 400),
      fc('2030-11-01', V3, bd, mx, 900), fc('2030-12-01', V3, bd, mx, 7777), fc('2030-11-01', V3, la, mx, 600), fc('2030-11-01', V3, bd, mw, 50),
      fc('2030-12-01', V4, na, mx, 333),
    ].join(', ')}`);
  return { bd, la, na, mx, my, mw, userId };
}

const lineKey = (r: Row) => [day(r.VersionDate), r.FactoryCode, r.MaterialCode, Number(r.ForecastQtyKg)];

describe.skipIf(!dbConfigured)('usp_Report_ForecastVersions / usp_Report_ForecastChanges trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('SP tồn tại, usp_Report_ForecastMonths đã được thay', async () => {
    const r = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.procedures WHERE name IN (N'usp_Report_ForecastVersions', N'usp_Report_ForecastChanges')`);
    expect(r.recordset[0].n).toBe(2);
  });

  it('AC-RPT-04.1: ForecastVersions trả một tập, cột VersionDate và PeriodMonth, lần nạp mới nhất trước', () =>
    withRollback(pool, async (tx) => {
      await seed(tx);
      const rows = await runVersions(tx);
      expect(Object.keys(rows[0])).toEqual(['VersionDate', 'PeriodMonth']);
      const dates = rows.map((r) => String(day(r.VersionDate)));
      expect(dates).toEqual([...dates].sort().reverse());
    }));

  it('AC-RPT-04.1: tháng dự báo của lần nạp là tháng SỚM NHẤT (01/11 có dòng T11 và T12 → T11); ADMIN thấy cả lần nạp 03/12 của nhà máy khác', () =>
    withRollback(pool, async (tx) => {
      await seed(tx);
      const rows = await runVersions(tx);
      const mine = rows.filter((r) => String(day(r.VersionDate)).startsWith('2030'));
      expect(mine.map((r) => [day(r.VersionDate), day(r.PeriodMonth)])).toEqual([
        [V4, '2030-12-01'], [V3, '2030-11-01'], [V2, '2030-10-01'], [V1, '2030-10-01'],
      ]);
    }));

  it('AC-RPT-04.6: ForecastVersions với @OnlyUserID chỉ tính nhà máy gán (BD): không thấy lần nạp 03/12 của NA', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const rows = await runVersions(tx, { OnlyUserID: [sql.Int, s.userId] });
      expect(rows.map((r) => [day(r.VersionDate), day(r.PeriodMonth)])).toEqual([[V3, '2030-11-01'], [V2, '2030-10-01'], [V1, '2030-10-01']]);
    }));

  it('AC-RPT-04.1: ForecastChanges trả đúng một tập, đúng cột (có Nhóm, Loại)', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const sets = await runChanges(tx, { FactoryID: [sql.Int, s.bd] });
      expect(sets).toHaveLength(1);
      expect(Object.keys(sets[0][0])).toEqual([
        'VersionDate', 'PeriodMonth', 'FactoryID', 'FactoryCode', 'FactoryName', 'MaterialID', 'MaterialCode', 'MaterialName', 'MaterialGroup', 'Category', 'ForecastQtyKg',
      ]);
    }));

  it('AC-RPT-04.1: chỉ trả dòng của các lần nạp được chọn; mỗi (lần nạp, nhà máy, nguyên liệu) đúng một dòng, dòng T12 của bản 01/11 bị bỏ', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const sets = await runChanges(tx);
      const mine = sets[0].filter((r) => [s.bd, s.la, s.na].includes(r.FactoryID as number));
      expect(mine.map(lineKey)).toEqual([
        [V1, 'ZZFBD', 'ZZFX', 1000], [V1, 'ZZFBD', 'ZZFY', 400], [V1, 'ZZFLA', 'ZZFX', 500],
        [V2, 'ZZFBD', 'ZZFX', 1200], [V2, 'ZZFBD', 'ZZFY', 400],
        [V3, 'ZZFBD', 'ZZFW', 50], [V3, 'ZZFBD', 'ZZFX', 900], [V3, 'ZZFLA', 'ZZFX', 600],
      ]);
      expect(day(mine.find((r) => r.VersionDate && day(r.VersionDate) === V3 && r.MaterialCode === 'ZZFX')?.PeriodMonth)).toBe('2030-11-01');
      const only = await runChanges(tx, { VersionDates: [sql.NVarChar(sql.MAX), `${V3}, ${V1}`] });
      expect(new Set(only[0].filter((r) => [s.bd, s.la].includes(r.FactoryID as number)).map((r) => day(r.VersionDate)))).toEqual(new Set([V3, V1]));
    }));

  it('AC-RPT-04.2: tháng sớm nhất xác định TRƯỚC khi lọc nguyên liệu (lọc riêng nguyên liệu W vẫn đúng dòng T11)', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const sets = await runChanges(tx, { FactoryID: [sql.Int, s.bd], MaterialID: [sql.Int, s.mx], VersionDates: [sql.NVarChar(sql.MAX), V3] });
      expect(sets[0].map(lineKey)).toEqual([[V3, 'ZZFBD', 'ZZFX', 900]]);
    }));

  it('AC-RPT-04.5: lọc nhà máy, nhóm, loại, nguyên liệu, mã/tên; thoát % _ [', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const byFac = await runChanges(tx, { FactoryID: [sql.Int, s.la] });
      expect(new Set(byFac[0].map((r) => r.FactoryCode))).toEqual(new Set(['ZZFLA']));
      const byGroup = await runChanges(tx, { MaterialGroup: [sql.NVarChar(20), 'Ngoài premix'], Search: [sql.NVarChar(100), 'ZZF'] });
      expect(new Set(byGroup[0].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFW']));
      const byCat = await runChanges(tx, { Category: [sql.NVarChar(50), 'ZZ Khoáng'] });
      expect(new Set(byCat[0].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFY']));
      const byMat = await runChanges(tx, { MaterialID: [sql.Int, s.my] });
      expect(new Set(byMat[0].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFY']));
      const byName = await runChanges(tx, { Search: [sql.NVarChar(100), 'Khoáng Y'] });
      expect(new Set(byName[0].map((r) => r.MaterialCode))).toEqual(new Set(['ZZFY']));
      for (const literal of ['%', '_', '[']) {
        const r = await runChanges(tx, { Search: [sql.NVarChar(100), literal] });
        expect(r[0], `ký tự ${literal} phải khớp nghĩa đen`).toHaveLength(0);
      }
    }));

  it('AC-RPT-04.6: @OnlyUserID chỉ giữ dòng của nhà máy gán; @FactoryID ngoài phạm vi → rỗng', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const sets = await runChanges(tx, { OnlyUserID: [sql.Int, s.userId], VersionDates: [sql.NVarChar(sql.MAX), `${ALL3},${V4}`] });
      expect(sets[0].length).toBeGreaterThan(0);
      expect(sets[0].every((r) => r.FactoryID === s.bd)).toBe(true);
      const out = await runChanges(tx, { OnlyUserID: [sql.Int, s.userId], FactoryID: [sql.Int, s.la] });
      expect(out[0]).toHaveLength(0);
    }));

  it('AC-RPT-04.7: lần nạp không có dòng nào → tập rỗng nhưng vẫn đủ một tập', () =>
    withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const sets = await runChanges(tx, { VersionDates: [sql.NVarChar(sql.MAX), '2031-07-01'], FactoryID: [sql.Int, s.bd] });
      expect(sets).toHaveLength(1);
      expect(sets[0]).toHaveLength(0);
    }));

  it('AC-RPT-00.3: danh sách ngày nạp thiếu, rỗng hoặc sai định dạng → 50400', () =>
    withRollback(pool, async (tx) => {
      for (const value of [null, '', ' , ', 'abc', `${V1},khong-phai-ngay`]) {
        const e = await runChanges(tx, { VersionDates: [sql.NVarChar(sql.MAX), value] }).catch((err: unknown) => err);
        expect(bad(e).number, `VersionDates = ${String(value)}`).toBe(50400);
      }
    }));
});
