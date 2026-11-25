// test:db cho SP F06 Tồn bị khóa trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày chốt thử 2099-03-10
// (lớn hơn mọi ngày thật nên là "ngày chốt mới nhất" của SP); mã nhà máy, nguyên liệu bắt đầu bằng "ZZ".
// Hai lệnh khóa cạnh tranh THẬT (hai kết nối) cần commit dữ liệu nên không chạy ở đây (G8); phần tuần tự trong một transaction kiểm
// tổng không vượt SOH, còn khóa UPDLOCK, HOLDLOCK được kiểm tĩnh ở tests/unit/blockSqlContract.test.ts.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exceedsStock } from '../../src/modules/blocks/domain/blockRules.js';
import { BLOCK_SORT_COLUMNS } from '../../src/modules/blocks/ports.js';
import { toBlockRecord } from '../../src/modules/blocks/repositories/sql-block.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const C = '2099-03-10';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);

/** ZZB1 (người dùng thử gán ZZB2), ZZB2; ZZ31 có SOH 184.800 ở ZZB1, ZZ32 ở ZZB2 chưa có dòng On Hand. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ31', N'ZZ Vitamin khóa', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ32', N'ZZ Khoáng khóa', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZB1', N'ZZBK1', N'ZZ khóa NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZB2', N'ZZBK2', N'ZZ khóa NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_blk_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử khóa', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f2}, ${m2}, 1)`);
  const batch = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'ONHAND', '${C}', N'zz_onhand.xlsx', ${user})`);
  await run(tx, `INSERT INTO dbo.fact_Inventory_SOH (SnapshotDate, FactoryID, MaterialID, SohQtyKg, BatchID) VALUES ('${C}', ${f1}, ${m1}, 184800, ${batch})`);
  return { f1, f2, m1, m2, user, batch };
}
type Seed = Awaited<ReturnType<typeof seed>>;

const bad = (e: unknown) => e as { number?: number; message: string };

async function create(tx: Transaction, s: Seed, kg: number, reason: string | null = 'Chờ kiểm nghiệm', start = C, f = s.f1, m = s.m1) {
  const r = await new sql.Request(tx)
    .input('FactoryID', sql.Int, f).input('MaterialID', sql.Int, m).input('BlockedQtyKg', sql.Decimal(18, 0), kg)
    .input('Reason', sql.NVarChar(250), reason).input('StartDate', sql.Date, start)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_blk_user').input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute('dbo.usp_Block_Create');
  return (r.recordset[0] as { BlockID: number }).BlockID;
}
async function release(tx: Transaction, s: Seed, id: number, end: string, note: string | null = null) {
  return new sql.Request(tx)
    .input('BlockID', sql.Int, id).input('EndDate', sql.Date, end).input('Note', sql.NVarChar(250), note)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_blk_user').input('IpAddress', sql.NVarChar(45), null)
    .execute('dbo.usp_Block_Release');
}
async function list(tx: Transaction, p: Record<string, unknown> = {}) {
  const req = new sql.Request(tx)
    .input('Search', sql.NVarChar(100), p.search ?? null).input('FactoryID', sql.Int, p.factoryId ?? null).input('Status', sql.NVarChar(10), p.status ?? null)
    .input('OnlyUserID', sql.Int, p.onlyUserId ?? null).input('SortColumn', sql.NVarChar(20), p.sort ?? 'startDate').input('SortDesc', sql.Bit, p.desc ?? true)
    .input('Offset', sql.Int, p.offset ?? 0).input('Limit', sql.Int, p.limit ?? null).input('MaterialID', sql.Int, null).input('BlockID', sql.Int, p.blockId ?? null);
  const sets = (await req.execute('dbo.usp_Block_List')).recordsets as unknown as Record<string, unknown>[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1].filter((r) => String(r.FactoryCode).startsWith('ZZ')).map(toBlockRecord) };
}
const auditOf = async (tx: Transaction, action: string, key: number) =>
  (await new sql.Request(tx).query<{ Detail: string; Result: string; Username: string }>(
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'${action}' AND EntityKey = N'${key}' AND EntityType = N'fact_Inventory_Block'`,
  )).recordset;

describe.skipIf(!dbConfigured)('stored procedure tồn bị khóa trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 4 SP của F06', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Block_List', N'usp_Block_Create', N'usp_Block_Release', N'usp_Block_Summary') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_Block_Create', 'usp_Block_List', 'usp_Block_Release', 'usp_Block_Summary']);
  });

  it('AC-LOC-02.1: khóa 1.000 kg → có BlockID, lệnh ACTIVE, nhật ký block.create cùng transaction với Detail old/new (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, 1000, '  Chờ kiểm nghiệm  ');
    const { rows } = await list(tx, { blockId: id });
    expect(rows[0]).toMatchObject({ blockedKg: 1000, reason: 'Chờ kiểm nghiệm', startDate: C, endDate: null, createdByName: 'zz_blk_user', releasedByName: null });
    const [entry, ...rest] = await auditOf(tx, 'block.create', id);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({ old: null, new: { factoryId: s.f1, materialId: s.m1, blockedQtyKg: 1000, reason: 'Chờ kiểm nghiệm', startDate: C, endDate: null } });
  }));

  // SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng.
  // "Không tạo lệnh" được bảo đảm bởi chính ROLLBACK đó; số lệnh trước khi lỗi kiểm ở ca thành công kề bên.
  it('AC-LOC-02.3: tồn 184,8 tấn, đã khóa 66 + 33 tấn, khóa thêm 100 tấn → 50400 kèm tối đa 85.800 kg (khớp domain exceedsStock)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, 66_000);
    await create(tx, s, 33_000);
    const max = exceedsStock({ snapshotDate: C, sohKg: 184_800, activeBlockedKg: 99_000 }, 100_000)!.maxKg;
    expect(max).toBe(85_800);
    const err = bad(await create(tx, s, 100_000).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain(`${max} kg`);
  }));

  it('AC-LOC-02.3: lệnh làm vượt SOH bị từ chối (sau khi đã khóa 100.000 kg còn 84.800 kg)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, 100_000);
    const err = bad(await create(tx, s, 84_801).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain('84800 kg');
  }));

  it('AC-LOC-02.3: hai lệnh liên tiếp đúng bằng SOH thì khóa được, tổng đúng 184.800 kg; thêm 1 kg nữa thì từ chối', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, 100_000);
    await create(tx, s, 84_800);
    expect((await list(tx)).rows.reduce((t, b) => t + b.blockedKg, 0)).toBe(184_800);
    const err = bad(await create(tx, s, 1).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain(' 0 kg');
  }));

  it('AC-LOC-02.3: lệnh đã mở trước ngày chốt mới nhất không tính vào tổng; lệnh mở sau ngày chốt vẫn tính (tối đa 134.800 kg)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const old = await create(tx, s, 100_000, null, '2099-03-01');
    await release(tx, s, old, '2099-03-09');
    const later = await create(tx, s, 50_000, null, '2099-03-02');
    await release(tx, s, later, '2099-03-11');
    await create(tx, s, 134_800);
    const err = bad(await create(tx, s, 1).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain(' 0 kg');
  }));

  it('AC-LOC-02.3: chưa có SOH của cặp → 50400, không khóa', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const err = bad(await create(tx, s, 10, null, C, s.f2, s.m2).catch((e: unknown) => e));
    expect(err.number).toBe(50400);
    expect(err.message).toContain('Chưa có số tồn');
  }));

  it('AC-LOC-02.3: nguyên liệu chưa gán cho nhà máy → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, 10, null, C, s.f1, s.m2).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('AC-LOC-02.3: số kg ≤ 0 → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await create(tx, s, 0).catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('AC-LOC-02.2: mở khóa → ghi EndDate, người mở, thời điểm; ngày kết thúc = ngày bắt đầu được; nhật ký block.release có ghi chú', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, 1000);
    await release(tx, s, id, C, 'Kiểm định đạt');
    const { rows } = await list(tx, { blockId: id });
    expect(rows[0]).toMatchObject({ endDate: C, releasedByName: 'zz_blk_user' });
    expect(rows[0].releasedAt).toEqual(expect.any(String));
    const detail = JSON.parse((await auditOf(tx, 'block.release', id))[0].Detail);
    expect(detail.old).toMatchObject({ blockedQtyKg: 1000, endDate: null });
    expect(detail.new).toMatchObject({ endDate: C, releaseNote: 'Kiểm định đạt' });
  }));

  it('AC-LOC-02.2: ngày kết thúc trước ngày bắt đầu → 50400', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, 1000);
    expect(bad(await release(tx, s, id, '2099-03-09').catch((e: unknown) => e)).number).toBe(50400);
  }));

  it('AC-LOC-02.4: mở lần hai → 50409', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, 1000);
    await release(tx, s, id, C);
    expect(bad(await release(tx, s, id, C).catch((e: unknown) => e)).number).toBe(50409);
  }));

  it('AC-LOC-02.4: không có lệnh → 50404', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    expect(bad(await release(tx, s, 2_000_000_000, C).catch((e: unknown) => e)).number).toBe(50404);
  }));

  it('AC-VIE-03.1: danh sách lọc trạng thái, nhà máy, tìm mã NL và lý do, sắp xếp, phân trang, TotalItems', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, 300, 'Mẫu nghi ngờ ZZLD', '2099-03-01');
    await create(tx, s, 200, 'Chờ kết quả', '2099-03-05');
    await create(tx, s, 100, 'Lô khác', '2099-03-08');
    await release(tx, s, a, '2099-03-09');
    expect((await list(tx, { status: 'ACTIVE' })).rows).toHaveLength(2);
    expect((await list(tx, { status: 'RELEASED' })).rows.map((r) => r.blockId)).toEqual([a]);
    expect((await list(tx, { search: 'ZZLD' })).rows.map((r) => r.blockId)).toEqual([a]);
    expect((await list(tx, { search: 'ZZ31' })).rows).toHaveLength(3);
    expect((await list(tx, { factoryId: s.f2 })).rows).toHaveLength(0);
    const sorted = await list(tx, { search: 'ZZ31', sort: 'blockedKg', desc: false });
    expect(sorted.rows.map((r) => r.blockedKg)).toEqual([100, 200, 300]);
    const paged = await list(tx, { search: 'ZZ31', sort: 'blockedKg', desc: false, offset: 1, limit: 1 });
    expect(paged.rows.map((r) => r.blockedKg)).toEqual([200]);
    for (const column of BLOCK_SORT_COLUMNS) expect((await list(tx, { sort: column })).rows).toHaveLength(3);
  }));

  it('AC-LOC-02.5: OnlyUserID chỉ trả lệnh của nhà máy gán cho tài khoản đó', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, 100);
    expect((await list(tx, { onlyUserId: s.user })).rows).toHaveLength(0);
    expect((await list(tx)).rows).toHaveLength(1);
  }));

  it('AC-06.03: nạp lại SOH cùng ngày chốt (usp_Import_OnHand) không xóa lệnh khóa', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const id = await create(tx, s, 1000);
    const table = new sql.Table('dbo.ImportSohList');
    table.columns.add('FactoryID', sql.Int(), { nullable: false });
    table.columns.add('MaterialID', sql.Int(), { nullable: false });
    table.columns.add('SohQtyKg', sql.Decimal(18, 0), { nullable: false });
    table.rows.add(s.f1, s.m1, 150_000);
    await new sql.Request(tx).input('BatchID', sql.Int, s.batch).input('Rows', sql.TVP, table).execute('dbo.usp_Import_OnHand');
    const { rows } = await list(tx, { blockId: id });
    expect(rows).toHaveLength(1);
    expect(rows[0].endDate).toBeNull();
  }));

  it('AC-LOC-02.1: khóa xong, usp_Position_LoadSnapshot trả đúng lệnh khóa của cặp tại ngày chốt (BR-04) để domain tính khả dụng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await run(tx, `INSERT INTO dbo.cfg_Stock_Threshold (FactoryID, MaterialID, WarningDays) VALUES (${s.f1}, ${s.m1}, 20)`);
    const id = await create(tx, s, 1000, null, '2099-03-01');
    const sets = (await new sql.Request(tx).input('SnapshotDate', sql.Date, C).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, s.m1).execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][];
    expect(sets[4].map((b) => [b.BlockID, b.BlockedQtyKg])).toEqual([[id, 1000]]);
    await release(tx, s, id, C);
    const after = (await new sql.Request(tx).input('SnapshotDate', sql.Date, C).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, s.m1).execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][];
    expect(after[4]).toHaveLength(0);
  }));
  it('AC-LOC-02.9, .10: usp_Block_Summary: khóa 1.000 + 2.000 kg, mở lệnh 1.000 → 1 đang khóa 2.000 kg, 1 đã mở; FACTORY gán nhà máy khác → 0', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const first = await create(tx, s, 1000, 'Lô A nghi ngờ');
    await create(tx, s, 2000, 'Lô B');
    await release(tx, s, first, C);
    const summary = async (p: Record<string, unknown>) =>
      (await new sql.Request(tx)
        .input('Search', sql.NVarChar(100), p.search ?? null).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, null).input('OnlyUserID', sql.Int, p.onlyUserId ?? null)
        .execute('dbo.usp_Block_Summary')).recordset[0] as { ActiveCount: number; ActiveKg: number; ReleasedCount: number };
    expect(await summary({})).toMatchObject({ ActiveCount: 1, ActiveKg: 2000, ReleasedCount: 1 });
    expect(await summary({ search: 'Lô A' })).toMatchObject({ ActiveCount: 0, ActiveKg: 0, ReleasedCount: 1 });
    expect(await summary({ onlyUserId: s.user })).toMatchObject({ ActiveCount: 0, ActiveKg: 0, ReleasedCount: 0 });
  }));
});
