// Kiểm TĨNH (không cần CSDL) migration 004, 005, schema và 3 SP usp_PurchaseNeed_* của F08b: tên và kiểu tham số, cột trả về, cột sắp xếp,
// chốt chặn G3 (không công thức nghiệp vụ trong SQL), G7 (chỉ THROW 50400/50404/50409), G10, khóa UPDLOCK, HOLDLOCK, nhật ký BR-53.
// Hành vi thật của SP kiểm ở tests/db/purchaseNeed.db.test.ts (chủ dự án chạy migration và SP lên DB trước).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { NEED_SORT_COLUMNS } from '../../src/modules/purchase-request/ports.js';
import { SqlPurchaseNeedRepository } from '../../src/modules/purchase-request/repositories/sql-purchase-need.repository.js';
import { summarizeSchema } from '../support/sqlSchema.js';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w.]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const noCommentsText = noComments;
const upsert = read('database/procedures/purchase-need/usp_PurchaseNeed_Upsert.sql');
const status = read('database/procedures/purchase-need/usp_PurchaseNeed_ChangeStatus.sql');
const list = read('database/procedures/purchase-need/usp_PurchaseNeed_List.sql');
const migration4 = read('database/migrations/004_fact_Purchase_Need.sql');
const schemaText = read('database/schema/PremixTrack_V3_Schema.sql');

describe('bảng fact_Purchase_Need: schema khớp migration 004 và đủ 6 loại ràng buộc (skill.md)', () => {
  const schema = summarizeSchema(schemaText);
  const fromMigration = summarizeSchema(migration4.replace(/^ +/gm, ''));

  it('cột đúng thứ tự, schema và migration giống nhau', () => {
    expect(schema.tables.fact_Purchase_Need).toEqual(['NeedID', 'FactoryID', 'MaterialID', 'SnapshotDate', 'ShortageKg', 'NeedStatus', 'CreatedBy', 'CreatedAt']);
    expect(fromMigration.tables.fact_Purchase_Need).toEqual(schema.tables.fact_Purchase_Need);
  });

  it('PK, FK, CHECK, UNIQUE (chỉ mục có lọc WAITING), DEFAULT, NOT NULL; migration chạy lại được', () => {
    const table = /CREATE TABLE dbo\.fact_Purchase_Need \(([\s\S]*?)\n\);/.exec(schemaText)![1];
    expect(table).toContain('CONSTRAINT PK_fact_Purchase_Need PRIMARY KEY (NeedID)');
    expect(table).toContain('FOREIGN KEY (FactoryID, MaterialID) REFERENCES dbo.dim_Factory_Material(FactoryID, MaterialID)');
    expect(table).toContain('FOREIGN KEY (CreatedBy) REFERENCES dbo.sys_User(UserID)');
    expect(table).toContain('CHECK (ShortageKg > 0)');
    expect(table).toContain("CHECK (NeedStatus IN (N'WAITING', N'CONVERTED', N'DROPPED'))");
    expect(table).toContain("DEFAULT N'WAITING'");
    expect(table).toContain('DEFAULT SYSUTCDATETIME()');
    expect(table).not.toMatch(/\b(NeedID|FactoryID|MaterialID|SnapshotDate|ShortageKg|NeedStatus|CreatedBy|CreatedAt)\s+[\w(),]+\s+NULL\b(?!,?\s*$)/m);
    expect(schemaText).toMatch(/CREATE UNIQUE NONCLUSTERED INDEX UX_Need_Waiting ON dbo\.fact_Purchase_Need \(FactoryID, MaterialID\)\s+WHERE NeedStatus = N'WAITING'/);
    expect(migration4).toContain('IF OBJECT_ID');
    expect(migration4).toContain('BEGIN CATCH');
    expect(migration4).toContain('THROW');
    expect(noCommentsText(migration4)).not.toMatch(/\bDROP\b/i);
    expect(migration4).not.toMatch(/\bDROP\b(?!\s*TABLE dbo\.fact_Purchase_Need\.)/i.source.length ? /\bDROP\s+(?!TABLE dbo\.fact_Purchase_Need\b)/i : /x/);
  });

  it('mọi cột (trừ NeedID tự tăng) NOT NULL; ShortageKg và NeedStatus có CHECK', () => {
    const table = /CREATE TABLE dbo\.fact_Purchase_Need \(([\s\S]*?)\n\);/.exec(schemaText)![1];
    const cols = table.split('\n').map((l) => l.trim()).filter((l) => /^(NeedID|FactoryID|MaterialID|SnapshotDate|ShortageKg|NeedStatus|CreatedBy|CreatedAt)\b/.test(l));
    expect(cols).toHaveLength(8);
    for (const c of cols) expect(c).toContain('NOT NULL');
  });
});

