// Hợp đồng giữa repository F06 và 3 SP usp_Block_*, kiểm TĨNH (không cần CSDL): vì SP chưa chạy trên SQL Server khi viết, test này bắt
// lệch tên SP, tên và kiểu tham số, cột trả về, cột sắp xếp giữa repository và file .sql, cùng các chốt chặn G3, G7 và BR-28a, BR-53.
// (Hành vi thật của SP kiểm ở tests/db/blocks.db.test.ts.)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { BLOCK_SORT_COLUMNS } from '../../src/modules/blocks/ports.js';
import { SqlBlockRepository, toBlockRecord } from '../../src/modules/blocks/repositories/sql-block.repository.js';

const dir = path.resolve(__dirname, '../../../database/procedures');
const read = (file: string) => readFileSync(path.join(dir, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const list = read('block/usp_Block_List.sql');
const create = read('block/usp_Block_Create.sql');
const release = read('block/usp_Block_Release.sql');

type Call = { procedure: string; params: ProcParams };
function recorder(result: unknown[][] = [[{ TotalItems: 0 }], []]) {
  const calls: Call[] = [];
  const fake = {
    async queryMulti(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return result;
    },
    async query(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return [{ BlockID: 77 }];
    },
  } as unknown as ProcedureService;
  return { calls, repo: new SqlBlockRepository(fake) };
}

const actor = { userId: 3, username: 'plan', ipAddress: '10.0.0.5' };

describe('usp_Block_List khớp repository (AC-LOC-02, AC-VIE-03.1)', () => {
  it('khai báo tham số đúng như repository truyền', async () => {
    const declared = declaredParams(list, 'usp_Block_List');
    expect(declared).toEqual([
      ['BlockID', 'INT'], ['Search', 'NVARCHAR'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['Status', 'NVARCHAR'], ['OnlyUserID', 'INT'],
      ['SortColumn', 'NVARCHAR'], ['SortDesc', 'BIT'], ['Offset', 'INT'], ['Limit', 'INT'],
    ]);
    const { calls, repo } = recorder();
    await repo.list({ search: 'vit', factoryId: 4, status: 'ACTIVE', onlyUserId: 9, sort: 'blockedKg', order: 'desc', offset: 20, limit: 10 });
    expect(calls[0].procedure).toBe('usp_Block_List');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params).toMatchObject({
      BlockID: { value: null },
      FactoryID: { value: 4 },
      Status: { value: 'ACTIVE' },
      OnlyUserID: { value: 9 },
      SortColumn: { value: 'blockedKg' },
      SortDesc: { value: true },
      Offset: { value: 20 },
      Limit: { value: 10 },
    });
  });

  it.each(BLOCK_SORT_COLUMNS)('có CASE sắp xếp cho cột %s (khớp BLOCK_SORT_COLUMNS)', (column) => {
    expect(list).toContain(`N'${column}'`);
  });

  it('trạng thái suy ra từ EndDate, phân trang OFFSET/FETCH, TotalItems đứng đầu, phạm vi nhà máy theo mẫu SP khác', () => {
    expect(list).toMatch(/@Status = N'ACTIVE' AND b\.EndDate IS NULL/);
    expect(list).toMatch(/@Status = N'RELEASED' AND b\.EndDate IS NOT NULL/);
    expect(list).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(list).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
    expect(list).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = b\.FactoryID/);
  });

  it('SP chỉ đọc, không có cột trạng thái hay công thức (G3)', () => {
    const code = noComments(list);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(code).not.toMatch(/\bINSERT\b(?!\s+INTO\s+#)/i);
    expect(code).not.toMatch(/\bSohQtyKg\b/);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
  });

  it('toBlockRecord: ngày thành YYYY-MM-DD, số thành number, NULL giữ NULL', () => {
    const d = (s: string) => new Date(`${s}T00:00:00Z`);
    expect(
      toBlockRecord({
        BlockID: '5', FactoryID: 4, FactoryCode: 'HG', FactoryName: null, MaterialID: 9, MaterialCode: 'A1', MaterialName: 'Vitamin A',
        BlockedQtyKg: '1000', Reason: null, StartDate: d('2026-10-05'), EndDate: null, CreatedByName: 'plan',
        CreatedAt: new Date('2026-10-05T03:00:00Z'), ReleasedByName: null, ReleasedAt: null,
      }),
    ).toEqual({
      blockId: 5, factoryId: 4, factoryCode: 'HG', factoryName: null, materialId: 9, materialCode: 'A1', materialName: 'Vitamin A',
      blockedKg: 1000, reason: null, startDate: '2026-10-05', endDate: null, createdByName: 'plan',
      createdAt: '2026-10-05T03:00:00.000Z', releasedByName: null, releasedAt: null,
    });
  });
});

describe('usp_Block_Summary khớp repository (AC-LOC-02.9, .10)', () => {
  const summary = read('block/usp_Block_Summary.sql');

  it('khai báo tham số đúng như repository truyền; không có tham số trạng thái hay phân trang', async () => {
    const declared = declaredParams(summary, 'usp_Block_Summary');
    expect(declared).toEqual([['Search', 'NVARCHAR'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['OnlyUserID', 'INT']]);
    const calls: Call[] = [];
    const fake = {
      async query(procedure: string, params: ProcParams) {
        calls.push({ procedure, params });
        return [{ ActiveCount: 3, ActiveKg: '10300', ReleasedCount: 1 }];
      },
    } as unknown as ProcedureService;
    expect(await new SqlBlockRepository(fake).summary({ search: 'vit', factoryId: 4, onlyUserId: 9 })).toEqual({ activeCount: 3, activeKg: 10_300, releasedCount: 1 });
    expect(calls[0].procedure).toBe('usp_Block_Summary');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params).toMatchObject({ Search: { value: 'vit' }, FactoryID: { value: 4 }, MaterialID: { value: null }, OnlyUserID: { value: 9 } });
  });

  it('đang khóa suy ra từ EndDate như usp_Block_List, phạm vi nhà máy theo mẫu cũ, chỉ đọc, có TRY/CATCH (G3, G5)', () => {
    const code = noComments(summary);
    expect(code).toMatch(/b\.EndDate IS NULL/);
    expect(code).toMatch(/b\.EndDate IS NOT NULL/);
    expect(code).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = b\.FactoryID/);
    expect(code).not.toMatch(/@Status/);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE|INSERT)\b/i);
    expect(code).not.toMatch(/\bSohQtyKg\b/);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
  });
});

