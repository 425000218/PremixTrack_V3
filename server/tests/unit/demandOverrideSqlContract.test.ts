// Hợp đồng giữa repository F04b và 3 SP usp_DemandOverride_*, kiểm TĨNH (không cần CSDL): vì SP chưa chạy trên SQL Server khi viết, test này
// bắt lệch tên SP, tên và kiểu tham số, cột trả về, cột sắp xếp giữa repository và file .sql, cùng các chốt chặn G2a (chỉ thêm dòng), G3, G7
// và BR-05a, BR-53. (Hành vi thật của SP kiểm ở tests/db/demandOverride.db.test.ts.)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { DEMAND_OVERRIDE_SORT_COLUMNS } from '../../src/modules/demand-override/ports.js';
import { SqlDemandOverrideRepository, toListRow, toOverrideRow } from '../../src/modules/demand-override/repositories/sql-demand-override.repository.js';

const dir = path.resolve(__dirname, '../../../database/procedures');
const read = (file: string) => readFileSync(path.join(dir, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const list = read('demand-override/usp_DemandOverride_List.sql');
const history = read('demand-override/usp_DemandOverride_History.sql');
const create = read('demand-override/usp_DemandOverride_Create.sql');

type Call = { procedure: string; params: ProcParams };
function recorder(multi: unknown[][] = [[{ TotalItems: 0 }], []]) {
  const calls: Call[] = [];
  const fake = {
    async queryMulti(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return multi;
    },
    async query(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return [{ OverrideID: '501' }];
    },
  } as unknown as ProcedureService;
  return { calls, repo: new SqlDemandOverrideRepository(fake) };
}

const actor = { userId: 3, username: 'plan', ipAddress: '10.0.0.5' };
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('usp_DemandOverride_List khớp repository (AC-VIE-02.1, AC-LOC-03.4)', () => {
  it('khai báo tham số đúng như repository truyền', async () => {
    const declared = declaredParams(list, 'usp_DemandOverride_List');
    expect(declared.map((x) => x[0])).toEqual(['Search', 'FactoryID', 'MaterialID', 'PeriodMonth', 'OnlyUserID', 'SortColumn', 'SortDesc', 'Offset', 'Limit']);
    const { calls, repo } = recorder();
    await repo.list({ search: 'vit', factoryId: 4, periodMonth: '2026-10-01', onlyUserId: 9, sort: 'demandKg', order: 'desc', offset: 20, limit: 10 });
    expect(calls[0].procedure).toBe('usp_DemandOverride_List');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((x) => x[0]));
    expect(calls[0].params).toMatchObject({
      FactoryID: { value: 4 },
      MaterialID: { value: null },
      PeriodMonth: { value: '2026-10-01' },
      OnlyUserID: { value: 9 },
      SortColumn: { value: 'demandKg' },
      SortDesc: { value: true },
      Limit: { value: 10 },
    });
    expect(calls[0].params.PeriodMonth.type).toBe(sql.Date);
  });

  it.each(DEMAND_OVERRIDE_SORT_COLUMNS)('có CASE sắp xếp cho cột %s (khớp DEMAND_OVERRIDE_SORT_COLUMNS)', (column) => {
    expect(list).toContain(`N'${column}'`);
  });

  it('phân trang OFFSET/FETCH, TotalItems đứng đầu, phạm vi nhà máy theo mẫu SP khác, tìm có thoát ký tự', () => {
    expect(list).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(list).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
    expect(list).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = o\.FactoryID/);
    expect(list).toMatch(/REPLACE\(REPLACE\(REPLACE\(REPLACE\(@Search/);
  });

  it('toListRow: ngày thành YYYY-MM-DD, số thành number, NULL giữ NULL ("bỏ sửa tay")', () => {
    expect(
      toListRow({
        OverrideID: '9', FactoryID: 4, FactoryCode: 'HG', FactoryName: null, MaterialID: 9, MaterialCode: 'A1', MaterialName: 'Vitamin A',
        PeriodMonth: d('2026-10-01'), EffectiveDate: d('2026-10-05'), DemandQtyKg: null, Reason: 'Dùng Forecast', CreatedByName: 'plan',
        CreatedAt: new Date('2026-10-05T03:00:00Z'),
      }),
    ).toEqual({
      overrideId: 9, factoryId: 4, factoryCode: 'HG', factoryName: null, materialId: 9, materialCode: 'A1', materialName: 'Vitamin A',
      periodMonth: '2026-10-01', effectiveDate: '2026-10-05', demandKg: null, reason: 'Dùng Forecast', createdByName: 'plan',
      createdAt: '2026-10-05T03:00:00.000Z',
    });
  });
});

describe('usp_DemandOverride_History khớp repository (AC-LOC-03.4; BR-05b)', () => {
  it('khai báo tham số đúng như repository truyền; hai tập kết quả: ngày chốt mới nhất, rồi các dòng', async () => {
    const declared = declaredParams(history, 'usp_DemandOverride_History');
    expect(declared.map((x) => x[0])).toEqual(['FactoryID', 'MaterialID', 'PeriodMonth', 'OnlyUserID']);
    const { calls, repo } = recorder([
      [{ LatestSnapshotDate: d('2026-10-23') }],
      [{ OverrideID: 3, FactoryID: 4, MaterialID: 9, PeriodMonth: d('2026-10-01'), EffectiveDate: d('2026-10-23'), DemandQtyKg: '5000', Reason: 'Tăng ca', CreatedByName: 'plan', CreatedAt: new Date('2026-10-23T01:00:00Z') }],
    ]);
    const h = await repo.history(4, 9, null, '2026-10-01');
    expect(calls[0].procedure).toBe('usp_DemandOverride_History');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((x) => x[0]));
    expect(h.latestSnapshotDate).toBe('2026-10-23');
    expect(h.rows).toEqual([
      { overrideId: 3, factoryId: 4, materialId: 9, periodMonth: '2026-10-01', effectiveDate: '2026-10-23', demandKg: 5000, reason: 'Tăng ca', createdByName: 'plan', createdAt: '2026-10-23T01:00:00.000Z' },
    ]);
    expect(history).toMatch(/SELECT MAX\(SnapshotDate\) AS LatestSnapshotDate FROM dbo\.fact_Inventory_SOH/);
    expect(history).toMatch(/ORDER BY o\.PeriodMonth DESC, o\.EffectiveDate DESC, o\.OverrideID DESC/);
  });

  it('chưa nạp ngày chốt nào → latestSnapshotDate null', async () => {
    expect((await recorder([[{ LatestSnapshotDate: null }], []]).repo.history(4, 9, null)).latestSnapshotDate).toBeNull();
  });

  it('cặp không có → THROW 50404 (trước khi đọc dữ liệu); không chọn "dòng đang áp dụng" trong SQL (G3)', () => {
    const code = noComments(history);
    expect(code).toMatch(/NOT EXISTS \(SELECT 1 FROM dbo\.dim_Factory_Material[\s\S]*THROW 50404/i);
    expect(code).not.toMatch(/ROW_NUMBER|TOP \(1\)|EffectiveDate <=/i);
  });
});

describe('usp_DemandOverride_Create khớp repository (AC-LOC-03.1 → .4; BR-05a, BR-05b, BR-53)', () => {
  it('khai báo tham số đúng như repository truyền, kg là DECIMAL(18,0) có thể NULL, ngày là DATE', async () => {
    const declared = declaredParams(create, 'usp_DemandOverride_Create');
    expect(declared.map((x) => x[0])).toEqual(['FactoryID', 'MaterialID', 'PeriodMonth', 'EffectiveDate', 'DemandQtyKg', 'Reason', 'ActorUserID', 'ActorUsername', 'IpAddress']);
    const { calls, repo } = recorder();
    const id = await repo.create({ factoryId: 4, materialId: 9, periodMonth: '2026-10-01', effectiveDate: '2026-10-23', demandKg: null, reason: 'Dùng Forecast mới' }, actor);
    expect(id).toBe(501);
    expect(calls[0].procedure).toBe('usp_DemandOverride_Create');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((x) => x[0]));
    expect(calls[0].params.PeriodMonth.type).toBe(sql.Date);
    expect(calls[0].params.EffectiveDate.type).toBe(sql.Date);
    expect(calls[0].params.DemandQtyKg.value).toBeNull();
    expect(calls[0].params.ActorUsername.value).toBe('plan');
  });

  it('AC-LOC-03.4: chỉ INSERT vào fact_Demand_Override — không UPDATE, không DELETE ở cả 3 SP (G2a, bảng chỉ thêm dòng)', () => {
    for (const text of [list, history, create]) {
      const code = noComments(text);
      expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    }
    expect(noComments(create).match(/INSERT INTO dbo\.fact_Demand_Override/gi)).toHaveLength(1);
  });

  it('AC-LOC-03.2, AC-LOC-03.3: kg âm → 50400, lý do rỗng → 50400, tháng không phải ngày 1 → 50400, ngày áp dụng ngoài tháng → 50400', () => {
    const code = noComments(create);
    expect(code).toMatch(/@DemandQtyKg IS NOT NULL AND @DemandQtyKg < 0\s+THROW 50400/i);
    expect(code).toMatch(/LEN\(@Reason2\) = 0\s+THROW 50400/i);
    expect(code).toMatch(/DAY\(@PeriodMonth\) <> 1\s+THROW 50400/i);
    expect(code).toMatch(/@EffectiveDate >= DATEADD\(MONTH, 1, @PeriodMonth\)\s+THROW 50400/i);
  });

  it('cặp không có → 50404; cặp, nhà máy, NL ngừng dùng → 50400; khóa UPDLOCK + HOLDLOCK trên dòng cặp', () => {
    const code = noComments(create);
    expect(code).toMatch(/dim_Factory_Material fm WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toMatch(/IF @PairActive IS NULL\s+THROW 50404/i);
    expect(code).toMatch(/IF @PairActive = 0\s+THROW 50400/i);
    expect(code).toMatch(/dim_Factory WHERE FactoryID = @FactoryID AND IsActive = 1/);
    expect(code).toMatch(/dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1/);
  });

  it('ghi nhật ký demand-override.create cùng transaction, Detail JSON {"old":…,"new":…} theo BR-53, bỏ lý do khi quá 1000 ký tự', () => {
    const code = noComments(create);
    expect(code).toMatch(/BEGIN TRANSACTION[\s\S]*INSERT INTO dbo\.fact_Demand_Override[\s\S]*usp_Audit_Write[\s\S]*COMMIT TRANSACTION/i);
    expect(code).toMatch(/usp_Audit_Write[\s\S]*N'demand-override\.create'/i);
    expect(code).toContain(`N'{"old":'`);
    for (const key of ['periodMonth', 'effectiveDate', 'demandQtyKg', 'reason']) expect(code).toContain(`AS ${key}`);
    expect(code).toMatch(/ORDER BY o\.EffectiveDate DESC, o\.OverrideID DESC/); // cùng cách chọn dòng của domain/demandOverride.ts
    expect(code).toMatch(/LEN\(@Detail\) > 1000/);
    expect(code).toMatch(/INCLUDE_NULL_VALUES/); // "bỏ sửa tay" ghi demandQtyKg: null
  });

  it('BEGIN TRY … CATCH có ROLLBACK và THROW; chỉ THROW 50400 / 50404 (G7); không SQL động; không công thức nghiệp vụ (G3)', () => {
    for (const text of [list, history, create]) {
      const code = noComments(text);
      expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
      expect([...code.matchAll(/\bTHROW\s+(\d+)/g)].map((m) => m[1]).every((n) => n === '50400' || n === '50404')).toBe(true);
      expect(code).not.toMatch(/\bEXEC(UTE)?\s*\(|sp_executesql|RAISERROR/i);
      expect(code).not.toMatch(/\/\s*(28|30)\b|\*\s*(28|30)\b|ISNULL\(LeadTimeDays/);
    }
    expect(noComments(create)).toMatch(/BEGIN CATCH\s+IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;\s+THROW;/i);
  });

  it('toOverrideRow: dòng "bỏ" giữ demandKg null', () => {
    expect(
      toOverrideRow({ OverrideID: 1, FactoryID: 4, MaterialID: 9, PeriodMonth: d('2026-10-01'), EffectiveDate: d('2026-10-05'), DemandQtyKg: null, Reason: 'x', CreatedByName: 'u', CreatedAt: new Date('2026-10-05T00:00:00Z') }).demandKg,
    ).toBeNull();
  });
});
