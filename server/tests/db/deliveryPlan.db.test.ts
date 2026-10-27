// test:db cho 3 SP F07 Kế hoạch giao tuần trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK. Tuần thử chứa 2099-03-10;
// mã nhà máy, nguyên liệu, NCC, tài khoản bắt đầu bằng "ZZ". Số PO thử bắt đầu "ZZPO".
// SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng,
// và "không dòng nào được ghi" kiểm bằng đếm lại dữ liệu đã commit ngoài transaction (ở đây = 0 dòng ZZ). Thứ tự "kiểm mốc 409 trước khi ghi"
// kiểm tĩnh ở tests/unit/deliveryPlanSqlContract.test.ts.
// Mốc chống ghi đè (Q-003 b) là UpdatedAt DATETIME2(0) (1 giây): ca nào cần hai mốc khác nhau thì lùi UpdatedAt của dòng đã có 5 phút bằng UPDATE
// trong transaction thử thay vì chờ.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays } from '../../src/modules/import/domain/dates.js';
import { gridToRows, mondayOf, overRemaining, planChanges, rowsToGrid, weekDays, type GridLine, type PlanDayRow } from '../../src/modules/delivery-plan/domain/planRules.js';
import { reconcile } from '../../src/modules/delivery-plan/domain/reconcile.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const WEEK = mondayOf('2099-03-10');
const DAYS = weekDays(WEEK);
const CUTOFF = DAYS[0]; // ngày chốt PO Pending thử = Thứ 2 của tuần; kế hoạch Thứ 3 trở đi là "sau ngày chốt"

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);
const bad = (e: unknown) => e as { number?: number; message: string };

/** ZZP1 (tài khoản FACTORY thử gán ZZP1), ZZP2; ZZP41, ZZP42 gán cho cả hai; NCC ZZPS1, ZZPS2; người PLANNER thử và người FACTORY thử. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZP41', N'ZZ Vitamin kế hoạch', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZP42', N'ZZ Khoáng kế hoạch', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZP1', N'ZZPK1', N'ZZ kế hoạch NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZP2', N'ZZPK2', N'ZZ kế hoạch NM 2', N'NORTH')`);
  const s1 = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, SupplierType) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZPS1', N'ZZ NCC kế hoạch 1', N'LOCAL')`);
  const s2 = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, SupplierType) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZPS2', N'ZZ NCC kế hoạch 2', N'LOCAL')`);
  const hash = `N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'`;
  const planner = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID AS ID VALUES (N'zz_plan_planner', ${hash}, N'Điều phối thử kế hoạch', N'PLANNER')`);
  const factory = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID AS ID VALUES (N'zz_plan_factory', ${hash}, N'Nhà máy thử kế hoạch', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${factory}, ${f1})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m1}, 1)`);
  const batch = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'PO_PENDING', '${CUTOFF}', N'zz_plan_po.xlsx', ${planner})`);
  const batchPor = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'POR', '${CUTOFF}', N'zz_plan_por.xlsx', ${planner})`);
  return { f1, f2, m1, m2, s1, s2, planner, factory, batch, batchPor };
}
type Seed = Awaited<ReturnType<typeof seed>>;

/** PO thử của (f1, m1, s1): ZZPO-A còn 3.000 kg (tạo sớm), ZZPO-B còn 8.000 kg (tạo muộn), ZZPO-C đã hết (0) → không có trong PoOptions. */
async function seedPo(tx: Transaction, s: Seed) {
  await run(tx, `INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus, BatchID)
    VALUES ('${CUTOFF}', ${s.f1}, ${s.s1}, N'PO', N'ZZPO-B', ${s.m1}, 10000, 2000, 8000, '2099-02-20', N'Open Order', ${s.batch}),
           ('${CUTOFF}', ${s.f1}, ${s.s1}, N'PO', N'ZZPO-A', ${s.m1}, 5000, 2000, 3000, '2099-02-10', N'Open Order', ${s.batch}),
           ('${CUTOFF}', ${s.f1}, ${s.s1}, N'PO', N'ZZPO-C', ${s.m1}, 1000, 1000, 0, '2099-02-01', N'Open Order', ${s.batch})`);
}

