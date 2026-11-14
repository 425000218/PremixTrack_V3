// test:db cho các SP của F03b (bước 5) trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK.
// Chạy ĐÚNG repository của ứng dụng (SqlImportTransaction + importTvps) trên executor bọc transaction của test, nên
// kiểm luôn tên SP, tên tham số, kiểu TVP. Dữ liệu ảo (mã ZZ…); ngày chốt 2031-03-05 (tương lai) để không đụng dữ liệu thật.
// SP lỗi (THROW) tự ROLLBACK cả transaction ngoài, nên mỗi ca lỗi chạy trong một withRollback riêng.
// TRẠNG THÁI: soạn ngày 26/10/2026, CHƯA chạy (chờ chủ dự án sao lưu DB và chạy script SP): xem docs/tien-do.md mục 3m.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProcedureExecutor, ProcParams } from '../../src/database/procedure.service.js';
import type { MovementRecord } from '../../src/modules/import/domain/movement.js';
import type { PoPendingRecord } from '../../src/modules/import/domain/poPending.js';
import type { PoReceiptRecord } from '../../src/modules/import/domain/poReceipt.js';
import type { TransferRecord } from '../../src/modules/import/domain/transfer.js';
import { SqlImportTransaction } from '../../src/modules/import/repositories/sql-import-unit-of-work.js';
import { tvp } from '../../src/modules/import/repositories/tvp.js';
import type { NewImportBatch } from '../../src/modules/import/ports.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // dạng bcrypt, không ứng với mật khẩu nào
const C = '2031-03-05';
const D = '2031-03-06';
const CHECKSUM = 'c'.repeat(64);

function sqlNumbers(err: unknown): number[] {
  const e = err as { number?: number; precedingErrors?: { number?: number }[] };
  return [e?.number, ...(e?.precedingErrors ?? []).map((p) => p.number)].filter((n): n is number => typeof n === 'number');
}

/** ProcedureExecutor chạy trên transaction của test (giống buildExecutor của ProcedureService). */
function executorOn(tx: Transaction | ConnectionPool): ProcedureExecutor {
  const run = async (procedure: string, params: ProcParams = {}) => {
    const request = new sql.Request(tx as Transaction);
    for (const [name, p] of Object.entries(params)) request.input(name, p.type as sql.ISqlType, p.value);
    return request.execute(`dbo.${procedure}`);
  };
  return {
    async query<T>(procedure: string, params?: ProcParams) {
      return ((await run(procedure, params)).recordset ?? []) as unknown as T[];
    },
    async queryMulti(procedure: string, params?: ProcParams) {
      return ((await run(procedure, params)).recordsets ?? []) as never;
    },
    async execute(procedure: string, params?: ProcParams) {
      return (await run(procedure, params)).rowsAffected;
    },
  };
}

async function q<T>(tx: Transaction | ConnectionPool, text: string): Promise<T[]> {
  return (await new sql.Request(tx as Transaction).query<T>(text)).recordset;
}

interface Seed {
  userId: number;
  f1: number;
  f2: number;
  m1: number;
  m2: number;
  m3: number;
}

/** 2 nhà máy, 3 NL, 1 NCC, 1 người dùng — mã ZZ… */
async function seed(tx: Transaction): Promise<Seed> {
  await q(tx, `
    INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region, PlantType)
    VALUES (N'ZZF1', N'ZZW1', N'Nhà máy thử 1', N'SOUTH', N'Feed'), (N'ZZF2', N'ZZW2', N'Nhà máy thử 2', N'NORTH', N'Aqua');
    INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, PackingSpec, BagKg, ItemType)
    VALUES (N'ZZM001', N'NL thử A', N'Vitamin', N'Premix', N'Bao 25kg', 25, N'RAW'),
           (N'ZZM002', N'NL thử B', N'Khoáng vi lượng', N'Premix', N'Bao 20kg', 20, N'RAW'),
           (N'ZZM003', N'NL thử C', N'Đạm', N'Ngoài premix', N'Xá', NULL, N'RAW');
    INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, VendorGroup, SupplierType) VALUES (N'ZZV01', N'NCC thử cũ', N'LOC_RM', N'LOCAL');
    INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID)
      SELECT f.FactoryID, m.MaterialID FROM dbo.dim_Factory f CROSS JOIN dbo.dim_Material m WHERE f.FactoryCode LIKE N'ZZ%' AND m.MaterialCode LIKE N'ZZ%';`);
  const [u] = await new sql.Request(tx)
    .input('h', sql.NVarChar(255), FAKE_HASH)
    .query<{ UserID: number }>(`INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID VALUES (N'zz_import', @h, N'Người nạp thử', N'PLANNER')`)
    .then((r) => r.recordset);
  const id = async (table: string, col: string, key: string, code: string) =>
    (await q<{ id: number }>(tx, `SELECT ${col} AS id FROM dbo.${table} WHERE ${key} = N'${code}'`))[0].id;
  return {
    userId: u.UserID,
    f1: await id('dim_Factory', 'FactoryID', 'FactoryCode', 'ZZF1'),
    f2: await id('dim_Factory', 'FactoryID', 'FactoryCode', 'ZZF2'),
    m1: await id('dim_Material', 'MaterialID', 'MaterialCode', 'ZZM001'),
    m2: await id('dim_Material', 'MaterialID', 'MaterialCode', 'ZZM002'),
    m3: await id('dim_Material', 'MaterialID', 'MaterialCode', 'ZZM003'),
  };
}

