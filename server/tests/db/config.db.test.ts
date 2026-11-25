// test:db cho 8 SP của F02b trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK — kể cả khi thử đổi cfg_System
// (dòng thật bị sửa tạm trong transaction, không commit). Ngày chốt PO thử 2099-03-10 (lớn hơn mọi ngày thật nên là "bản PO Pending
// mới nhất" của BR-52); mã nhà máy, nguyên liệu bắt đầu bằng "ZZ".
// Quy ước đã gặp ở test khóa hàng: SP ném lỗi thì CATCH ROLLBACK cả transaction bao ngoài, nên mỗi ca lỗi là thao tác CUỐI của một
// withRollback riêng (không kiểm "không ghi gì" bằng truy vấn sau lỗi; thứ tự kiểm trước khi ghi được kiểm tĩnh ở configSqlContract).
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FULL_CONFIG_FIELDS } from '../../src/modules/master-data/domain/fullSystemConfig.js';
import { THRESHOLD_SORT_COLUMNS } from '../../src/modules/master-data/ports.js';
import {
  configParams,
  toSystemConfigRecord,
  toThresholdRecord,
  thresholdParams,
} from '../../src/modules/master-data/repositories/sql-config.repository.js';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const C = '2099-03-10';

async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);
const rows = async <T>(tx: Transaction, query: string) => (await new sql.Request(tx).query<T>(query)).recordset;
const bad = (e: unknown) => e as { number?: number; message: string };

/**
 * ZZC1, ZZC2 (người dùng thử gán ZZC2); ZZ41, ZZ42. Cặp A = (ZZC1, ZZ41) đang theo dõi, PO Pending mới nhất còn 400 + 250 kg;
 * B = (ZZC1, ZZ42) đang theo dõi, chỉ có PO ở bản CŨ hơn (999 kg: không tính); C = (ZZC2, ZZ41) đã tắt theo dõi.
 */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, PIC, DisplayDecimals)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ41', N'ZZ Vitamin cấu hình', N'ZZ Vitamin', N'Premix', N'Cũ', 1)`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup)
    OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ42', N'ZZ Khoáng cấu hình', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZC1', N'ZZCK1', N'ZZ cấu hình NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZC2', N'ZZCK2', N'ZZ cấu hình NM 2', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_cfg_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử cấu hình', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m1}, 0)`);
  const supplier = await insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, LeadTimeDays) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZS41', N'ZZ NCC cấu hình', 7)`);
  const bNew = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'PO_PENDING', '${C}', N'zz_po_new.xlsx', ${user})`);
  const bOld = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'PO_PENDING', '2099-03-09', N'zz_po_old.xlsx', ${user})`);
  const po = (no: string, snapshot: string, factory: number, material: number, remaining: number, batch: number) =>
    run(tx, `INSERT INTO dbo.fact_PO_Pending (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus, BatchID)
      VALUES ('${snapshot}', ${factory}, ${supplier}, N'PO', N'${no}', ${material}, 1000, 0, ${remaining}, '2099-03-01', N'Open Order', ${batch})`);
  await po('ZZPO-A1', C, f1, m1, 400, bNew);
  await po('ZZPO-A2', C, f1, m1, 250, bNew);
  await po('ZZPO-B-OLD', '2099-03-09', f1, m2, 999, bOld); // bản cũ hơn bản mới nhất: không tính (BR-52 xét bản mới nhất)
  return { m1, m2, f1, f2, user, supplier };
}
type Seed = Awaited<ReturnType<typeof seed>>;

function exec(tx: Transaction, name: string, inputs: Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>) {
  const req = new sql.Request(tx);
  for (const [k, [type, value]] of Object.entries(inputs)) req.input(k, type as sql.ISqlType, value);
  return req.execute(name);
}
const who = (s: Seed): Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]> => ({
  ActorUserID: [sql.Int, s.user],
  ActorUsername: [sql.NVarChar(50), 'zz_cfg_user'],
  IpAddress: [sql.NVarChar(45), '10.0.0.9'],
});

const setTracking = (tx: Transaction, s: Seed, f: number, m: number, tracked: boolean, confirm?: boolean) =>
  exec(tx, 'dbo.usp_FactoryMaterial_SetTracking', {
    FactoryID: [sql.Int, f],
    MaterialID: [sql.Int, m],
    IsTracked: [sql.Bit, tracked],
    ...(confirm === undefined ? {} : { ConfirmDeactivate: [sql.Bit, confirm] }),
    ...who(s),
  });