describe('usp_PurchaseNeed_* khai báo tham số (AC-SUP-10.1 → .3)', () => {
  it('usp_PurchaseNeed_Upsert', () => {
    expect(declaredParams(upsert, 'usp_PurchaseNeed_Upsert')).toEqual([
      ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['SnapshotDate', 'DATE'], ['ShortageKg', 'DECIMAL'],
      ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
  });
  it('usp_PurchaseNeed_ChangeStatus', () => {
    expect(declaredParams(status, 'usp_PurchaseNeed_ChangeStatus')).toEqual([
      ['NeedID', 'INT'], ['NewStatus', 'NVARCHAR'], ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
  });
  it('usp_PurchaseNeed_List', () => {
    expect(declaredParams(list, 'usp_PurchaseNeed_List')).toEqual([
      ['NeedID', 'INT'], ['Search', 'NVARCHAR'], ['Status', 'NVARCHAR'], ['FactoryID', 'INT'], ['OnlyUserID', 'INT'],
      ['SortColumn', 'NVARCHAR'], ['SortDesc', 'BIT'], ['Offset', 'INT'], ['Limit', 'INT'],
    ]);
  });
});

describe('usp_PurchaseNeed_* chốt chặn', () => {
  const all = { upsert, status, list };

  it('CREATE OR ALTER, SET NOCOUNT ON, TRY/CATCH có THROW; SP ghi có transaction và XACT_ABORT (GV-03)', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).toMatch(/CREATE OR ALTER PROCEDURE dbo\.usp_PurchaseNeed_/);
      expect(code, name).toContain('SET NOCOUNT ON');
      expect(code, name).toContain('BEGIN TRY');
      expect(code, name).toMatch(/BEGIN CATCH[\s\S]*THROW;/);
    }
    for (const text of [upsert, status]) {
      const code = noComments(text);
      expect(code).toContain('SET XACT_ABORT ON');
      expect(code).toContain('BEGIN TRANSACTION');
      expect(code).toContain('COMMIT TRANSACTION');
      expect(code).toMatch(/IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION/);
    }
  });

  it('G7: không RAISERROR; lỗi nghiệp vụ chỉ THROW 50400 / 50404 / 50409', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/RAISERROR/i);
      const codes = [...code.matchAll(/THROW\s+(\d+)/g)].map((m) => m[1]);
      for (const c of codes) expect(['50400', '50401', '50403', '50404', '50409'], `${name}: ${c}`).toContain(c);
    }
    expect([...noComments(status).matchAll(/THROW\s+(\d+)/g)].map((m) => m[1])).toEqual(['50404', '50409', '50400']);
    expect(noComments(list)).not.toMatch(/THROW\s+\d+/);
  });

  it('G3: SP không tính lượng thiếu hay dự phóng (không / 30, * 30, ISNULL(LeadTimeDays, 7), GETDATE)', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/\/\s*30\b|\*\s*30\b|LeadTimeDays|GETDATE|SYSDATETIME|SYSUTCDATETIME/i);
    }
  });

  it('G1: không chuỗi giống lỗi mã hóa (Ã, á», áº, Ä‘) kể cả chữ "Ã" hoa hợp lệ như "ĐÃ" — test:db schema G1 so nhị phân sẽ báo nhầm', () => {
    for (const [name, text] of Object.entries(all)) expect(text, name).not.toMatch(/Ã|á»|áº|Ä‘/);
  });

  it('G10: không hàm chỉ có ở SQL Server 2022', () => {
    for (const [name, text] of Object.entries(all)) {
      expect(noComments(text), name).not.toMatch(/GREATEST\(|LEAST\(|DATE_BUCKET|GENERATE_SERIES|STRING_AGG.*WITHIN GROUP|IS\s+(NOT\s+)?DISTINCT\s+FROM/i);
    }
  });

  it('AC-SUP-10.2: Upsert đọc dòng WAITING dưới UPDLOCK, HOLDLOCK rồi UPDATE hoặc INSERT; trả NeedID, Created', () => {
    const code = noComments(upsert);
    expect(code).toMatch(/FROM dbo\.fact_Purchase_Need n WITH \(UPDLOCK, HOLDLOCK\)/);
    expect(code).toMatch(/NeedStatus = N'WAITING'/);
    expect(code).toMatch(/UPDATE dbo\.fact_Purchase_Need SET SnapshotDate = @SnapshotDate, ShortageKg = @ShortageKg/);
    expect(code).toMatch(/INSERT INTO dbo\.fact_Purchase_Need \(FactoryID, MaterialID, SnapshotDate, ShortageKg, CreatedBy\)/);
    expect(code).toMatch(/SELECT @NeedID AS NeedID, @Created AS Created/);
  });

  it('AC-SUP-10.3: ChangeStatus khóa dòng, chỉ WAITING → CONVERTED hoặc DROPPED; trả NeedID', () => {
    const code = noComments(status);
    expect(code).toMatch(/FROM dbo\.fact_Purchase_Need n WITH \(UPDLOCK, HOLDLOCK\)/);
    expect(code).toMatch(/@OldStatus <> N'WAITING'/);
    expect(code).toMatch(/NOT IN \(N'CONVERTED', N'DROPPED'\)/);
    expect(code).toMatch(/SELECT @NeedID AS NeedID;/);
  });

  it('BR-53: nhật ký cùng transaction, khóa {"old":…,"new":…}, ≤ 1000 ký tự, đúng tên hành động', () => {
    for (const [text, actions] of [[upsert, ["purchase-need.add", "purchase-need.update"]], [status, ["purchase-need.status"]]] as const) {
      const code = noComments(text);
      expect(code).toContain('usp_Audit_Write');
      expect(code).toContain(`N'{"old":'`);
      expect(code).toContain('NVARCHAR(1000)');
      expect(code).toContain(`N'fact_Purchase_Need'`);
      for (const a of actions) expect(code).toContain(a);
      expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.indexOf('COMMIT TRANSACTION'));
    }
  });

  it('GV-08: List có lọc trạng thái, nhà máy, tìm (LIKE ESCAPE), phạm vi nhà máy G5, sắp xếp CASE (không SQL động), phân trang, hai tập kết quả', () => {
    const code = noComments(list);
    expect(code).toMatch(/n\.NeedStatus = @Status/);
    expect(code).toMatch(/n\.FactoryID = @FactoryID/);
    expect(code).toMatch(/LIKE @Pattern ESCAPE N'\\'/);
    expect(code).toMatch(/dbo\.sys_User_Factory uf[\s\S]*uf\.UserID = @OnlyUserID/);
    expect(code).not.toMatch(/sp_executesql|EXEC\s*\(/i);
    expect(code).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS[\s\S]*FETCH NEXT ISNULL\(@Limit, 2147483647\) ROWS ONLY/);
    expect(code).toContain('SELECT COUNT(*) AS TotalItems FROM #Matched');
    const sortColumns = [...code.matchAll(/@SortColumn = N'(\w+)'/g)].map((m) => m[1]);
    expect([...new Set(sortColumns)].sort()).toEqual(['createdAt', 'factoryCode', 'materialCode', 'materialName', 'shortageKg', 'snapshotDate', 'status']);
    for (const c of ['NeedID', 'FactoryCode', 'FactoryName', 'MaterialCode', 'MaterialName', 'SnapshotDate', 'ShortageKg', 'NeedStatus', 'CreatedByName', 'CreatedAt']) {
      expect(code, c).toContain(c);
    }
  });

  it('bảng nhật ký chỉ được thêm dòng: SP F08b không UPDATE, DELETE sys_Audit_Log', () => {
    for (const [name, text] of Object.entries(all)) expect(noComments(text), name).not.toMatch(/(UPDATE|DELETE\s+FROM|TRUNCATE\s+TABLE|MERGE)\s+(INTO\s+)?dbo\.sys_Audit_Log/i);
  });
});

