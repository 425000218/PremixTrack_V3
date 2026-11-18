// test:db cho SP vị thế (F04a) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK. Ngày chốt thử
// 2099-03-10 (không trùng dữ liệu thật); mã nhà máy, nguyên liệu bắt đầu bằng "ZZ". Kiểm SP chọn đúng dòng theo BR-04, BR-14,
// BR-16, BR-20, BR-19 và phạm vi nhà máy; SP không tính DOI hay mức (G3).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toSnapshot } from '../../src/modules/position/repositories/sql-position.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const C = '2099-03-10';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);

async function batch(tx: Transaction, type: string, userId: number, period: string | null = null): Promise<number> {
  return insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, PeriodMonth, FileName, ImportedBy)
    OUTPUT INSERTED.BatchID AS ID VALUES (N'${type}', '${C}', ${period ? `'${period}'` : 'NULL'}, N'zz_${type}.xlsx', ${userId})`);
}

/**
 * Hai nhà máy ZZP1, ZZP2 (người dùng gán ZZP2), hai nguyên liệu ZZ21, ZZ22. Cặp P1 = (ZZP1, ZZ21) có đủ dữ liệu thô; cặp P2 =
 * (ZZP2, ZZ22) không có dòng nào; cặp P3 = (ZZP1, ZZ22) không còn theo dõi (IsTracked = 0).
 */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, BagKg)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ21', N'ZZ Vitamin vị thế', N'ZZ Vitamin', N'Premix', 25)`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ22', N'ZZ Khoáng vị thế', N'ZZ Khoáng', N'Ngoài premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZP1', N'ZZPK1', N'ZZ vị thế NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZP2', N'ZZPK2', N'ZZ vị thế NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_pos_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử vị thế', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f2}, ${m2}, 1), (${f1}, ${m2}, 0)`);
  const supplier = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, LeadTimeDays) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZS1', N'ZZ NCC vị thế', NULL)`);

  const bOnHand = await batch(tx, 'ONHAND', user);
  const bMove = await batch(tx, 'MOVEMENT', user);
  const bPo = await batch(tx, 'PO_PENDING', user);
  const bPor = await batch(tx, 'POR', user);
  const bTo = await batch(tx, 'TRANSFER', user);
  const bFc = await batch(tx, 'FORECAST', user, '2099-03-01');

  await run(tx, `INSERT INTO dbo.fact_Inventory_SOH (SnapshotDate, FactoryID, MaterialID, SohQtyKg, BatchID) VALUES ('${C}', ${f1}, ${m1}, 5000, ${bOnHand})`);
  const mov = (date: string, wip: number) =>
    run(tx, `INSERT INTO dbo.fact_Inventory_Movement (SnapshotDate, FactoryID, MaterialID, BeginQtyKg, ReceiveQtyKg, WipIssueQtyKg, TransferInQtyKg, TransferOutQtyKg, AdjustQtyKg, ClosedQtyKg, BatchID)
      VALUES ('${date}', ${f1}, ${m1}, 0, 0, ${wip}, 0, 0, 0, 0, ${bMove})`);
  await mov('2099-02-27', 800); // tháng trước (BR-06b)
  await mov('2099-03-05', 200);
  await mov(C, 450);
  await mov('2098-12-15', 777); // trước đầu tháng của (C − UnusedStockDays): không lấy
  await mov('2099-01-20', 999); // trước tháng trước nhưng trong cửa sổ BR-49 (C − 60 ngày = 09/01, lấy từ đầu tháng 01)
  await mov('2099-03-11', 999); // sau C: không lấy
  const fc = (version: string, qty: number) =>
    run(tx, `INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, FactoryID, MaterialID, ForecastQtyKg, BatchID) VALUES ('2099-03-01', '${version}', ${f1}, ${m1}, ${qty}, ${bFc})`);
  await fc('2099-03-01', 1000);
  await fc('2099-03-08', 2000); // version mới nhất có VersionDate <= C (BR-14)
  await fc('2099-03-12', 9000); // lập sau C: không dùng
  await run(tx, `INSERT INTO dbo.cfg_Stock_Threshold (FactoryID, MaterialID, WarningDays) VALUES (${f1}, ${m1}, 20)`);
  const ov = (effective: string, qty: number | 'NULL') =>
    run(tx, `INSERT INTO dbo.fact_Demand_Override (FactoryID, MaterialID, PeriodMonth, EffectiveDate, DemandQtyKg, Reason, CreatedBy) VALUES (${f1}, ${m1}, '2099-03-01', '${effective}', ${qty}, N'ZZ thử', ${user})`);
  await ov('2099-03-02', 3000);
  await ov('2099-03-15', 4000); // áp dụng sau C: không lấy
  const block = (start: string, end: string | null, qty: number) =>
    run(tx, `INSERT INTO dbo.fact_Inventory_Block (FactoryID, MaterialID, BlockedQtyKg, Reason, StartDate, EndDate, CreatedBy${end ? ', ReleasedBy, ReleasedAt' : ''})
      VALUES (${f1}, ${m1}, ${qty}, N'ZZ khóa', '${start}', ${end ? `'${end}'` : 'NULL'}, ${user}${end ? `, ${user}, SYSUTCDATETIME()` : ''})`);
  await block('2099-03-01', null, 100); // hiệu lực
  await block('2099-03-02', '2099-03-09', 200); // đã mở trước C
  await block('2099-03-02', '2099-03-10', 300); // EndDate = C: hết hiệu lực tại C (BR-04: EndDate > C mới tính)
  await block('2099-03-11', null, 400); // bắt đầu sau C
  const to = (no: string, status: string, shipped: string | null, received: string | null, qty: number) =>
    run(tx, `INSERT INTO dbo.fact_Internal_Transfer (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate, TransferQtyKg, ShippedQtyKg, ReceivedQtyKg, BatchID)
      VALUES (N'${no}', ${m1}, ${f2}, ${f1}, N'${status}', ${shipped ? `'${shipped}'` : 'NULL'}, ${received ? `'${received}'` : 'NULL'}, ${qty}, ${qty}, ${status === 'Received' ? qty : 0}, ${bTo})`);
  await to('ZZTO-1', 'Shipped', '2099-03-08', null, 70); // đang đi đường
  await to('ZZTO-2', 'Shipped', '2099-03-08', '2099-03-12', 30); // nhận sau C: vẫn đi đường tại C
  await to('ZZTO-3', 'Created', null, null, 500); // chỉ kế hoạch
  await to('ZZTO-4', 'Received', '2099-03-05', '2099-03-09', 600); // đã nhận trước C
  const po = (no: string, snapshot: string, created: string | null, remaining: number, batchId: number) =>
    run(tx, `INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus, BatchID)
      VALUES ('${snapshot}', ${f1}, ${supplier}, N'PO', N'${no}', ${m1}, 1000, 0, ${remaining}, ${created ? `'${created}'` : 'NULL'}, N'Open Order', ${batchId})`);
  await po('ZZPO-NEW', C, '2099-03-01', 400, bPo);
  await po('ZZPO-OLD', C, '2098-12-01', 250, bPo); // cũ hơn → FIFO đứng trước
  await po('ZZPO-NODATE', C, null, 50, bPo); // không ghi ngày tạo → xếp cuối
  await po('ZZPO-ZERO', C, '2099-02-01', 0, bPo); // còn lại 0: không trả
  const earlier = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'PO_PENDING', '2099-03-09', N'zz_po_prev.xlsx', ${user})`);
  await po('ZZPO-PREV', '2099-03-09', '2099-02-20', 999, earlier); // bản ngày khác C: không phải dòng PO của C, nhưng là NCC gần nhất
  const por = (no: string, date: string, qty: number) =>
    run(tx, `INSERT INTO dbo.fact_PO_Receipt (ReceiptNumber, PONumber, FactoryID, SupplierID, MaterialID, InventoryDate, ReceivedQtyKg, BatchID)
      VALUES (N'${no}', N'ZZPO-NEW', ${f1}, ${supplier}, ${m1}, '${date}', ${qty}, ${bPor})`);
  await por('ZZPOR-1', '2099-03-11', 60); // sau C
  await por('ZZPOR-2', '2099-03-10', 90); // đúng C: không phải "sau C"
  const plan = (date: string, qty: number) =>
    run(tx, `INSERT INTO dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PONumber, PlannedQtyKg, CreatedBy) VALUES ('${date}', ${f1}, ${m1}, ${supplier}, NULL, ${qty}, ${user})`);
  await plan('2099-03-12', 120);
  await plan('2099-03-10', 80); // ngày chốt không tính (PlanDate > C)
  return { f1, f2, m1, m2, user };
}

type Sets = Record<string, unknown>[][];

async function load(tx: Transaction, extra: Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]> = {}): Promise<Sets> {
  const req = new sql.Request(tx).input('SnapshotDate', sql.Date, C);
  for (const [name, [type, value]] of Object.entries(extra)) req.input(name, type as sql.ISqlType, value);
  return (await req.execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Sets;
}

describe.skipIf(!dbConfigured)('stored procedure vị thế trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 2 SP của F04a', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Position_LoadSnapshot', N'usp_Position_ListSnapshotDates') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_Position_ListSnapshotDates', 'usp_Position_LoadSnapshot']);
  });

  it('AC-POS-01.1: ListSnapshotDates trả ngày mới nhất trước, gồm ngày chốt thử', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const r = await new sql.Request(tx).execute('dbo.usp_Position_ListSnapshotDates');
    const dates = (r.recordset as { SnapshotDate: Date }[]).map((x) => x.SnapshotDate.toISOString().slice(0, 10));
    expect(dates[0]).toBe(C);
    expect([...dates].sort().reverse()).toEqual(dates);
  }));

  it('AC-POS-01.1: LoadSnapshot trả 17 tập (tập 16 TransferInbound: FactoryID, MaterialID, SentQtyKg, tập 17 PlannedTransfers, F09), cặp theo dõi có SOH, ghi đè ngưỡng; dự báo do domain chọn từ tập 13 → 15 (BR-55)', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const sets = await load(tx);
    expect(sets).toHaveLength(17);
    expect(sets[0]).toHaveLength(1); // Config
    expect(Array.isArray(sets[15])).toBe(true); // TransferInbound (nội dung kiểm ở transferRequest.db.test.ts)
    const pairs = sets[1].filter((p) => String(p.FactoryCode).startsWith('ZZ'));
    expect(pairs.map((p) => `${p.FactoryCode}/${p.MaterialCode}`).sort()).toEqual(['ZZP1/ZZ21', 'ZZP2/ZZ22']); // cặp IsTracked = 0 bị loại
    const p1 = pairs.find((p) => p.FactoryCode === 'ZZP1')!;
    expect(p1).toMatchObject({ SohQtyKg: 5000, HasThreshold: 1, OverrideWarningDays: 20, BagKg: 25 });
    expect(p1).not.toHaveProperty('ForecastQtyKg'); // hai cột chuyển tiếp BR-14 cũ đã bỏ (FC-DROP-OLD-COLS)
    expect(p1).not.toHaveProperty('ForecastVersionDate');
    expect(sets[12].map((r) => `${r.FactoryID}|${(r.VersionDate as Date).toISOString().slice(0, 10)}`).sort()).toHaveLength(2); // 03-01 và 03-08; 03-12 sau C không lấy
    expect(sets[13]).toHaveLength(2);
    const forecast = toSnapshot(sets, C).pairs.find((p) => p.factoryCode === 'ZZP1')!;
    expect(forecast).toMatchObject({ forecastMonthKg: 2000, forecastVersionDate: '2099-03-08', forecastSource: 'DEFAULT' });
    const p2 = pairs.find((p) => p.FactoryCode === 'ZZP2')!;
    expect(p2).toMatchObject({ SohQtyKg: null, HasThreshold: 0 }); // không có dòng On Hand → SOH rỗng (BR-15c)
  }));

  it('AC-POS-01.3: Movement từ đầu tháng của (C − N ngày của BR-49) tới C; sửa tay ≤ C; khóa hiệu lực; TO đi đường; PO FIFO; phiếu nhận sau C; kế hoạch sau C', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const snap = toSnapshot(await load(tx), C);
    const p1 = snap.pairs.find((p) => p.factoryCode === 'ZZP1')!;
    expect(p1.wipIssueHistory.map((h) => h.snapshotDate).sort()).toEqual(['2099-01-20', '2099-02-27', '2099-03-05', '2099-03-10']);
    expect(p1.demandOverrides.map((o) => o.demandKg)).toEqual([3000]);
    expect(p1.blocks.map((b) => b.blockedKg)).toEqual([100]);
    expect(p1.transit.map((t) => t.transferNumber).sort()).toEqual(['ZZTO-1', 'ZZTO-2']);
    expect(p1.purchaseOrders.map((o) => o.poNumber)).toEqual(['ZZPO-OLD', 'ZZPO-NEW', 'ZZPO-NODATE']);
    expect(p1.receiptsAfter.map((r) => r.receiptNumber)).toEqual(['ZZPOR-1']);
    expect(p1.deliveryPlans.map((d) => d.plannedKg)).toEqual([120]);
    expect(p1.lastSupplier).toMatchObject({ supplierCode: 'ZZS1', leadTimeDays: null }); // lead time NULL giữ NULL (G3)
    expect(snap.poPendingLoaded).toBe(true);
  }));

  it('AC-POS-01.5: ngày chưa nạp PO Pending → PoBatchCount = 0, không PO nào', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const sets = await new sql.Request(tx).input('SnapshotDate', sql.Date, '2099-03-11').execute('dbo.usp_Position_LoadSnapshot');
    const snap = toSnapshot(sets.recordsets as unknown as Sets, '2099-03-11');
    expect(snap.poPendingLoaded).toBe(false);
    expect(snap.pairs.every((p) => p.purchaseOrders.length === 0)).toBe(true);
  }));

  it('AC-POS-01.4: @OnlyUserID chỉ trả nhà máy gán; @FactoryID, @MaterialID thu hẹp về một cặp', () => withRollback(pool, async (tx) => {
    const { user, f1, m1 } = await seed(tx);
    const scoped = toSnapshot(await load(tx, { OnlyUserID: [sql.Int, user] }), C);
    expect(scoped.pairs.map((p) => p.factoryCode)).toEqual(['ZZP2']);
    const one = toSnapshot(await load(tx, { FactoryID: [sql.Int, f1], MaterialID: [sql.Int, m1] }), C);
    expect(one.pairs.map((p) => `${p.factoryCode}/${p.materialCode}`)).toEqual(['ZZP1/ZZ21']);
    const none = toSnapshot(await load(tx, { OnlyUserID: [sql.Int, user], FactoryID: [sql.Int, f1] }), C);
    expect(none.pairs).toEqual([]); // nhà máy ngoài phạm vi của tài khoản
  }));

  it('G3: SP chỉ trả dữ liệu thô, không có cột DOI, mức, khả dụng', () => withRollback(pool, async (tx) => {
    await seed(tx);
    const sets = await load(tx);
    const columns = new Set(sets.flatMap((s) => Object.keys(s[0] ?? {})));
    for (const forbidden of ['Doi', 'DOI', 'Level', 'AvailableKg', 'DailyKg', 'StockoutDate']) expect(columns.has(forbidden), forbidden).toBe(false);
  }));
});