const batch = (s: Seed, batchType: NewImportBatch['batchType'], over: Partial<NewImportBatch> = {}): NewImportBatch => ({
  batchType,
  snapshotDate: C,
  cutoffDate: batchType === 'ONHAND' || batchType === 'MOVEMENT' || batchType === 'PO_PENDING' ? D : null,
  periodMonth: null,
  fileName: `ZZ ${batchType} thử.xlsx`,
  fileChecksum: CHECKSUM,
  totalRows: 3,
  validRows: 3,
  importedBy: s.userId,
  notes: null,
  ...over,
});

const mv = (factoryId: number, materialId: number, closed: number): MovementRecord => ({
  factoryId,
  materialId,
  qty: { begin: closed, receive: 0, wipIssue: 0, transferIn: 0, transferOut: 0, adjust: 0, closed },
});

const po = (s: Seed, over: Partial<PoPendingRecord> = {}): PoPendingRecord => ({
  factoryId: s.f1,
  supplierCode: 'ZZV01',
  docType: 'PO',
  poNumber: 'ZZ/PO/001',
  materialId: s.m1,
  orderedQtyKg: 50,
  receivedQtyKg: 0,
  remainingQtyKg: 50,
  deliveryDate: C,
  lineStatus: 'Open Order',
  poNote: null,
  ...over,
});

const por = (s: Seed, receiptNumber: string, inventoryDate: string, qty: number): PoReceiptRecord => ({
  receiptNumber,
  poNumber: 'ZZ/PO/000',
  pagNumber: null,
  factoryId: s.f1,
  supplierCode: 'ZZV01',
  materialId: s.m1,
  inventoryDate,
  receivedQtyKg: qty,
});

const to = (s: Seed, status: TransferRecord['status'], received: number, over: Partial<TransferRecord> = {}): TransferRecord => ({
  transferNumber: 'ZZTO001',
  materialId: s.m1,
  fromFactoryId: s.f1,
  toFactoryId: s.f2,
  status,
  shippedDate: '2031-03-01',
  receivedDate: status === 'Received' ? '2031-03-04' : null,
  qty: { transfer: 40, shipped: 40, received, posted: 0, scrapped: 0 },
  ...over,
});