interface Op {
  op: 'I' | 'U' | 'D';
  planId?: number;
  date?: string;
  f?: number;
  m?: number;
  s?: number;
  po?: string | null;
  kg?: number;
  note?: string | null;
}

/** TVP dbo.DeliveryPlanChangeList: cột đúng thứ tự, đúng kiểu với CREATE TYPE (database/procedures/_types/DeliveryPlanChangeList.sql). */
function changeTable(ops: readonly Op[]): sql.Table {
  const t = new sql.Table('dbo.DeliveryPlanChangeList');
  t.columns.add('Seq', sql.Int(), { nullable: false });
  t.columns.add('Op', sql.Char(1), { nullable: false });
  t.columns.add('PlanID', sql.BigInt(), { nullable: true });
  t.columns.add('PlanDate', sql.Date(), { nullable: true });
  t.columns.add('FactoryID', sql.Int(), { nullable: true });
  t.columns.add('MaterialID', sql.Int(), { nullable: true });
  t.columns.add('SupplierID', sql.Int(), { nullable: true });
  t.columns.add('PONumber', sql.NVarChar(30), { nullable: true });
  t.columns.add('PlannedQtyKg', sql.Decimal(18, 0), { nullable: true });
  t.columns.add('Note', sql.NVarChar(250), { nullable: true });
  ops.forEach((o, i) => t.rows.add(i + 1, o.op, o.planId ?? null, o.date ?? null, o.f ?? null, o.m ?? null, o.s ?? null, o.po ?? null, o.kg ?? null, o.note ?? null));
  return t;
}

interface SaveOpts {
  factory?: number | null;
  material?: number | null;
  onlyUser?: number | null;
  last?: Date | null;
  actor?: number;
  username?: string;
}
async function save(tx: Transaction, s: Seed, ops: Op[], o: SaveOpts = {}) {
  const r = await new sql.Request(tx)
    .input('WeekStart', sql.Date, WEEK)
    .input('FactoryID', sql.Int, o.factory === undefined ? s.f1 : o.factory)
    .input('MaterialID', sql.Int, o.material ?? null)
    .input('OnlyUserID', sql.Int, o.onlyUser ?? null)
    .input('LastUpdatedAt', sql.DateTime2(0), o.last ?? null)
    .input('Changes', sql.TVP, changeTable(ops))
    .input('ActorUserID', sql.Int, o.actor ?? s.planner).input('ActorUsername', sql.NVarChar(50), o.username ?? 'zz_plan_planner').input('IpAddress', sql.NVarChar(45), '10.0.0.7')
    .execute('dbo.usp_DeliveryPlan_SaveWeek');
  const sets = r.recordsets as unknown as Record<string, unknown>[][];
  return { lastUpdatedAt: (sets[0][0].LastUpdatedAt as Date | null) ?? null, changedCells: Number(sets[0][0].ChangedCells), poTotals: sets[1] };
}

interface WeekOpts {
  factory?: number | null;
  material?: number | null;
  supplier?: number | null;
  search?: string | null;
  onlyUser?: number | null;
}
async function getWeek(tx: Transaction, s: Seed, o: WeekOpts = {}) {
  const r = await new sql.Request(tx)
    .input('WeekStart', sql.Date, WEEK)
    .input('FactoryID', sql.Int, o.factory === undefined ? s.f1 : o.factory)
    .input('MaterialID', sql.Int, o.material ?? null)
    .input('SupplierID', sql.Int, o.supplier ?? null)
    .input('Search', sql.NVarChar(100), o.search ?? null)
    .input('OnlyUserID', sql.Int, o.onlyUser ?? null)
    .execute('dbo.usp_DeliveryPlan_GetWeek');
  const sets = r.recordsets as unknown as Record<string, unknown>[][];
  return { lastUpdatedAt: (sets[0][0].LastUpdatedAt as Date | null) ?? null, rows: sets[1], receipts: sets[2] };
}

