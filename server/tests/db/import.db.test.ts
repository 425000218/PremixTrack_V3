// test:db cho SP của F03a nạp Master Data trên PremixTrack_V3 (G8): mọi ghi chạy trong transaction rồi ROLLBACK.
// SP lỗi (THROW) tự ROLLBACK cả transaction ngoài, nên mỗi ca lỗi chạy trong một withRollback riêng.
// Dữ liệu là workbook ảo (mã ZZ…, tests/support/masterDataWorkbook.ts) đi qua đúng parser + toMasterDataWrite +
// buildMasterTvps của ứng dụng, nên kiểm luôn dạng 4 kiểu TVP. Lưu ý: BR-31a đánh dấu ngưng dùng MỌI mã không có trong
// file, kể cả dữ liệu thật đang có trong DB — vô hại vì ROLLBACK; vì vậy các khẳng định chỉ nhìn vào mã ZZ….
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseMasterData } from '../../src/modules/import/infrastructure/parsers/master-data.parser.js';
import type { WorkbookRows } from '../../src/modules/import/infrastructure/parsers/sheet-rows.js';
import { buildMasterTvps } from '../../src/modules/import/repositories/sql-master-data-import.repository.js';
import { toMasterDataWrite } from '../../src/modules/import/services/import-master-data.service.js';
import { masterWorkbookRows } from '../support/masterDataWorkbook.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // dạng bcrypt, không ứng với mật khẩu nào
const CHECKSUM = 'a'.repeat(64);

interface ResultRow {
  BatchID: number;
  Entity: string;
  InFile: number;
  Inserted: number;
  Updated: number;
  Reactivated: number;
  Deactivated: number;
}

function sqlNumbers(err: unknown): number[] {
  const e = err as { number?: number; precedingErrors?: { number?: number }[] };
  return [e?.number, ...(e?.precedingErrors ?? []).map((p) => p.number)].filter((n): n is number => typeof n === 'number');
}

async function insertUser(tx: Transaction): Promise<number> {
  const r = await new sql.Request(tx)
    .input('h', sql.NVarChar(255), FAKE_HASH)
    .query<{ UserID: number }>(
      `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID VALUES (N'zz_import', @h, N'Người nạp thử', N'PLANNER')`,
    );
  return r.recordset[0].UserID;
}

/** Gọi usp_Import_MasterData với workbook (mảng dòng) qua đúng đường của ứng dụng. */
async function importMaster(tx: Transaction, userId: number, wb: WorkbookRows = masterWorkbookRows(), checksum = CHECKSUM) {
  const parsed = parseMasterData(wb);
  expect(parsed.issues).toEqual([]);
  const t = buildMasterTvps(toMasterDataWrite(parsed.data));
  const r = await new sql.Request(tx)
    .input('Plants', sql.TVP, t.Plants)
    .input('Items', sql.TVP, t.Items)
    .input('PlantItems', sql.TVP, t.PlantItems)
    .input('Vendors', sql.TVP, t.Vendors)
    .input('ImportDate', sql.Date, '2026-10-17')
    .input('FileName', sql.NVarChar(255), 'Master Data thử.xlsx')
    .input('FileChecksum', sql.NVarChar(64), checksum)
    .input('TotalRows', sql.Int, parsed.totalRows)
    .input('ActorUserID', sql.Int, userId)
    .input('ActorUsername', sql.NVarChar(50), 'zz_import')
    .input('IpAddress', sql.NVarChar(45), '192.0.2.8')
    .execute<ResultRow>('dbo.usp_Import_MasterData');
  const rows = r.recordset;
  const by = (entity: string) => rows.find((x) => x.Entity === entity)!;
  return { batchId: rows[0].BatchID, factories: by('factories'), materials: by('materials'), suppliers: by('suppliers'), pairs: by('factoryMaterials') };
}

async function q<T>(tx: Transaction, text: string): Promise<T[]> {
  return (await new sql.Request(tx).query<T>(text)).recordset;
}

/** Số dòng ZZ… của 4 bảng danh mục. */
async function zzCounts(tx: Transaction) {
  const [row] = await q<{ f: number; m: number; s: number; p: number }>(tx, `
    SELECT (SELECT COUNT(*) FROM dbo.dim_Factory WHERE FactoryCode LIKE N'ZZ%') AS f,
           (SELECT COUNT(*) FROM dbo.dim_Material WHERE MaterialCode LIKE N'ZZ%') AS m,
           (SELECT COUNT(*) FROM dbo.dim_Supplier WHERE SupplierCode LIKE N'ZZ%') AS s,
           (SELECT COUNT(*) FROM dbo.dim_Factory_Material fm JOIN dbo.dim_Material x ON x.MaterialID = fm.MaterialID
             WHERE x.MaterialCode LIKE N'ZZ%') AS p`);
  return row;
}

const counts = (r: ResultRow) => [r.InFile, r.Inserted, r.Updated, r.Reactivated];