describe('usp_Block_Create khớp repository (AC-LOC-02.1, AC-LOC-02.3; BR-28a, BR-53)', () => {
  it('khai báo tham số đúng như repository truyền, kg là DECIMAL(18,0), ngày là DATE', async () => {
    const declared = declaredParams(create, 'usp_Block_Create');
    expect(declared.map((d) => d[0])).toEqual(['FactoryID', 'MaterialID', 'BlockedQtyKg', 'Reason', 'StartDate', 'ActorUserID', 'ActorUsername', 'IpAddress']);
    const { calls, repo } = recorder();
    const id = await repo.create({ factoryId: 4, materialId: 9, blockedKg: 1000, reason: 'Chờ kiểm nghiệm', startDate: '2026-10-05' }, actor);
    expect(id).toBe(77);
    expect(calls[0].procedure).toBe('usp_Block_Create');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params.StartDate.type).toBe(sql.Date);
    expect(calls[0].params.BlockedQtyKg.value).toBe(1000);
    expect(calls[0].params.ActorUsername.value).toBe('plan');
  });

  it('AC-LOC-02.3: kiểm BR-28a trong CÙNG transaction, khóa UPDLOCK + HOLDLOCK, chưa có SOH → 50400, vượt → 50400 kèm số kg tối đa', () => {
    const code = noComments(create);
    expect(code).toMatch(/BEGIN TRANSACTION[\s\S]*COMMIT TRANSACTION/i);
    expect(code).toMatch(/fact_Inventory_Block b WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toMatch(/dim_Factory_Material WITH \(UPDLOCK, HOLDLOCK\)/i);
    // Kiểm tổng nằm giữa BEGIN TRANSACTION và INSERT: hai bước nằm trong một khối giữ khóa.
    const begin = code.search(/BEGIN TRANSACTION/i);
    const insert = code.search(/INSERT INTO dbo\.fact_Inventory_Block/i);
    const check = code.search(/@BlockedQtyKg > @Max/);
    expect(begin).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(begin);
    expect(insert).toBeGreaterThan(check);
    expect(code).toMatch(/Tối đa còn khóa được: /);
    expect(code).toMatch(/EndDate IS NULL OR b\.EndDate > @Latest/);
    expect(code).toMatch(/IF @Soh IS NULL\s+THROW 50400/i);
  });

  it('ghi nhật ký block.create cùng transaction, Detail JSON {"old":…,"new":…} theo BR-53', () => {
    const code = noComments(create);
    expect(code).toMatch(/usp_Audit_Write[\s\S]*N'block\.create'/i);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toContain(`N'{"old":null,"new":'`);
    for (const key of ['factoryId', 'materialId', 'blockedQtyKg', 'reason', 'startDate', 'endDate']) expect(code).toContain(`AS ${key}`);
    expect(code).toMatch(/LEN\(@Detail\) > 1000/);
  });

  it('BEGIN TRY … CATCH có ROLLBACK và THROW; chỉ THROW 50400 (G7); không SQL động', () => {
    const code = noComments(create);
    expect(code).toMatch(/BEGIN CATCH\s+IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;\s+THROW;/i);
    expect([...code.matchAll(/\bTHROW\s+(\d+)/g)].map((m) => m[1]).every((n) => n === '50400')).toBe(true);
    expect(code).not.toMatch(/\bEXEC(UTE)?\s*\(|sp_executesql/i);
    expect(code).not.toMatch(/\/\s*(28|30)\b|\*\s*(28|30)\b/);
  });
});

describe('usp_Block_Release khớp repository (AC-LOC-02.2, AC-LOC-02.4; BR-28, BR-53)', () => {
  it('khai báo tham số đúng như repository truyền', async () => {
    const declared = declaredParams(release, 'usp_Block_Release');
    expect(declared.map((d) => d[0])).toEqual(['BlockID', 'EndDate', 'Note', 'ActorUserID', 'ActorUsername', 'IpAddress']);
    const { calls, repo } = recorder();
    await repo.release(5, '2026-10-06', 'Kiểm định đạt', actor);
    expect(calls[0].procedure).toBe('usp_Block_Release');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params.EndDate.type).toBe(sql.Date);
    expect(calls[0].params.Note.value).toBe('Kiểm định đạt');
  });

  it('khóa dòng, 404 không có, 409 đã mở, 400 ngày sai; ghi EndDate, người mở, thời điểm và nhật ký cùng transaction', () => {
    const code = noComments(release);
    expect(code).toMatch(/fact_Inventory_Block b WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toMatch(/IF @FactoryID IS NULL\s+THROW 50404/i);
    expect(code).toMatch(/IF @OldEnd IS NOT NULL\s+THROW 50409/i);
    expect(code).toMatch(/@EndDate < @Start\s+THROW 50400/i);
    expect(code).toMatch(/SET EndDate = @EndDate, ReleasedBy = @ActorUserID, ReleasedAt = SYSUTCDATETIME\(\)/i);
    expect(code).toMatch(/usp_Audit_Write[\s\S]*N'block\.release'/i);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toContain(`N'{"old":'`);
    expect(code).toMatch(/BEGIN CATCH\s+IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;\s+THROW;/i);
  });

  it('không sửa số kg, không xóa lệnh (đặc tả 5.6: mở khóa rồi tạo lệnh mới)', () => {
    for (const text of [create, release, list]) {
      const code = noComments(text);
      expect(code).not.toMatch(/\bDELETE\b/i);
      expect(code).not.toMatch(/SET\s+BlockedQtyKg/i);
    }
  });
});

describe('AC-06.03: nạp lại SOH cùng ngày chốt không động tới lệnh khóa', () => {
  it('usp_Import_OnHand chỉ thay dòng fact_Inventory_SOH của ngày chốt, không chạm fact_Inventory_Block', () => {
    const onHand = noComments(read('import/usp_Import_OnHand.sql'));
    expect(onHand).toMatch(/DELETE FROM dbo\.fact_Inventory_SOH WHERE SnapshotDate = @SnapshotDate/);
    for (const file of ['usp_Import_OnHand', 'usp_Import_CreateBatch', 'usp_Import_Movement', 'usp_Import_PoPending', 'usp_Import_PoReceipt', 'usp_Import_Transfer', 'usp_Import_Forecast']) {
      expect(noComments(read(`import/${file}.sql`)), file).not.toMatch(/fact_Inventory_Block/i);
    }
  });
});