/** Lùi UpdatedAt của mọi dòng kế hoạch thử 5 phút để lần lưu sau chắc chắn cho mốc mới khác mốc cũ. */
const age = (tx: Transaction, s: Seed) =>
  run(tx, `UPDATE dbo.fact_Delivery_Plan SET UpdatedAt = DATEADD(MINUTE, -5, UpdatedAt) WHERE FactoryID IN (${s.f1}, ${s.f2})`);

const planRows = (rows: Record<string, unknown>[]): Array<PlanDayRow & { planId: number }> =>
  rows.map((r) => ({
    planId: Number(r.PlanID), planDate: String(r.PlanDate), factoryId: Number(r.FactoryID), materialId: Number(r.MaterialID), supplierId: Number(r.SupplierID),
    poNumber: (r.PONumber as string | null) ?? null, note: (r.Note as string | null) ?? null, plannedKg: Number(r.PlannedQtyKg),
  }));

/** Domain → thao tác TVP (đúng đường Service sẽ đi): lưới mong muốn so với dòng đang có. */
function opsFor(existing: Array<PlanDayRow & { planId: number }>, lines: GridLine[]): Op[] {
  const c = planChanges(existing, gridToRows(WEEK, lines).rows);
  return [
    ...c.deletes.map((planId): Op => ({ op: 'D', planId })),
    ...c.updates.map((u): Op => ({ op: 'U', planId: u.planId, kg: u.plannedKg, note: u.note })),
    ...c.inserts.map((r): Op => ({ op: 'I', date: r.planDate, f: r.factoryId, m: r.materialId, s: r.supplierId, po: r.poNumber, kg: r.plannedKg, note: r.note })),
  ];
}
const line = (s: Seed, planned: (number | null)[], over: Partial<GridLine> = {}): GridLine => ({
  factoryId: s.f1, materialId: s.m1, supplierId: s.s1, poNumber: null, note: null, plannedKg: planned, ...over,
});