describe.skipIf(!dbConfigured)('usp_Import_MasterData, usp_Import_FindByChecksum (F03a)', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('AC-03a.02: nạp lần đầu thêm đủ 2 NM, 3 NL, 2 NCC, 4 cặp; có lần nạp MASTER và nhật ký SUCCESS cùng transaction', async () => {
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      const r = await importMaster(tx, userId);
      expect(counts(r.factories)).toEqual([2, 2, 0, 0]);
      expect(counts(r.materials)).toEqual([3, 3, 0, 0]);
      expect(counts(r.suppliers)).toEqual([2, 2, 0, 0]);
      expect(counts(r.pairs)).toEqual([4, 4, 0, 0]);
      expect(await zzCounts(tx)).toEqual({ f: 2, m: 3, s: 2, p: 4 });

      const [batch] = await q<Record<string, unknown>>(tx, `
        SELECT BatchType, CONVERT(char(10), SnapshotDate, 23) AS SnapshotDate, CutoffDate, FileName, FileChecksum, TotalRows, ValidRows, ErrorRows, ImportedBy
        FROM dbo.sys_Import_Batch WHERE BatchID = ${r.batchId}`);
      expect(batch).toEqual({
        BatchType: 'MASTER', SnapshotDate: '2026-10-17', CutoffDate: null, FileName: 'Master Data thử.xlsx',
        FileChecksum: CHECKSUM, TotalRows: 11, ValidRows: 11, ErrorRows: 0, ImportedBy: userId,
      });
      const audit = await q<{ Action: string; Result: string; UserID: number; Detail: string }>(tx, `
        SELECT Action, Result, UserID, Detail FROM dbo.sys_Audit_Log WHERE EntityType = N'sys_Import_Batch' AND EntityKey = N'${r.batchId}'`);
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ Action: 'import.master', Result: 'SUCCESS', UserID: userId });
      expect(audit[0].Detail).toContain('materials +3');

      // Giá trị đã ghi: Region viết hoa, hàng xá BagKg NULL, SupplierType suy từ Group, cặp mới đang theo dõi.
      expect(await q(tx, `SELECT Region, PlantType FROM dbo.dim_Factory WHERE FactoryCode = N'ZZF2'`)).toEqual([{ Region: 'NORTH', PlantType: 'Aqua' }]);
      expect(await q(tx, `SELECT BagKg FROM dbo.dim_Material WHERE MaterialCode = N'ZZM003'`)).toEqual([{ BagKg: null }]);
      expect(await q(tx, `SELECT SupplierType FROM dbo.dim_Supplier WHERE SupplierCode = N'ZZV02'`)).toEqual([{ SupplierType: 'IMPORT' }]);
      expect(await q(tx, `SELECT DISTINCT fm.IsTracked, fm.IsActive FROM dbo.dim_Factory_Material fm JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID WHERE m.MaterialCode LIKE N'ZZ%'`))
        .toEqual([{ IsTracked: true, IsActive: true }]);

      // F10: tra lần nạp theo SHA-256.
      const found = await new sql.Request(tx)
        .input('BatchType', sql.NVarChar(12), 'MASTER').input('FileChecksum', sql.NVarChar(64), CHECKSUM)
        .execute<{ batchId: number; importedAt: Date }>('dbo.usp_Import_FindByChecksum');
      expect(found.recordset[0].batchId).toBe(r.batchId);
      const none = await new sql.Request(tx)
        .input('BatchType', sql.NVarChar(12), 'MASTER').input('FileChecksum', sql.NVarChar(64), 'b'.repeat(64))
        .execute('dbo.usp_Import_FindByChecksum');
      expect(none.recordset).toEqual([]);
    });
  });

  it('AC-03a.03 (AC-03.01): nạp lại cùng file → 0 thêm, 0 sửa, 0 ngưng dùng; số dòng 4 bảng không đổi', async () => {
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      await importMaster(tx, userId);
      const totals = `SELECT (SELECT COUNT(*) FROM dbo.dim_Factory) AS f, (SELECT COUNT(*) FROM dbo.dim_Material) AS m,
                             (SELECT COUNT(*) FROM dbo.dim_Supplier) AS s, (SELECT COUNT(*) FROM dbo.dim_Factory_Material) AS p`;
      const before = await q(tx, totals);
      const r = await importMaster(tx, userId);
      for (const e of [r.factories, r.materials, r.suppliers, r.pairs]) {
        expect([e.Inserted, e.Updated, e.Reactivated, e.Deactivated]).toEqual([0, 0, 0, 0]);
      }
      expect(await q(tx, totals)).toEqual(before);
    });
  });

  it('AC-03a.04 (AC-02.05): nạp lại giữ PIC, DisplayDecimals, LeadTimeDays, IsTracked; đổi hoa / thường của tên vẫn là cập nhật', async () => {
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      await importMaster(tx, userId);
      await q(tx, `
        UPDATE dbo.dim_Material SET PIC = N'Chị Thử', DisplayDecimals = 2 WHERE MaterialCode = N'ZZM001';
        UPDATE dbo.dim_Supplier SET LeadTimeDays = 21 WHERE SupplierCode = N'ZZV01';
        UPDATE fm SET IsTracked = 0 FROM dbo.dim_Factory_Material fm
          JOIN dbo.dim_Factory f ON f.FactoryID = fm.FactoryID JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID
         WHERE f.FactoryCode = N'ZZF1' AND m.MaterialCode = N'ZZM003';`);

      const wb = masterWorkbookRows();
      wb.Items[1] = ['ZZM001', 'nl thử a', 'Vitamin', 'Premix', 'Bao 25kg', 25, 'Kg', 'RAW']; // chỉ đổi hoa / thường
      const r = await importMaster(tx, userId, wb);
      expect(counts(r.materials)).toEqual([3, 0, 1, 0]);
      expect(counts(r.suppliers)).toEqual([2, 0, 0, 0]);

      expect(await q(tx, `SELECT MaterialName, PIC, DisplayDecimals FROM dbo.dim_Material WHERE MaterialCode = N'ZZM001'`))
        .toEqual([{ MaterialName: 'nl thử a', PIC: 'Chị Thử', DisplayDecimals: 2 }]);
      expect(await q(tx, `SELECT LeadTimeDays FROM dbo.dim_Supplier WHERE SupplierCode = N'ZZV01'`)).toEqual([{ LeadTimeDays: 21 }]);
      expect(await q(tx, `
        SELECT fm.IsTracked FROM dbo.dim_Factory_Material fm
          JOIN dbo.dim_Factory f ON f.FactoryID = fm.FactoryID JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID
         WHERE f.FactoryCode = N'ZZF1' AND m.MaterialCode = N'ZZM003'`)).toEqual([{ IsTracked: false }]);
    });
  });

  it('AC-03a.05 (BR-31a, Q-007 a): mã vắng trong file → IsActive = 0, không xóa; có lại → bật lại, IsTracked giữ nguyên', async () => {
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      await importMaster(tx, userId);
      await q(tx, `UPDATE fm SET IsTracked = 0 FROM dbo.dim_Factory_Material fm JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID WHERE m.MaterialCode = N'ZZM003'`);

      // Bỏ NL ZZM003 (và cặp ZZW1–ZZM003), NCC ZZV02 khỏi file.
      const wb = masterWorkbookRows();
      wb.Items = wb.Items.filter((r) => r[0] !== 'ZZM003');
      wb['Plant Items'] = wb['Plant Items'].filter((r) => r[2] !== 'ZZM003');
      wb.Vendors = wb.Vendors.filter((r) => r[0] !== 'ZZV02');
      const off = await importMaster(tx, userId, wb);
      expect(off.materials.Deactivated).toBeGreaterThanOrEqual(1);
      expect(await zzCounts(tx)).toEqual({ f: 2, m: 3, s: 2, p: 4 }); // không xóa dòng nào
      const state = () =>
        q<{ m: boolean; s: boolean; p: boolean; t: boolean }>(tx, `
          SELECT (SELECT IsActive FROM dbo.dim_Material WHERE MaterialCode = N'ZZM003') AS m,
                 (SELECT IsActive FROM dbo.dim_Supplier WHERE SupplierCode = N'ZZV02') AS s,
                 (SELECT fm.IsActive FROM dbo.dim_Factory_Material fm JOIN dbo.dim_Material x ON x.MaterialID = fm.MaterialID WHERE x.MaterialCode = N'ZZM003') AS p,
                 (SELECT fm.IsTracked FROM dbo.dim_Factory_Material fm JOIN dbo.dim_Material x ON x.MaterialID = fm.MaterialID WHERE x.MaterialCode = N'ZZM003') AS t`);
      expect(await state()).toEqual([{ m: false, s: false, p: false, t: false }]);

      const on = await importMaster(tx, userId);
      expect(counts(on.materials)).toEqual([3, 0, 1, 1]);
      expect(counts(on.suppliers)).toEqual([2, 0, 1, 1]);
      expect(counts(on.pairs)).toEqual([4, 0, 1, 1]);
      expect(await state()).toEqual([{ m: true, s: true, p: true, t: false }]);
    });
  });

  it('AC-03a.08: mã kho trong file đang thuộc nhà máy khác không có trong file → 50409, không để dữ liệu dở', async () => {
    let err: unknown;
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      await q(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, Region) VALUES (N'ZZF9', N'ZZW1', N'SOUTH')`);
      err = await importMaster(tx, userId).catch((e) => e);
    });
    expect(sqlNumbers(err)).toContain(50409);
    expect((err as Error).message).toContain('ZZW1 (đang thuộc ZZF9)');
    // SP đã ROLLBACK cả transaction: không còn dòng ZZ nào.
    await withRollback(pool, async (tx) => expect(await zzCounts(tx)).toEqual({ f: 0, m: 0, s: 0, p: 0 }));
  });

  it('sheet Plants rỗng → 50400 (không để BR-31a ngưng dùng toàn bộ nhà máy)', async () => {
    let err: unknown;
    await withRollback(pool, async (tx) => {
      const userId = await insertUser(tx);
      const wb = masterWorkbookRows();
      wb.Plants = [wb.Plants[0]];
      wb['Plant Items'] = [wb['Plant Items'][0]];
      err = await importMaster(tx, userId, wb).catch((e) => e);
    });
    expect(sqlNumbers(err)).toContain(50400);
  });
});
