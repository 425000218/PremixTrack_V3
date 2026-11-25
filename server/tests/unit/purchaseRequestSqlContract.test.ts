// Hợp đồng giữa repository F08 và 4 SP usp_PurchaseRequest_* + kiểu dbo.PurchaseRequestLineList, kiểm TĨNH (không cần CSDL): vì SP chưa chạy
// trên SQL Server khi viết, test này bắt lệch tên SP, tên và kiểu tham số, cột trả về, cột sắp xếp giữa repository và file .sql, cùng các chốt
// chặn G3, G7 và BR-27a, BR-53. (Hành vi thật của SP kiểm ở tests/db/purchaseRequest.db.test.ts.)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { REQUEST_SORT_COLUMNS } from '../../src/modules/purchase-request/ports.js';
import { lineTable, SqlPurchaseRequestRepository, toRequestRecord } from '../../src/modules/purchase-request/repositories/sql-purchase-request.repository.js';

const dir = path.resolve(__dirname, '../../../database/procedures');
const read = (file: string) => readFileSync(path.join(dir, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w.]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const list = read('purchase-request/usp_PurchaseRequest_List.sql');
const create = read('purchase-request/usp_PurchaseRequest_Create.sql');
const status = read('purchase-request/usp_PurchaseRequest_ChangeStatus.sql');
const exportSp = read('purchase-request/usp_PurchaseRequest_GetForExport.sql');
const lineType = read('_types/PurchaseRequestLineList.sql');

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
      return [{ RequestID: 77, RequestCode: 'PR261005-001' }];
    },
  } as unknown as ProcedureService;
  return { calls, repo: new SqlPurchaseRequestRepository(fake) };
}
const actor = { userId: 3, username: 'plan', ipAddress: '10.0.0.5' };

