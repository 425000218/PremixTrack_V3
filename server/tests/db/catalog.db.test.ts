// test:db cho SP danh mục chỉ xem F02a (plan TASK-B03) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction
// rồi ROLLBACK, không để lại dòng nào. Mã thử bắt đầu bằng "ZZ" và mọi ca đều lọc theo mã đó, nên đúng cả khi bảng đã có
// Master Data thật (bước 4). Kiểm cột trả về qua chính hàm map của repository. Dữ liệu ảo (BR-30).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  toFactoryMaterial,
  toMaterial,
  toSupplier,
  type FactoryMaterialRow,
  type MaterialRow,
  type SupplierRow,
} from '../../src/modules/master-data/repositories/sql-catalog.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;

async function exec(tx: Transaction, procedure: string, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute(`dbo.${procedure}`);
}

/** SP danh sách trả (1) TotalItems, (2) các dòng. */
async function page<R>(tx: Transaction, procedure: string, inputs: Inputs) {
  const r = await exec(tx, procedure, inputs);
  const sets = r.recordsets as unknown as [{ TotalItems: number }[], R[]];
  return { total: sets[0][0].TotalItems, rows: sets[1] };
}

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}

/** 3 NL, 2 NCC, 2 NM, 3 cặp; tài khoản VIEWER thử gán NM thứ hai. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, PackingSpec, BagKg, ItemType, DisplayDecimals)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ01', N'ZZ Vitamin thử', N'ZZ Vitamin', N'Premix', N'Bao 25kg', 25, N'RAW', 1)`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ02', N'ZZ Khoáng 50%_[thử]', N'ZZ Khoáng', N'Premix')`);
  const m3 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, IsActive)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ03', N'ZZ Enzyme thử', N'ZZ Enzyme', N'Ngoài premix', 0)`);
  await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, VendorGroup, Country, SupplierType, LeadTimeDays)
    OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZV1', N'ZZ NCC trong nước', N'LOC_RM', N'ZZ Việt Nam', N'LOCAL', NULL)`);
  await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, VendorGroup, Country, SupplierType, LeadTimeDays)
    OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZV2', N'ZZ NCC nhập khẩu', N'FOR_NRM', N'ZZ Đức', N'IMPORT', 45)`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZF1', N'ZZK1', N'ZZ NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZF2', N'ZZK2', N'ZZ NM 2', N'NORTH')`);
  await new sql.Request(tx)
    .input('f1', sql.Int, f1)
    .input('f2', sql.Int, f2)
    .input('m1', sql.Int, m1)
    .input('m2', sql.Int, m2)
    .query(`INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked, IsActive) VALUES (@f1, @m1, 1, 1), (@f1, @m2, 0, 1), (@f2, @m1, 1, 0)`);
  const userId = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_catalog', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử', N'VIEWER')`);
  await new sql.Request(tx).input('u', sql.Int, userId).input('f', sql.Int, f2).query('INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (@u, @f)');
  return { m1, m2, m3, f1, f2, userId };
}

const zz = (extra: Inputs = {}): Inputs => ({ Search: [sql.NVarChar(100), 'ZZ'], ...extra });

describe.skipIf(!dbConfigured)('stored procedure F02a (danh mục chỉ xem) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 4 SP mới của bước 3', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Material_List', N'usp_Material_ListCategories', N'usp_Supplier_List', N'usp_FactoryMaterial_List') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_FactoryMaterial_List', 'usp_Material_List', 'usp_Material_ListCategories', 'usp_Supplier_List']);
  });

  it('usp_Material_List: cột đúng hàm map; lọc Category, Nhóm, IsActive; tìm thoát ký tự %, _, [; sắp xếp, phân trang', async () => {
    await withRollback(pool, async (tx) => {
      const { m1 } = await seed(tx);
      const all = await page<MaterialRow>(tx, 'usp_Material_List', zz());
      expect(all.total).toBe(3);
      expect(all.rows.map(toMaterial)[0]).toEqual({
        materialId: m1, materialCode: 'ZZ01', materialName: 'ZZ Vitamin thử', category: 'ZZ Vitamin', materialGroup: 'Premix',
        packingSpec: 'Bao 25kg', bagKg: 25, itemType: 'RAW', pic: null, displayDecimals: 1, isActive: true,
      });
      expect((await page<MaterialRow>(tx, 'usp_Material_List', zz({ MaterialGroup: [sql.NVarChar(20), 'Ngoài premix'] }))).rows.map((r) => r.MaterialCode)).toEqual(['ZZ03']);
      expect((await page<MaterialRow>(tx, 'usp_Material_List', zz({ Category: [sql.NVarChar(50), 'ZZ Khoáng'] }))).rows.map((r) => r.MaterialCode)).toEqual(['ZZ02']);
      expect((await page<MaterialRow>(tx, 'usp_Material_List', zz({ IsActive: [sql.Bit, true] }))).total).toBe(2);
      // Ký tự đặc biệt của LIKE được tìm đúng nghĩa đen.
      expect((await page<MaterialRow>(tx, 'usp_Material_List', { Search: [sql.NVarChar(100), '50%_[th'] })).rows.map((r) => r.MaterialCode)).toEqual(['ZZ02']);
      expect((await page<MaterialRow>(tx, 'usp_Material_List', { Search: [sql.NVarChar(100), 'ZZ%Enzyme'] })).total).toBe(0);
      const desc = await page<MaterialRow>(tx, 'usp_Material_List', zz({ SortColumn: [sql.NVarChar(20), 'materialCode'], SortDesc: [sql.Bit, true], Offset: [sql.Int, 1], Limit: [sql.Int, 1] }));
      expect(desc.total).toBe(3);
      expect(desc.rows.map((r) => r.MaterialCode)).toEqual(['ZZ02']);
    });
  });

  it('usp_Material_ListCategories: Category khác nhau, đã sắp xếp, có Category thử', async () => {
    await withRollback(pool, async (tx) => {
      await seed(tx);
      const cats = (await exec(tx, 'usp_Material_ListCategories')).recordset.map((r: { Category: string }) => r.Category);
      expect(cats).toEqual(expect.arrayContaining(['ZZ Enzyme', 'ZZ Khoáng', 'ZZ Vitamin']));
      expect(new Set(cats).size).toBe(cats.length);
      const zzCats = cats.filter((c: string) => c.startsWith('ZZ '));
      expect(zzCats).toEqual(['ZZ Enzyme', 'ZZ Khoáng', 'ZZ Vitamin']);
    });
  });

  it('usp_Supplier_List: cột đúng hàm map; lead time NULL giữ NULL (G3); lọc loại; tìm quốc gia; sắp xếp lead time', async () => {
    await withRollback(pool, async (tx) => {
      await seed(tx);
      const all = await page<SupplierRow>(tx, 'usp_Supplier_List', zz());
      expect(all.total).toBe(2);
      expect(all.rows.map(toSupplier)[0]).toMatchObject({ supplierCode: 'ZZV1', vendorGroup: 'LOC_RM', supplierType: 'LOCAL', leadTimeDays: null, isActive: true });
      expect((await page<SupplierRow>(tx, 'usp_Supplier_List', zz({ SupplierType: [sql.NVarChar(10), 'IMPORT'] }))).rows.map((r) => r.SupplierCode)).toEqual(['ZZV2']);
      expect((await page<SupplierRow>(tx, 'usp_Supplier_List', { Search: [sql.NVarChar(100), 'ZZ Đức'] })).rows.map((r) => r.SupplierCode)).toEqual(['ZZV2']);
      const byLead = await page<SupplierRow>(tx, 'usp_Supplier_List', zz({ SortColumn: [sql.NVarChar(20), 'leadTimeDays'], SortDesc: [sql.Bit, true] }));
      expect(byLead.rows.map((r) => r.SupplierCode)).toEqual(['ZZV2', 'ZZV1']);
    });
  });

  it('usp_FactoryMaterial_List: cột đúng hàm map; @OnlyUserID chỉ trả cặp của NM gán; lọc NM, IsTracked, IsActive', async () => {
    await withRollback(pool, async (tx) => {
      const { f1, f2, m1, userId } = await seed(tx);
      const all = await page<FactoryMaterialRow>(tx, 'usp_FactoryMaterial_List', zz());
      expect(all.total).toBe(3);
      expect(all.rows.map((r) => `${r.FactoryCode}/${r.MaterialCode}`)).toEqual(['ZZF1/ZZ01', 'ZZF1/ZZ02', 'ZZF2/ZZ01']);
      expect(all.rows.map(toFactoryMaterial)[0]).toEqual({
        factoryId: f1, factoryCode: 'ZZF1', factoryName: 'ZZ NM 1', materialId: m1, materialCode: 'ZZ01', materialName: 'ZZ Vitamin thử',
        category: 'ZZ Vitamin', materialGroup: 'Premix', isTracked: true, isActive: true,
      });
      const own = await page<FactoryMaterialRow>(tx, 'usp_FactoryMaterial_List', zz({ OnlyUserID: [sql.Int, userId] }));
      expect(own.rows.map((r) => r.FactoryID)).toEqual([f2]);
      expect((await page<FactoryMaterialRow>(tx, 'usp_FactoryMaterial_List', zz({ FactoryID: [sql.Int, f1], IsTracked: [sql.Bit, false] }))).rows.map((r) => r.MaterialCode)).toEqual(['ZZ02']);
      expect((await page<FactoryMaterialRow>(tx, 'usp_FactoryMaterial_List', zz({ IsActive: [sql.Bit, false] }))).rows.map((r) => r.FactoryCode)).toEqual(['ZZF2']);
      const paged = await page<FactoryMaterialRow>(tx, 'usp_FactoryMaterial_List', zz({ SortColumn: [sql.NVarChar(20), 'materialCode'], Offset: [sql.Int, 0], Limit: [sql.Int, 2] }));
      expect(paged.total).toBe(3);
      expect(paged.rows).toHaveLength(2);
    });
  });

  it('usp_Factory_List: nhận cột sắp xếp mới warehouseCode, plantType, isActive (plan TASK-B03 E8)', async () => {
    await withRollback(pool, async (tx) => {
      await seed(tx);
      const r = await page<{ WarehouseCode: string }>(tx, 'usp_Factory_List', zz({ SortColumn: [sql.NVarChar(20), 'warehouseCode'], SortDesc: [sql.Bit, true] }));
      expect(r.rows.map((x) => x.WarehouseCode)).toEqual(['ZZK2', 'ZZK1']);
      for (const col of ['plantType', 'isActive']) expect((await page(tx, 'usp_Factory_List', zz({ SortColumn: [sql.NVarChar(20), col] }))).total).toBe(2);
    });
  });
});