const upsert = (tx: Transaction, s: Seed, f: number, m: number, v: Partial<Record<'warningDays' | 'overstockDays' | 'safetyDays' | 'deliveryDays' | 'deliveryQtyKg' | 'note', number | string | null>>) => {
  const p = thresholdParams(f, m, { warningDays: null, overstockDays: null, safetyDays: null, deliveryDays: null, deliveryQtyKg: null, note: null, ...v } as never);
  const req = new sql.Request(tx);
  for (const [k, x] of Object.entries(p)) req.input(k, x.type as sql.ISqlType, x.value);
  for (const [k, [type, value]] of Object.entries(who(s))) req.input(k, type as sql.ISqlType, value);
  return req.execute('dbo.usp_Threshold_Upsert');
};

const listThresholds = async (tx: Transaction, p: Record<string, unknown> = {}) => {
  const sets = (
    await exec(tx, 'dbo.usp_Threshold_List', {
      Search: [sql.NVarChar(100), p.search ?? null],
      FactoryID: [sql.Int, p.factoryId ?? null],
      MaterialID: [sql.Int, p.materialId ?? null],
      OnlyUserID: [sql.Int, p.onlyUserId ?? null],
      SortColumn: [sql.NVarChar(20), p.sort ?? 'factoryCode'],
      SortDesc: [sql.Bit, p.desc ?? false],
      Offset: [sql.Int, p.offset ?? 0],
      Limit: [sql.Int, p.limit ?? null],
    })
  ).recordsets as unknown as Record<string, unknown>[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1].filter((r) => String(r.FactoryCode).startsWith('ZZ')).map(toThresholdRecord) };
};

