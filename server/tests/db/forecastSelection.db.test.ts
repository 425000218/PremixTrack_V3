// test:db cho SP "file chốt dự báo" (TASK-du-bao-chot, PR-A; BR-55 → BR-57; US-SUP-11) trên PremixTrack_V3 (G8): dữ liệu thử chèn
// trong transaction rồi ROLLBACK; tháng 2099-04, mã nhà máy ZZF…, người dùng zz_… SP lỗi (THROW) tự ROLLBACK cả transaction ngoài
// nên mỗi ca lỗi chạy trong một withRollback riêng.
// TRẠNG THÁI: soạn ngày 08/11/2026, CHƯA chạy (chờ chủ dự án duyệt chạy migration 007 và các SP lên PremixTrack_V3).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toSnapshot } from '../../src/modules/position/repositories/sql-position.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const MONTH = '2099-04-01';
const C = '2099-04-25';
const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // dạng bcrypt, không ứng với mật khẩu nào

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);

function sqlNumbers(err: unknown): number[] {
  const e = err as { number?: number; precedingErrors?: { number?: number }[] };
  return [e?.number, ...(e?.precedingErrors ?? []).map((p) => p.number)].filter((n): n is number => typeof n === 'number');
}

/** 2 nhà máy, 2 NL, 1 người dùng; mỗi nhà máy có version 02/04 và 16/04, nhà máy f2 có thêm file riêng 20/04 (NL 2 vắng). */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, BagKg) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ31', N'ZZ dự báo 1', N'ZZ', N'Premix', 25)`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, BagKg) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ32', N'ZZ dự báo 2', N'ZZ', N'Premix', 25)`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZF31', N'ZZW31', N'ZZ dự báo NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZF32', N'ZZW32', N'ZZ dự báo NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID AS ID VALUES (N'zz_fc_user', N'${FAKE_HASH}', N'Người chọn dự báo thử', N'PLANNER')`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m1}, 1), (${f2}, ${m2}, 1)`);
  const batch = (file: string) =>
    insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, PeriodMonth, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'FORECAST', '${C}', '${MONTH}', N'${file}', ${user})`);
  const bFull = await batch('ZZ full.xlsx');
  const bOwn = await batch('ZZ riêng NM2.xlsx');
  const fc = (version: string, f: number, m: number, qty: number, b: number) =>
    run(tx, `INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, ForecastWeek, FactoryID, MaterialID, ForecastQtyKg, BatchID) VALUES ('${MONTH}', '${version}', 14, ${f}, ${m}, ${qty}, ${b})`);
  for (const v of ['2099-04-02', '2099-04-16']) for (const f of [f1, f2]) for (const m of [m1, m2]) await fc(v, f, m, v.endsWith('02') ? 100 : 110, bFull);
  await fc('2099-04-20', f2, m1, 250, bOwn);
  return { m1, m2, f1, f2, user, bFull, bOwn };
}

type S = Awaited<ReturnType<typeof seed>>;
const select = (tx: Transaction, s: S, over: { f?: number; version?: string | null; effective?: string; month?: string; user?: number } = {}) =>
  new sql.Request(tx)
    .input('PeriodMonth', sql.Date, over.month ?? MONTH)
    .input('FactoryID', sql.Int, over.f ?? s.f2)
    .input('VersionDate', sql.Date, over.version === undefined ? '2099-04-02' : over.version)
    .input('EffectiveDate', sql.Date, over.effective ?? '2099-04-22')
    .input('Reason', sql.NVarChar(200), 'ZZ thử')
    .input('ActorUserID', sql.Int, over.user ?? s.user)
    .input('ActorUsername', sql.NVarChar(50), 'zz_fc_user')
    .input('IpAddress', sql.NVarChar(45), null)
    .execute('dbo.usp_Forecast_SelectFinal');

async function snapshotOn(tx: Transaction, date: string, s: S) {
  const sets = (await new sql.Request(tx).input('SnapshotDate', sql.Date, date).input('FactoryID', sql.Int, null).input('MaterialID', sql.Int, null).input('OnlyUserID', sql.Int, null)
    .execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][];
  const snap = toSnapshot(sets, date);
  const pick = (f: number, m: number) => snap.pairs.find((p) => p.factoryId === f && p.materialId === m)!;
  return { sets, pick, s };
}

