// test:db cho SP F08 Đề nghị mua trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày tạo thử 2099-03-10 và 2099-03-11
// (mã PR990310-nnn, PR990311-nnn không trùng dữ liệu thật); mã nhà máy, nguyên liệu, NCC bắt đầu bằng "ZZ".
// Hai request tạo cùng lúc THẬT (hai kết nối) cần commit dữ liệu nên không chạy ở đây (G8); phần tuần tự trong một transaction kiểm số thứ tự
// liên tục theo domain generateRequestCode / nextSequence, còn khóa UPDLOCK, HOLDLOCK được kiểm tĩnh ở tests/unit/purchaseRequestSqlContract.test.ts.
// SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateRequestCode } from '../../src/modules/purchase-request/domain/requestRules.js';
import { REQUEST_SORT_COLUMNS, type PurchaseRequestRecord } from '../../src/modules/purchase-request/ports.js';
import { idTable, lineTable, toRequestRecord } from '../../src/modules/purchase-request/repositories/sql-purchase-request.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const D1 = '2099-03-10';
const D2 = '2099-03-11';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);

/** ZZR1 (người dùng thử gán ZZR2), ZZR2; ZZ41, ZZ42 gán cho ZZR1 (ZZ42 chưa gán cho ZZR2); NCC ZZS1 còn dùng, ZZS2 đã ngừng dùng. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ41', N'ZZ Vitamin đề nghị', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ42', N'ZZ Khoáng đề nghị', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR1', N'ZZRK1', N'ZZ đề nghị NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR2', N'ZZRK2', N'ZZ đề nghị NM 2', N'NORTH')`);
  const s1 = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, SupplierType) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZS1', N'ZZ NCC đề nghị', N'LOCAL')`);
  const s2 = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, SupplierType, IsActive) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZS2', N'ZZ NCC ngừng dùng', N'LOCAL', 0)`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_req_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử đề nghị', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m1}, 1)`);
  return { f1, f2, m1, m2, s1, s2, user };
}
type Seed = Awaited<ReturnType<typeof seed>>;

interface Line {
  f: number;
  m: number;
  kg: number;
  supplier?: number | null;
  needBy?: string | null;
}
const bad = (e: unknown) => e as { number?: number; message: string };

async function create(tx: Transaction, s: Seed, lines: Line[], date = D1) {
  const r = await new sql.Request(tx)
    .input('Lines', sql.TVP, lineTable(lines.map((l) => ({ factoryId: l.f, materialId: l.m, requestedQtyKg: l.kg, supplierId: l.supplier ?? null, needByDate: l.needBy ?? null }))))
    .input('RequestDate', sql.Date, date)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_req_user').input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute('dbo.usp_PurchaseRequest_Create');
  return r.recordset as unknown as { RequestID: number; RequestCode: string }[];
}
async function changeStatus(tx: Transaction, s: Seed, id: number, status: string, po: string | null = null) {
  return new sql.Request(tx)
    .input('RequestID', sql.Int, id).input('NewStatus', sql.NVarChar(10), status).input('PONumber', sql.NVarChar(30), po)
    .input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_req_user').input('IpAddress', sql.NVarChar(45), null)
    .execute('dbo.usp_PurchaseRequest_ChangeStatus');
}
async function list(tx: Transaction, p: Record<string, unknown> = {}) {
  const req = new sql.Request(tx)
    .input('RequestID', sql.Int, p.requestId ?? null).input('Search', sql.NVarChar(100), p.search ?? null).input('Status', sql.NVarChar(10), p.status ?? null)
    .input('FactoryID', sql.Int, p.factoryId ?? null).input('MaterialID', sql.Int, null)
    .input('DateFrom', sql.Date, p.dateFrom ?? null).input('DateTo', sql.Date, p.dateTo ?? null)
    .input('OnlyUserID', sql.Int, p.onlyUserId ?? null).input('SortColumn', sql.NVarChar(20), p.sort ?? 'createdAt').input('SortDesc', sql.Bit, p.desc ?? true)
    .input('Offset', sql.Int, p.offset ?? 0).input('Limit', sql.Int, p.limit ?? null);
  const sets = (await req.execute('dbo.usp_PurchaseRequest_List')).recordsets as unknown as Record<string, unknown>[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1].filter((r) => String(r.FactoryCode).startsWith('ZZ')).map(toRequestRecord) };
}
async function exportRows(tx: Transaction, ids: number[], onlyUserId: number | null = null): Promise<PurchaseRequestRecord[]> {
  const r = await new sql.Request(tx).input('Ids', sql.TVP, idTable(ids)).input('OnlyUserID', sql.Int, onlyUserId).execute('dbo.usp_PurchaseRequest_GetForExport');
  return (r.recordset as unknown as Record<string, unknown>[]).map(toRequestRecord);
}
const auditOf = async (tx: Transaction, action: string, key: number) =>
  (await new sql.Request(tx).query<{ Detail: string; Result: string; Username: string }>(
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'${action}' AND EntityKey = N'${key}' AND EntityType = N'fact_Purchase_Request'`,
  )).recordset;

describe.skipIf(!dbConfigured)('stored procedure đề nghị mua trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 4 SP của F08 và kiểu dbo.PurchaseRequestLineList', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]PurchaseRequest[_]%' ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_PurchaseRequest_ChangeStatus', 'usp_PurchaseRequest_Create', 'usp_PurchaseRequest_GetForExport', 'usp_PurchaseRequest_List']);
    const t = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.table_types WHERE name = N'PurchaseRequestLineList'`);
    expect(t.recordset[0].n).toBe(1);
  });

  it('AC-SUP-07.2: tạo 3 dòng → mã PRyyMMdd-001..003 đúng domain generateRequestCode, trạng thái SENT, nhật ký purchase-request.create cùng transaction (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const created = await create(tx, s, [
      { f: s.f1, m: s.m1, kg: 1000, supplier: s.s1, needBy: D1 },
      { f: s.f1, m: s.m2, kg: 800 },
      { f: s.f2, m: s.m1, kg: 250, needBy: '2099-03-20' },
    ]);
    expect(created.map((c) => c.RequestCode)).toEqual([1, 2, 3].map((n) => generateRequestCode(D1, n)));
    expect(created.map((c) => c.RequestCode)).toEqual(['PR990310-001', 'PR990310-002', 'PR990310-003']);
    const { rows } = await list(tx, { search: 'PR990310', sort: 'requestCode', desc: false });
    expect(rows.map((r) => [r.requestCode, r.requestStatus, r.requestedQtyKg, r.requestDate, r.needByDate, r.supplierCode, r.createdByName])).toEqual([
      ['PR990310-001', 'SENT', 1000, D1, D1, 'ZZS1', 'zz_req_user'],
      ['PR990310-002', 'SENT', 800, D1, null, null, 'zz_req_user'],
      ['PR990310-003', 'SENT', 250, D1, '2099-03-20', null, 'zz_req_user'],
    ]);
    const [entry, ...rest] = await auditOf(tx, 'purchase-request.create', created[0].RequestID);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({
      old: null,
      new: { requestCode: 'PR990310-001', requestDate: D1, factoryId: s.f1, materialId: s.m1, supplierId: s.s1, requestedQtyKg: 1000, needByDate: D1, requestStatus: 'SENT' },
    });
    expect(await auditOf(tx, 'purchase-request.create', created[2].RequestID)).toHaveLength(1);
  }));

  it('AC-SUP-07.2: lần tạo thứ hai cùng ngày nối tiếp số thứ tự (004, 005), qua ngày khác đánh lại từ 001; mã không trùng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 10 }, { f: s.f1, m: s.m2, kg: 20 }, { f: s.f2, m: s.m1, kg: 30 }]);
    const b = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 40 }, { f: s.f1, m: s.m2, kg: 50 }]);
    const c = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 60 }], D2);
    const codes = [...a, ...b, ...c].map((r) => r.RequestCode);
    expect(codes).toEqual(['PR990310-001', 'PR990310-002', 'PR990310-003', 'PR990310-004', 'PR990310-005', 'PR990311-001']);
    expect(new Set(codes).size).toBe(codes.length);
    expect(b.map((r) => r.RequestCode)).toEqual([4, 5].map((n) => generateRequestCode(D1, n)));
  }));

  it('AC-SUP-07.2: một dòng lỗi (dòng 3 sai ngày cần) → 50400 nêu dòng, không ghi dòng nào', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return create(tx, s, [{ f: s.f1, m: s.m1, kg: 10 }, { f: s.f1, m: s.m2, kg: 20 }, { f: s.f2, m: s.m1, kg: 30, needBy: '2099-03-01' }]).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain('Dòng 3');
    const n = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.fact_Purchase_Request WHERE RequestCode LIKE N'PR9903%'`);
    expect(n.recordset[0].n).toBe(0);
  });

  it.each([
    ['số kg ≤ 0', (s: Seed) => [{ f: s.f1, m: s.m1, kg: 0 }], 'số kg'],
    ['nhà máy không tồn tại', () => [{ f: 2_000_000_000, m: 1, kg: 10 }], 'nhà máy'],
    ['nguyên liệu không tồn tại', (s: Seed) => [{ f: s.f1, m: 2_000_000_000, kg: 10 }], 'nguyên liệu'],
    ['cặp chưa gán (ZZ42 chưa gán cho ZZR2)', (s: Seed) => [{ f: s.f2, m: s.m2, kg: 10 }], 'chưa được gán'],
    ['NCC đã ngừng dùng', (s: Seed) => [{ f: s.f1, m: s.m1, kg: 10, supplier: s.s2 }], 'nhà cung cấp'],
    ['ngày cần trước ngày tạo', (s: Seed) => [{ f: s.f1, m: s.m1, kg: 10, needBy: '2099-03-09' }], 'ngày cần'],
  ])('AC-SUP-07.2: %s → 50400', async (_name, lines, text) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return create(tx, s, lines(s)).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain(text);
  });

  it('AC-SUP-07.3: SENT → MATCHED kèm số PO lưu được; nhật ký purchase-request.status có cũ/mới (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const [r] = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 500 }]);
    await changeStatus(tx, s, r.RequestID, 'MATCHED', '  PO-7001 ');
    const { rows } = await list(tx, { requestId: r.RequestID });
    expect(rows[0]).toMatchObject({ requestStatus: 'MATCHED', matchedPoNumber: 'PO-7001' });
    const detail = JSON.parse((await auditOf(tx, 'purchase-request.status', r.RequestID))[0].Detail);
    expect(detail).toEqual({ old: { requestStatus: 'SENT', matchedPONumber: null }, new: { requestStatus: 'MATCHED', matchedPONumber: 'PO-7001' } });
  }));

  it('AC-SUP-07.3: SENT → EXPIRED và SENT → CANCELLED (không số PO) đổi tay được', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const [a, b] = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 500 }, { f: s.f1, m: s.m2, kg: 300 }]);
    await changeStatus(tx, s, a.RequestID, 'EXPIRED');
    await changeStatus(tx, s, b.RequestID, 'CANCELLED');
    const { rows } = await list(tx, { search: 'PR990310', sort: 'requestCode', desc: false });
    expect(rows.map((r) => [r.requestStatus, r.matchedPoNumber])).toEqual([['EXPIRED', null], ['CANCELLED', null]]);
  }));

  it('AC-SUP-07.4: MATCHED không có số PO (hoặc toàn khoảng trắng) → 50400', async () => {
    for (const po of [null, '   ']) {
      const err = await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const [r] = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 500 }]);
        return changeStatus(tx, s, r.RequestID, 'MATCHED', po).catch((e: unknown) => e);
      });
      expect(bad(err).number).toBe(50400);
    }
  });

  it('AC-SUP-07.4: số PO với trạng thái khác MATCHED, hoặc trạng thái đích sai (SENT) → 50400', async () => {
    for (const [status, po] of [['CANCELLED', 'PO-1'], ['SENT', null], ['XYZ', null]] as const) {
      const err = await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const [r] = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 500 }]);
        return changeStatus(tx, s, r.RequestID, status, po).catch((e: unknown) => e);
      });
      expect(bad(err).number).toBe(50400);
    }
  });

  it('AC-SUP-07.4: đổi từ trạng thái cuối (MATCHED, EXPIRED, CANCELLED) → 50409', async () => {
    for (const final of ['MATCHED', 'EXPIRED', 'CANCELLED']) {
      const err = await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const [r] = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 500 }]);
        await changeStatus(tx, s, r.RequestID, final, final === 'MATCHED' ? 'PO-1' : null);
        return changeStatus(tx, s, r.RequestID, 'CANCELLED').catch((e: unknown) => e);
      });
      expect(bad(err).number).toBe(50409);
    }
  });

  it('không có đề nghị → 50404', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return changeStatus(tx, s, 2_000_000_000, 'CANCELLED').catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50404);
  });

  it('AC-08.04: GetForExport trả đúng các đề nghị theo id, mã tăng dần, kèm NM, NL, NCC, kg, ngày cần; OnlyUserID lọc theo nhà máy gán', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const created = await create(tx, s, [
      { f: s.f1, m: s.m1, kg: 1000, supplier: s.s1, needBy: D1 },
      { f: s.f1, m: s.m2, kg: 800 },
      { f: s.f2, m: s.m1, kg: 250 },
    ]);
    const ids = created.map((c) => c.RequestID).reverse();
    const rows = await exportRows(tx, ids);
    expect(rows.map((r) => [r.requestCode, r.factoryCode, r.materialCode, r.supplierName, r.requestedQtyKg, r.needByDate])).toEqual([
      ['PR990310-001', 'ZZR1', 'ZZ41', 'ZZ NCC đề nghị', 1000, D1],
      ['PR990310-002', 'ZZR1', 'ZZ42', null, 800, null],
      ['PR990310-003', 'ZZR2', 'ZZ41', null, 250, null],
    ]);
    expect(rows.reduce((t, r) => t + r.requestedQtyKg, 0)).toBe(2050);
    expect((await exportRows(tx, ids, s.user)).map((r) => r.requestCode)).toEqual(['PR990310-003']);
    expect(await exportRows(tx, [2_000_000_000])).toEqual([]);
  }));

  it('danh sách: lọc trạng thái, nhà máy, khoảng ngày, tìm mã / số PO / NL, sắp xếp mọi cột, phân trang, TotalItems', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, [{ f: s.f1, m: s.m1, kg: 300 }, { f: s.f1, m: s.m2, kg: 200 }, { f: s.f2, m: s.m1, kg: 100 }]);
    await create(tx, s, [{ f: s.f1, m: s.m1, kg: 50 }], D2);
    await changeStatus(tx, s, a[0].RequestID, 'MATCHED', 'ZZPO-9');
    expect((await list(tx, { search: 'PR9903' })).rows).toHaveLength(4);
    expect((await list(tx, { search: 'PR9903', status: 'MATCHED' })).rows.map((r) => r.requestId)).toEqual([a[0].RequestID]);
    expect((await list(tx, { search: 'PR9903', status: 'SENT' })).rows).toHaveLength(3);
    expect((await list(tx, { search: 'ZZPO-9' })).rows.map((r) => r.requestId)).toEqual([a[0].RequestID]);
    expect((await list(tx, { search: 'ZZ42' })).rows.map((r) => r.requestedQtyKg)).toEqual([200]);
    expect((await list(tx, { search: 'PR9903', factoryId: s.f2 })).rows.map((r) => r.requestedQtyKg)).toEqual([100]);
    expect((await list(tx, { search: 'PR9903', dateFrom: D2, dateTo: D2 })).rows.map((r) => r.requestCode)).toEqual(['PR990311-001']);
    expect((await list(tx, { search: 'PR9903', dateTo: D1 })).rows).toHaveLength(3);
    const sorted = await list(tx, { search: 'PR9903', sort: 'requestedQtyKg', desc: false });
    expect(sorted.rows.map((r) => r.requestedQtyKg)).toEqual([50, 100, 200, 300]);
    const paged = await list(tx, { search: 'PR9903', sort: 'requestedQtyKg', desc: false, offset: 1, limit: 2 });
    expect(paged.rows.map((r) => r.requestedQtyKg)).toEqual([100, 200]);
    for (const column of REQUEST_SORT_COLUMNS) expect((await list(tx, { search: 'PR9903', sort: column })).rows).toHaveLength(4);
  }));

  it('AC-SUP-07: OnlyUserID chỉ trả đề nghị của nhà máy gán cho tài khoản đó', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, [{ f: s.f1, m: s.m1, kg: 300 }, { f: s.f2, m: s.m1, kg: 100 }]);
    const mine = await list(tx, { search: 'PR9903', onlyUserId: s.user });
    expect(mine.rows.map((r) => r.factoryCode)).toEqual(['ZZR2']);
    expect((await list(tx, { search: 'PR9903' })).rows).toHaveLength(2);
  }));
});