describe('usp_PurchaseRequest_List khớp repository (AC-SUP-07)', () => {
  it('khai báo tham số đúng như repository truyền', async () => {
    const declared = declaredParams(list, 'usp_PurchaseRequest_List');
    expect(declared).toEqual([
      ['RequestID', 'INT'], ['Search', 'NVARCHAR'], ['Status', 'NVARCHAR'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['DateFrom', 'DATE'],
      ['DateTo', 'DATE'], ['OnlyUserID', 'INT'], ['SortColumn', 'NVARCHAR'], ['SortDesc', 'BIT'], ['Offset', 'INT'], ['Limit', 'INT'],
    ]);
    const { calls, repo } = recorder();
    await repo.list({ search: 'PR26', status: 'SENT', factoryId: 4, dateFrom: '2026-10-01', dateTo: '2026-10-31', onlyUserId: 9, sort: 'requestedQtyKg', order: 'desc', offset: 20, limit: 10 });
    expect(calls[0].procedure).toBe('usp_PurchaseRequest_List');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params).toMatchObject({
      RequestID: { value: null },
      Status: { value: 'SENT' },
      FactoryID: { value: 4 },
      DateFrom: { value: '2026-10-01' },
      DateTo: { value: '2026-10-31' },
      OnlyUserID: { value: 9 },
      SortColumn: { value: 'requestedQtyKg' },
      SortDesc: { value: true },
      Offset: { value: 20 },
      Limit: { value: 10 },
    });
    expect(calls[0].params.DateFrom.type).toBe(sql.Date);
  });

  it.each(REQUEST_SORT_COLUMNS)('có CASE sắp xếp cho cột %s (khớp REQUEST_SORT_COLUMNS)', (column) => {
    expect(list).toContain(`N'${column}'`);
  });

  it('phân trang OFFSET/FETCH, TotalItems đứng đầu, lọc khoảng ngày và phạm vi nhà máy theo mẫu SP khác', () => {
    expect(list).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(list).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
    expect(list).toMatch(/r\.RequestDate >= @DateFrom/);
    expect(list).toMatch(/r\.RequestDate <= @DateTo/);
    expect(list).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = r\.FactoryID/);
  });

  it('SP chỉ đọc, không tính gợi ý hay công thức (G3)', () => {
    const code = noComments(list);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(code).not.toMatch(/\bINSERT\b(?!\s+INTO\s+#)/i);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
  });

  it('toRequestRecord: ngày thành YYYY-MM-DD, số thành number, NULL giữ NULL', () => {
    const d = (s: string) => new Date(`${s}T00:00:00Z`);
    expect(
      toRequestRecord({
        RequestID: '5', RequestCode: 'PR261005-001', RequestDate: d('2026-10-05'), FactoryID: 4, FactoryCode: 'HG', FactoryName: null, MaterialID: 9,
        MaterialCode: 'A1', MaterialName: 'Vitamin A', SupplierID: null, SupplierCode: null, SupplierName: null, RequestedQtyKg: '1000',
        NeedByDate: d('2026-10-11'), RequestStatus: 'SENT', MatchedPONumber: null, CreatedByName: 'plan', CreatedAt: new Date('2026-10-05T03:00:00Z'),
      }),
    ).toEqual({
      requestId: 5, requestCode: 'PR261005-001', requestDate: '2026-10-05', factoryId: 4, factoryCode: 'HG', factoryName: null, materialId: 9,
      materialCode: 'A1', materialName: 'Vitamin A', supplierId: null, supplierCode: null, supplierName: null, supplierShortName: null, requestedQtyKg: 1000,
      needByDate: '2026-10-11', requestStatus: 'SENT', matchedPoNumber: null, createdByName: 'plan', createdAt: '2026-10-05T03:00:00.000Z',
    });
  });
});

describe('usp_PurchaseRequest_Create khớp repository (AC-SUP-07.2; BR-27, BR-53)', () => {
  it('khai báo tham số đúng như repository truyền; dòng đi bằng TVP dbo.PurchaseRequestLineList', async () => {
    const declared = declaredParams(create, 'usp_PurchaseRequest_Create');
    expect(declared).toEqual([['Lines', 'DBO.PURCHASEREQUESTLINELIST'], ['RequestDate', 'DATE'], ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR']]);
    const { calls, repo } = recorder();
    const created = await repo.create(
      [
        { factoryId: 4, materialId: 9, requestedQtyKg: 1000, supplierId: 7, needByDate: '2026-10-11' },
        { factoryId: 2, materialId: 10, requestedQtyKg: 800, supplierId: null, needByDate: null },
      ],
      '2026-10-05',
      actor,
    );
    expect(created).toEqual([{ requestId: 77, requestCode: 'PR261005-001' }]);
    expect(calls[0].procedure).toBe('usp_PurchaseRequest_Create');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params.Lines.type).toBe(sql.TVP);
    expect(calls[0].params.RequestDate.type).toBe(sql.Date);
    const table = calls[0].params.Lines.value as sql.Table;
    expect([table.schema, table.name]).toEqual(['dbo', 'PurchaseRequestLineList']);
    expect(table.columns.map((c) => c.name)).toEqual(['Seq', 'FactoryID', 'MaterialID', 'SupplierID', 'RequestedQtyKg', 'NeedByDate']);
    expect(table.rows).toEqual([[1, 4, 9, 7, 1000, '2026-10-11'], [2, 2, 10, null, 800, null]]);
  });

  it('cột của TVP trong code khớp CREATE TYPE (tên, thứ tự)', () => {
    const typeColumns = [...noComments(lineType).matchAll(/^\s+(\w+)\s+(?:INT\b|DECIMAL\(18,0\)|DATE\b)/gm)].map((m) => m[1]);
    expect(lineTable([]).columns.map((c) => c.name)).toEqual(typeColumns);
    expect(noComments(lineType)).toMatch(/Seq\s+INT\s+NOT NULL PRIMARY KEY/);
  });

  it('một dòng lỗi → không ghi dòng nào: mọi kiểm 50400 nằm trước INSERT, trong cùng transaction; ROLLBACK ở CATCH', () => {
    const code = noComments(create);
    const begin = code.search(/BEGIN TRANSACTION/i);
    const insert = code.search(/INSERT INTO dbo\.fact_Purchase_Request/i);
    expect(begin).toBeGreaterThan(-1);
    for (const marker of ['RequestedQtyKg <= 0', 'NeedByDate < @RequestDate', 'dim_Factory f', 'dim_Material m', 'dim_Factory_Material fm', 'dim_Supplier s']) {
      const at = code.indexOf(marker);
      expect(at, marker).toBeGreaterThan(begin);
      expect(at, marker).toBeLessThan(insert);
    }
    expect(code).toMatch(/BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW;/i);
    expect(code).toMatch(/SET XACT_ABORT ON/i);
  });

  it('sinh mã duy nhất có khóa: đọc số thứ tự kế tiếp dưới UPDLOCK, HOLDLOCK trước khi INSERT; mã theo định dạng của domain', () => {
    const code = noComments(create);
    const lock = code.search(/fact_Purchase_Request r WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(lock).toBeGreaterThan(code.search(/BEGIN TRANSACTION/i));
    expect(lock).toBeLessThan(code.search(/INSERT INTO dbo\.fact_Purchase_Request/i));
    expect(code).toContain("N'PR' + CONVERT(NVARCHAR(6), @RequestDate, 12) + N'-'");
    expect(code).toMatch(/RIGHT\(N'00' \+ CAST\(n\.No AS NVARCHAR\(10\)\), 3\)/);
    expect(code).toMatch(/TRY_CAST\(SUBSTRING\(r\.RequestCode/);
  });

  it('ngày tạo do ứng dụng truyền (G9): SP không đọc giờ hệ thống làm ngày nghiệp vụ; trạng thái mặc định SENT, không công thức (G3)', () => {
    const code = noComments(create);
    expect(code).not.toMatch(/GETDATE|SYSDATETIME|GETUTCDATE|SYSUTCDATETIME|CURRENT_TIMESTAMP/i);
    expect(code).not.toMatch(/RequestStatus\s*[,)]\s*[\s\S]{0,40}VALUES/i);
    expect(code).not.toMatch(/\/\s*30|\*\s*30|ISNULL\s*\(\s*\w*\.?LeadTimeDays/i);
  });

  it('ghi nhật ký purchase-request.create cùng transaction, Detail JSON {"old":null,"new":…} theo BR-53', () => {
    const code = noComments(create);
    expect(code).toMatch(/usp_Audit_Write[\s\S]*N'purchase-request\.create'/i);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toContain(`N'{"old":null,"new":'`);
    for (const key of ['requestCode', 'requestDate', 'factoryId', 'materialId', 'supplierId', 'requestedQtyKg', 'needByDate', 'requestStatus']) expect(code).toContain(`AS ${key}`);
  });

  it('chỉ lỗi nghiệp vụ THROW 50400 (G7), không RAISERROR', () => {
    const code = noComments(create);
    expect(code).not.toMatch(/RAISERROR/i);
    expect([...code.matchAll(/THROW\s+(\d+)/g)].map((m) => m[1]).filter((n) => n !== '50400')).toEqual([]);
  });
});

describe('usp_PurchaseRequest_ChangeStatus khớp repository (AC-SUP-07.3, AC-SUP-07.4; BR-27, BR-27a, BR-53)', () => {
  it('khai báo tham số đúng như repository truyền', async () => {
    const declared = declaredParams(status, 'usp_PurchaseRequest_ChangeStatus');
    expect(declared.map((d) => d[0])).toEqual(['RequestID', 'NewStatus', 'PONumber', 'ActorUserID', 'ActorUsername', 'IpAddress']);
    const { calls, repo } = recorder();
    await repo.changeStatus(5, 'MATCHED', 'PO-1', actor);
    expect(calls[0].procedure).toBe('usp_PurchaseRequest_ChangeStatus');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params).toMatchObject({ RequestID: { value: 5 }, NewStatus: { value: 'MATCHED' }, PONumber: { value: 'PO-1' }, ActorUsername: { value: 'plan' } });
  });

  it('AC-SUP-07.4: đọc dưới UPDLOCK, HOLDLOCK; không có → 50404; trạng thái cuối → 50409 (báo trước lỗi dữ liệu); MATCHED thiếu PO → 50400', () => {
    const code = noComments(status);
    expect(code).toMatch(/fact_Purchase_Request r WITH \(UPDLOCK, HOLDLOCK\)/i);
    expect(code).toMatch(/IF @OldStatus IS NULL\s+THROW 50404/i);
    expect(code).toMatch(/IF @OldStatus <> N'SENT'\s+THROW 50409/i);
    expect(code).toMatch(/@NewStatus = N'MATCHED' AND @Po IS NULL\s+THROW 50400/i);
    expect(code.search(/THROW 50409/)).toBeLessThan(code.search(/THROW 50400, N'Trạng thái đích/));
    expect(code).not.toMatch(/RAISERROR/i);
  });

  it('ghi nhật ký purchase-request.status cùng transaction, Detail JSON {"old":…,"new":…} theo BR-53', () => {
    const code = noComments(status);
    expect(code).toMatch(/usp_Audit_Write[\s\S]*N'purchase-request\.status'/i);
    expect(code.indexOf('usp_Audit_Write')).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
    expect(code).toContain(`N'{"old":'`);
    expect(code).toContain('AS requestStatus');
    expect(code).toContain('AS matchedPONumber');
    expect(code).toMatch(/BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW;/i);
  });
});

describe('usp_PurchaseRequest_GetForExport khớp repository (AC-08.04)', () => {
  it('khai báo tham số: danh sách id bằng dbo.IdList, phạm vi nhà máy; chỉ đọc', async () => {
    const declared = declaredParams(exportSp, 'usp_PurchaseRequest_GetForExport');
    expect(declared).toEqual([['Ids', 'DBO.IDLIST'], ['OnlyUserID', 'INT']]);
    const { calls, repo } = recorder();
    await repo.getByIds([3, 4], 9);
    expect(calls[0].procedure).toBe('usp_PurchaseRequest_GetForExport');
    expect(Object.keys(calls[0].params)).toEqual(['Ids', 'OnlyUserID']);
    expect(calls[0].params.Ids.type).toBe(sql.TVP);
    expect([(calls[0].params.Ids.value as sql.Table).schema, (calls[0].params.Ids.value as sql.Table).name]).toEqual(['dbo', 'IdList']);
    expect((calls[0].params.Ids.value as sql.Table).rows).toEqual([[3], [4]]);
    const code = noComments(exportSp);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE|INSERT)\b/i);
    expect(code).toMatch(/sys_User_Factory uf[\s\S]*uf\.FactoryID = r\.FactoryID/);
  });
});
