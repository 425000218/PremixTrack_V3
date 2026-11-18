// Hợp đồng TĨNH (không cần CSDL) của F09 Đề nghị điều chuyển ở tầng CSDL (TASK-TR-DB): 6 SP usp_TransferRequest_*, migration 009 và đoạn schema
// khớp nhau, SP chỉ trả dữ liệu thô và chỉ ném 504xx (G3, G7), không dùng hàm SQL Server 2022 (G10, do sqlGuards.test.ts quét thêm).
// Vì SP chưa chạy trên SQL Server khi viết, test này bắt lệch tên SP, tên và kiểu tham số, cột trả về, cột sắp xếp, thứ tự kiểm lỗi.
// Hành vi thật của SP kiểm ở tests/db/transferRequest.db.test.ts (NOT_RUN tới khi chủ dự án chạy migration 009 và các SP).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summarizeSchema } from '../support/sqlSchema.js';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w.]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const dir = 'database/procedures/transfer-request/';
const files = {
  suggest: read(`${dir}usp_TransferRequest_LoadSuggestionData.sql`),
  create: read(`${dir}usp_TransferRequest_Create.sql`),
  list: read(`${dir}usp_TransferRequest_List.sql`),
  candidates: read(`${dir}usp_TransferRequest_ListMatchCandidates.sql`),
  status: read(`${dir}usp_TransferRequest_ChangeStatus.sql`),
  exportSp: read(`${dir}usp_TransferRequest_GetForExport.sql`),
};
const all = Object.entries(files);
const migration = read('database/migrations/009_transfer_request.sql');
const migrationFiles = readdirSync(path.join(root, 'database/migrations'));
const schema = read('database/schema/PremixTrack_V3_Schema.sql');

/** Phần khai báo bảng fact_Transfer_Request trong một file (schema hoặc migration). */
const tableBlock = (sql: string) => /CREATE\s+TABLE\s+dbo\.fact_Transfer_Request\s*\(([\s\S]*?)\n\s*\);/.exec(sql)![1];
const constraintNames = (block: string) => [...block.matchAll(/CONSTRAINT\s+(\w+)/g)].map((m) => m[1]).sort();

