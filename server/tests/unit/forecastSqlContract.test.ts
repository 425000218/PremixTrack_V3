// Hợp đồng tĩnh (không cần CSDL) của SP và bảng "file chốt dự báo" (TASK-du-bao-chot, PR-A; BR-55 → BR-57; US-SUP-11):
// SP chưa chạy trên SQL Server khi viết, nên test này bắt lệch tên, tham số, ràng buộc và quy ước (G3, G7) giữa các file SQL.
// Hành vi thật kiểm ở tests/db/forecastSelection.db.test.ts (chạy sau khi chủ dự án duyệt chạy SQL).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dbDir = path.resolve(__dirname, '../../../database');
const read = (rel: string) => readFileSync(path.join(dbDir, rel), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const proc = (name: string) => noComments(read(`procedures/forecast/${name}.sql`));

function paramsOf(text: string): string[] {
  const head = /CREATE\s+OR\s+ALTER\s+PROCEDURE\s+dbo\.\w+([\s\S]*?)\bAS\b\s*BEGIN/i.exec(text)![1];
  return [...head.matchAll(/@(\w+)\s+[\w]+/g)].map((m) => m[1]);
}

describe('AC-SUP-11.1: usp_Forecast_ListVersions', () => {
  const text = proc('usp_Forecast_ListVersions');
  it('khai báo đúng tham số lọc, tìm, sắp xếp, phân trang', () => {
    expect(paramsOf(text)).toEqual(['PeriodMonth', 'FactoryID', 'Search', 'SortColumn', 'SortDesc', 'Offset', 'Limit']);
  });
  it('trả hai tập (TotalItems rồi các dòng), sắp xếp bằng CASE, phân trang OFFSET/FETCH, không SQL động', () => {
    expect(text).toMatch(/SELECT\s+COUNT\(\*\)\s+AS\s+TotalItems/i);
    expect(text).toMatch(/OFFSET\s+ISNULL\(@Offset,\s*0\)\s+ROWS\s+FETCH\s+NEXT\s+ISNULL\(@Limit,\s*2147483647\)\s+ROWS\s+ONLY/i);
    expect(text).not.toMatch(/\bEXEC(UTE)?\s*\(|sp_executesql/i);
  });
  it('chỉ đọc, không có cột "Đang dùng" hay công thức (G3: nhãn do domain tính)', () => {
    expect(text).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(text).not.toMatch(/Selected|IsUsed|InUse|Đang dùng/i);
    expect(text).toMatch(/GROUP BY d\.PeriodMonth, d\.FactoryID, d\.VersionDate/i);
  });
  it('BEGIN TRY … BEGIN CATCH … THROW', () => expect(text).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i));
});

describe('AC-SUP-11.2: usp_Forecast_SelectFinal', () => {
  const text = proc('usp_Forecast_SelectFinal');
  it('khai báo đúng tham số (version rỗng = về mặc định)', () => {
    expect(paramsOf(text)).toEqual(['PeriodMonth', 'FactoryID', 'VersionDate', 'EffectiveDate', 'Reason', 'ActorUserID', 'ActorUsername', 'IpAddress']);
    expect(read('procedures/forecast/usp_Forecast_SelectFinal.sql')).toMatch(/@VersionDate\s+DATE\s*=\s*NULL/i);
  });
  it('transaction + CATCH rollback rồi THROW; lỗi nghiệp vụ chỉ THROW 50400/50404 (G7)', () => {
    expect(text).toMatch(/BEGIN TRANSACTION[\s\S]*COMMIT TRANSACTION/i);
    expect(text).toMatch(/BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW;/i);
    expect(text).not.toMatch(/RAISERROR/i);
    const codes = [...text.matchAll(/THROW\s+(\d{5})\s*,/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(0);
    for (const c of codes) expect(['50400', '50404']).toContain(c);
  });
  it('AC-SUP-11.5: kiểm tháng ngày 1, ngày hiệu lực trong tháng, version có dòng của nhà máy', () => {
    expect(text).toMatch(/DAY\(@PeriodMonth\)\s*<>\s*1/);
    expect(text).toMatch(/@EffectiveDate\s*>=\s*DATEADD\(MONTH,\s*1,\s*@PeriodMonth\)/);
    expect(text).toMatch(/fact_Demand_Forecast\s+d\s+WITH\s*\(UPDLOCK,\s*HOLDLOCK\)/i);
  });
  it('BR-57: chỉ INSERT vào cfg_Forecast_Selection, ghi nhật ký forecast.select / forecast.reset qua usp_Audit_Write', () => {
    expect(text).toMatch(/INSERT\s+INTO\s+dbo\.cfg_Forecast_Selection/i);
    expect(text).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(text).toMatch(/N'forecast\.reset'/);
    expect(text).toMatch(/N'forecast\.select'/);
    expect(text).toMatch(/EXEC\s+dbo\.usp_Audit_Write/i);
  });
});

describe('AC-SUP-11.1: usp_Forecast_ListSelections', () => {
  const text = proc('usp_Forecast_ListSelections');
  it('chỉ đọc, lọc theo tháng và nhà máy', () => {
    expect(paramsOf(text)).toEqual(['PeriodMonth', 'FactoryID']);
    expect(text).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(text).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
  });
});

describe('AC-SUP-03.4: usp_Forecast_PreviewReplace (Q-077)', () => {
  const text = proc('usp_Forecast_PreviewReplace');
  it('khai báo đúng hai tham số ngày; chỉ đọc, đếm thô theo nhà máy, không công thức (G3)', () => {
    expect(paramsOf(text)).toEqual(['PeriodMonth', 'VersionDate']);
    expect(text).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(text).toMatch(/COUNT\(\*\)\s+AS\s+ExistingRows/i);
    expect(text).toMatch(/GROUP BY d\.FactoryID, f\.FactoryCode/i);
    expect(text).toMatch(/d\.PeriodMonth\s*=\s*@PeriodMonth\s+AND\s+d\.VersionDate\s*=\s*@VersionDate/i);
  });
  it('TRY/CATCH + THROW; lỗi nghiệp vụ chỉ THROW 50400 (G7)', () => {
    expect(text).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
    expect(text).not.toMatch(/RAISERROR/i);
    expect([...text.matchAll(/THROW\s+(\d{5})\s*,/g)].map((m) => m[1])).toEqual(['50400']);
  });
  it('repository truyền đúng tên tham số và đổi cột SQL sang trường API', async () => {
    const { SqlForecastVersionRepository } = await import('../../src/modules/import/repositories/sql-forecast-version.repository.js');
    let seen: { procedure: string; keys: string[] } | null = null;
    const fake = {
      async query(procedure: string, params: Record<string, unknown>) {
        seen = { procedure, keys: Object.keys(params) };
        return [{ FactoryID: 2, FactoryCode: 'BD', ExistingRows: '36' }];
      },
    };
    const rows = await new SqlForecastVersionRepository(fake as never).previewReplace('2026-10-01', '2026-10-20');
    expect(seen).toEqual({ procedure: 'usp_Forecast_PreviewReplace', keys: paramsOf(text) });
    expect(rows).toEqual([{ factoryId: 2, factoryCode: 'BD', existingRows: 36 }]);
  });
});

describe('AC-SUP-03.3: usp_Import_Forecast chỉ xóa nhà máy có trong file (BR-56)', () => {
  const text = noComments(read('procedures/import/usp_Import_Forecast.sql'));
  it('xóa theo (tháng, version, nhà máy trong @Rows) và trả FactoryCount', () => {
    expect(text).toMatch(/AND\s+f\.FactoryID\s+IN\s*\(\s*SELECT\s+r\.FactoryID\s+FROM\s+@Rows\s+r\s*\)/i);
    expect(text).toMatch(/AS\s+FactoryCount/i);
  });
});

describe('cfg_Forecast_Selection: schema và migration 007 khớp nhau, đủ ràng buộc (skill.md mục 4)', () => {
  const block = (text: string) => /CREATE TABLE dbo\.cfg_Forecast_Selection \(([\s\S]*?)\n\s*\);/.exec(text)![1].replace(/\s+/g, ' ');
  const schema = block(noComments(read('schema/PremixTrack_V3_Schema.sql')));
  const migration = block(noComments(read('migrations/007_cfg_Forecast_Selection.sql')));

  it('migration 007 giống đoạn 6.6 của schema', () => expect(migration).toBe(schema));
  it('NOT NULL, PRIMARY KEY, FOREIGN KEY, CHECK, DEFAULT đủ; VersionDate cho NULL (về mặc định)', () => {
    expect(schema).toMatch(/SelectionID INT IDENTITY\(1,1\) NOT NULL/);
    expect(schema).toMatch(/VersionDate DATE NULL/);
    expect(schema).toMatch(/PK_cfg_Forecast_Selection PRIMARY KEY \(SelectionID\)/);
    expect(schema).toMatch(/FK_FcSel_Factory FOREIGN KEY \(FactoryID\) REFERENCES dbo\.dim_Factory\(FactoryID\)/);
    expect(schema).toMatch(/FK_FcSel_User FOREIGN KEY \(SelectedBy\) REFERENCES dbo\.sys_User\(UserID\)/);
    expect(schema).toMatch(/CK_FcSel_Month CHECK \(DAY\(PeriodMonth\) = 1\)/);
    expect(schema).toMatch(/CK_FcSel_Effective CHECK \(EffectiveDate >= PeriodMonth AND EffectiveDate < DATEADD\(MONTH, 1, PeriodMonth\)\)/);
    expect(schema).toMatch(/DF_FcSel_At DEFAULT SYSUTCDATETIME\(\)/);
  });
  it('UNIQUE: không đặt (nhiều dòng cùng ngày hiệu lực, dòng sau thắng — BR-57)', () => expect(schema).not.toMatch(/UNIQUE/));
  it('migration chạy lại được và có TRY/CATCH, transaction', () => {
    const m = noComments(read('migrations/007_cfg_Forecast_Selection.sql'));
    expect(m).toMatch(/IF OBJECT_ID\(N'dbo\.cfg_Forecast_Selection', N'U'\) IS NULL/);
    expect(m).toMatch(/BEGIN TRY[\s\S]*BEGIN TRANSACTION[\s\S]*COMMIT TRANSACTION[\s\S]*BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW;/i);
  });
});

describe('Repository SqlForecastVersionRepository khớp SP (tên SP, tên tham số, tập kết quả)', () => {
  const text = (name: string) => proc(name);
  const calls: { procedure: string; params: Record<string, { value: unknown }> }[] = [];
  const fake = {
    async query(procedure: string, params: Record<string, { value: unknown }> = {}) {
      calls.push({ procedure, params });
      return procedure === 'usp_Forecast_SelectFinal' ? [{ SelectionID: 7 }] : [];
    },
    async queryMulti(procedure: string, params: Record<string, { value: unknown }> = {}) {
      calls.push({ procedure, params });
      return [[{ TotalItems: 0 }], []];
    },
  };

  it('truyền đúng tên tham số của từng SP; SelectFinal trả SelectionID', async () => {
    const { SqlForecastVersionRepository } = await import('../../src/modules/import/repositories/sql-forecast-version.repository.js');
    const repo = new SqlForecastVersionRepository(fake as never);
    await repo.listVersions({ sort: 'periodMonth', order: 'desc', offset: 0, limit: null });
    await repo.listSelections({});
    expect(await repo.latestSnapshotDate()).toBeNull();
    expect(await repo.selectFinal({ periodMonth: '2026-10-01', factoryId: 2, versionDate: null, effectiveDate: '2026-10-25', reason: null }, { userId: 3, username: 'u', ipAddress: null })).toBe(7);

    const byName = Object.fromEntries(calls.map((c) => [c.procedure, Object.keys(c.params)]));
    expect(byName.usp_Forecast_ListVersions).toEqual(paramsOf(text('usp_Forecast_ListVersions')));
    expect(byName.usp_Forecast_ListSelections).toEqual(paramsOf(text('usp_Forecast_ListSelections')));
    expect(byName.usp_Forecast_SelectFinal).toEqual(paramsOf(text('usp_Forecast_SelectFinal')));
    expect(byName.usp_Position_ListSnapshotDates).toEqual([]);
    expect(calls.find((c) => c.procedure === 'usp_Forecast_ListVersions')!.params.Limit.value).toBeNull();
  });
});