const committedZz = async (pool: ConnectionPool) =>
  (await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.fact_Delivery_Plan p JOIN dbo.dim_Factory f ON f.FactoryID = p.FactoryID WHERE f.FactoryCode LIKE N'ZZ%'`)).recordset[0].n;

describe.skipIf(!dbConfigured)('SP Kế hoạch giao (F07) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('AC-LOC-01.1: lưu lưới (dòng không PO + dòng có PO) rồi tải lại giống hệt qua domain gridToRows / rowsToGrid; CreatedBy là người lưu (AC-07.01)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    const lines: GridLine[] = [
      line(s, [null, 2000, null, 3500, null, null, null], { note: 'xe lạnh' }),
      line(s, [null, null, 1500, null, null, 500, null], { poNumber: 'ZZPO-A' }),
    ];
    const saved = await save(tx, s, opsFor([], lines));
    expect(saved.changedCells).toBe(4);
    const week = await getWeek(tx, s);
    expect(week.rows).toHaveLength(4);
    expect(week.rows.every((r) => Number(r.CreatedBy) === s.planner)).toBe(true);
    const back = rowsToGrid(WEEK, planRows(week.rows));
    expect(back.map(({ first: _first, ...l }) => l)).toEqual([lines[1], lines[0]]); // có PO xếp trước không PO (ORDER BY của SP)
  }));

  it('AC-SUP-06.1: PLANNER lưu lưới nhà máy bất kỳ (không @OnlyUserID); mốc LastUpdatedAt trả về khớp mốc GetWeek', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const ok = await save(tx, s, opsFor([], [line(s, [null, 1000, null, null, null, null, null], { factoryId: s.f2 })]), { factory: s.f2 });
    expect(ok.lastUpdatedAt).not.toBeNull();
    expect((await getWeek(tx, s, { factory: s.f2 })).lastUpdatedAt).toEqual(ok.lastUpdatedAt);
  }));

  it('AC-SUP-06.2: nhật ký delivery-plan.save ghi tài khoản lưu và bản tóm tắt BR-53 {changedCells, oldTotalKg, newTotalKg}, Detail ≤ 1000 ký tự', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const first = await save(tx, s, opsFor([], [line(s, [null, 2000, 1000, null, null, null, null])]));
    await age(tx, s);
    const week = await getWeek(tx, s);
    // sửa ô Thứ 3 2.000 → 2.500, xóa ô Thứ 4, thêm ô Thứ 6 700: 3 ô đổi, tổng 3.000 → 3.200
    const second = await save(tx, s, opsFor(planRows(week.rows), [line(s, [null, 2500, null, null, 700, null, null])]), { last: week.lastUpdatedAt });
    expect(second.changedCells).toBe(3);
    const log = await new sql.Request(tx).query<{ Username: string; Action: string; EntityKey: string; Result: string; Detail: string }>(
      `SELECT TOP (2) Username, Action, EntityKey, Result, Detail FROM dbo.sys_Audit_Log WHERE Action = N'delivery-plan.save' AND Username = N'zz_plan_planner' ORDER BY AuditID DESC`);
    expect(first.changedCells).toBe(2);
    expect(log.recordset).toHaveLength(2);
    expect(log.recordset[0].Result).toBe('SUCCESS');
    expect(log.recordset[0].EntityKey).toBe(`${WEEK}|${s.f1}|*`);
    expect(JSON.parse(log.recordset[0].Detail)).toEqual({ changedCells: 3, oldTotalKg: 3000, newTotalKg: 3200 });
    expect(JSON.parse(log.recordset[1].Detail)).toEqual({ changedCells: 2, oldTotalKg: 0, newTotalKg: 3000 });
    expect(log.recordset[0].Detail.length).toBeLessThanOrEqual(1000);
  }));

  it('lưu lưới không đổi gì: không ghi dòng nào, không ghi nhật ký, mốc giữ nguyên', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await save(tx, s, opsFor([], [line(s, [null, 2000, null, null, null, null, null])]));
    const week = await getWeek(tx, s);
    const again = await save(tx, s, opsFor(planRows(week.rows), [line(s, [null, 2000, null, null, null, null, null])]), { last: week.lastUpdatedAt });
    expect(again.changedCells).toBe(0);
    expect(again.lastUpdatedAt).toEqual(week.lastUpdatedAt);
    const n = await new sql.Request(tx).query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.sys_Audit_Log WHERE Action = N'delivery-plan.save' AND Username = N'zz_plan_planner'`);
    expect(n.recordset[0].n).toBe(1);
  }));

  it('AC-LOC-01.5: GetWeek trả phiếu nhận trong tuần của cặp có dòng; domain reconcile cho đã nhận theo ngày nhận thực tế và còn thiếu (AC-07.02)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    // Kế hoạch 20.000 kg Thứ 3 cho ZZPO-A; phiếu nhận 15.000 kg ngày Thứ 3 cùng PO (+ một phiếu tuần khác không được trả)
    await save(tx, s, opsFor([], [line(s, [null, 20000, null, null, null, null, null], { poNumber: 'ZZPO-A' })]));
    await run(tx, `INSERT INTO dbo.fact_PO_Receipt (ReceiptNumber, PONumber, FactoryID, SupplierID, MaterialID, InventoryDate, ReceivedQtyKg, BatchID)
      VALUES (N'ZZR-1', N'ZZPO-A', ${s.f1}, ${s.s1}, ${s.m1}, '${DAYS[1]}', 15000, ${s.batchPor}),
             (N'ZZR-2', N'ZZPO-A', ${s.f1}, ${s.s1}, ${s.m1}, '${addDays(WEEK, -7)}', 999, ${s.batchPor})`);
    const week = await getWeek(tx, s);
    expect(week.receipts).toHaveLength(1);
    const lines = rowsToGrid(WEEK, planRows(week.rows));
    const rec = reconcile(WEEK, lines, week.receipts.map((r) => ({
      factoryId: Number(r.FactoryID), materialId: Number(r.MaterialID), supplierId: Number(r.SupplierID), poNumber: String(r.PONumber),
      pagNumber: (r.PAGNumber as string | null) ?? null, inventoryDate: String(r.InventoryDate), receivedKg: Number(r.ReceivedQtyKg),
    })));
    expect(rec.lines[0].receivedKg[1]).toBe(15000);
    expect(rec.lines[0].shortKg[1]).toBe(5000);
    expect(rec.unmatched).toEqual([]);
  }));

  it('AC-LOC-01.3: Save trả tổng theo PO (sau ngày chốt mới nhất vs còn lại); domain overRemaining cảnh báo khi vượt, nhưng VẪN LƯU (BR-26d)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    // ZZPO-A còn 3.000 kg; kế hoạch 2.000 + 1.500 = 3.500 sau ngày chốt → vượt. ZZPO-B còn 8.000, kế hoạch 1.000 → không vượt
    const saved = await save(tx, s, opsFor([], [
      line(s, [null, 2000, 1500, null, null, null, null], { poNumber: 'ZZPO-A' }),
      line(s, [null, null, null, 1000, null, null, null], { poNumber: 'ZZPO-B' }),
    ]));
    expect(saved.poTotals).toHaveLength(2);
    const totals = saved.poTotals.map((r) => ({
      factoryId: Number(r.FactoryID), materialId: Number(r.MaterialID), poNumber: String(r.PONumber),
      plannedAfterKg: Number(r.PlannedAfterKg), remainingKg: Number(r.RemainingKg),
    }));
    expect(totals).toEqual([
      { factoryId: s.f1, materialId: s.m1, poNumber: 'ZZPO-A', plannedAfterKg: 3500, remainingKg: 3000 },
      { factoryId: s.f1, materialId: s.m1, poNumber: 'ZZPO-B', plannedAfterKg: 1000, remainingKg: 8000 },
    ]);
    expect(overRemaining(totals).map((t) => t.poNumber)).toEqual(['ZZPO-A']);
    expect(saved.poTotals[0].SnapshotDate).toBe(CUTOFF);
    expect((await getWeek(tx, s)).rows).toHaveLength(3); // đã ghi
  }));

  it('AC-LOC-01.3: ô trước hoặc đúng ngày chốt không tính vào "sau ngày chốt"', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    const saved = await save(tx, s, opsFor([], [line(s, [4000, 500, null, null, null, null, null], { poNumber: 'ZZPO-A' })]));
    expect(Number(saved.poTotals[0].PlannedAfterKg)).toBe(500); // Thứ 2 (= ngày chốt) 4.000 kg không tính
  }));

  it('AC-LOC-01.4: số kg ≤ 0 → 50400 nêu thay đổi, không ghi dòng nào', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return save(tx, s, [
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 },
        { op: 'I', date: DAYS[2], f: s.f1, m: s.m1, s: s.s1, kg: 0 },
      ]).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain('Thay đổi 2');
    expect(await committedZz(pool)).toBe(0);
  });

  it.each([
    ['ngày ngoài tuần', (s: Seed): Op[] => [{ op: 'I', date: addDays(WEEK, 7), f: s.f1, m: s.m1, s: s.s1, kg: 1000 }], 'ngoài tuần'],
    ['cặp NM – NL không có trong danh mục (nguyên liệu không tồn tại)', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f1, m: 2_000_000_000, s: s.s1, kg: 1000 }], 'cặp nhà máy'],
    ['NCC không tồn tại', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: 2_000_000_000, kg: 1000 }], 'nhà cung cấp'],
    ['PO không thuộc cặp (ZZPO-X)', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, po: 'ZZPO-X', kg: 1000 }], 'PO không thuộc'],
    ['PO của NCC khác (ZZPO-A thuộc ZZPS1, gửi kèm ZZPS2)', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s2, po: 'ZZPO-A', kg: 1000 }], 'PO không thuộc'],
    ['loại thay đổi lạ', (s: Seed): Op[] => [{ op: 'X' as 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }], 'loại thay đổi'],
    ['thiếu NCC ở thao tác thêm', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, kg: 1000 }], 'thiếu dữ liệu'],
    ['dòng nằm ngoài nhà máy đang lọc', (s: Seed): Op[] => [{ op: 'I', date: DAYS[1], f: s.f2, m: s.m1, s: s.s1, kg: 1000 }], 'ngoài nhà máy'],
  ])('AC-LOC-01.4: %s → 50400', async (_name, ops, text) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await seedPo(tx, s);
      return save(tx, s, ops(s)).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain(text);
    expect(await committedZz(pool)).toBe(0);
  });

  it('AC-LOC-01.4: hai ô cùng khóa có PO (cùng ngày, NM, NL, NCC, PO) → 50409, không ghi dòng nào; dòng không PO trùng ngày được phép (BR-26a)', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await seedPo(tx, s);
      return save(tx, s, [
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, po: 'ZZPO-A', kg: 1000 },
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, po: 'ZZPO-A', kg: 2000 },
      ]).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
    expect(await committedZz(pool)).toBe(0);
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await save(tx, s, [
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000, note: 'xe 1' },
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 2000, note: 'xe 2' },
      ]);
      expect((await getWeek(tx, s)).rows).toHaveLength(2);
    });
  });

  it('AC-SUP-06.3: nhiều thay đổi hợp lệ rồi một thay đổi lỗi ở cuối → 50400 và không dòng nào được ghi (cả lưới một transaction)', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return save(tx, s, [
        { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 },
        { op: 'I', date: DAYS[2], f: s.f1, m: s.m1, s: s.s1, kg: 2000 },
        { op: 'I', date: DAYS[3], f: s.f1, m: s.m1, s: s.s1, po: 'ZZPO-NONE', kg: 3000 },
      ]).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    expect(bad(err).message).toContain('Thay đổi 3');
    expect(await committedZz(pool)).toBe(0);
  });

  it('Q-003 (b): hai người cùng sửa một tuần — người lưu trước thành công, người lưu sau (mốc cũ) nhận 50409 "Lưới đã được người khác lưu, tải lại"', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      // Cả hai cùng tải tuần đang có sẵn một dòng
      await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }]);
      await age(tx, s);
      const a = await getWeek(tx, s);
      const b = await getWeek(tx, s);
      expect(b.lastUpdatedAt).toEqual(a.lastUpdatedAt);
      // Người A lưu (đúng mốc) → thành công, mốc đổi
      const planId = Number(a.rows[0].PlanID);
      const savedA = await save(tx, s, [{ op: 'U', planId, kg: 1500 }], { last: a.lastUpdatedAt });
      expect(savedA.lastUpdatedAt).not.toEqual(a.lastUpdatedAt);
      // Người B lưu với mốc đã cũ → 50409
      return save(tx, s, [{ op: 'U', planId, kg: 9000 }], { last: b.lastUpdatedAt }).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
    expect(bad(err).message).toContain('Lưới đã được người khác lưu, tải lại');
    expect(await committedZz(pool)).toBe(0);
  });

  it('Q-003 (b): người B tải lại (mốc mới) rồi lưu được; giá trị của A không bị ghi đè trước khi B thấy', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }]);
    await age(tx, s);
    const a = await getWeek(tx, s);
    const planId = Number(a.rows[0].PlanID);
    await save(tx, s, [{ op: 'U', planId, kg: 1500 }], { last: a.lastUpdatedAt });
    const reloaded = await getWeek(tx, s);
    expect(Number(reloaded.rows[0].PlannedQtyKg)).toBe(1500);
    await save(tx, s, [{ op: 'U', planId, kg: 1800 }], { last: reloaded.lastUpdatedAt });
    expect(Number((await getWeek(tx, s)).rows[0].PlannedQtyKg)).toBe(1800);
  }));

  it('Q-003 (b): tuần đang trống — mốc NULL khớp NULL; có người khác thêm dòng rồi thì mốc NULL cũ bị 50409', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const empty = await getWeek(tx, s);
      expect(empty.lastUpdatedAt).toBeNull();
      await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }], { last: null });
    });
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }], { last: null }); // người A
      return save(tx, s, [{ op: 'I', date: DAYS[2], f: s.f1, m: s.m1, s: s.s1, kg: 2000 }], { last: null }).catch((e: unknown) => e); // người B vẫn giữ mốc rỗng
    });
    expect(bad(err).number).toBe(50409);
  });

  it('Q-003 (b): mốc là mốc của phạm vi LƯU (NM, NL), bỏ qua lọc NCC và tìm; dòng ở nhà máy khác không làm lệch mốc', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await save(tx, s, [
      { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 },
      { op: 'I', date: DAYS[2], f: s.f1, m: s.m1, s: s.s2, kg: 2000 },
    ]);
    await age(tx, s);
    const all = await getWeek(tx, s);
    expect((await getWeek(tx, s, { supplier: s.s1 })).lastUpdatedAt).toEqual(all.lastUpdatedAt);
    expect((await getWeek(tx, s, { search: 'ZZPS2' })).lastUpdatedAt).toEqual(all.lastUpdatedAt);
    // Người khác lưu ở nhà máy f2 → mốc của f1 không đổi, lưu f1 với mốc cũ vẫn được
    await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f2, m: s.m1, s: s.s1, kg: 700 }], { factory: s.f2 });
    expect((await getWeek(tx, s)).lastUpdatedAt).toEqual(all.lastUpdatedAt);
    await save(tx, s, [{ op: 'U', planId: Number(all.rows[0].PlanID), kg: 1200 }], { last: all.lastUpdatedAt });
  }));

  it('AC-SUP-06.3: sửa, xóa dòng không còn trong phạm vi (người khác vừa xóa) → 50409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }]);
      const w = await getWeek(tx, s);
      await run(tx, `DELETE FROM dbo.fact_Delivery_Plan WHERE PlanID = ${Number(w.rows[0].PlanID)}`);
      return save(tx, s, [{ op: 'D', planId: Number(w.rows[0].PlanID) }], { last: null }).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it('AC-LOC-01.2: FACTORY (@OnlyUserID) thêm dòng vào nhà máy không được gán → 50403; nhà máy được gán lưu được', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f2, m: s.m1, s: s.s1, kg: 1000 }], { factory: null, onlyUser: s.factory, actor: s.factory, username: 'zz_plan_factory' }).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50403);
    expect(await committedZz(pool)).toBe(0);
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const ok = await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }], { factory: null, onlyUser: s.factory, actor: s.factory, username: 'zz_plan_factory' });
      expect(ok.changedCells).toBe(1);
    });
  });

  it('AC-LOC-01.2 / AC-VIE-03.1: GetWeek với @OnlyUserID chỉ trả nhà máy được gán; không @OnlyUserID (PLANNER, VIEWER) thấy mọi nhà máy', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000 }]);
    await save(tx, s, [{ op: 'I', date: DAYS[1], f: s.f2, m: s.m1, s: s.s1, kg: 2000 }], { factory: s.f2 });
    const mine = await getWeek(tx, s, { factory: null, onlyUser: s.factory });
    expect(mine.rows.filter((r) => String(r.FactoryCode).startsWith('ZZ')).map((r) => r.FactoryCode)).toEqual(['ZZP1']);
    const all = await getWeek(tx, s, { factory: null });
    expect(all.rows.filter((r) => String(r.FactoryCode).startsWith('ZZ')).map((r) => r.FactoryCode)).toEqual(['ZZP1', 'ZZP2']);
  }));

  it('GetWeek: lọc nguyên liệu, NCC, tìm trên mã / tên / PO / ghi chú; thứ tự NM, NL, NCC, có PO trước không PO', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    await save(tx, s, [
      { op: 'I', date: DAYS[1], f: s.f1, m: s.m1, s: s.s1, kg: 1000, note: 'giao sáng' },
      { op: 'I', date: DAYS[2], f: s.f1, m: s.m1, s: s.s1, po: 'ZZPO-A', kg: 2000 },
      { op: 'I', date: DAYS[3], f: s.f1, m: s.m2, s: s.s2, kg: 3000 },
    ]);
    const all = await getWeek(tx, s);
    expect(all.rows.map((r) => [r.MaterialCode, r.SupplierCode, r.PONumber])).toEqual([['ZZP41', 'ZZPS1', 'ZZPO-A'], ['ZZP41', 'ZZPS1', null], ['ZZP42', 'ZZPS2', null]]);
    expect(await getWeek(tx, s, { material: s.m2 }).then((w) => w.rows.length)).toBe(1);
    expect(await getWeek(tx, s, { supplier: s.s1 }).then((w) => w.rows.length)).toBe(2);
    expect(await getWeek(tx, s, { search: 'zzpo-a' }).then((w) => w.rows.length)).toBe(1);
    expect(await getWeek(tx, s, { search: 'giao sáng' }).then((w) => w.rows.length)).toBe(1);
    expect(await getWeek(tx, s, { search: 'Khoáng' }).then((w) => w.rows.length)).toBe(1);
    expect(await getWeek(tx, s, { search: 'không có chữ này' }).then((w) => w.rows.length)).toBe(0);
  }));

  it('PoOptions: bản PO Pending mới nhất, PO còn lại > 0, FIFO theo ngày tạo (cũ trước), cộng các dòng ngày giao của một PO', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await seedPo(tx, s);
    // Bản cũ hơn của cùng PO không được lẫn vào; PO có hai dòng ngày giao cộng lại
    await run(tx, `INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus, BatchID)
      VALUES ('${addDays(CUTOFF, -1)}', ${s.f1}, ${s.s1}, N'PO', N'ZZPO-OLD', ${s.m1}, 100, 0, 100, '2099-01-01', N'Open Order', ${s.batch}),
             ('${CUTOFF}', ${s.f1}, ${s.s1}, N'PO', N'ZZPO-A', ${s.m1}, 400, 0, 400, '2099-02-12', N'Open Order', ${s.batch})`);
    const r = await new sql.Request(tx).input('FactoryID', sql.Int, s.f1).input('MaterialID', sql.Int, s.m1).execute('dbo.usp_DeliveryPlan_PoOptions');
    const rows = r.recordset as unknown as Array<{ PONumber: string; DocType: string; SupplierCode: string; RemainingQtyKg: number; CreatedDate: string }>;
    expect(rows.map((x) => [x.PONumber, Number(x.RemainingQtyKg), x.CreatedDate])).toEqual([
      ['ZZPO-A', 3400, '2099-02-10'],
      ['ZZPO-B', 8000, '2099-02-20'],
    ]);
    expect(rows[0].SupplierCode).toBe('ZZPS1');
    const none = await new sql.Request(tx).input('FactoryID', sql.Int, s.f2).input('MaterialID', sql.Int, s.m1).execute('dbo.usp_DeliveryPlan_PoOptions');
    expect(none.recordset).toHaveLength(0);
  }));
});