describe.skipIf(!dbConfigured)('usp_Import_* (F03b: bộ 5 file, Forecast, lịch sử nạp)', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('AC-SUP-04.1: tạo 5 lần nạp và ghi 5 file trong MỘT transaction; dữ liệu và lần nạp đúng', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const onHand = await t.createBatch(batch(s, 'ONHAND', { totalRows: 4, validRows: 3 }));
      expect(await t.writeOnHand(onHand, [
        { factoryId: s.f1, materialId: s.m1, sohKg: 100 },
        { factoryId: s.f1, materialId: s.m3, sohKg: 500 },
        { factoryId: s.f2, materialId: s.m1, sohKg: 50 },
      ])).toEqual({ replacedRows: 0, insertedRows: 3 });
      const movement = await t.createBatch(batch(s, 'MOVEMENT'));
      expect(await t.writeMovement(movement, [mv(s.f1, s.m1, 100), mv(s.f1, s.m3, 500), mv(s.f2, s.m1, 50)])).toEqual({ replacedRows: 0, insertedRows: 3 });
      const poPending = await t.createBatch(batch(s, 'PO_PENDING', { totalRows: 1, validRows: 1 }));
      expect(await t.writePoPending(poPending, [po(s)], [])).toEqual({ replacedRows: 0, insertedRows: 1, newSuppliers: 0 });
      const poReceipt = await t.createBatch(batch(s, 'POR', { totalRows: 1, validRows: 1 }));
      expect(await t.writePoReceipt(poReceipt, { fromDate: C, toDate: C }, [por(s, 'ZZPOR1', C, 25)])).toEqual({ replacedRows: 0, insertedRows: 1 });
      const transfer = await t.createBatch(batch(s, 'TRANSFER', { totalRows: 1, validRows: 1 }));
      expect(await t.writeTransfer(transfer, [to(s, 'Shipped', 0)])).toEqual({ insertedRows: 1, updatedRows: 0, keptNewerRows: 0 });

      const [cnt] = await q<Record<string, number>>(tx, `
        SELECT (SELECT COUNT(*) FROM dbo.fact_Inventory_SOH WHERE SnapshotDate = '${C}') AS soh,
               (SELECT COUNT(*) FROM dbo.fact_Inventory_Movement WHERE SnapshotDate = '${C}') AS mov,
               (SELECT COUNT(*) FROM dbo.fact_PO_Pending WHERE SnapshotDate = '${C}') AS pop,
               (SELECT COUNT(*) FROM dbo.fact_PO_Receipt WHERE InventoryDate = '${C}') AS por,
               (SELECT COUNT(*) FROM dbo.fact_Internal_Transfer WHERE TransferNumber = N'ZZTO001') AS tr`);
      expect(cnt).toEqual({ soh: 3, mov: 3, pop: 1, por: 1, tr: 1 });

      const rows = await q<Record<string, unknown>>(tx, `
        SELECT BatchType, CONVERT(char(10), SnapshotDate, 23) AS SnapshotDate, CONVERT(char(10), CutoffDate, 23) AS CutoffDate, FileChecksum, ImportedBy
        FROM dbo.sys_Import_Batch WHERE BatchID IN (${onHand}, ${movement}, ${poPending}, ${poReceipt}, ${transfer}) ORDER BY BatchID`);
      expect(rows.map((r) => [r.BatchType, r.SnapshotDate, r.CutoffDate])).toEqual([
        ['ONHAND', C, D],
        ['MOVEMENT', C, D],
        ['PO_PENDING', C, D],
        ['POR', C, null],
        ['TRANSFER', C, null],
      ]);

      await t.writeAudit({ userId: s.userId, username: 'zz_import', action: 'import.daily-set', entityType: 'sys_Import_Batch', entityKey: C, result: 'SUCCESS', detail: 'thử' });
      expect(await q(tx, `SELECT Action, Result FROM dbo.sys_Audit_Log WHERE EntityKey = N'${C}' AND UserID = ${s.userId}`)).toEqual([{ Action: 'import.daily-set', Result: 'SUCCESS' }]);
    });
  });

  it('AC-SUP-04.4 (AC-03.03): nạp lại cùng ngày chốt → thay, không nhân đôi (On Hand, Movement, PO Pending)', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      for (let round = 1; round <= 2; round++) {
        const a = await t.createBatch(batch(s, 'ONHAND'));
        expect(await t.writeOnHand(a, [{ factoryId: s.f1, materialId: s.m1, sohKg: 100 * round }, { factoryId: s.f2, materialId: s.m1, sohKg: 50 }])).toEqual({
          replacedRows: round === 1 ? 0 : 2,
          insertedRows: 2,
        });
        const b = await t.createBatch(batch(s, 'MOVEMENT'));
        expect((await t.writeMovement(b, [mv(s.f1, s.m1, 100)])).replacedRows).toBe(round === 1 ? 0 : 1);
        const c = await t.createBatch(batch(s, 'PO_PENDING'));
        expect((await t.writePoPending(c, [po(s)], [])).replacedRows).toBe(round === 1 ? 0 : 1);
      }
      expect(await q(tx, `SELECT COUNT(*) AS n, MAX(SohQtyKg) AS maxKg FROM dbo.fact_Inventory_SOH WHERE SnapshotDate = '${C}'`)).toEqual([{ n: 2, maxKg: 200 }]); // bản mới thay bản cũ
      expect(await q(tx, `SELECT COUNT(*) AS n FROM dbo.fact_Inventory_Movement WHERE SnapshotDate = '${C}'`)).toEqual([{ n: 1 }]);
      expect(await q(tx, `SELECT COUNT(*) AS n FROM dbo.fact_PO_Pending WHERE SnapshotDate = '${C}'`)).toEqual([{ n: 1 }]);
    });
  });

  it('BR-15c: cặp có trong Plant Items mà không có dòng On Hand → không có dòng SOH (SOH = 0 do domain, không lưu)', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      await t.writeOnHand(await t.createBatch(batch(s, 'ONHAND')), [{ factoryId: s.f1, materialId: s.m1, sohKg: 100 }]);
      expect(await q(tx, `SELECT COUNT(*) AS n FROM dbo.fact_Inventory_SOH WHERE SnapshotDate = '${C}' AND MaterialID = ${s.m2}`)).toEqual([{ n: 0 }]);
    });
  });

  it('AC-SUP-04.1: lỗi giữa chừng (PO receipt có NCC lạ → THROW 50400) → hoàn tác TOÀN BỘ, kể cả lần nạp và dữ liệu đã ghi trước đó', async () => {
    let ids = { onHand: 0, movement: 0 };
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      ids = { onHand: await t.createBatch(batch(s, 'ONHAND', { fileName: 'ZZ hoàn tác.xlsx' })), movement: 0 };
      await t.writeOnHand(ids.onHand, [{ factoryId: s.f1, materialId: s.m1, sohKg: 100 }]);
      const poReceipt = await t.createBatch(batch(s, 'POR', { fileName: 'ZZ hoàn tác.xlsx' }));
      const err = await t.writePoReceipt(poReceipt, { fromDate: C, toDate: C }, [{ ...por(s, 'ZZPOR9', C, 25), supplierCode: 'ZZ_KHONG_CO' }]).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(50400);
    });
    // Ngoài transaction của test (pool): không còn gì.
    expect(await q(pool, `SELECT COUNT(*) AS n FROM dbo.sys_Import_Batch WHERE FileName = N'ZZ hoàn tác.xlsx'`)).toEqual([{ n: 0 }]);
    expect(await q(pool, `SELECT COUNT(*) AS n FROM dbo.fact_Inventory_SOH WHERE SnapshotDate = '${C}'`)).toEqual([{ n: 0 }]);
    expect(ids.onHand).toBeGreaterThan(0);
  });

  it('BR-21: PO Pending tự tạo NCC mới (không sửa NCC đã có); nạp lại không nhân đôi NCC', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const newSupplier = { supplierCode: 'ZZV99', supplierName: 'NCC thử mới', vendorGroup: 'FOR_NRM', supplierType: 'IMPORT' as const };
      const rows = [po(s, { supplierCode: 'ZZV99' }), po(s, { poNumber: 'ZZ/PAG/002', docType: 'PAG', materialId: s.m3 })];
      const r1 = await t.writePoPending(await t.createBatch(batch(s, 'PO_PENDING')), rows, [newSupplier]);
      expect(r1).toEqual({ replacedRows: 0, insertedRows: 2, newSuppliers: 1 });
      const r2 = await t.writePoPending(await t.createBatch(batch(s, 'PO_PENDING')), rows, [{ ...newSupplier, supplierName: 'Tên khác' }]);
      expect(r2).toEqual({ replacedRows: 2, insertedRows: 2, newSuppliers: 0 });
      expect(await q(tx, `SELECT SupplierName, SupplierType FROM dbo.dim_Supplier WHERE SupplierCode = N'ZZV99'`)).toEqual([{ SupplierName: 'NCC thử mới', SupplierType: 'IMPORT' }]);
      expect(await q(tx, `SELECT DocType, RemainingQtyKg FROM dbo.fact_PO_Pending WHERE SnapshotDate = '${C}' ORDER BY DocType`)).toEqual([
        { DocType: 'PAG', RemainingQtyKg: 50 },
        { DocType: 'PO', RemainingQtyKg: 50 },
      ]);
    });
  });

  it('BR-18: PO receipt thay các phiếu trong khoảng ngày của file, GIỮ NGUYÊN ngày khác', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const day = (n: number) => `2031-03-0${n}`;
      await t.writePoReceipt(await t.createBatch(batch(s, 'POR', { snapshotDate: day(4) })), { fromDate: day(4), toDate: day(4) }, [por(s, 'ZZPOR-A', day(4), 10)]);
      await t.writePoReceipt(await t.createBatch(batch(s, 'POR')), { fromDate: day(5), toDate: day(5) }, [por(s, 'ZZPOR-B', day(5), 20)]);
      // Nạp lại ngày 5 với số khác: thay phiếu B, phiếu A (ngày 4) còn nguyên.
      const again = await t.writePoReceipt(await t.createBatch(batch(s, 'POR')), { fromDate: day(5), toDate: day(5) }, [por(s, 'ZZPOR-B', day(5), 25)]);
      expect(again).toEqual({ replacedRows: 1, insertedRows: 1 });
      expect(await q(tx, `SELECT ReceiptNumber, ReceivedQtyKg FROM dbo.fact_PO_Receipt WHERE ReceiptNumber LIKE N'ZZPOR-%' ORDER BY ReceiptNumber`)).toEqual([
        { ReceiptNumber: 'ZZPOR-A', ReceivedQtyKg: 10 },
        { ReceiptNumber: 'ZZPOR-B', ReceivedQtyKg: 25 },
      ]);
    });
  });

  it('BR-18: dòng PO receipt ngoài khoảng ngày của file → THROW 50400', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const id = await t.createBatch(batch(s, 'POR'));
      const err = await t.writePoReceipt(id, { fromDate: C, toDate: C }, [por(s, 'ZZPOR-X', '2031-03-09', 10)]).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(50400);
    });
  });

  it('AC-03.10 (BR-19a): nạp TO lần hai có dòng Shipped → Received → cập nhật, không thêm dòng; file cũ hơn không ghi đè bản mới', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      expect(await t.writeTransfer(await t.createBatch(batch(s, 'TRANSFER', { snapshotDate: '2031-03-03' })), [to(s, 'Shipped', 0)])).toEqual({ insertedRows: 1, updatedRows: 0, keptNewerRows: 0 });
      expect(await t.writeTransfer(await t.createBatch(batch(s, 'TRANSFER', { snapshotDate: C })), [to(s, 'Received', 40), to(s, 'Shipped', 0, { transferNumber: 'ZZTO002' })])).toEqual({
        insertedRows: 1,
        updatedRows: 1,
        keptNewerRows: 0,
      });
      expect(await q(tx, `SELECT TransferNumber, TransferStatus, ReceivedQtyKg FROM dbo.fact_Internal_Transfer WHERE TransferNumber LIKE N'ZZTO%' ORDER BY TransferNumber`)).toEqual([
        { TransferNumber: 'ZZTO001', TransferStatus: 'Received', ReceivedQtyKg: 40 },
        { TransferNumber: 'ZZTO002', TransferStatus: 'Shipped', ReceivedQtyKg: 0 },
      ]);
      // File của ngày chốt CŨ hơn (03/03) nạp sau: giữ bản mới (Received), không ghi đè; TO không còn trong file cũng không bị xóa.
      expect(await t.writeTransfer(await t.createBatch(batch(s, 'TRANSFER', { snapshotDate: '2031-03-03' })), [to(s, 'Shipped', 0)])).toEqual({ insertedRows: 0, updatedRows: 0, keptNewerRows: 1 });
      expect(await q(tx, `SELECT TransferStatus FROM dbo.fact_Internal_Transfer WHERE TransferNumber = N'ZZTO001'`)).toEqual([{ TransferStatus: 'Received' }]);
      expect(await q(tx, `SELECT COUNT(*) AS n FROM dbo.fact_Internal_Transfer WHERE TransferNumber LIKE N'ZZTO%'`)).toEqual([{ n: 2 }]);
    });
  });

  it('AC-SUP-03.1 (BR-15b): Forecast thay đúng version (tháng, ngày lập); version khác và tháng khác giữ nguyên', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const fc = (version: string, month: string) => batch(s, 'FORECAST', { snapshotDate: version, periodMonth: month, cutoffDate: null });
      const rows = [{ factoryId: s.f1, materialId: s.m1, qtyKg: 1235 }, { factoryId: s.f2, materialId: s.m1, qtyKg: 2000 }];
      expect(await t.writeForecast(await t.createBatch(fc('2031-03-05', '2031-03-01')), 10, rows)).toEqual({ replacedRows: 0, insertedRows: 2 });
      await t.writeForecast(await t.createBatch(fc('2031-03-12', '2031-03-01')), 11, rows); // version khác cùng tháng
      await t.writeForecast(await t.createBatch(fc('2031-03-05', '2031-04-01')), 10, rows); // cùng ngày lập, tháng khác
      // Nạp lại version (2031-03, 2031-03-05) chỉ có nhà máy f1 → thay đúng dòng của f1; dòng f2 của version đó giữ nguyên (BR-56).
      expect(await t.writeForecast(await t.createBatch(fc('2031-03-05', '2031-03-01')), 10, [{ factoryId: s.f1, materialId: s.m1, qtyKg: 999 }])).toEqual({ replacedRows: 1, insertedRows: 1 });
      expect(await q(tx, `
        SELECT CONVERT(char(10), PeriodMonth, 23) AS PeriodMonth, CONVERT(char(10), VersionDate, 23) AS VersionDate, COUNT(*) AS n, MAX(ForecastWeek) AS wk
        FROM dbo.fact_Demand_Forecast WHERE FactoryID IN (${s.f1}, ${s.f2}) AND PeriodMonth >= '2031-03-01' AND PeriodMonth < '2031-05-01'
        GROUP BY PeriodMonth, VersionDate ORDER BY PeriodMonth, VersionDate`)).toEqual([
        { PeriodMonth: '2031-03-01', VersionDate: '2031-03-05', n: 2, wk: 10 },
        { PeriodMonth: '2031-03-01', VersionDate: '2031-03-12', n: 2, wk: 11 },
        { PeriodMonth: '2031-04-01', VersionDate: '2031-03-05', n: 2, wk: 10 },
      ]);
      // Nạp lại ĐÚNG file đủ hai nhà máy → thay cả hai dòng, không nhân đôi.
      expect(await t.writeForecast(await t.createBatch(fc('2031-03-05', '2031-03-01')), 10, rows)).toEqual({ replacedRows: 2, insertedRows: 2 });
    });
  });

  it('AC-SUP-03.3 (BR-56): file chỉ có một nhà máy cùng ngày lập chỉ thay nhà máy đó; nhà máy khác giữ dòng; NL vắng trong file riêng không còn dòng', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const fc = (version: string) => batch(s, 'FORECAST', { snapshotDate: version, periodMonth: '2031-03-01', cutoffDate: null });
      const full = [
        { factoryId: s.f1, materialId: s.m1, qtyKg: 100 }, { factoryId: s.f1, materialId: s.m2, qtyKg: 110 },
        { factoryId: s.f2, materialId: s.m1, qtyKg: 200 }, { factoryId: s.f2, materialId: s.m2, qtyKg: 210 },
      ];
      await t.writeForecast(await t.createBatch(fc('2031-03-05')), 10, full);
      // File riêng nhà máy f1, cùng ngày lập, chỉ có NL m1.
      const onlyF1 = await t.writeForecast(await t.createBatch(fc('2031-03-05')), 10, [{ factoryId: s.f1, materialId: s.m1, qtyKg: 150 }]);
      expect(onlyF1).toEqual({ replacedRows: 2, insertedRows: 1 });
      expect(await q(tx, `
        SELECT FactoryID, MaterialID, CAST(ForecastQtyKg AS int) AS qty FROM dbo.fact_Demand_Forecast
        WHERE FactoryID IN (${s.f1}, ${s.f2}) AND PeriodMonth = '2031-03-01' AND VersionDate = '2031-03-05' ORDER BY FactoryID, MaterialID`)).toEqual([
        { FactoryID: s.f1, MaterialID: s.m1, qty: 150 },
        { FactoryID: s.f2, MaterialID: s.m1, qty: 200 },
        { FactoryID: s.f2, MaterialID: s.m2, qty: 210 },
      ]);
      // File riêng có ngày lập mới hơn: thêm version, không đụng version cũ của ai.
      await t.writeForecast(await t.createBatch(fc('2031-03-12')), 11, [{ factoryId: s.f1, materialId: s.m1, qtyKg: 170 }]);
      expect((await q<{ n: number }>(tx, `SELECT COUNT(*) AS n FROM dbo.fact_Demand_Forecast WHERE FactoryID IN (${s.f1}, ${s.f2}) AND PeriodMonth = '2031-03-01'`))[0].n).toBe(4);
    });
  });

  it('usp_Import_CreateBatch: loại lần nạp sai, thiếu tháng Forecast, ngày cut-off lệch → lỗi; OnHand với BatchID của loại khác → 50404', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const err = await new SqlImportTransaction(executorOn(tx)).createBatch(batch(s, 'FORECAST', { periodMonth: null })).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(50400);
    });
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const err = await new SqlImportTransaction(executorOn(tx)).createBatch(batch(s, 'ONHAND', { cutoffDate: '2031-03-09' })).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(547); // CK_Batch_Cutoff
    });
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const err = await t.writeOnHand(await t.createBatch(batch(s, 'MOVEMENT')), []).catch((e: unknown) => e);
      expect(sqlNumbers(err)).toContain(50404);
    });
  });

  it('usp_Import_GetReference, GetLatest, LookupReceipts, GetPreviousMovement, GetReceiptsBetween: trả dữ liệu thô đúng', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const ex = executorOn(tx);

      const [factories, materials, pairs, suppliers] = await ex.queryMulti('usp_Import_GetReference');
      expect(factories.map((f) => f.FactoryCode)).toEqual(expect.arrayContaining(['ZZF1', 'ZZF2']));
      expect(materials.find((m) => m.MaterialCode === 'ZZM001')).toMatchObject({ MaterialID: s.m1, BagKg: 25 });
      expect(materials.find((m) => m.MaterialCode === 'ZZM003')?.BagKg).toBeNull();
      expect(pairs.some((p) => p.FactoryID === s.f1 && p.MaterialID === s.m1)).toBe(true);
      expect(suppliers.map((x) => x.SupplierCode)).toContain('ZZV01');

      await t.writeOnHand(await t.createBatch(batch(s, 'ONHAND')), [{ factoryId: s.f1, materialId: s.m1, sohKg: 1 }]);
      const latest = await ex.query<{ BatchType: string; LatestSnapshotDate: Date }>('usp_Import_GetLatest');
      expect(latest.find((l) => l.BatchType === 'ONHAND')!.LatestSnapshotDate.toISOString().slice(0, 10)).toBe(C);

      await t.writePoReceipt(await t.createBatch(batch(s, 'POR')), { fromDate: C, toDate: C }, [por(s, 'ZZPOR-L', C, 25)]);
      expect(await t.getReceiptsBetween(C, C)).toEqual([{ factoryId: s.f1, materialId: s.m1, qtyKg: 25 }]);
      expect(await t.getReceiptsBetween('2031-03-06', '2031-03-07')).toEqual([]);
      const looked = await ex.query<{ ReceiptNumber: string; MaterialID: number }>('usp_Import_LookupReceipts', {
        Numbers: { type: sql.TVP, value: tvp('dbo.ImportReceiptNumberList', [['ReceiptNumber', sql.NVarChar(30)]], [['ZZPOR-L'], ['ZZPOR-NO']]) },
      });
      expect(looked.map((l) => l.ReceiptNumber)).toEqual(['ZZPOR-L']);

      await t.writeMovement(await t.createBatch(batch(s, 'MOVEMENT', { snapshotDate: '2031-03-04', cutoffDate: C })), [mv(s.f1, s.m1, 7)]);
      expect(await t.getPreviousMovement(C)).toEqual({ previousDate: '2031-03-04', rows: [mv(s.f1, s.m1, 7)] });
    });
  });

  it('AC-SUP-08.1, AC-SUP-08.2: ListBatches (lọc, tìm, sắp xếp, phân trang) và ListIssues (cảnh báo của một lần nạp)', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const t = new SqlImportTransaction(executorOn(tx));
      const ex = executorOn(tx);
      const a = await t.createBatch(batch(s, 'ONHAND', { fileName: 'ZZ lịch sử A.xlsx' }));
      const b = await t.createBatch(batch(s, 'MOVEMENT', { fileName: 'ZZ lịch sử B.xlsx', snapshotDate: '2031-03-04', cutoffDate: C }));
      expect(await t.writeQualityIssues(b, [
        { ruleCode: 'MOV_BALANCE', severity: 'WARNING', factoryId: s.f1, materialId: s.m1, detail: 'lệch 4 kg' },
        { ruleCode: 'CLOSED_EQ_SOH', severity: 'WARNING', factoryId: null, materialId: null, detail: 'không gắn cặp' },
      ])).toBe(2);

      const list = async (over: ProcParams = {}) => {
        const [head, rows] = await ex.queryMulti('usp_Import_ListBatches', {
          Search: { type: sql.NVarChar(100), value: 'ZZ lịch sử' },
          BatchType: { type: sql.NVarChar(12), value: null },
          SnapshotFrom: { type: sql.Date, value: null },
          SnapshotTo: { type: sql.Date, value: null },
          ImportedBy: { type: sql.NVarChar(50), value: 'zz_import' },
          SortColumn: { type: sql.NVarChar(20), value: 'snapshotDate' },
          SortDesc: { type: sql.Bit, value: false },
          Offset: { type: sql.Int, value: 0 },
          Limit: { type: sql.Int, value: null },
          ...over,
        });
        return { total: (head[0] as { TotalItems: number }).TotalItems, rows: rows as Record<string, unknown>[] };
      };

      const all = await list();
      expect(all.total).toBe(2);
      expect(all.rows.map((r) => r.FileName)).toEqual(['ZZ lịch sử B.xlsx', 'ZZ lịch sử A.xlsx']); // sắp theo ngày chốt tăng dần
      expect(all.rows.map((r) => r.IssueCount)).toEqual([2, 0]);
      expect(all.rows[0].ImportedByUsername).toBe('zz_import');

      expect((await list({ BatchType: { type: sql.NVarChar(12), value: 'ONHAND' } })).rows.map((r) => r.BatchID)).toEqual([a]);
      expect((await list({ SnapshotFrom: { type: sql.Date, value: C } })).rows.map((r) => r.BatchID)).toEqual([a]);
      expect((await list({ SortDesc: { type: sql.Bit, value: true }, Limit: { type: sql.Int, value: 1 } })).rows.map((r) => r.BatchID)).toEqual([a]);
      expect((await list({ Offset: { type: sql.Int, value: 1 }, Limit: { type: sql.Int, value: 1 } })).rows.map((r) => r.BatchID)).toEqual([a]);
      expect((await list({ ImportedBy: { type: sql.NVarChar(50), value: 'khong.co' } })).total).toBe(0);

      const issues = async (id: number, over: ProcParams = {}) =>
        ex.queryMulti('usp_Import_ListIssues', {
          BatchID: { type: sql.Int, value: id },
          Search: { type: sql.NVarChar(100), value: null },
          RuleCode: { type: sql.NVarChar(30), value: null },
          SortColumn: { type: sql.NVarChar(20), value: 'issueId' },
          SortDesc: { type: sql.Bit, value: false },
          Offset: { type: sql.Int, value: 0 },
          Limit: { type: sql.Int, value: null },
          ...over,
        });
      const [head, total, rows] = await issues(b);
      expect(head).toHaveLength(1);
      // AC-SUP-12.4: đầu lần nạp có FileChecksum (14/11/2026) để tìm file gốc đặt tên theo SHA-256
      expect(head[0]).toMatchObject({ BatchID: b, BatchType: 'MOVEMENT', ImportedByUsername: 'zz_import', FileChecksum: CHECKSUM });
      expect((total[0] as { TotalItems: number }).TotalItems).toBe(2);
      expect(rows.map((r) => [r.RuleCode, r.Severity, r.FactoryCode, r.MaterialCode, r.Detail])).toEqual([
        ['MOV_BALANCE', 'WARNING', 'ZZF1', 'ZZM001', 'lệch 4 kg'],
        ['CLOSED_EQ_SOH', 'WARNING', null, null, 'không gắn cặp'],
      ]);
      expect((await issues(b, { RuleCode: { type: sql.NVarChar(30), value: 'MOV_BALANCE' } }))[2]).toHaveLength(1);
      expect((await issues(b, { Search: { type: sql.NVarChar(100), value: 'ZZM001' } }))[2]).toHaveLength(1);
      expect((await issues(a))[2]).toEqual([]); // lần nạp không có cảnh báo
      expect((await issues(2147483000))[0]).toEqual([]); // không có lần nạp → đầu rỗng (Service trả 404)
    });
  });
});
