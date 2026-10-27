// test:db cho 3 SP F08b Danh sách cần mua trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK. Mã nhà máy, nguyên liệu
// bắt đầu bằng "ZZ"; ngày chốt thử 2099-03-10. SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là
// thao tác CUỐI của một withRollback riêng. Cần bảng fact_Purchase_Need (migration 004) và 3 SP đã chạy trên DB (xem local-development.md mục 19).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const D1 = '2099-03-10';
const D2 = '2099-03-11';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);
const bad = (e: unknown) => e as { number?: number; message: string };

/** ZZN1, ZZN2 (người dùng thử gán ZZN2); ZZ51, ZZ52 gán cho ZZN1; ZZ51 gán cho ZZN2; ZZ53 có dòng gán nhưng đã tắt theo dõi ở ZZN1. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ51', N'ZZ Vitamin cần mua', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ52', N'ZZ Khoáng cần mua', N'ZZ Khoáng', N'Premix')`);
  const m3 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ53', N'ZZ Tắt theo dõi', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZN1', N'ZZNK1', N'ZZ cần mua NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZN2', N'ZZNK2', N'ZZ cần mua NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_need_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử cần mua', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m1}, 1)`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked, IsActive) VALUES (${f1}, ${m3}, 1, 0)`);
  return { f1, f2, m1, m2, m3, user };
}
type Seed = Awaited<ReturnType<typeof seed>>;

async function upsert(tx: Transaction, s: Seed, f: number, m: number, kg: number, snapshot = D1) {
  const r = await new sql.Request(tx)
    .input('FactoryID', sql.Int, f).input('MaterialID', sql.Int, m).input('SnapshotDate', sql.Date, snapshot).input('ShortageKg', sql.Decimal(18, 0), kg)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_need_user').input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute('dbo.usp_PurchaseNeed_Upsert');
  const row = r.recordset[0] as { NeedID: number; Created: boolean };
  return { needId: row.NeedID, created: row.Created };
}
async function changeStatus(tx: Transaction, s: Seed, id: number, status: string | null) {
  return new sql.Request(tx)
    .input('NeedID', sql.Int, id).input('NewStatus', sql.NVarChar(10), status)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_need_user').input('IpAddress', sql.NVarChar(45), null)
    .execute('dbo.usp_PurchaseNeed_ChangeStatus');
}
interface NeedRow {
  NeedID: number;
  FactoryCode: string;
  MaterialCode: string;
  SnapshotDate: Date;
  ShortageKg: number;
  NeedStatus: string;
  CreatedByName: string;
}
async function list(tx: Transaction, p: Record<string, unknown> = {}) {
  const req = new sql.Request(tx)
    .input('NeedID', sql.Int, p.needId ?? null).input('Search', sql.NVarChar(100), p.search ?? null).input('Status', sql.NVarChar(10), p.status ?? null)
    .input('FactoryID', sql.Int, p.factoryId ?? null).input('OnlyUserID', sql.Int, p.onlyUserId ?? null)
    .input('SortColumn', sql.NVarChar(20), p.sort ?? 'createdAt').input('SortDesc', sql.Bit, p.desc ?? true)
    .input('Offset', sql.Int, p.offset ?? 0).input('Limit', sql.Int, p.limit ?? null);
  const sets = (await req.execute('dbo.usp_PurchaseNeed_List')).recordsets as unknown as Record<string, unknown>[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1].filter((r) => String(r.FactoryCode).startsWith('ZZ')) as unknown as NeedRow[] };
}
const auditOf = async (tx: Transaction, action: string, key: number) =>
  (await new sql.Request(tx).query<{ Detail: string; Result: string; Username: string }>(
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'${action}' AND EntityKey = N'${key}' AND EntityType = N'fact_Purchase_Need'`,
  )).recordset;
const day = (d: Date) => d.toISOString().slice(0, 10);

describe.skipIf(!dbConfigured)('stored procedure danh sách cần mua (F08b) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 3 SP của F08b và bảng fact_Purchase_Need (migration 004)', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]PurchaseNeed[_]%' ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_PurchaseNeed_ChangeStatus', 'usp_PurchaseNeed_List', 'usp_PurchaseNeed_Upsert']);
    const t = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.tables WHERE name = N'fact_Purchase_Need'`);
    expect(t.recordset[0].n).toBe(1);
  });

  it('AC-SUP-10.1: thêm cặp thiếu nguồn → dòng WAITING với lượng, ngày chốt, người thêm; nhật ký purchase-need.add (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await upsert(tx, s, s.f1, s.m1, 12_500);
    expect(r.created).toBe(true);
    const { rows } = await list(tx, { needId: r.needId });
    expect(rows).toHaveLength(1);
    expect([rows[0].FactoryCode, rows[0].MaterialCode, day(rows[0].SnapshotDate), rows[0].ShortageKg, rows[0].NeedStatus, rows[0].CreatedByName]).toEqual(
      ['ZZN1', 'ZZ51', D1, 12_500, 'WAITING', 'zz_need_user'],
    );
    const [entry, ...rest] = await auditOf(tx, 'purchase-need.add', r.needId);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({ old: null, new: { factoryId: s.f1, materialId: s.m1, snapshotDate: D1, shortageKg: 12_500 } });
  }));

  it('AC-SUP-10.2: thêm lại cặp đang WAITING → cập nhật lượng và ngày chốt, không thêm dòng; nhật ký purchase-need.update cũ/mới', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await upsert(tx, s, s.f1, s.m1, 12_500);
    const b = await upsert(tx, s, s.f1, s.m1, 9_000, D2);
    expect(b).toEqual({ needId: a.needId, created: false });
    const { rows, total } = await list(tx, { search: 'ZZ51' });
    expect(total).toBe(1);
    expect([day(rows[0].SnapshotDate), rows[0].ShortageKg, rows[0].NeedStatus]).toEqual([D2, 9_000, 'WAITING']);
    const [entry] = await auditOf(tx, 'purchase-need.update', a.needId);
    expect(JSON.parse(entry.Detail)).toEqual({ old: { snapshotDate: D1, shortageKg: 12_500 }, new: { snapshotDate: D2, shortageKg: 9_000 } });
    expect(await auditOf(tx, 'purchase-need.add', a.needId)).toHaveLength(1);
  }));

  it('AC-SUP-10.2: hai cặp khác nhau là hai dòng WAITING riêng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await upsert(tx, s, s.f1, s.m1, 100);
    const b = await upsert(tx, s, s.f1, s.m2, 200);
    const c = await upsert(tx, s, s.f2, s.m1, 300);
    expect(new Set([a.needId, b.needId, c.needId]).size).toBe(3);
    expect([a.created, b.created, c.created]).toEqual([true, true, true]);
  }));

  it('AC-SUP-10.3: WAITING → CONVERTED và WAITING → DROPPED; nhật ký purchase-need.status cũ/mới', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await upsert(tx, s, s.f1, s.m1, 100);
    const b = await upsert(tx, s, s.f1, s.m2, 200);
    await changeStatus(tx, s, a.needId, 'CONVERTED');
    await changeStatus(tx, s, b.needId, 'DROPPED');
    const { rows } = await list(tx, { search: 'ZZ5', sort: 'materialCode', desc: false });
    expect(rows.map((r) => [r.MaterialCode, r.NeedStatus])).toEqual([['ZZ51', 'CONVERTED'], ['ZZ52', 'DROPPED']]);
    const detail = JSON.parse((await auditOf(tx, 'purchase-need.status', a.needId))[0].Detail);
    expect(detail).toEqual({ old: { needStatus: 'WAITING' }, new: { needStatus: 'CONVERTED' } });
  }));

  it('sau khi rời WAITING, thêm lại cặp ấy tạo dòng WAITING MỚI (chỉ mục duy nhất có lọc theo WAITING); dòng cũ giữ nguyên', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await upsert(tx, s, s.f1, s.m1, 100);
    await changeStatus(tx, s, a.needId, 'DROPPED');
    const b = await upsert(tx, s, s.f1, s.m1, 150);
    expect(b.created).toBe(true);
    expect(b.needId).not.toBe(a.needId);
    const { rows } = await list(tx, { search: 'ZZ51', factoryId: s.f1, sort: 'shortageKg', desc: false });
    expect(rows.map((r) => [r.ShortageKg, r.NeedStatus])).toEqual([[100, 'DROPPED'], [150, 'WAITING']]);
  }));

  it('AC-SUP-10.3: từ trạng thái cuối (CONVERTED) đổi tiếp → 409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await upsert(tx, s, s.f1, s.m1, 100);
      await changeStatus(tx, s, a.needId, 'CONVERTED');
      return changeStatus(tx, s, a.needId, 'DROPPED').catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it('đổi trạng thái: không có dòng → 404', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return changeStatus(tx, s, 2_000_000_000, 'DROPPED').catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50404);
  });

  it.each([['WAITING'], ['XYZ'], [null]])('đổi trạng thái: trạng thái đích %s → 400', async (status) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await upsert(tx, s, s.f1, s.m1, 100);
      return changeStatus(tx, s, a.needId, status).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
  });

  it.each([
    ['lượng thiếu ≤ 0', (s: Seed) => [s.f1, s.m1, 0] as const, 'Lượng thiếu'],
    ['nhà máy không tồn tại', () => [2_000_000_000, 1, 10] as const, 'Nhà máy'],
    ['nguyên liệu không tồn tại', (s: Seed) => [s.f1, 2_000_000_000, 10] as const, 'Nguyên liệu không tồn tại'],
    ['cặp chưa gán (ZZ52 chưa gán cho ZZN2)', (s: Seed) => [s.f2, s.m2, 10] as const, 'chưa được gán'],
    ['cặp đã tắt theo dõi', (s: Seed) => [s.f1, s.m3, 10] as const, 'chưa được gán'],
  ])('thêm: %s → 50400', async (_name, args, text) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const [f, m, kg] = args(s);
      return upsert(tx, s, f, m, kg).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain(text);
  });

  it('ràng buộc bảng: ghi thẳng lượng 0 hoặc trạng thái lạ bị CHECK chặn (CK_Need_Qty, CK_Need_Status)', async () => {
    for (const [kg, status, name] of [[0, 'WAITING', 'CK_Need_Qty'], [10, 'XYZ', 'CK_Need_Status']] as const) {
      const err = await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        return run(tx, `INSERT INTO dbo.fact_Purchase_Need (FactoryID, MaterialID, SnapshotDate, ShortageKg, NeedStatus, CreatedBy)
                        VALUES (${s.f1}, ${s.m1}, '${D1}', ${kg}, N'${status}', ${s.user})`).catch((e: unknown) => e);
      });
      expect(bad(err).number).toBe(547);
      expect(bad(err).message).toContain(name);
    }
  });

  it('GV-08: lọc trạng thái, nhà máy, tìm mã NL/tên NL/mã nhà máy; sắp xếp mọi cột; phân trang (Tất cả / trang)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await upsert(tx, s, s.f1, s.m1, 300);
    await upsert(tx, s, s.f1, s.m2, 100);
    await upsert(tx, s, s.f2, s.m1, 200);
    await changeStatus(tx, s, a.needId, 'CONVERTED');
    expect((await list(tx, { search: 'ZZ5' })).total).toBe(3);
    expect((await list(tx, { search: 'ZZ5', status: 'WAITING' })).total).toBe(2);
    expect((await list(tx, { search: 'ZZ5', status: 'CONVERTED' })).rows.map((r) => r.ShortageKg)).toEqual([300]);
    expect((await list(tx, { search: 'ZZ5', factoryId: s.f2 })).rows.map((r) => r.ShortageKg)).toEqual([200]);
    expect((await list(tx, { search: 'Khoáng cần mua' })).rows.map((r) => r.MaterialCode)).toEqual(['ZZ52']);
    expect((await list(tx, { search: 'ZZN2' })).rows.map((r) => r.FactoryCode)).toEqual(['ZZN2']);
    const kg = async (sort: string, desc: boolean) => (await list(tx, { search: 'ZZ5', sort, desc })).rows.map((r) => r.ShortageKg);
    expect(await kg('shortageKg', false)).toEqual([100, 200, 300]);
    expect(await kg('shortageKg', true)).toEqual([300, 200, 100]);
    for (const col of ['factoryCode', 'materialCode', 'materialName', 'snapshotDate', 'status', 'createdAt', 'khong_co']) {
      expect(await kg(col, false)).toHaveLength(3);
      expect(await kg(col, true)).toHaveLength(3);
    }
    const page = await list(tx, { search: 'ZZ5', sort: 'shortageKg', desc: false, offset: 1, limit: 1 });
    expect(page.total).toBe(3);
    expect(page.rows.map((r) => r.ShortageKg)).toEqual([200]);
  }));

  it('G5: tài khoản phạm vi ASSIGNED (OnlyUserID) chỉ thấy nhà máy được gán', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await upsert(tx, s, s.f1, s.m1, 300);
    await upsert(tx, s, s.f2, s.m1, 200);
    const { rows } = await list(tx, { search: 'ZZ5', onlyUserId: s.user });
    expect(rows.map((r) => r.FactoryCode)).toEqual(['ZZN2']);
    expect((await list(tx, { search: 'ZZ5' })).total).toBe(2);
  }));
});