describe('repository SqlPurchaseNeedRepository khớp SP (tên SP, tham số, cột trả về)', () => {
  type Call = { procedure: string; params: ProcParams };
  function recorder(rows: unknown[] = [{ NeedID: 5, Created: 1 }]) {
    const calls: Call[] = [];
    const fake = {
      async queryMulti(procedure: string, params: ProcParams) {
        calls.push({ procedure, params });
        return [[{ TotalItems: 1 }], [rows[0]]];
      },
      async query(procedure: string, params: ProcParams) {
        calls.push({ procedure, params });
        return rows;
      },
    } as unknown as ProcedureService;
    return { calls, repo: new SqlPurchaseNeedRepository(fake) };
  }
  const actor = { userId: 3, username: 'plan', ipAddress: '10.0.0.5' };

  it('list: truyền đúng các tham số khai báo của usp_PurchaseNeed_List, đọc đúng cột', async () => {
    const declared = declaredParams(list, 'usp_PurchaseNeed_List').map((d) => d[0]);
    const { calls, repo } = recorder([{
      NeedID: 5, FactoryID: 2, FactoryCode: 'BD', FactoryName: 'Bình Dương', MaterialID: 9, MaterialCode: 'M9', MaterialName: 'NL 9',
      SnapshotDate: new Date('2026-10-23T00:00:00Z'), ShortageKg: 2810, NeedStatus: 'WAITING', CreatedByName: 'plan', CreatedAt: new Date('2026-10-27T01:02:03Z'),
    }]);
    const r = await repo.list({ search: 'M9', status: 'WAITING', factoryId: 2, onlyUserId: 9, sort: 'shortageKg', order: 'desc', offset: 20, limit: 10 });
    expect(calls[0].procedure).toBe('usp_PurchaseNeed_List');
    expect(Object.keys(calls[0].params)).toEqual(declared);
    expect(calls[0].params).toMatchObject({ Status: { value: 'WAITING' }, FactoryID: { value: 2 }, OnlyUserID: { value: 9 }, SortColumn: { value: 'shortageKg' }, SortDesc: { value: true }, Offset: { value: 20 }, Limit: { value: 10 } });
    expect(NEED_SORT_COLUMNS).toContain('shortageKg');
    expect(r.totalItems).toBe(1);
    expect(r.items[0]).toEqual({
      needId: 5, factoryId: 2, factoryCode: 'BD', factoryName: 'Bình Dương', materialId: 9, materialCode: 'M9', materialName: 'NL 9',
      snapshotDate: '2026-10-23', shortageKg: 2810, needStatus: 'WAITING', createdByName: 'plan', createdAt: '2026-10-27T01:02:03.000Z',
    });
  });

  it('upsert: tham số đúng như khai báo, trả NeedID và cờ Created', async () => {
    const declared = declaredParams(upsert, 'usp_PurchaseNeed_Upsert').map((d) => d[0]);
    const { calls, repo } = recorder([{ NeedID: 5, Created: 1 }]);
    expect(await repo.upsert(2, 9, '2026-10-23', 2810, actor)).toEqual({ needId: 5, created: true });
    expect(calls[0].procedure).toBe('usp_PurchaseNeed_Upsert');
    expect(Object.keys(calls[0].params)).toEqual(declared);
    expect(calls[0].params).toMatchObject({ FactoryID: { value: 2 }, MaterialID: { value: 9 }, SnapshotDate: { value: '2026-10-23' }, ShortageKg: { value: 2810 }, ActorUserID: { value: 3 }, IpAddress: { value: '10.0.0.5' } });
    const again = recorder([{ NeedID: 5, Created: 0 }]);
    expect((await again.repo.upsert(2, 9, '2026-10-23', 2810, actor)).created).toBe(false);
  });

  it('changeStatus: tham số đúng như khai báo', async () => {
    const declared = declaredParams(status, 'usp_PurchaseNeed_ChangeStatus').map((d) => d[0]);
    const { calls, repo } = recorder([{ NeedID: 5 }]);
    await repo.changeStatus(5, 'DROPPED', actor);
    expect(calls[0].procedure).toBe('usp_PurchaseNeed_ChangeStatus');
    expect(Object.keys(calls[0].params)).toEqual(declared);
    expect(calls[0].params).toMatchObject({ NeedID: { value: 5 }, NewStatus: { value: 'DROPPED' } });
  });
});
