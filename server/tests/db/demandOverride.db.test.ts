// test:db cho SP F04b Nhu cầu sửa tay trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK (nên bảng chỉ thêm dòng
// fact_Demand_Override không để lại dòng nào). Ngày chốt thử 2099-03-10 (lớn hơn mọi ngày thật nên là "ngày chốt mới nhất" của SP);
// mã nhà máy, nguyên liệu bắt đầu bằng "ZZ". SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài: mỗi ca lỗi là thao tác CUỐI
// của một withRollback riêng. Kiểm thêm tập 1 và tập 12 mở rộng của usp_Position_LoadSnapshot (cờ BR-49 → BR-51).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMAND_OVERRIDE_SORT_COLUMNS } from '../../src/modules/demand-override/ports.js';
import { toListRow, toOverrideRow } from '../../src/modules/demand-override/repositories/sql-demand-override.repository.js';
import { latestOverride, pickDemandOverride } from '../../src/modules/position/domain/demandOverride.js';
import { toSnapshot } from '../../src/modules/position/repositories/sql-position.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const C = '2099-03-10';
const MONTH = '2099-03-01';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);

/** ZZD1 (người dùng thử gán ZZD2), ZZD2; ZZ41 ở ZZD1 có SOH 5.000; ZZ42 ở ZZD2; ZZ43 ở ZZD2 cặp ngừng dùng. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ41', N'ZZ Vitamin sửa tay', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ42', N'ZZ Khoáng sửa tay', N'ZZ Khoáng', N'Premix')`);
  const m3 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ43', N'ZZ Ngừng dùng', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZD1', N'ZZDK1', N'ZZ sửa tay NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZD2', N'ZZDK2', N'ZZ sửa tay NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_dov_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử sửa tay', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f2}, ${m2}, 1)`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked, IsActive) VALUES (${f2}, ${m3}, 1, 0)`);
  const batch = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'ONHAND', '${C}', N'zz_onhand.xlsx', ${user})`);
  await run(tx, `INSERT INTO dbo.fact_Inventory_SOH (SnapshotDate, FactoryID, MaterialID, SohQtyKg, BatchID) VALUES ('${C}', ${f1}, ${m1}, 5000, ${batch})`);
  return { f1, f2, m1, m2, m3, user, batch };
}
type Seed = Awaited<ReturnType<typeof seed>>;
const bad = (e: unknown) => e as { number?: number; message: string };

interface CreateArgs {
  f?: number;
  m?: number;
  month?: string;
  effective?: string;
  kg?: number | null;
  reason?: string | null;
}
async function create(tx: Transaction, s: Seed, a: CreateArgs = {}) {
  const r = await new sql.Request(tx)
    .input('FactoryID', sql.Int, a.f ?? s.f1).input('MaterialID', sql.Int, a.m ?? s.m1)
    .input('PeriodMonth', sql.Date, a.month ?? MONTH).input('EffectiveDate', sql.Date, a.effective ?? C)
    .input('DemandQtyKg', sql.Decimal(18, 0), a.kg === undefined ? 4000 : a.kg).input('Reason', sql.NVarChar(250), a.reason === undefined ? 'Tăng ca đột xuất' : a.reason)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_dov_user').input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute('dbo.usp_DemandOverride_Create');
  return Number((r.recordset[0] as { OverrideID: number | string }).OverrideID);
}
async function history(tx: Transaction, f: number, m: number, p: { month?: string; onlyUserId?: number | null } = {}) {
  const r = await new sql.Request(tx)
    .input('FactoryID', sql.Int, f).input('MaterialID', sql.Int, m).input('PeriodMonth', sql.Date, p.month ?? null).input('OnlyUserID', sql.Int, p.onlyUserId ?? null)
    .execute('dbo.usp_DemandOverride_History');
  const sets = r.recordsets as unknown as Record<string, unknown>[][];
  return { latest: sets[0][0].LatestSnapshotDate as Date | null, rows: sets[1].map(toOverrideRow) };
}
async function list(tx: Transaction, p: Record<string, unknown> = {}) {
  const req = new sql.Request(tx)
    .input('Search', sql.NVarChar(100), p.search ?? null).input('FactoryID', sql.Int, p.factoryId ?? null).input('MaterialID', sql.Int, null)
    .input('PeriodMonth', sql.Date, p.month ?? null).input('OnlyUserID', sql.Int, p.onlyUserId ?? null)
    .input('SortColumn', sql.NVarChar(20), p.sort ?? 'createdAt').input('SortDesc', sql.Bit, p.desc ?? true)
    .input('Offset', sql.Int, p.offset ?? 0).input('Limit', sql.Int, p.limit ?? null);
  const sets = (await req.execute('dbo.usp_DemandOverride_List')).recordsets as unknown as Record<string, unknown>[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1].filter((r) => String(r.FactoryCode).startsWith('ZZ')).map(toListRow) };
}
const auditOf = async (tx: Transaction, key: number) =>
  (await new sql.Request(tx).query<{ Detail: string; Result: string; Username: string }>(
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'demand-override.create' AND EntityKey = N'${key}' AND EntityType = N'fact_Demand_Override'`,
  )).recordset;
const countRows = async (tx: Transaction, s: Seed) =>
  Number((await new sql.Request(tx).query<{ N: number }>(`SELECT COUNT(*) AS N FROM dbo.fact_Demand_Override WHERE FactoryID IN (${s.f1}, ${s.f2})`)).recordset[0].N);
const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

describe.skipIf(!dbConfigured)('stored procedure nhu cầu sửa tay trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 3 SP của F04b, và không SP nào UPDATE / DELETE fact_Demand_Override (G2a, đọc sys.sql_modules)', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]DemandOverride[_]%' ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_DemandOverride_Create', 'usp_DemandOverride_History', 'usp_DemandOverride_List']);
    const writers = await pool.request().query<{ name: string }>(
      `SELECT p.name FROM sys.procedures p JOIN sys.sql_modules m ON m.object_id = p.object_id
       WHERE m.definition LIKE N'%fact[_]Demand[_]Override%' AND (m.definition LIKE N'%UPDATE dbo.fact[_]Demand[_]Override%' OR m.definition LIKE N'%DELETE FROM dbo.fact[_]Demand[_]Override%' OR m.definition LIKE N'%DELETE dbo.fact[_]Demand[_]Override%')`,
    );
    expect(writers.recordset).toEqual([]);
  });

  it('AC-LOC-03.1: lưu 4.000 kg → có OverrideID, đúng cặp, tháng, ngày áp dụng, người sửa; nhật ký demand-override.create cùng transaction, Detail {"old":null,"new":…} (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, { reason: '  Tăng ca đột xuất  ' });
    const { rows, latest } = await history(tx, s.f1, s.m1);
    expect(iso(latest)).toBe(C); // ngày chốt mới nhất lấy từ SOH
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ overrideId: id, periodMonth: MONTH, effectiveDate: C, demandKg: 4000, reason: 'Tăng ca đột xuất', createdByName: 'zz_dov_user' });
    const [entry, ...rest] = await auditOf(tx, id);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({ old: null, new: { periodMonth: MONTH, effectiveDate: C, demandQtyKg: 4000, reason: 'Tăng ca đột xuất' } });
  }));

  it('AC-LOC-03.4: sửa 3 lần (4.000 → 6.000 → bỏ) = 3 dòng MỚI, dòng cũ không đổi; nhật ký lần sau có "old" là dòng trước; bỏ sửa tay ghi demandQtyKg null', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const first = await create(tx, s, { effective: '2099-03-05', kg: 4000, reason: 'Lần 1' });
    const beforeRow = (await history(tx, s.f1, s.m1)).rows.find((r) => r.overrideId === first)!;
    const second = await create(tx, s, { effective: '2099-03-08', kg: 6000, reason: 'Lần 2' });
    const third = await create(tx, s, { effective: C, kg: null, reason: 'Dùng Forecast mới' });
    expect(await countRows(tx, s)).toBe(3);

    const { rows } = await history(tx, s.f1, s.m1);
    expect(rows.map((r) => [r.overrideId, r.demandKg])).toEqual([[third, null], [second, 6000], [first, 4000]]); // mới nhất trước
    expect(rows.find((r) => r.overrideId === first)).toEqual(beforeRow); // dòng cũ không đổi
    expect(latestOverride(rows)?.overrideId).toBe(third);

    expect(JSON.parse((await auditOf(tx, second))[0].Detail)).toEqual({
      old: { periodMonth: MONTH, effectiveDate: '2099-03-05', demandQtyKg: 4000, reason: 'Lần 1' },
      new: { periodMonth: MONTH, effectiveDate: '2099-03-08', demandQtyKg: 6000, reason: 'Lần 2' },
    });
    expect(JSON.parse((await auditOf(tx, third))[0].Detail).new).toEqual({ periodMonth: MONTH, effectiveDate: C, demandQtyKg: null, reason: 'Dùng Forecast mới' });
  }));

  it('AC-LOC-03.4: lịch sử lọc theo tháng; tháng khác không lẫn vào', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { kg: 4000 });
    await create(tx, s, { month: '2099-04-01', effective: '2099-04-01', kg: 100 });
    expect((await history(tx, s.f1, s.m1)).rows.map((r) => r.periodMonth)).toEqual(['2099-04-01', MONTH]);
    expect((await history(tx, s.f1, s.m1, { month: MONTH })).rows.map((r) => r.periodMonth)).toEqual([MONTH]);
  }));

  it('AC-LOC-03.5: OnlyUserID — người dùng chỉ được gán ZZD2 không thấy dòng của ZZD1 trong lịch sử và danh sách', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { f: s.f1, m: s.m1 });
    await create(tx, s, { f: s.f2, m: s.m2 });
    expect((await history(tx, s.f1, s.m1, { onlyUserId: s.user })).rows).toEqual([]);
    expect((await history(tx, s.f2, s.m2, { onlyUserId: s.user })).rows).toHaveLength(1);
    const scoped = await list(tx, { onlyUserId: s.user });
    expect(scoped.rows.map((r) => r.factoryCode)).toEqual(['ZZD2']);
    const all = await list(tx);
    expect(new Set(all.rows.map((r) => r.factoryCode))).toEqual(new Set(['ZZD1', 'ZZD2']));
  }));

  it('danh sách: lọc nhà máy, tháng, tìm mã NL / lý do; phân trang OFFSET/FETCH; mọi cột sắp xếp chạy được', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { f: s.f1, m: s.m1, kg: 4000, reason: 'Tăng ca' });
    await create(tx, s, { f: s.f1, m: s.m1, kg: 5000, reason: 'Đơn gấp khách VIP' });
    await create(tx, s, { f: s.f2, m: s.m2, month: '2099-04-01', effective: '2099-04-01', kg: 100, reason: 'Tháng sau' });
    expect((await list(tx, { factoryId: s.f1 })).rows).toHaveLength(2);
    expect((await list(tx, { month: '2099-04-01' })).rows.map((r) => r.materialCode)).toEqual(['ZZ42']);
    expect((await list(tx, { search: 'ZZ41' })).rows).toHaveLength(2);
    expect((await list(tx, { search: 'gấp' })).rows.map((r) => r.reason)).toEqual(['Đơn gấp khách VIP']);
    expect((await list(tx, { search: '%' })).rows).toHaveLength(0); // ký tự % được thoát, không khớp tất cả
    const page = await list(tx, { sort: 'demandKg', desc: false, limit: 2, offset: 0 });
    expect(page.rows.length).toBeLessThanOrEqual(2);
    expect(page.total).toBeGreaterThanOrEqual(3);
    for (const sort of DEMAND_OVERRIDE_SORT_COLUMNS) await list(tx, { sort, desc: false });
    const byKg = (await list(tx, { sort: 'demandKg', desc: true, factoryId: s.f1 })).rows.map((r) => r.demandKg);
    expect(byKg).toEqual([5000, 4000]);
  }));

  it('AC-LOC-03.1: bảng vị thế thấy số vừa lưu — tập 4 của usp_Position_LoadSnapshot trả dòng của tháng C có ngày áp dụng ≤ C, domain chọn dòng mới nhất', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { effective: '2099-03-05', kg: 4000 });
    await create(tx, s, { effective: '2099-03-08', kg: 6000 });
    await create(tx, s, { f: s.f1, m: s.m1, month: '2099-04-01', effective: '2099-04-01', kg: 9 }); // tháng sau: không vào tập 4 của C
    const sets = (await new sql.Request(tx).input('SnapshotDate', sql.Date, C).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, s.m1).input('OnlyUserID', sql.Int, null)
      .execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][];
    const snapshot = toSnapshot(sets, C);
    const pair = snapshot.pairs.find((p) => p.factoryId === s.f1)!;
    expect(pair.demandOverrides.map((o) => o.demandKg)).toEqual(expect.arrayContaining([4000, 6000]));
    expect(pair.demandOverrides).toHaveLength(2);
    expect(pickDemandOverride(pair.demandOverrides, C)?.demandKg).toBe(6000);
  }));

  it('AC-POS-02.4: usp_Position_LoadSnapshot trả thêm 3 tham số BR-49 → BR-51 ở tập 1 (mặc định 60, 20, 30) và tập 12 ngày chốt Movement sớm nhất (tập 13 → 15 là dữ liệu thô dự báo, TASK-du-bao-chot)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await run(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) VALUES (N'MOVEMENT', '2099-01-02', N'zz_mov.xlsx', ${s.user})`);
    const sets = (await new sql.Request(tx).input('SnapshotDate', sql.Date, C).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, s.m1).input('OnlyUserID', sql.Int, null)
      .execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][];
    expect(sets).toHaveLength(17); // 15 tập cũ + tập 16 TransferInbound, tập 17 PlannedTransfers (F09)
    const config = sets[0][0];
    expect(config).toHaveProperty('UnusedStockDays');
    expect(config).toHaveProperty('ReorderCoverDays');
    expect(config).toHaveProperty('UsageDeviationPct');
    const snapshot = toSnapshot(sets, C);
    expect(snapshot.stockFlags.config.unusedStockDays).toBeGreaterThanOrEqual(1);
    // Ngày chốt Movement sớm nhất toàn hệ thống: không muộn hơn ngày thử 2099-01-02 (DB có thể đã có file thật sớm hơn).
    expect(snapshot.stockFlags.movementFirstDate! <= '2099-01-02').toBe(true);
  }));

  it('AC-LOC-03.2, AC-LOC-03.3: kg âm → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const err = bad(await create(tx, s, { kg: -1 }).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain('không âm');
  }));

  it('AC-LOC-03.3: lý do rỗng hoặc toàn khoảng trắng → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, { reason: '   ' }).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('tháng không phải ngày 1 → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, { month: '2099-03-05', effective: '2099-03-05' }).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('ngày áp dụng ngoài tháng → 50400 (báo trước khi chạm CK_DemOv_Effective)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, { effective: '2099-04-01' }).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('cặp ngừng dùng → 50400; cặp không có → 50404 (cả Create và History)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, { f: s.f2, m: s.m3 }).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('cặp không có → 50404 ở Create', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, { f: s.f1, m: s.m2 }).catch((e: unknown) => e)).number).toBe(50404); // ZZ42 chỉ gán cho ZZD2
  }));

  it('cặp không có → 50404 ở History', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await history(tx, s.f1, s.m2).catch((e: unknown) => e)).number).toBe(50404);
  }));

  it('lỗi giữa chừng không để lại dòng hay nhật ký nào (transaction của SP hoàn tác)', async () => {
    const before = Number((await pool.request().query<{ N: number }>(`SELECT COUNT(*) AS N FROM dbo.fact_Demand_Override`)).recordset[0].N);
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await create(tx, s, { kg: -5 }).catch(() => undefined);
    });
    const after = Number((await pool.request().query<{ N: number }>(`SELECT COUNT(*) AS N FROM dbo.fact_Demand_Override`)).recordset[0].N);
    expect(after).toBe(before);
  });
});