describe.skipIf(!dbConfigured)('SP file chốt dự báo trên PremixTrack_V3 (TASK-du-bao-chot)', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ bảng cfg_Forecast_Selection và 5 SP mới/đổi', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Forecast_ListVersions', N'usp_Forecast_ListSelections', N'usp_Forecast_SelectFinal', N'usp_Forecast_PreviewReplace', N'usp_Position_LoadSnapshot') ORDER BY name`,
    );
    expect(r.recordset).toHaveLength(5);
    expect((await pool.request().query(`SELECT OBJECT_ID(N'dbo.cfg_Forecast_Selection') AS id`)).recordset[0].id).not.toBeNull();
  });

  it('AC-SUP-03.4: PreviewReplace đếm dòng hiện có của version theo nhà máy; version không có dòng → rỗng; thiếu tham số → 50400', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const preview = async (version: string) =>
        (await new sql.Request(tx).input('PeriodMonth', sql.Date, MONTH).input('VersionDate', sql.Date, version).execute('dbo.usp_Forecast_PreviewReplace')).recordset as unknown as Record<string, unknown>[];
      expect(await preview('2099-04-02')).toEqual([
        { FactoryID: s.f1, FactoryCode: 'ZZF31', ExistingRows: 2 },
        { FactoryID: s.f2, FactoryCode: 'ZZF32', ExistingRows: 2 },
      ]);
      expect(await preview('2099-04-20')).toEqual([{ FactoryID: s.f2, FactoryCode: 'ZZF32', ExistingRows: 1 }]); // file riêng nhà máy 2
      expect(await preview('2099-04-30')).toEqual([]);
    });
    await withRollback(pool, async (tx) => {
      const err = await new sql.Request(tx).input('PeriodMonth', sql.Date, null).input('VersionDate', sql.Date, null).execute('dbo.usp_Forecast_PreviewReplace').catch((e) => e);
      expect(sqlNumbers(err)).toContain(50400);
    });
  });

  it('AC-SUP-11.1: ListVersions trả version theo (tháng, nhà máy, ngày bản) với số cặp, tổng kg, file nạp; lọc, tìm, sắp xếp, phân trang', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const list = async (extra: Record<string, unknown> = {}) => {
      const req = new sql.Request(tx).input('PeriodMonth', sql.Date, MONTH);
      for (const [k, v] of Object.entries(extra)) req.input(k, v as never);
      const r = await req.execute('dbo.usp_Forecast_ListVersions');
      const sets = r.recordsets as unknown as Record<string, unknown>[][];
      return { total: sets[0][0].TotalItems as number, rows: sets[1] };
    };
    const all = await list({ FactoryID: s.f2, SortColumn: 'versionDate', SortDesc: false });
    expect(all.total).toBe(3);
    expect(all.rows.map((r) => (r.VersionDate as Date).toISOString().slice(0, 10))).toEqual(['2099-04-02', '2099-04-16', '2099-04-20']);
    expect(all.rows[0]).toMatchObject({ PairCount: 2, TotalKg: 200, BatchID: s.bFull, FileName: 'ZZ full.xlsx' });
    expect(all.rows[2]).toMatchObject({ PairCount: 1, TotalKg: 250, BatchID: s.bOwn }); // file riêng nhà máy (BR-56)
    expect((await list({ FactoryID: s.f1 })).total).toBe(2);
    expect((await list({ Search: 'riêng', FactoryID: s.f2 })).total).toBe(1);
    const page = await list({ FactoryID: s.f2, SortColumn: 'versionDate', SortDesc: true, Offset: 1, Limit: 1 });
    expect(page.total).toBe(3);
    expect(page.rows.map((r) => (r.VersionDate as Date).toISOString().slice(0, 10))).toEqual(['2099-04-16']);
  }));

  it('AC-SUP-11.2: SelectFinal thêm một dòng chọn, ghi nhật ký cũ/mới; LoadSnapshot dùng file đã chọn từ ngày hiệu lực, ngày chốt trước đó không đổi', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const before = await snapshotOn(tx, C, s);
    expect(before.pick(s.f2, s.m1)).toMatchObject({ forecastMonthKg: 250, forecastVersionDate: '2099-04-20', forecastSource: 'DEFAULT' });
    expect(before.pick(s.f2, s.m2)).toMatchObject({ forecastMonthKg: null, forecastSource: null }); // NL vắng trong file riêng: không có dự báo

    const id = (await select(tx, s)).recordset[0].SelectionID as number;
    expect(id).toBeGreaterThan(0);
    const after = await snapshotOn(tx, C, s);
    expect(after.pick(s.f2, s.m1)).toMatchObject({ forecastMonthKg: 100, forecastVersionDate: '2099-04-02', forecastSource: 'SELECTED' });
    expect(after.pick(s.f2, s.m2)).toMatchObject({ forecastMonthKg: 100, forecastSource: 'SELECTED' });
    expect(after.pick(s.f1, s.m1)).toMatchObject({ forecastMonthKg: 110, forecastVersionDate: '2099-04-16', forecastSource: 'DEFAULT' }); // nhà máy khác không đổi
    const earlier = await snapshotOn(tx, '2099-04-21', s); // trước ngày hiệu lực 22/04
    expect(earlier.pick(s.f2, s.m1)).toMatchObject({ forecastMonthKg: 250, forecastSource: 'DEFAULT' });

    const log = (await new sql.Request(tx).query<{ Action: string; Detail: string; EntityKey: string }>(
      `SELECT TOP (1) Action, Detail, EntityKey FROM dbo.sys_Audit_Log WHERE Username = N'zz_fc_user' ORDER BY AuditID DESC`)).recordset[0];
    expect(log.Action).toBe('forecast.select');
    expect(log.EntityKey).toBe(String(id));
    expect(JSON.parse(log.Detail)).toMatchObject({ old: null, new: { versionDate: '2099-04-02', effectiveDate: '2099-04-22' } });
  }));

  it('AC-SUP-11.3: về mặc định là một dòng mới (VersionDate NULL), không xóa dòng cũ; nhật ký forecast.reset ghi cũ/mới', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await select(tx, s);
    await select(tx, s, { version: null, effective: '2099-04-23' });
    expect((await new sql.Request(tx).query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.cfg_Forecast_Selection WHERE FactoryID = ${s.f2}`)).recordset[0].n).toBe(2);
    const sets = await new sql.Request(tx).input('PeriodMonth', sql.Date, MONTH).input('FactoryID', sql.Int, s.f2).execute('dbo.usp_Forecast_ListSelections');
    const rows = sets.recordset as unknown as Record<string, unknown>[];
    expect(rows.map((r) => r.VersionDate)).toEqual([null, new Date('2099-04-02T00:00:00Z')]); // mới nhất trước
    const log = (await new sql.Request(tx).query<{ Action: string; Detail: string }>(`SELECT TOP (1) Action, Detail FROM dbo.sys_Audit_Log WHERE Username = N'zz_fc_user' ORDER BY AuditID DESC`)).recordset[0];
    expect(log.Action).toBe('forecast.reset');
    expect(JSON.parse(log.Detail)).toMatchObject({ old: { versionDate: '2099-04-02' }, new: { versionDate: null } });
    const snap = await snapshotOn(tx, '2099-04-25', s);
    expect(snap.pick(s.f2, s.m1)).toMatchObject({ forecastMonthKg: 250, forecastSource: 'DEFAULT' });
  }));

  it('AC-SUP-11.5: version không có dòng của nhà máy → 404 (50404), không ghi gì', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const err = await select(tx, s, { f: s.f1, version: '2099-04-20' }).catch((e: unknown) => e); // 20/04 chỉ có nhà máy f2
      expect(sqlNumbers(err)).toContain(50404);
    });
  });

  it('AC-SUP-11.5: ngày hiệu lực ngoài tháng, tháng không phải ngày 1 → 400 (50400); nhà máy không có → 404', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      expect(sqlNumbers(await select(tx, s, { effective: '2099-05-01' }).catch((e: unknown) => e))).toContain(50400);
    });
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      expect(sqlNumbers(await select(tx, s, { month: '2099-04-10' }).catch((e: unknown) => e))).toContain(50400);
    });
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      expect(sqlNumbers(await select(tx, s, { f: 2147483000 }).catch((e: unknown) => e))).toContain(50404);
    });
  });

  it('AC-SUP-11.6: file đã chọn có ngày bản sau ngày chốt xem thì LoadSnapshot không trả version đó (domain rơi về mặc định)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await select(tx, s, { version: '2099-04-20', effective: '2099-04-10' });
    const snap = await snapshotOn(tx, '2099-04-18', s); // 20/04 sau C = 18/04
    expect(snap.sets[12].some((r) => (r.VersionDate as Date).toISOString().slice(0, 10) === '2099-04-20')).toBe(false);
    expect(snap.pick(s.f2, s.m1)).toMatchObject({ forecastMonthKg: 110, forecastVersionDate: '2099-04-16', forecastSource: 'DEFAULT' });
  }));

  it('bảng chỉ thêm dòng: CHECK ngày hiệu lực trong tháng chặn ghi trực tiếp ngoài tháng', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const err = await run(tx, `INSERT INTO dbo.cfg_Forecast_Selection (PeriodMonth, FactoryID, VersionDate, EffectiveDate, SelectedBy) VALUES ('${MONTH}', ${s.f1}, NULL, '2099-05-02', ${s.user})`).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(547);
    });
  });
});