describe('6 SP của F09 có mặt, đúng quy ước (AC-SUP-13.3)', () => {
  it('đúng 6 file, mỗi file một SP trùng tên file, có TRY/CATCH/THROW, không RAISERROR, không GETDATE, không hàm 2022', () => {
    const names = ['LoadSuggestionData', 'Create', 'List', 'ListMatchCandidates', 'ChangeStatus', 'GetForExport'];
    expect(all.map(([k]) => k).sort()).toEqual(['candidates', 'create', 'exportSp', 'list', 'status', 'suggest']);
    for (const n of names) {
      const text = Object.values(files).find((t) => new RegExp(`PROCEDURE\\s+dbo\\.usp_TransferRequest_${n}\\b`, 'i').test(t));
      expect(text, n).toBeDefined();
      const code = noComments(text!);
      expect(code, n).toMatch(/BEGIN\s+TRY/i);
      expect(code, n).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
      expect(code, n).not.toMatch(/RAISERROR|GETDATE\s*\(|GREATEST\s*\(|LEAST\s*\(|DATETRUNC\s*\(/i);
    }
  });

  it('SP ghi (Create, ChangeStatus): SET XACT_ABORT ON, transaction, ROLLBACK khi lỗi, nhật ký usp_Audit_Write cùng transaction trước COMMIT (BR-53)', () => {
    for (const [name, text] of [['create', files.create], ['status', files.status]] as const) {
      const code = noComments(text);
      expect(code, name).toMatch(/SET XACT_ABORT ON/i);
      expect(code, name).toMatch(/BEGIN TRANSACTION/i);
      expect(code, name).toMatch(/IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION/i);
      expect(code.indexOf('usp_Audit_Write'), name).toBeGreaterThan(0);
      expect(code.indexOf('usp_Audit_Write'), name).toBeLessThan(code.search(/COMMIT TRANSACTION/i));
      expect(code, name).toContain(`N'{"old":`);
    }
    expect(noComments(files.create)).toContain(`N'transfer-request.create'`);
    expect(noComments(files.status)).toContain(`N'transfer-request.status'`);
  });

  it('SP đọc (LoadSuggestionData, List, ListMatchCandidates, GetForExport): không INSERT / UPDATE / DELETE / MERGE / TRUNCATE bảng thật, không transaction', () => {
    for (const [name, text] of [['suggest', files.suggest], ['list', files.list], ['candidates', files.candidates], ['exportSp', files.exportSp]] as const) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
      expect(code, name).not.toMatch(/INSERT\s+INTO\s+dbo\./i);
      expect(code, name).not.toMatch(/BEGIN\s+TRANSACTION/i);
    }
  });

  it('G3: không công thức nghiệp vụ trong SQL — không nhân chia ngưỡng với tiêu hao, không min / max nghiệp vụ, không đọc ngưỡng hay tiêu hao', () => {
    for (const [name, text] of all) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/\/\s*30\b|\*\s*30\b|\/\s*28\b|LeadTimeDays|WarningDays|CriticalDays|OverstockDays|WipIssueQtyKg|TransferLeadDays/i);
      expect(code, name).not.toMatch(/\bMIN\s*\(\s*(?:@|r\.RequestedQtyKg|s\.SohQtyKg)|\bCASE\s+WHEN\s+@RequestedQtyKg\s*>/i);
    }
  });

  it('G7: chỉ THROW 50400 / 50404 / 50409; Create có 50400 và 50409 (Q-120), LoadSuggestionData có 50400, 50404, ChangeStatus có cả ba, ListMatchCandidates có 50404', () => {
    const used = (text: string) => [...new Set([...noComments(text).matchAll(/THROW\s+(\d+)/gi)].map((m) => m[1]))].sort();
    expect(used(files.create)).toEqual(['50400', '50409']);
    expect(used(files.suggest)).toEqual(['50400', '50404']);
    expect(used(files.status)).toEqual(['50400', '50404', '50409']);
    expect(used(files.candidates)).toEqual(['50404']);
    expect(used(files.list)).toEqual([]);
    expect(used(files.exportSp)).toEqual([]);
  });
});

describe('usp_TransferRequest_LoadSuggestionData (AC-SUP-13.1, AC-SUP-13.2, BR-60, BR-61, BR-62)', () => {
  it('tham số @SnapshotDate DATE, @MaterialID INT; trả 3 tập theo thứ tự Pairs, SentOut, SentIn', () => {
    expect(declaredParams(files.suggest, 'usp_TransferRequest_LoadSuggestionData')).toEqual([['SnapshotDate', 'DATE'], ['MaterialID', 'INT']]);
    const code = noComments(files.suggest);
    const sets = [...code.matchAll(/^\s*SELECT\b[\s\S]*?;/gm)].map((m) => m[0]);
    expect(sets).toHaveLength(3);
    expect(sets[0]).toMatch(/FROM dbo\.dim_Factory_Material fm/);
    expect(sets[0]).toMatch(/fm\.IsTracked = 1 AND fm\.IsActive = 1/);
    expect(sets[0]).toMatch(/s\.SohQtyKg/);
    expect(sets[0]).toMatch(/LEFT JOIN dbo\.fact_Inventory_SOH s/); // không có dòng On Hand → NULL (BR-15c)
    expect(sets[1]).toMatch(/r\.FromFactoryID AS FactoryID, SUM\(r\.RequestedQtyKg\) AS SentQtyKg/);
    expect(sets[1]).toMatch(/r\.RequestStatus = N'SENT'/);
    expect(sets[1]).toMatch(/GROUP BY r\.FromFactoryID/);
    expect(sets[2]).toMatch(/r\.ToFactoryID AS FactoryID, SUM\(r\.RequestedQtyKg\) AS SentQtyKg/);
    expect(sets[2]).toMatch(/r\.RequestStatus = N'SENT'/);
    expect(sets[2]).toMatch(/GROUP BY r\.ToFactoryID/);
  });

  it('không chép lại dữ liệu vị thế: dùng usp_Position_LoadSnapshot (không đọc Movement, PO, Block, Transit ở đây)', () => {
    const code = noComments(files.suggest);
    expect(code).not.toMatch(/fact_Inventory_Movement|fact_PO_Pending|fact_Inventory_Block|fact_Internal_Transfer|fact_Demand_/i);
    expect(files.suggest).toContain('usp_Position_LoadSnapshot');
  });
});

describe('usp_TransferRequest_Create (AC-SUP-13.3, AC-SUP-13.4, BR-63, BR-64)', () => {
  it('tham số khớp thứ tự dự kiến của repository TR-API; kiểu đúng cột', () => {
    expect(declaredParams(files.create, 'usp_TransferRequest_Create')).toEqual([
      ['RequestDate', 'DATE'], ['FromFactoryID', 'INT'], ['ToFactoryID', 'INT'], ['MaterialID', 'INT'], ['RequestedQtyKg', 'DECIMAL'], ['NeedByDate', 'DATE'],
      ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
      ['ExpectedSentOutKg', 'DECIMAL'], ['AuditContext', 'NVARCHAR'],
    ]);
  });

  it('AC-SUP-15.25: hai tham số mới nằm cuối, đều mặc định NULL nên API đang chạy gọi kiểu cũ không đổi; không cần migration (Q-120)', () => {
    const code = noComments(files.create);
    expect(code).toMatch(/@IpAddress\s+NVARCHAR\(45\) = NULL,\s+@ExpectedSentOutKg\s+DECIMAL\(18,0\) = NULL,\s+@AuditContext\s+NVARCHAR\(400\) = NULL\s+AS\b/);
    expect(code).toMatch(/IF @ExpectedSentOutKg IS NOT NULL\s+BEGIN/); // không truyền thì bỏ qua toàn bộ phần kiểm giữ chỗ
    expect(code).toMatch(/CASE WHEN @AuditContext IS NULL THEN N'' ELSE N',"context":' \+ @AuditContext END/); // không truyền thì Detail giữ nguyên dạng cũ
    expect(migrationFiles.filter((f) => /chuyen_hang|manual_transfer/i.test(f))).toEqual([]);
  });

  it('AC-SUP-15.12: đọc lại tổng SENT đi của đúng cặp dưới UPDLOCK, HOLDLOCK trong transaction, lệch thì THROW 50409 trước khi INSERT (Q-120)', () => {
    const code = noComments(files.create);
    const guard = /DECLARE @CurrentSentOutKg[\s\S]*?THROW 50409/.exec(code)?.[0] ?? '';
    expect(guard).toMatch(/SUM\(r\.RequestedQtyKg\)/);
    expect(guard).toMatch(/fact_Transfer_Request r WITH \(UPDLOCK, HOLDLOCK\)/);
    expect(guard).toMatch(/r\.FromFactoryID = @FromFactoryID AND r\.MaterialID = @MaterialID AND r\.RequestStatus = N'SENT'/);
    expect(guard).toMatch(/@CurrentSentOutKg <> @ExpectedSentOutKg/);
    expect(code.search(/BEGIN TRANSACTION/i)).toBeLessThan(code.indexOf('DECLARE @CurrentSentOutKg'));
    expect(code.indexOf('THROW 50409')).toBeLessThan(code.search(/INSERT INTO dbo\.fact_Transfer_Request/));
  });

  it('AC-SUP-15.12: mọi lần tạo lấy khóa số thứ tự trước khóa giữ chỗ để không khóa chết với lần gọi kiểu cũ', () => {
    const code = noComments(files.create);
    expect(code.indexOf('DECLARE @MaxSeq')).toBeGreaterThan(0);
    expect(code.indexOf('DECLARE @MaxSeq')).toBeLessThan(code.indexOf('DECLARE @CurrentSentOutKg'));
  });

  it('AC-SUP-15.25: SP không tính trần hay mức giữ, không đọc tồn hay ngưỡng, chỉ so hai tổng thô (G3)', () => {
    const code = noComments(files.create);
    expect(code).not.toMatch(/fact_Inventory_SOH|fact_Internal_Transfer|WarningDays|TransferLeadDays|DailyKg|PlannedShipDate/i);
    expect(code).not.toMatch(/@ExpectedSentOutKg\s*[-+*/]|@CurrentSentOutKg\s*[-+*/]|@RequestedQtyKg\s*[-+*/]/);
  });

  it('AC-SUP-15.9: ngữ cảnh nhật ký phải là đối tượng JSON, kiểm trước transaction, ghi vào Detail trước COMMIT; không dùng ISJSON hai tham số (G10)', () => {
    const code = noComments(files.create);
    expect(code).toMatch(/ISJSON\(@AuditContext\) = 0 OR LEFT\(LTRIM\(@AuditContext\), 1\) <> N'\{'/);
    expect(code.indexOf('ISJSON(@AuditContext)')).toBeLessThan(code.search(/BEGIN TRANSACTION/i));
    expect(code.indexOf('@AuditContext END')).toBeLessThan(code.indexOf('usp_Audit_Write'));
    expect(code).not.toMatch(/ISJSON\s*\([^)]*,/i);
  });

  it('AC-SUP-13.3: mã TR + yyMMdd + - + số thứ tự (≥ 3 chữ số) đọc dưới khóa UPDLOCK, HOLDLOCK trên đúng tiền tố ngày; ngày tạo do app truyền (G9)', () => {
    const code = noComments(files.create);
    expect(code).toMatch(/N'TR' \+ CONVERT\(NVARCHAR\(6\), @RequestDate, 12\) \+ N'-'/);
    expect(code).toMatch(/fact_Transfer_Request r WITH \(UPDLOCK, HOLDLOCK\)[\s\S]*RequestCode LIKE @Prefix \+ N'%'/);
    expect(code).toMatch(/RIGHT\(N'00' \+ CAST\(@No AS NVARCHAR\(10\)\), 3\)/);
    expect(code).toMatch(/INSERT INTO dbo\.fact_Transfer_Request/);
    expect(code).not.toMatch(/SYSDATETIME|GETUTCDATE|CAST\(GETDATE/i); // CreatedAt dùng DEFAULT của bảng
  });

  it('AC-SUP-13.4: kiểm kg > 0, ngày cần ≥ ngày tạo, hai nhà máy khác nhau, nhà máy và NL còn dùng, CẢ HAI cặp đang theo dõi — trước khi INSERT', () => {
    const code = noComments(files.create);
    expect(code).toMatch(/@RequestedQtyKg <= 0/);
    expect(code).toMatch(/@NeedByDate < @RequestDate/);
    expect(code).toMatch(/@FromFactoryID = @ToFactoryID/);
    expect(code).toMatch(/dim_Factory WHERE FactoryID IN \(@FromFactoryID, @ToFactoryID\) AND IsActive = 1/);
    expect(code).toMatch(/dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1/);
    expect(code).toMatch(/FactoryID = @FromFactoryID AND MaterialID = @MaterialID AND IsTracked = 1 AND IsActive = 1/);
    expect(code).toMatch(/FactoryID = @ToFactoryID AND MaterialID = @MaterialID AND IsTracked = 1 AND IsActive = 1/);
    const lastThrow = code.lastIndexOf('THROW 50400');
    expect(lastThrow).toBeGreaterThan(0);
    expect(lastThrow).toBeLessThan(code.search(/INSERT INTO dbo\.fact_Transfer_Request/));
    // Lượng dư (BR-60) do Service tính bằng domain: SP không đọc tồn, không so kg với dư (G3).
    expect(code).not.toMatch(/fact_Inventory_SOH|SohQtyKg|dư/i);
  });
});

describe('usp_TransferRequest_List (AC-SUP-13.9, AC-SUP-13.10)', () => {
  const SORT = ['requestCode', 'requestDate', 'fromFactoryCode', 'toFactoryCode', 'materialCode', 'materialName', 'requestedQtyKg', 'needByDate', 'status', 'matchedTransferNumber', 'createdAt'];

  it('tham số: lọc, tìm, phạm vi, sắp xếp, phân trang', () => {
    expect(declaredParams(files.list, 'usp_TransferRequest_List')).toEqual([
      ['TransferRequestID', 'INT'], ['Search', 'NVARCHAR'], ['Status', 'NVARCHAR'], ['FromFactoryID', 'INT'], ['ToFactoryID', 'INT'], ['FactoryID', 'INT'],
      ['MaterialID', 'INT'], ['DateFrom', 'DATE'], ['DateTo', 'DATE'], ['OnlyUserID', 'INT'], ['SortColumn', 'NVARCHAR'], ['SortDesc', 'BIT'], ['Offset', 'INT'], ['Limit', 'INT'],
    ]);
  });

  it.each(SORT)('có CASE sắp xếp tăng và giảm cho cột %s', (column) => {
    expect(files.list).toContain(`@SortColumn = N'${column}'`);
    expect(files.list).toMatch(new RegExp(`@SortDesc = 0 AND @SortColumn = N'${column}'`));
    expect(files.list).toMatch(new RegExp(`@SortDesc = 1 AND @SortColumn = N'${column}'`));
  });

  it('@SortColumn đủ dài cho tên cột dài nhất; phân trang OFFSET/FETCH (Tất cả khi @Limit NULL); TotalItems đứng đầu', () => {
    const longest = Math.max(...SORT.map((c) => c.length));
    const width = Number(/@SortColumn\s+NVARCHAR\((\d+)\)/.exec(noComments(files.list))![1]);
    expect(width).toBeGreaterThanOrEqual(longest);
    expect(files.list).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(files.list).toMatch(/FETCH NEXT ISNULL\(@Limit, 2147483647\) ROWS ONLY/);
    expect(files.list).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
  });

  it('lọc đủ 6 điều kiện + khoảng ngày; "một trong hai bên" cho chi tiết cặp; tìm theo mã đề nghị, số TO, mã NL, tên NL, thoát ký tự LIKE', () => {
    const code = noComments(files.list);
    for (const re of [
      /r\.RequestStatus = @Status/, /r\.FromFactoryID = @FromFactoryID/, /r\.ToFactoryID = @ToFactoryID/, /r\.MaterialID = @MaterialID/,
      /r\.FromFactoryID = @FactoryID OR r\.ToFactoryID = @FactoryID/, /r\.RequestDate >= @DateFrom/, /r\.RequestDate <= @DateTo/,
      /r\.RequestCode\s+LIKE @Pattern ESCAPE N'\\'/, /r\.MatchedTransferNumber LIKE @Pattern/, /m\.MaterialCode\s+LIKE @Pattern/, /m\.MaterialName\s+LIKE @Pattern/,
    ]) expect(code).toMatch(re);
    expect(code).toMatch(/REPLACE\(REPLACE\(REPLACE\(REPLACE\(@Search/);
  });

  it('AC-SUP-13.10 (BR-66): phạm vi nhà máy ASSIGNED — bên cho HOẶC bên nhận thuộc nhà máy gán', () => {
    for (const text of [files.list, files.exportSp]) {
      expect(noComments(text)).toMatch(/sys_User_Factory uf[\s\S]*uf\.UserID = @OnlyUserID[\s\S]*uf\.FactoryID = r\.FromFactoryID OR uf\.FactoryID = r\.ToFactoryID/);
    }
  });

  it('trả cột mà TR-API đọc: nhà máy cho / nhận (id, mã, tên), NL, kg, ngày cần, trạng thái, số TO, người tạo, thời điểm tạo', () => {
    const second = noComments(files.list).slice(noComments(files.list).indexOf('SELECT r.TransferRequestID, r.RequestCode'));
    for (const col of [
      'TransferRequestID', 'RequestCode', 'RequestDate', 'FromFactoryID', 'FromFactoryCode', 'FromFactoryName', 'ToFactoryID', 'ToFactoryCode', 'ToFactoryName',
      'MaterialID', 'MaterialCode', 'MaterialName', 'RequestedQtyKg', 'NeedByDate', 'RequestStatus', 'MatchedTransferNumber', 'CreatedByName', 'CreatedAt',
    ]) expect(second, col).toContain(col);
  });
});

describe('usp_TransferRequest_GetForExport (AC-SUP-13.6)', () => {
  it('nhận dbo.IdList READONLY + @OnlyUserID; trả cùng cột như List; sắp xếp theo mã đề nghị', () => {
    expect(declaredParams(files.exportSp, 'usp_TransferRequest_GetForExport')).toEqual([['Ids', 'DBO.IDLIST'], ['OnlyUserID', 'INT']]);
    expect(files.exportSp).toMatch(/@Ids\s+dbo\.IdList READONLY/);
    expect(noComments(files.exportSp)).toMatch(/FROM @Ids i\s+JOIN dbo\.fact_Transfer_Request r ON r\.TransferRequestID = i\.Id/);
    expect(noComments(files.exportSp)).toMatch(/ORDER BY r\.RequestCode/);
    for (const col of ['FromFactoryCode', 'ToFactoryCode', 'MaterialCode', 'MaterialName', 'RequestedQtyKg', 'NeedByDate', 'RequestStatus', 'MatchedTransferNumber', 'RequestDate']) {
      expect(noComments(files.exportSp), col).toContain(col);
    }
  });
});

describe('usp_TransferRequest_ListMatchCandidates (AC-SUP-13.7, BR-65)', () => {
  it('tham số @TransferRequestID; chọn dòng TO theo đúng 6 điều kiện BR-65; không đọc bảng nào ngoài TO, lần nạp, danh mục', () => {
    expect(declaredParams(files.candidates, 'usp_TransferRequest_ListMatchCandidates')).toEqual([['TransferRequestID', 'INT']]);
    const code = noComments(files.candidates);
    expect(code).toMatch(/t\.MaterialID\s+= @MaterialID/);
    expect(code).toMatch(/t\.FromFactoryID = @FromFactoryID/);
    expect(code).toMatch(/t\.ToFactoryID\s+= @ToFactoryID/);
    expect(code).toMatch(/b\.SnapshotDate >= @RequestDate/);
    expect(code).toMatch(/JOIN dbo\.sys_Import_Batch b ON b\.BatchID = t\.BatchID/);
    expect(code).toMatch(/NOT EXISTS[\s\S]*x\.RequestStatus = N'MATCHED'[\s\S]*x\.MatchedTransferNumber = t\.TransferNumber[\s\S]*x\.TransferRequestID <> @TransferRequestID/);
    expect(code).toMatch(/IF @RequestDate IS NULL\s+THROW 50404/);
    expect(code).not.toMatch(/ShippedDate\s*[<>]|ReceivedDate\s*[<>]/); // không lọc theo trạng thái TO (BR-65 không nêu)
  });
});

describe('usp_TransferRequest_ChangeStatus (AC-SUP-13.7, AC-SUP-13.8, BR-63, BR-65)', () => {
  it('tham số; khóa dòng dưới UPDLOCK, HOLDLOCK; thứ tự kiểm 404 → 409 trạng thái cuối → 400 đích / số TO → 409 số TO đã gắn → UPDATE → nhật ký', () => {
    expect(declaredParams(files.status, 'usp_TransferRequest_ChangeStatus')).toEqual([
      ['TransferRequestID', 'INT'], ['NewStatus', 'NVARCHAR'], ['TransferNumber', 'NVARCHAR'], ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
    const code = noComments(files.status);
    expect(code).toMatch(/fact_Transfer_Request r WITH \(UPDLOCK, HOLDLOCK\)/);
    const order = [
      code.search(/THROW 50404/),
      code.search(/THROW 50409, N'Đề nghị đã ở trạng thái cuối/),
      code.search(/THROW 50400, N'Trạng thái đích/),
      code.search(/THROW 50400, N'Bắt buộc số TO/),
      code.search(/THROW 50400, N'Số TO chỉ dùng/),
      code.search(/THROW 50409, N'Số TO này đã gắn/),
      code.search(/UPDATE dbo\.fact_Transfer_Request/),
      code.indexOf('usp_Audit_Write'),
    ];
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('AC-SUP-13.8: chỉ SENT đổi được; đích chỉ MATCHED / EXPIRED / CANCELLED; số TO chỉ ghi khi MATCHED; số TO kiểm theo đề nghị MATCHED khác', () => {
    const code = noComments(files.status);
    expect(code).toMatch(/@OldStatus <> N'SENT'/);
    expect(code).toMatch(/@NewStatus NOT IN \(N'MATCHED', N'EXPIRED', N'CANCELLED'\)/);
    expect(code).toMatch(/@NewStatus = N'MATCHED' AND @To IS NULL/);
    expect(code).toMatch(/@NewStatus <> N'MATCHED' AND @To IS NOT NULL/);
    expect(code).toMatch(/x\.RequestStatus = N'MATCHED' AND x\.MatchedTransferNumber = @To[\s\S]*x\.TransferRequestID <> @TransferRequestID/);
    expect(code).toMatch(/SET RequestStatus = @NewStatus, MatchedTransferNumber = @To/);
    expect(code).toMatch(/NULLIF\(LTRIM\(RTRIM\(@TransferNumber\)\), N''\)/);
  });
});

describe('migration 009 và schema khớp nhau (G2, 6 loại ràng buộc, AC-SUP-13.3, AC-SUP-13.4)', () => {
  it('bảng trong migration có cùng cột, ràng buộc và kiểu với đoạn schema', () => {
    const inSchema = tableBlock(schema);
    const inMigration = tableBlock(migration);
    expect(constraintNames(inMigration)).toEqual(constraintNames(inSchema));
    const columns = (block: string) =>
      block.split('\n').map((l) => l.trim()).filter((l) => l && !/^CONSTRAINT\b/i.test(l)).map((l) => l.replace(/,\s*(--.*)?$/, '').replace(/\s+/g, ' '));
    // PlannedShipDate thêm bằng migration 010 (migration đã chạy thì không sửa), nên so 12 cột gốc của migration 009.
    expect(columns(inMigration)).toEqual(columns(inSchema).filter((c) => !c.startsWith('PlannedShipDate ')));
    for (const name of ['CK_TrReq_Qty', 'CK_TrReq_Status', 'CK_TrReq_Factories', 'CK_TrReq_Matched', 'CK_TrReq_NeedBy']) {
      const rule = (block: string) => new RegExp(`CONSTRAINT ${name}\\s+CHECK \\((.*)\\)`).exec(block)![1];
      expect(rule(inMigration), name).toBe(rule(inSchema));
    }
  });

  it('đủ 6 loại ràng buộc ở bảng chính: NOT NULL, PRIMARY KEY, UNIQUE, FOREIGN KEY, CHECK, DEFAULT; đặt tên theo kiểu đang dùng', () => {
    const s = summarizeSchema(schema);
    const block = tableBlock(schema);
    expect(s.tables.fact_Transfer_Request).toEqual([
      'TransferRequestID', 'RequestCode', 'RequestDate', 'FromFactoryID', 'ToFactoryID', 'MaterialID', 'RequestedQtyKg', 'NeedByDate', 'RequestStatus', 'MatchedTransferNumber', 'CreatedBy', 'CreatedAt', 'PlannedShipDate',
    ]);
    expect(block).toMatch(/PRIMARY KEY \(TransferRequestID\)/);
    expect(constraintNames(block).filter((n) => n.startsWith('UQ_'))).toEqual(['UQ_TrReq_Code']);
    expect(constraintNames(block).filter((n) => n.startsWith('FK_'))).toEqual(['FK_TrReq_From', 'FK_TrReq_Material', 'FK_TrReq_To', 'FK_TrReq_User']);
    expect(constraintNames(block).filter((n) => n.startsWith('CK_'))).toHaveLength(5);
    expect(constraintNames(block).filter((n) => n.startsWith('DF_'))).toEqual(['DF_TrReq_Created', 'DF_TrReq_Status']);
    expect(block).toMatch(/RequestStatus\s+NVARCHAR\(10\)\s+NOT NULL CONSTRAINT DF_TrReq_Status DEFAULT N'SENT'/);
    expect(block).toMatch(/CreatedAt\s+DATETIME2\(0\)\s+NOT NULL CONSTRAINT DF_TrReq_Created DEFAULT SYSUTCDATETIME\(\)/);
    expect(block).toMatch(/MatchedTransferNumber\s+NVARCHAR\(30\)\s+NULL/);
    expect(block).toMatch(/RequestedQtyKg\s+DECIMAL\(18,0\)\s+NOT NULL/);
    expect(schema).toMatch(/CREATE UNIQUE NONCLUSTERED INDEX UX_TrReq_MatchedTO ON dbo\.fact_Transfer_Request \(MatchedTransferNumber\)\s+WHERE RequestStatus = N'MATCHED'/);
    expect(schema).toMatch(/CREATE NONCLUSTERED INDEX IX_TrReq_To\s+ON dbo\.fact_Transfer_Request \(ToFactoryID, MaterialID, RequestStatus\)/);
    expect(schema).toMatch(/CREATE NONCLUSTERED INDEX IX_TrReq_From ON dbo\.fact_Transfer_Request \(FromFactoryID, MaterialID, RequestStatus\)/);
  });

  it('AC-SUP-13.11: cột cfg_System.TransferLeadDays TINYINT NOT NULL DEFAULT 2, CHECK 0 → 30, đặt Ở CUỐI bảng (khớp ALTER TABLE ADD trên DB thật); migration thêm cột, DEFAULT, CHECK trong MỘT câu ALTER', () => {
    expect(schema).toMatch(/TransferLeadDays\s+TINYINT\s+NOT NULL CONSTRAINT DF_cfg_TransferLead\s+DEFAULT 2/);
    expect(schema).toMatch(/CONSTRAINT CK_cfg_TransferLead\s+CHECK \(TransferLeadDays BETWEEN 0 AND 30\)/);
    expect(summarizeSchema(schema).tables.cfg_System.slice(-3)).toEqual(['UpdatedBy', 'UpdatedAt', 'TransferLeadDays']);
    const code = noComments(migration);
    expect(code).toMatch(/ALTER TABLE dbo\.cfg_System ADD TransferLeadDays TINYINT NOT NULL\s+CONSTRAINT DF_cfg_TransferLead DEFAULT 2\s+CONSTRAINT CK_cfg_TransferLead CHECK \(TransferLeadDays BETWEEN 0 AND 30\)/);
  });

  it('chạy lại được và an toàn: kiểm tồn tại trước khi tạo bảng, cột, chỉ mục; TRY/CATCH/THROW, một transaction; chỉ THÊM dòng quyền; SET QUOTED_IDENTIFIER ON', () => {
    const code = noComments(migration);
    expect(code).toMatch(/SET QUOTED_IDENTIFIER ON/);
    expect(code).toMatch(/IF OBJECT_ID\(N'dbo\.fact_Transfer_Request', N'U'\) IS NULL/);
    expect(code).toMatch(/COL_LENGTH\(N'dbo\.cfg_System', N'TransferLeadDays'\) IS NULL/);
    for (const idx of ['IX_TrReq_To', 'IX_TrReq_From', 'UX_TrReq_MatchedTO']) expect(code).toMatch(new RegExp(`IF NOT EXISTS \\(SELECT 1 FROM sys\\.indexes WHERE name = N'${idx}'`));
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN TRANSACTION[\s\S]*COMMIT TRANSACTION[\s\S]*BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW/);
    expect(code).toMatch(/NOT EXISTS \(SELECT 1 FROM dbo\.sys_Role_Permission p WITH \(UPDLOCK, HOLDLOCK\)/);
    expect(code).not.toMatch(/\bDROP\b|\bDELETE\b|TRUNCATE/i);
    expect(code).toMatch(/USE PremixTrack_V3/);
    // Hướng dẫn hoàn tác nằm ở phần mở đầu của file.
    expect(migration).toMatch(/Hoàn tác[\s\S]*DROP TABLE dbo\.fact_Transfer_Request/);
  });

  it('DEFAULT trả về hành vi cũ khi ứng dụng không truyền: SP cũ usp_Config_Get thêm cột Ở CUỐI, usp_Config_Update có @TransferLeadDays tùy chọn, 15 tập đầu của vị thế giữ nguyên', () => {
    const get = noComments(read('database/procedures/config/usp_Config_Get.sql'));
    expect([...get.matchAll(/c\.UpdatedAt, c\.TransferLeadDays\s+FROM dbo\.cfg_System c/g)]).toHaveLength(2); // cả hai nhánh @ForUpdate
    const update = noComments(read('database/procedures/config/usp_Config_Update.sql'));
    expect(update).toMatch(/@TransferLeadDays\s+TINYINT = NULL/);
    expect(update).toMatch(/TransferLeadDays = ISNULL\(@TransferLeadDays, TransferLeadDays\)/);
    expect(update).toMatch(/TransferLeadDays AS transferLeadDays/);
    expect(update).toMatch(/@TransferLeadDays > 30\s+THROW 50400/);
  });
});
