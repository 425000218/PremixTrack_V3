// Hợp đồng giữa repository F02b và 8 SP (usp_Material_UpdateAttributes, usp_Supplier_UpdateLeadTime, usp_FactoryMaterial_SetTracking,
// usp_Config_Get, usp_Config_Update, usp_Threshold_List, usp_Threshold_Upsert, usp_Threshold_Delete), kiểm TĨNH (không cần CSDL):
// bắt lệch tên SP, tên và kiểu tham số, cột trả về, cột sắp xếp giữa repository và file .sql, cùng các chốt chặn G3, G7, BR-12b,
// BR-52, BR-53. Hành vi thật của SP kiểm ở tests/db/config.db.test.ts (chạy sau khi chủ dự án chạy script SP).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureExecutor, ProcedureService } from '../../src/database/procedure.service.js';
import { FULL_CONFIG_FIELDS } from '../../src/modules/master-data/domain/fullSystemConfig.js';
import { THRESHOLD_SORT_COLUMNS } from '../../src/modules/master-data/ports.js';
import { SqlCatalogWriteRepository } from '../../src/modules/master-data/repositories/sql-catalog-write.repository.js';
import { SqlConfigRepository, toSystemConfigRecord, toThresholdRecord } from '../../src/modules/master-data/repositories/sql-config.repository.js';
import { fakeSystemConfig } from '../support/configFakes.js';