const auditOf = (tx: Transaction, action: string, key: string) =>
  rows<{ Detail: string; Result: string; Username: string }>(
    tx,
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'${action}' AND EntityKey = N'${key}' ORDER BY AuditID`,
  );

const getConfig = async (tx: Transaction, forUpdate = false) =>
  toSystemConfigRecord(((await exec(tx, 'dbo.usp_Config_Get', { ForUpdate: [sql.Bit, forUpdate] })).recordset as Record<string, unknown>[])[0]);

describe.skipIf(!dbConfigured)('stored procedure F02b (cấu hình, ngưỡng, thuộc tính, theo dõi) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đủ 8 SP của F02b', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Material_UpdateAttributes', N'usp_Supplier_UpdateLeadTime', N'usp_FactoryMaterial_SetTracking',
        N'usp_Config_Get', N'usp_Config_Update', N'usp_Threshold_List', N'usp_Threshold_Upsert', N'usp_Threshold_Delete') ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual([
      'usp_Config_Get', 'usp_Config_Update', 'usp_FactoryMaterial_SetTracking', 'usp_Material_UpdateAttributes',
      'usp_Supplier_UpdateLeadTime', 'usp_Threshold_Delete', 'usp_Threshold_List', 'usp_Threshold_Upsert',
    ]);
  });

  describe('usp_Material_UpdateAttributes, usp_Supplier_UpdateLeadTime', () => {
    it('AC-ADM-05.5: sửa PIC và số lẻ → đổi đúng hai cột, các cột khác giữ; nhật ký {"old","new"} cùng transaction', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await exec(tx, 'dbo.usp_Material_UpdateAttributes', { MaterialID: [sql.Int, s.m1], Pic: [sql.NVarChar(100), '  Lan  '], DisplayDecimals: [sql.TinyInt, 3], ...who(s) });
      expect(r.recordset[0].MaterialID).toBe(s.m1);
      const [m] = await rows<{ PIC: string; DisplayDecimals: number; MaterialName: string; Category: string; MaterialGroup: string }>(
        tx, `SELECT PIC, DisplayDecimals, MaterialName, Category, MaterialGroup FROM dbo.dim_Material WHERE MaterialID = ${s.m1}`);
      expect(m).toEqual({ PIC: 'Lan', DisplayDecimals: 3, MaterialName: 'ZZ Vitamin cấu hình', Category: 'ZZ Vitamin', MaterialGroup: 'Premix' });
      const log = await auditOf(tx, 'material.update', 'ZZ41');
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({ Result: 'SUCCESS', Username: 'zz_cfg_user' });
      expect(JSON.parse(log[0].Detail)).toEqual({ old: { pic: 'Cũ', displayDecimals: 1 }, new: { pic: 'Lan', displayDecimals: 3 } });
    }));

    it('AC-ADM-05.5: PIC rỗng → NULL', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await exec(tx, 'dbo.usp_Material_UpdateAttributes', { MaterialID: [sql.Int, s.m1], Pic: [sql.NVarChar(100), '   '], DisplayDecimals: [sql.TinyInt, 0], ...who(s) });
      expect(await rows(tx, `SELECT PIC FROM dbo.dim_Material WHERE MaterialID = ${s.m1}`)).toEqual([{ PIC: null }]);
      expect(JSON.parse((await auditOf(tx, 'material.update', 'ZZ41'))[0].Detail).new).toEqual({ pic: null, displayDecimals: 0 });
    }));

    it('AC-ADM-05.5: số lẻ 4 → 50400 (lớp an toàn của CK_dim_Material_Dec)', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await exec(tx, 'dbo.usp_Material_UpdateAttributes', { MaterialID: [sql.Int, s.m1], Pic: [sql.NVarChar(100), 'A'], DisplayDecimals: [sql.TinyInt, 4], ...who(s) }).catch((e) => e);
        expect(bad(err).number).toBe(50400);
      });
    });

    it('AC-ADM-05.5: không có NL → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await exec(tx, 'dbo.usp_Material_UpdateAttributes', { MaterialID: [sql.Int, 2147483000], Pic: [sql.NVarChar(100), 'A'], DisplayDecimals: [sql.TinyInt, 1], ...who(s) }).catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });

    it('AC-ADM-05.5: lead time NCC 30 rồi NULL; nhật ký cũ/mới; chỉ đổi cột LeadTimeDays', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await exec(tx, 'dbo.usp_Supplier_UpdateLeadTime', { SupplierID: [sql.Int, s.supplier], LeadTimeDays: [sql.SmallInt, 30], ...who(s) });
      expect(await rows(tx, `SELECT LeadTimeDays, SupplierName FROM dbo.dim_Supplier WHERE SupplierID = ${s.supplier}`)).toEqual([{ LeadTimeDays: 30, SupplierName: 'ZZ NCC cấu hình' }]);
      await exec(tx, 'dbo.usp_Supplier_UpdateLeadTime', { SupplierID: [sql.Int, s.supplier], LeadTimeDays: [sql.SmallInt, null], ...who(s) });
      expect(await rows(tx, `SELECT LeadTimeDays FROM dbo.dim_Supplier WHERE SupplierID = ${s.supplier}`)).toEqual([{ LeadTimeDays: null }]);
      const log = await auditOf(tx, 'supplier.update', 'ZZS41');
      expect(log.map((l) => JSON.parse(l.Detail))).toEqual([
        { old: { leadTimeDays: 7 }, new: { leadTimeDays: 30 } },
        { old: { leadTimeDays: 30 }, new: { leadTimeDays: null } },
      ]);
    }));

    it('AC-ADM-05.5: lead time 366 → 50400; không có NCC → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await exec(tx, 'dbo.usp_Supplier_UpdateLeadTime', { SupplierID: [sql.Int, s.supplier], LeadTimeDays: [sql.SmallInt, 366], ...who(s) }).catch((e) => e);
        expect(bad(err).number).toBe(50400);
      });
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await exec(tx, 'dbo.usp_Supplier_UpdateLeadTime', { SupplierID: [sql.Int, 2147483000], LeadTimeDays: [sql.SmallInt, 5], ...who(s) }).catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });
  });

  describe('usp_Supplier_UpdateShortName và các SP đọc trả tên viết tắt (Q-130, AC-ADM-05.6)', () => {
    const setShort = (tx: Transaction, s: Seed, id: number, value: string | null) =>
      exec(tx, 'dbo.usp_Supplier_UpdateShortName', { SupplierID: [sql.Int, id], ShortName: [sql.NVarChar(200), value], ...who(s) });
    const second = (tx: Transaction) =>
      insertId(tx, `INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName) OUTPUT INSERTED.SupplierID AS ID VALUES (N'ZZS42', N'ZZ NCC thứ hai')`);

    it('AC-ADM-05.6: có SP usp_Supplier_UpdateShortName; cột, CHECK và chỉ mục duy nhất có lọc đã tạo (migration 012)', async () => {
      const r = await pool.request().query<{ n: number }>(
        `SELECT (SELECT COUNT(*) FROM sys.procedures WHERE name = N'usp_Supplier_UpdateShortName')
              + (SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_dim_Supplier_ShortName')
              + (SELECT COUNT(*) FROM sys.indexes WHERE name = N'UX_dim_Supplier_ShortName' AND is_unique = 1 AND has_filter = 1)
              + (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.dim_Supplier') AND name = N'ShortName' AND max_length = 60 AND is_nullable = 1) AS n`,
      );
      expect(r.recordset[0].n).toBe(4);
    });

    it('AC-ADM-05.6: đặt, cắt khoảng trắng, xóa bằng chuỗi rỗng; nhật ký cũ/mới; chỉ đổi cột ShortName', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await setShort(tx, s, s.supplier, '  Hóa chất VN  ');
      expect(await rows(tx, `SELECT ShortName, SupplierName, LeadTimeDays FROM dbo.dim_Supplier WHERE SupplierID = ${s.supplier}`)).toEqual([
        { ShortName: 'Hóa chất VN', SupplierName: 'ZZ NCC cấu hình', LeadTimeDays: 7 },
      ]);
      await setShort(tx, s, s.supplier, '   ');
      expect(await rows(tx, `SELECT ShortName FROM dbo.dim_Supplier WHERE SupplierID = ${s.supplier}`)).toEqual([{ ShortName: null }]);
      const log = await auditOf(tx, 'supplier.update', 'ZZS41');
      expect(log.map((l) => JSON.parse(l.Detail))).toEqual([
        { old: { shortName: null }, new: { shortName: 'Hóa chất VN' } },
        { old: { shortName: 'Hóa chất VN' }, new: { shortName: null } },
      ]);
    }));

    it('AC-ADM-05.7: 30 ký tự được, 31 ký tự → 50400; không có NCC → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        await setShort(tx, s, s.supplier, 'x'.repeat(30));
        const err = await setShort(tx, s, s.supplier, 'x'.repeat(31)).catch((e) => e);
        expect(bad(err).number).toBe(50400);
      });
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await setShort(tx, s, 2147483000, 'A').catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });

    // Lệnh gây lỗi (SP THROW, hoặc vi phạm chỉ mục) luôn là câu CUỐI của transaction thử: XACT_ABORT làm SQL Server hoàn tác cả transaction,
    // nên không còn câu nào chạy được sau đó (withRollback tự hoàn tác phần còn lại).
    it('AC-ADM-05.7: trùng tên viết tắt của NCC khác (không phân biệt hoa thường) → 50409', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const other = await second(tx);
      await setShort(tx, s, s.supplier, 'ABC');
      const err = await setShort(tx, s, other, 'abc').catch((e) => e);
      expect(bad(err).number).toBe(50409);
    }));

    it('AC-ADM-05.7: đặt lại đúng tên của chính mình không phải trùng; hai NCC cùng NULL không trùng', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await second(tx);
      expect(await rows(tx, `SELECT COUNT(*) AS n FROM dbo.dim_Supplier WHERE SupplierCode IN (N'ZZS41', N'ZZS42') AND ShortName IS NULL`)).toEqual([{ n: 2 }]);
      await setShort(tx, s, s.supplier, 'ABC');
      await setShort(tx, s, s.supplier, 'ABC');
      expect(await rows(tx, `SELECT ShortName FROM dbo.dim_Supplier WHERE SupplierID = ${s.supplier}`)).toEqual([{ ShortName: 'ABC' }]);
    }));

    it('AC-ADM-05.7: ghi thẳng vào bảng (bỏ qua SP) tên viết tắt đã có vẫn bị chặn bởi chỉ mục UX_dim_Supplier_ShortName', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const other = await second(tx);
      await setShort(tx, s, s.supplier, 'ABC');
      const direct = await run(tx, `UPDATE dbo.dim_Supplier SET ShortName = N'abc' WHERE SupplierID = ${other}`).catch((e) => e);
      expect([2601, 2627]).toContain(bad(direct).number);
    }));

    it('AC-ADM-05.8: usp_Supplier_List trả ShortName, tìm được theo tên viết tắt, lọc "chưa có", sắp xếp theo shortName', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const other = await second(tx);
      await setShort(tx, s, other, 'QQQ-ZZ');
      const list = async (extra: Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>) => {
        const sets = (await exec(tx, 'dbo.usp_Supplier_List', { Search: [sql.NVarChar(100), 'ZZ'], ...extra })).recordsets as unknown as Record<string, unknown>[][];
        return sets[1].filter((r) => String(r.SupplierCode).startsWith('ZZS')).map((r) => [r.SupplierCode, r.ShortName]);
      };
      expect(await list({})).toEqual([['ZZS41', null], ['ZZS42', 'QQQ-ZZ']]);
      expect(await list({ MissingShortName: [sql.Bit, 1] })).toEqual([['ZZS41', null]]);
      expect(await list({ MissingShortName: [sql.Bit, 0] })).toEqual([['ZZS42', 'QQQ-ZZ']]);
      expect(await list({ SortColumn: [sql.NVarChar(20), 'shortName'], SortDesc: [sql.Bit, 1] })).toEqual([['ZZS42', 'QQQ-ZZ'], ['ZZS41', null]]);
      const byShort = (await exec(tx, 'dbo.usp_Supplier_List', { Search: [sql.NVarChar(100), 'QQQ-'] })).recordsets as unknown as Record<string, unknown>[][];
      expect(byShort[1].map((r) => r.SupplierCode)).toEqual(['ZZS42']);
    }));

    it('AC-SUP-06.16: usp_DeliveryPlan_PoOptions và usp_DeliveryPlan_GetWeek trả SupplierShortName (NULL khi chưa có)', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const opts = async () => (await exec(tx, 'dbo.usp_DeliveryPlan_PoOptions', { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1] })).recordset;
      // Seed có nhiều dòng PO của cùng một NCC: kiểm cột có mặt ở mọi dòng, không so số dòng cứng.
      const before = await opts();
      expect(before.length).toBeGreaterThan(0);
      expect(before.every((r) => 'SupplierShortName' in r && r.SupplierShortName === null)).toBe(true);
      await setShort(tx, s, s.supplier, 'NCC-ZZ');
      const after = await opts();
      expect(after).toHaveLength(before.length);
      expect(after.every((r) => r.SupplierShortName === 'NCC-ZZ')).toBe(true);
      await run(tx, `INSERT INTO dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PONumber, PlannedQtyKg, CreatedBy) VALUES ('2099-03-10', ${s.f1}, ${s.m1}, ${s.supplier}, NULL, 1000, ${s.user})`);
      const week = (await exec(tx, 'dbo.usp_DeliveryPlan_GetWeek', { WeekStart: [sql.Date, '2099-03-09'], FactoryID: [sql.Int, s.f1] })).recordsets as unknown as Record<string, unknown>[][];
      const mine = week[1].filter((r) => r.SupplierCode === 'ZZS41');
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((r) => r.SupplierName === 'ZZ NCC cấu hình' && r.SupplierShortName === 'NCC-ZZ')).toBe(true);
    }));
  });

  describe('usp_FactoryMaterial_SetTracking (BR-52)', () => {
    it('AC-SUP-02.1: tắt cặp không có PO ở bản mới nhất (B: chỉ PO bản cũ) → IsTracked = 0, không cần xác nhận; dữ liệu PO giữ nguyên', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await setTracking(tx, s, s.f1, s.m2, false);
      expect(r.recordset[0].IsTracked).toBe(false);
      expect(await rows(tx, `SELECT IsTracked FROM dbo.dim_Factory_Material WHERE FactoryID = ${s.f1} AND MaterialID = ${s.m2}`)).toEqual([{ IsTracked: false }]);
      expect(await rows(tx, `SELECT COUNT(*) AS n FROM dbo.fact_PO_Pending WHERE MaterialID = ${s.m2}`)).toEqual([{ n: 1 }]);
      expect(JSON.parse((await auditOf(tx, 'factory-material.track', 'ZZC1/ZZ42'))[0].Detail)).toEqual({ old: { isTracked: true }, new: { isTracked: false } });
    }));

    it('AC-SUP-02.2: tắt cặp A còn PO 650 kg (400 + 250) thiếu xác nhận → 50409, thông báo nêu số kg', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await setTracking(tx, s, s.f1, s.m1, false).catch((e) => e);
        expect(bad(err).number).toBe(50409);
        expect(bad(err).message).toContain('650 kg');
        expect(bad(err).message).toContain('confirmDeactivate');
      });
    });

    it('AC-SUP-02.2: ConfirmDeactivate = 0 cũng bị 50409', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await setTracking(tx, s, s.f1, s.m1, false, false).catch((e) => e);
        expect(bad(err).number).toBe(50409);
      });
    });

    it('AC-SUP-02.2: có xác nhận → tắt được; nhật ký ghi cả confirmDeactivate và số kg PO còn lại', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await setTracking(tx, s, s.f1, s.m1, false, true);
      expect(await rows(tx, `SELECT IsTracked FROM dbo.dim_Factory_Material WHERE FactoryID = ${s.f1} AND MaterialID = ${s.m1}`)).toEqual([{ IsTracked: false }]);
      const log = await auditOf(tx, 'factory-material.track', 'ZZC1/ZZ41');
      expect(log).toHaveLength(1);
      expect(JSON.parse(log[0].Detail)).toEqual({ old: { isTracked: true }, new: { isTracked: false, confirmDeactivate: true, poPendingKg: 650 } });
    }));

    it('AC-SUP-02.2: bật theo dõi (0 → 1) cặp còn PO không hỏi xác nhận; đặt lại đúng giá trị cũ là không đổi, không lỗi', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await setTracking(tx, s, s.f1, s.m1, false, true);
      const on = await setTracking(tx, s, s.f1, s.m1, true);
      expect(on.recordset[0].IsTracked).toBe(true);
      const same = await setTracking(tx, s, s.f1, s.m1, true);
      expect(same.recordset[0].IsTracked).toBe(true);
      // Cặp C đã tắt sẵn: tắt lần nữa không đòi xác nhận dù cùng NL có PO ở nhà máy khác (PO tính theo cặp).
      const off = await setTracking(tx, s, s.f2, s.m1, false);
      expect(off.recordset[0].IsTracked).toBe(false);
    }));

    it('AC-SUP-02.1: cặp không có trong danh mục → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await setTracking(tx, s, s.f2, s.m2, false).catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });
  });

  describe('usp_Config_Get, usp_Config_Update', () => {
    it('AC-ADM-05.1: Config_Get trả đủ 17 tham số (mặc định BR-49 → BR-51 đã chốt 60, 20, 30 nếu chưa ai đổi) + người sửa, thời điểm', () => withRollback(pool, async (tx) => {
      const cfg = await getConfig(tx);
      expect(Object.keys(cfg)).toEqual([...FULL_CONFIG_FIELDS, 'updatedByName', 'updatedAt']);
      for (const f of FULL_CONFIG_FIELDS) expect(typeof cfg[f], f).toBe(f === 'poAgeReference' ? 'string' : 'number');
      expect((await getConfig(tx, true)).criticalDays).toBe(cfg.criticalDays); // nhánh khóa UPDLOCK trả cùng dữ liệu
    }));

    it('AC-ADM-05.1: Config_Update đổi Warning và StaleDataDays → đọc lại thấy ngay, UpdatedBy = người sửa; nhật ký chỉ chứa tham số đổi', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const before = await getConfig(tx);
      const next = { warningDays: before.warningDays + 1, staleDataDays: before.staleDataDays + 1 };
      // Dùng cấu hình thật làm gốc để các tham số còn lại không đổi.
      const p = configParams({ ...before, ...next });
      const req = new sql.Request(tx);
      for (const [k, x] of Object.entries(p)) req.input(k, x.type as sql.ISqlType, x.value);
      for (const [k, [type, value]] of Object.entries(who(s))) req.input(k, type as sql.ISqlType, value);
      expect((await req.execute('dbo.usp_Config_Update')).recordset[0].ConfigID).toBe(1);
      const after = await getConfig(tx);
      expect(after).toMatchObject({ ...next, updatedByName: 'zz_cfg_user' });
      expect(after.updatedAt).not.toBeNull();
      const log = await auditOf(tx, 'config.update', '1');
      const last = JSON.parse(log[log.length - 1].Detail);
      expect(last).toEqual({ old: { warningDays: before.warningDays, staleDataDays: before.staleDataDays }, new: next });
    }));

    it('AC-ADM-05.4: đổi 5 tham số bản 3 (BR-49 → BR-51, BR-48, BR-44) được lưu và đọc lại đúng', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const before = await getConfig(tx);
      const change = { unusedStockDays: 90, reorderCoverDays: 25.5, usageDeviationPct: 40, staleDataDays: 5, transitAlertDays: 10 };
      const p = configParams({ ...before, ...change });
      const req = new sql.Request(tx);
      for (const [k, x] of Object.entries(p)) req.input(k, x.type as sql.ISqlType, x.value);
      for (const [k, [type, value]] of Object.entries(who(s))) req.input(k, type as sql.ISqlType, value);
      await req.execute('dbo.usp_Config_Update');
      expect(await getConfig(tx)).toMatchObject(change);
    }));

    it('BR-53: đổi cả 17 tham số vẫn ghi nhật ký vừa 1000 ký tự và là JSON hợp lệ', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const before = await getConfig(tx);
      const big = {
        standardMonthDays: before.standardMonthDays === 30 ? 29 : 30, criticalDays: 11, warningDays: 22, overstockDays: 88, overstockDaysLowUsage: 99,
        lowUsageKgPerMonth: before.lowUsageKgPerMonth + 111, minActiveDays: 4, actualWindowDays: 21, poLateMonths: 5,
        poAgeReference: before.poAgeReference === 'TODAY' ? 'SNAPSHOT' : 'TODAY', deliveryDays: 9, bulkDeliveryKg: before.bulkDeliveryKg + 1000,
        unusedStockDays: 77, reorderCoverDays: 22, usageDeviationPct: 33, staleDataDays: 4, transitAlertDays: 9,
      };
      const p = configParams({ ...before, ...big } as never);
      const req = new sql.Request(tx);
      for (const [k, x] of Object.entries(p)) req.input(k, x.type as sql.ISqlType, x.value);
      for (const [k, [type, value]] of Object.entries(who(s))) req.input(k, type as sql.ISqlType, value);
      await req.execute('dbo.usp_Config_Update');
      const log = await auditOf(tx, 'config.update', '1');
      const detail = log[log.length - 1].Detail;
      expect(detail.length).toBeLessThanOrEqual(1000);
      expect(() => JSON.parse(detail)).not.toThrow();
      expect(Object.keys(JSON.parse(detail))).toEqual(['old', 'new']);
    }));

    it('CK_cfg_Order là lớp an toàn cuối: Warning ≤ Critical lọt qua service thì SP báo lỗi CHECK (547), không lưu', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const before = await getConfig(tx);
        const p = configParams({ ...before, warningDays: before.criticalDays });
        const req = new sql.Request(tx);
        for (const [k, x] of Object.entries(p)) req.input(k, x.type as sql.ISqlType, x.value);
        for (const [k, [type, value]] of Object.entries(who(s))) req.input(k, type as sql.ISqlType, value);
        const err = await req.execute('dbo.usp_Config_Update').catch((e) => e);
        expect(bad(err).number).toBe(547);
      });
    });
  });

  describe('usp_Threshold_List, usp_Threshold_Upsert, usp_Threshold_Delete', () => {
    it('AC-SUP-09.1: ghi đè Overstock = 60 → có dòng; vị thế (usp_Position_LoadSnapshot) dùng 60; xóa ghi đè → về mặc định', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await upsert(tx, s, s.f1, s.m1, { overstockDays: 60 });
      expect(r.recordset[0].ThresholdID).toBeGreaterThan(0);
      const list = await listThresholds(tx, { search: 'ZZ41' });
      expect(list.rows).toHaveLength(1);
      expect(list.rows[0]).toMatchObject({ factoryCode: 'ZZC1', materialCode: 'ZZ41', warningDays: null, overstockDays: 60, safetyDays: null, deliveryDays: null, deliveryQtyKg: null, note: null, updatedByName: 'zz_cfg_user' });
      const snap = async () =>
        ((await new sql.Request(tx).input('SnapshotDate', sql.Date, C).execute('dbo.usp_Position_LoadSnapshot')).recordsets as unknown as Record<string, unknown>[][])[1].find(
          (p) => p.FactoryCode === 'ZZC1' && p.MaterialCode === 'ZZ41',
        )!;
      expect(await snap()).toMatchObject({ HasThreshold: 1, OverrideOverstockDays: 60, OverrideWarningDays: null });
      await exec(tx, 'dbo.usp_Threshold_Delete', { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1], ...who(s) });
      expect(await snap()).toMatchObject({ HasThreshold: 0, OverrideOverstockDays: null });
      expect((await listThresholds(tx, { search: 'ZZ41' })).rows).toEqual([]);
    }));

    it('AC-SUP-09.1: ghi lần hai thay giá trị (không tạo dòng mới); nhật ký lần đầu old = null, lần hai có old', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const first = await upsert(tx, s, s.f1, s.m1, { overstockDays: 60 });
      const second = await upsert(tx, s, s.f1, s.m1, { warningDays: 20, overstockDays: 50, safetyDays: 3, deliveryDays: 9, deliveryQtyKg: 5000, note: '  đổi  ' });
      expect(second.recordset[0].ThresholdID).toBe(first.recordset[0].ThresholdID);
      const list = await listThresholds(tx, { search: 'ZZ41' });
      expect(list.rows).toHaveLength(1);
      expect(list.rows[0]).toMatchObject({ warningDays: 20, overstockDays: 50, safetyDays: 3, deliveryDays: 9, deliveryQtyKg: 5000, note: 'đổi' });
      const log = (await auditOf(tx, 'threshold.upsert', 'ZZC1/ZZ41')).map((l) => JSON.parse(l.Detail));
      expect(log[0]).toMatchObject({ old: null, new: { overstockDays: 60, warningDays: null } });
      expect(log[1]).toMatchObject({ old: { overstockDays: 60, note: null }, new: { warningDays: 20, overstockDays: 50, safetyDays: 3, deliveryQtyKg: 5000, note: 'đổi' } });
    }));

    it('AC-SUP-09.2: dòng chỉ có SafetyDays, chỉ có DeliveryQtyKg đều lưu được (không thuộc thứ tự ngưỡng, BR-35, BR-36a)', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await upsert(tx, s, s.f1, s.m1, { safetyDays: 0 });
      await upsert(tx, s, s.f1, s.m2, { deliveryQtyKg: 12000 });
      const list = await listThresholds(tx, { sort: 'materialCode' });
      expect(list.rows.map((r) => [r.materialCode, r.safetyDays, r.deliveryQtyKg])).toEqual([['ZZ41', 0, null], ['ZZ42', null, 12000]]);
    }));

    it('AC-SUP-09.2: CK_Threshold_Order / CK_Threshold_Any là lớp an toàn: Warning ≥ Overstock hoặc dòng toàn NULL → lỗi CHECK (547), không ghi', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await upsert(tx, s, s.f1, s.m1, { warningDays: 30, overstockDays: 30 }).catch((e) => e);
        expect(bad(err).number).toBe(547);
      });
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await upsert(tx, s, s.f1, s.m1, {}).catch((e) => e);
        expect(bad(err).number).toBe(547);
      });
    });

    it('AC-SUP-09.2: cặp không có trong dim_Factory_Material → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await upsert(tx, s, s.f2, s.m2, { overstockDays: 60 }).catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });

    it('AC-SUP-09.1: xóa ghi đè chưa có → 50404', async () => {
      await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const err = await exec(tx, 'dbo.usp_Threshold_Delete', { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1], ...who(s) }).catch((e) => e);
        expect(bad(err).number).toBe(50404);
      });
    });

    it('AC-SUP-09.1: xóa ghi nhật ký {"old":{…},"new":null}', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await upsert(tx, s, s.f1, s.m1, { warningDays: 20 });
      await exec(tx, 'dbo.usp_Threshold_Delete', { FactoryID: [sql.Int, s.f1], MaterialID: [sql.Int, s.m1], ...who(s) });
      const log = await auditOf(tx, 'threshold.delete', 'ZZC1/ZZ41');
      expect(JSON.parse(log[0].Detail)).toMatchObject({ old: { warningDays: 20 }, new: null });
    }));

    it('GV-08: List lọc nhà máy / NL, tìm theo ghi chú, phân trang, sắp xếp mọi cột trong THRESHOLD_SORT_COLUMNS không lỗi', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${s.f2}, ${s.m2}, 1)`);
      await upsert(tx, s, s.f1, s.m1, { warningDays: 20, note: 'ghi chú cấu hình một' });
      await upsert(tx, s, s.f1, s.m2, { overstockDays: 60 });
      await upsert(tx, s, s.f2, s.m2, { safetyDays: 5 });
      expect((await listThresholds(tx, { search: 'ZZ' })).rows).toHaveLength(3);
      expect((await listThresholds(tx, { factoryId: s.f1 })).rows.map((r) => r.materialCode)).toEqual(['ZZ41', 'ZZ42']);
      expect((await listThresholds(tx, { materialId: s.m2 })).rows).toHaveLength(2);
      expect((await listThresholds(tx, { search: 'cấu hình một' })).rows.map((r) => r.materialCode)).toEqual(['ZZ41']);
      expect((await listThresholds(tx, { search: '%' })).rows).toEqual([]); // ký tự đại diện được thoát
      const page = await listThresholds(tx, { search: 'ZZ', sort: 'materialCode', desc: true, limit: 1, offset: 1 });
      expect(page.total).toBe(3);
      for (const col of THRESHOLD_SORT_COLUMNS) await listThresholds(tx, { sort: col, desc: true });
    }));

    it('G5: OnlyUserID chỉ trả ngưỡng của nhà máy gán cho tài khoản (user thử gán ZZC2)', () => withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${s.f2}, ${s.m2}, 1)`);
      await upsert(tx, s, s.f1, s.m1, { warningDays: 20 });
      await upsert(tx, s, s.f2, s.m2, { safetyDays: 5 });
      const own = await listThresholds(tx, { onlyUserId: s.user });
      expect(own.rows.map((r) => r.factoryCode)).toEqual(['ZZC2']);
      expect((await listThresholds(tx, {})).rows.map((r) => r.factoryCode)).toEqual(['ZZC1', 'ZZC2']);
    }));
  });
});