const dir = path.resolve(__dirname, '../../../database/procedures');
const read = (file: string) => readFileSync(path.join(dir, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};
const names = (text: string, proc: string) => declaredParams(text, proc).map((d) => d[0]);

const files = {
  material: read('material/usp_Material_UpdateAttributes.sql'),
  supplier: read('supplier/usp_Supplier_UpdateLeadTime.sql'),
  shortName: read('supplier/usp_Supplier_UpdateShortName.sql'),
  tracking: read('factory-material/usp_FactoryMaterial_SetTracking.sql'),
  configGet: read('config/usp_Config_Get.sql'),
  configUpdate: read('config/usp_Config_Update.sql'),
  thresholdList: read('threshold/usp_Threshold_List.sql'),
  thresholdUpsert: read('threshold/usp_Threshold_Upsert.sql'),
  thresholdDelete: read('threshold/usp_Threshold_Delete.sql'),
};
const writers = [files.material, files.supplier, files.shortName, files.tracking, files.configUpdate, files.thresholdUpsert, files.thresholdDelete];

type Call = { procedure: string; params: ProcParams };

/** Gói ProcedureService giả: ghi lại mọi lệnh gọi; withTransaction chạy work với chính bộ ghi (như một transaction). */
function recorder(results: Record<string, unknown[][]> = {}) {
  const calls: Call[] = [];
  const exec = {
    async query(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return results[procedure]?.[0] ?? [{ ThresholdID: 55, BlockID: 1 }];
    },
    async queryMulti(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return results[procedure] ?? [[{ TotalItems: 0 }], []];
    },
    async execute() {
      return [0];
    },
  } as unknown as ProcedureExecutor;
  const service = { ...exec, withTransaction: async <T>(work: (tx: ProcedureExecutor) => Promise<T>) => work(exec) } as unknown as ProcedureService;
  return { calls, service };
}

const actor = { userId: 3, username: 'plan', ipAddress: '10.0.0.5' };
const configRow = {
  StandardMonthDays: 28, CriticalDays: '7.0', WarningDays: 15, OverstockDays: 75, OverstockDaysLowUsage: 90, LowUsageKgPerMonth: '1000', MinActiveDays: 3, ActualWindowDays: 14,
  PoLateMonths: 3, PoAgeReference: 'SNAPSHOT', DeliveryDays: 7, BulkDeliveryKg: 30000, UnusedStockDays: 60, ReorderCoverDays: 20, UsageDeviationPct: 30, StaleDataDays: 2,
  TransitAlertDays: 7, TransferLeadDays: 2, UpdatedByName: 'admin', UpdatedAt: new Date('2026-10-26T04:00:00Z'),
};

describe('usp_Material_UpdateAttributes, usp_Supplier_UpdateLeadTime, usp_FactoryMaterial_SetTracking khớp repository', () => {
  it('AC-ADM-05.5: tham số khai báo đúng như repository truyền; kiểu cột khớp schema', async () => {
    const { calls, service } = recorder();
    const repo = new SqlCatalogWriteRepository(service);
    await repo.updateMaterialAttributes(7, { pic: 'Lan', displayDecimals: 2 }, actor);
    await repo.updateSupplierLeadTime(4, null, actor);
    await repo.setTracking(2, 9, false, true, actor);
    const expected = {
      usp_Material_UpdateAttributes: ['MaterialID', 'Pic', 'DisplayDecimals', 'ActorUserID', 'ActorUsername', 'IpAddress'],
      usp_Supplier_UpdateLeadTime: ['SupplierID', 'LeadTimeDays', 'ActorUserID', 'ActorUsername', 'IpAddress'],
      usp_FactoryMaterial_SetTracking: ['FactoryID', 'MaterialID', 'IsTracked', 'ConfirmDeactivate', 'ActorUserID', 'ActorUsername', 'IpAddress'],
    };
    const text = { usp_Material_UpdateAttributes: files.material, usp_Supplier_UpdateLeadTime: files.supplier, usp_FactoryMaterial_SetTracking: files.tracking };
    for (const call of calls) {
      const proc = call.procedure as keyof typeof expected;
      expect(names(text[proc], proc)).toEqual(expected[proc]);
      expect(Object.keys(call.params)).toEqual(expected[proc]);
    }
    expect(calls[0].params).toMatchObject({ MaterialID: { value: 7 }, Pic: { value: 'Lan' }, DisplayDecimals: { value: 2 } });
    expect(calls[0].params.DisplayDecimals.type).toBe(sql.TinyInt);
    expect(calls[1].params.LeadTimeDays.value).toBeNull();
    expect(calls[2].params).toMatchObject({ FactoryID: { value: 2 }, MaterialID: { value: 9 }, IsTracked: { value: false }, ConfirmDeactivate: { value: true } });
    expect(calls[2].params.IsTracked.type).toBe(sql.Bit);
    expect(calls[2].params.ActorUsername.value).toBe('plan');
  });

  it('AC-SUP-02.2: BR-52 — SP đọc tổng RemainingQtyKg của bản PO Pending mới nhất, chỉ hỏi xác nhận khi TẮT (1 → 0) và tổng > 0; thiếu → 50409 trước khi ghi', () => {
    const code = noComments(files.tracking);
    expect(code).toMatch(/SELECT MAX\(SnapshotDate\) FROM dbo\.fact_PO_Pending/);
    expect(code).toMatch(/SUM\(p\.RemainingQtyKg\)/);
    expect(code).toMatch(/IF @IsTracked = 0 AND @OldTracked = 1/);
    expect(code).toMatch(/IF @PendingKg > 0/);
    expect(code).toMatch(/IF ISNULL\(@ConfirmDeactivate, 0\) = 0/);
    expect(code).toMatch(/THROW 50409/);
    // Kiểm 50409 nằm trước UPDATE và trước nhật ký: thiếu xác nhận thì không ghi gì.
    expect(code.search(/THROW 50409/)).toBeLessThan(code.search(/UPDATE dbo\.dim_Factory_Material/i));
    expect(code.search(/THROW 50409/)).toBeLessThan(code.indexOf('usp_Audit_Write'));
    expect(code).toMatch(/fact_PO_Pending p/);
    // Chỉ đổi IsTracked, không đụng IsActive hay dữ liệu đã nạp (AC-SUP-02.1).
    expect(code).toMatch(/SET IsTracked = @IsTracked/);
    expect(code).not.toMatch(/\bDELETE\b|SET\s+IsActive/i);
  });

  it('AC-SUP-02.2: nhật ký ghi cả việc xác nhận (confirmDeactivate, poPendingKg) theo BR-53', () => {
    const code = noComments(files.tracking);
    expect(code).toContain(`N'factory-material.track'`);
    expect(code).toMatch(/AS confirmDeactivate/);
    expect(code).toMatch(/AS poPendingKg/);
    expect(code).toContain(`N'{"old":'`);
  });

  it('AC-ADM-05.5: SP NL chỉ UPDATE PIC và DisplayDecimals; SP NCC chỉ UPDATE LeadTimeDays (không đổi mã, tên, Category, Nhóm)', () => {
    const material = noComments(files.material);
    expect(material).toMatch(/UPDATE dbo\.dim_Material SET PIC = @NewPic, DisplayDecimals = @DisplayDecimals WHERE MaterialID = @MaterialID/);
    expect(material).not.toMatch(/MaterialCode\s*=|MaterialName\s*=|Category\s*=|MaterialGroup\s*=/i);
    expect(noComments(files.supplier)).toMatch(/UPDATE dbo\.dim_Supplier SET LeadTimeDays = @LeadTimeDays WHERE SupplierID = @SupplierID/);
    expect(noComments(files.supplier)).not.toMatch(/SupplierCode\s*=|SupplierName\s*=|SupplierType\s*=/i);
  });

  it('AC-ADM-05.5: nạp lại Master (usp_Import_MasterData) không ghi PIC, DisplayDecimals, LeadTimeDays, IsTracked (BR-31)', () => {
    const code = noComments(read('import/usp_Import_MasterData.sql'));
    expect(code).not.toMatch(/\bPIC\s*=|DisplayDecimals\s*=|LeadTimeDays\s*=|IsTracked\s*=|ShortName/i);
  });

  it('AC-ADM-05.6: nạp lại Master và nạp PO Pending (tự tạo NCC) không ghi ShortName: NCC mới để NULL, NCC cũ giữ tên viết tắt (Q-130)', () => {
    for (const file of ['import/usp_Import_MasterData.sql', 'import/usp_Import_PoPending.sql']) {
      expect(noComments(read(file)), file).not.toMatch(/ShortName/i);
    }
  });

  it('AC-ADM-05.6: usp_Supplier_UpdateShortName chỉ UPDATE ShortName, kiểm 50404 → 50400 → 50409 trước khi ghi, cắt khoảng trắng, rỗng → NULL', async () => {
    const { calls, service } = recorder();
    await new SqlCatalogWriteRepository(service).updateSupplierShortName(4, null, actor);
    const expected = ['SupplierID', 'ShortName', 'ActorUserID', 'ActorUsername', 'IpAddress'];
    expect(names(files.shortName, 'usp_Supplier_UpdateShortName')).toEqual(expected);
    expect(Object.keys(calls[0].params)).toEqual(expected);
    expect(calls[0].params.ShortName.value).toBeNull();
    const code = noComments(files.shortName);
    expect(code).toMatch(/UPDATE dbo\.dim_Supplier SET ShortName = @New WHERE SupplierID = @SupplierID/);
    expect(code).not.toMatch(/SupplierCode\s*=|SupplierName\s*=|SupplierType\s*=|LeadTimeDays\s*=/i);
    expect(code).toMatch(/NULLIF\(LTRIM\(RTRIM\(@ShortName\)\), N''\)/);
    expect(code).toMatch(/LEN\(@New\) > 30/);
    const at = (re: RegExp) => code.search(re);
    expect(at(/THROW 50404/)).toBeLessThan(at(/THROW 50400/));
    expect(at(/THROW 50400/)).toBeLessThan(at(/THROW 50409/));
    expect(at(/THROW 50409/)).toBeLessThan(at(/UPDATE dbo\.dim_Supplier/));
    expect(code).toContain(`N'supplier.update'`);
    expect(code).toMatch(/AS shortName/);
    expect(code).not.toMatch(/RAISERROR/i);
  });
});

describe('usp_Config_Get, usp_Config_Update khớp repository (AC-ADM-05.1 → .4; BR-12, BR-12b, BR-53)', () => {
  it('usp_Config_Update khai báo đủ 18 tham số theo thứ tự FULL_CONFIG_FIELDS (gồm @TransferLeadDays, F09, tùy chọn) + người thao tác; repository truyền đúng tên', async () => {
    const declaredAll = names(files.configUpdate, 'usp_Config_Update');
    expect(declaredAll).toEqual([...FULL_CONFIG_FIELDS.map((f) => f[0].toUpperCase() + f.slice(1)), 'ActorUserID', 'ActorUsername', 'IpAddress']);
    // @TransferLeadDays có DEFAULT NULL (giữ nguyên giá trị): repository truyền NULL khi cấu hình gửi lên không có transferLeadDays.
    expect(noComments(files.configUpdate)).toMatch(/@TransferLeadDays\s+TINYINT\s*=\s*NULL/);
    const declared = declaredAll;
    const { calls, service } = recorder({ usp_Config_Get: [[configRow]] });
    await new SqlConfigRepository(service).updateSystemConfig(
      { ...fakeSystemConfig(), warningDays: 20 },
      actor,
      () => undefined,
    );
    const update = calls.find((c) => c.procedure === 'usp_Config_Update')!;
    expect(Object.keys(update.params)).toEqual(declared);
    expect(update.params.WarningDays).toMatchObject({ value: 20 });
    expect(update.params.PoAgeReference.value).toBe('SNAPSHOT');
    // AC-SUP-13.11 (BR-64): TINYINT; có giá trị thì truyền, vắng thì NULL (SP giữ nguyên)
    expect(update.params.TransferLeadDays).toMatchObject({ type: sql.TinyInt, value: 2 });
    const { transferLeadDays: _omit, ...withoutLead } = fakeSystemConfig();
    const again = recorder({ usp_Config_Get: [[configRow]] });
    await new SqlConfigRepository(again.service).updateSystemConfig(withoutLead, actor, () => undefined);
    expect(again.calls.find((c) => c.procedure === 'usp_Config_Update')!.params.TransferLeadDays.value).toBeNull();
  });

  it('BR-12b: một transaction — usp_Config_Get @ForUpdate = 1, đọc MỌI ngưỡng (không giới hạn), chạy guard, rồi usp_Config_Update; guard ném thì không ghi', async () => {
    const { calls, service } = recorder({ usp_Config_Get: [[configRow]] });
    const repo = new SqlConfigRepository(service);
    await repo.updateSystemConfig(fakeSystemConfig(), actor, () => undefined);
    expect(calls.map((c) => c.procedure)).toEqual(['usp_Config_Get', 'usp_Threshold_List', 'usp_Config_Update']);
    expect(calls[0].params.ForUpdate.value).toBe(true);
    expect(calls[1].params).toMatchObject({ OnlyUserID: { value: null }, Limit: { value: null }, Offset: { value: 0 } });

    const failing = recorder({ usp_Config_Get: [[configRow]] });
    await expect(
      new SqlConfigRepository(failing.service).updateSystemConfig(fakeSystemConfig(), actor, () => {
        throw new Error('BR-12b');
      }),
    ).rejects.toThrow('BR-12b');
    expect(failing.calls.map((c) => c.procedure)).toEqual(['usp_Config_Get', 'usp_Threshold_List']);
  });

  it('BR-12b: ghi đè ngưỡng cũng khóa cfg_System trước (usp_Config_Get @ForUpdate = 1) rồi guard rồi usp_Threshold_Upsert', async () => {
    const { calls, service } = recorder({ usp_Config_Get: [[configRow]] });
    const id = await new SqlConfigRepository(service).upsertThreshold(
      2, 9, { warningDays: 20, overstockDays: null, safetyDays: 3, deliveryDays: null, deliveryQtyKg: 5000, note: 'n' }, actor, () => undefined,
    );
    expect(id).toBe(55);
    expect(calls.map((c) => c.procedure)).toEqual(['usp_Config_Get', 'usp_Threshold_Upsert']);
    expect(calls[0].params.ForUpdate.value).toBe(true);
    expect(names(files.thresholdUpsert, 'usp_Threshold_Upsert')).toEqual(Object.keys(calls[1].params));
    expect(calls[1].params.DeliveryQtyKg.type).toBeTypeOf('object');
  });

  it('usp_Config_Get: trả đủ 18 cột + người sửa + thời điểm, có nhánh khóa UPDLOCK, HOLDLOCK; toSystemConfigRecord đổi sang number', () => {
    const code = noComments(files.configGet);
    for (const col of FULL_CONFIG_FIELDS) expect(code, col).toContain(`c.${col[0].toUpperCase() + col.slice(1)}`);
    expect(code).toMatch(/cfg_System c WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toContain('UpdatedByName');
    const rec = toSystemConfigRecord(configRow);
    expect(rec).toMatchObject({ criticalDays: 7, lowUsageKgPerMonth: 1000, unusedStockDays: 60, transitAlertDays: 7, transferLeadDays: 2, updatedByName: 'admin', updatedAt: '2026-10-26T04:00:00.000Z' });
    expect(Object.keys(rec)).toEqual([...FULL_CONFIG_FIELDS, 'updatedByName', 'updatedAt']);
  });

  it('usp_Config_Update ghi UpdatedBy, UpdatedAt và nhật ký config.update cùng transaction; không lặp quy tắc thứ tự ngưỡng (G3)', () => {
    const code = noComments(files.configUpdate);
    expect(code).toMatch(/UpdatedBy = @ActorUserID, UpdatedAt = SYSUTCDATETIME\(\)/);
    expect(code).toContain(`N'config.update'`);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toMatch(/OPENJSON\(@OldRow\)/);
    expect(code).toContain(`N'{"old":'`);
    expect(code).toMatch(/LEN\(@Detail\) > 1000/);
    // Thứ tự ngưỡng và BR-12b là việc của domain: SP không so sánh Critical / Warning / Overstock với nhau.
    expect(code).not.toMatch(/@CriticalDays\s*[<>]|@WarningDays\s*[<>]|@OverstockDays\s*[<>]/);
    expect(code).not.toMatch(/cfg_Stock_Threshold/);
  });
});

describe('usp_Threshold_List, usp_Threshold_Upsert, usp_Threshold_Delete khớp repository (AC-SUP-09; BR-12a, BR-35, BR-36a, BR-53)', () => {
  it('usp_Threshold_List: tham số đúng như repository truyền; TotalItems đứng đầu; OFFSET/FETCH; phạm vi nhà máy', async () => {
    const declared = names(files.thresholdList, 'usp_Threshold_List');
    expect(declared).toEqual(['Search', 'FactoryID', 'MaterialID', 'OnlyUserID', 'SortColumn', 'SortDesc', 'Offset', 'Limit']);
    const { calls, service } = recorder();
    await new SqlConfigRepository(service).listThresholds({ search: 'vit', factoryId: 4, onlyUserId: 9, sort: 'overstockDays', order: 'desc', offset: 20, limit: 10 });
    expect(calls[0].procedure).toBe('usp_Threshold_List');
    expect(Object.keys(calls[0].params)).toEqual(declared);
    expect(calls[0].params).toMatchObject({ Search: { value: 'vit' }, FactoryID: { value: 4 }, MaterialID: { value: null }, OnlyUserID: { value: 9 }, SortColumn: { value: 'overstockDays' }, SortDesc: { value: true }, Offset: { value: 20 }, Limit: { value: 10 } });
    const code = noComments(files.thresholdList);
    expect(code).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
    expect(code).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(code).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = t\.FactoryID/);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
  });

  it.each(THRESHOLD_SORT_COLUMNS)('có CASE sắp xếp cho cột %s (khớp THRESHOLD_SORT_COLUMNS)', (column) => {
    expect(files.thresholdList).toContain(`N'${column}'`);
  });

  it('toThresholdRecord: số thành number, NULL giữ NULL (không thay mặc định, G3)', () => {
    expect(
      toThresholdRecord({
        ThresholdID: '5', FactoryID: 4, FactoryCode: 'HG', FactoryName: null, MaterialID: 9, MaterialCode: 'A1', MaterialName: 'Vitamin A',
        WarningDays: '20.0', OverstockDays: null, SafetyDays: 0, DeliveryDays: null, DeliveryQtyKg: '5000', Note: null, UpdatedByName: 'plan', UpdatedAt: new Date('2026-10-26T04:00:00Z'),
      }),
    ).toEqual({
      thresholdId: 5, factoryId: 4, factoryCode: 'HG', factoryName: null, materialId: 9, materialCode: 'A1', materialName: 'Vitamin A',
      warningDays: 20, overstockDays: null, safetyDays: 0, deliveryDays: null, deliveryQtyKg: 5000, note: null, updatedByName: 'plan', updatedAt: '2026-10-26T04:00:00.000Z',
    });
  });

  it('usp_Threshold_Delete: tham số đúng; xóa đúng một dòng của cặp; 404 khi chưa có; nhật ký cùng transaction', async () => {
    const { calls, service } = recorder();
    await new SqlConfigRepository(service).deleteThreshold(2, 9, actor);
    expect(calls[0].procedure).toBe('usp_Threshold_Delete');
    expect(Object.keys(calls[0].params)).toEqual(names(files.thresholdDelete, 'usp_Threshold_Delete'));
    const code = noComments(files.thresholdDelete);
    expect(code).toMatch(/DELETE FROM dbo\.cfg_Stock_Threshold WHERE ThresholdID = @ThresholdID/);
    expect(code).toMatch(/IF @ThresholdID IS NULL\s+THROW 50404/i);
    expect(code).toContain(`N'threshold.delete'`);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toContain('"new":null');
  });

  it('usp_Threshold_Upsert: cặp phải có trong dim_Factory_Material (404), UPDLOCK + HOLDLOCK, old = null khi thêm mới, nhật ký cùng transaction', () => {
    const code = noComments(files.thresholdUpsert);
    expect(code).toMatch(/IF @Key IS NULL\s+THROW 50404/i);
    expect(code).toMatch(/cfg_Stock_Threshold t WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toMatch(/INSERT INTO dbo\.cfg_Stock_Threshold/i);
    expect(code).toMatch(/UPDATE dbo\.cfg_Stock_Threshold/i);
    expect(code).toContain(`N'threshold.upsert'`);
    expect(code).toContain(`ISNULL(@OldJson, N'null')`);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    // G3: thứ tự Warning < Overstock do domain kiểm; SP không lặp lại (CHECK CK_Threshold_Order là lớp an toàn).
    expect(code).not.toMatch(/@WarningDays\s*[<>]=?\s*@OverstockDays|@OverstockDays\s*[<>]=?\s*@WarningDays/);
  });
});

describe('Chốt chặn chung của 8 SP F02b (G1, G3, G7, G10; GV-03, GV-09)', () => {
  it.each(Object.entries(files))('%s: TRY…CATCH có THROW; không RAISERROR, không SQL động, không công thức nghiệp vụ', (_name, text) => {
    const code = noComments(text);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
    expect(code).not.toMatch(/RAISERROR/i);
    expect(code).not.toMatch(/\bEXEC(UTE)?\s*\(|sp_executesql/i);
    expect(code).not.toMatch(/\/\s*(28|30)\b|\*\s*(28|30)\b/);
    expect(code).not.toMatch(/ISNULL\(\s*\w*LeadTimeDays\s*,\s*\d+\)/i);
    expect(code).not.toMatch(/\b(GREATEST|LEAST|DATETRUNC|STRING_SPLIT\s*\(.*ordinal)\b/i);
  });

  it.each(Object.entries(files))('%s: chỉ THROW 50400, 50404, 50409 (G7)', (_name, text) => {
    const allowed = new Set(['50400', '50404', '50409']);
    for (const m of noComments(text).matchAll(/\bTHROW\s+(\d+)/g)) expect(allowed.has(m[1]), `THROW ${m[1]}`).toBe(true);
  });

  it.each([
    ['usp_Material_UpdateAttributes', files.material],
    ['usp_Supplier_UpdateLeadTime', files.supplier],
    ['usp_Supplier_UpdateShortName', files.shortName],
    ['usp_FactoryMaterial_SetTracking', files.tracking],
    ['usp_Config_Update', files.configUpdate],
    ['usp_Threshold_Upsert', files.thresholdUpsert],
    ['usp_Threshold_Delete', files.thresholdDelete],
  ])('%s: ghi + nhật ký trong MỘT transaction, có ROLLBACK trong CATCH, khóa dòng trước khi đọc rồi ghi (GV-03, GV-09, BR-53)', (name, text) => {
    const code = noComments(text);
    expect(code).toMatch(new RegExp(`CREATE OR ALTER PROCEDURE dbo\\.${name}\\b`));
    expect(code).toMatch(/SET XACT_ABORT ON/i);
    expect(code).toMatch(/BEGIN TRANSACTION[\s\S]*usp_Audit_Write[\s\S]*COMMIT TRANSACTION/i);
    expect(code).toMatch(/BEGIN CATCH\s+IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;\s+THROW;/i);
    expect(code).toMatch(/UPDLOCK, HOLDLOCK/i);
    expect(code).toMatch(/@Detail\w* NVARCHAR\(1000\)/);
    // Nhật ký là ĐUÔI của transaction: SELECT trả kết quả đứng sau COMMIT.
    expect(code.search(/COMMIT TRANSACTION/i)).toBeLessThan(code.search(/\bSELECT\s+@?\w+\s+AS\s+\w+;\s*END TRY/i));
  });

  it('mọi SP ghi nhận người thao tác (ActorUserID, ActorUsername, IpAddress) cho nhật ký', () => {
    for (const text of writers) {
      const declared = declaredParams(text, /PROCEDURE\s+dbo\.(\w+)/i.exec(text)![1]).map((d) => d[0]);
      expect(declared.slice(-3)).toEqual(['ActorUserID', 'ActorUsername', 'IpAddress']);
    }
  });
});
