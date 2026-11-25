// Hợp đồng TĨNH (không cần CSDL) của bước T2 "Đồng ý tạo TO" (US-SUP-14; BR-67 → BR-70): migration 010, schema, baseline, 4 SP mới và 4 SP sửa.
// SP chưa chạy trên SQL Server khi viết, nên test này bắt lệch tên, tham số, thứ tự kiểm lỗi và việc ẩn lần ghi ERP_API.
// Hành vi thật của SP kiểm ở tests/db/transferRequestErp.db.test.ts (chủ dự án chạy sau khi áp migration 010 và các SP).
import { readdirSync, readFileSync, statSync } from 'node:fs';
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
const thrown = (text: string) => [...new Set([...noComments(text).matchAll(/THROW\s+(\d+)/gi)].map((m) => m[1]))].sort();

const dir = 'database/procedures/transfer-request/';
const sp = {
  begin: read(`${dir}usp_TransferRequest_BeginApprove.sql`),
  confirm: read(`${dir}usp_TransferRequest_ConfirmErpTransfer.sql`),
  failure: read(`${dir}usp_TransferRequest_LogErpFailure.sql`),
  timeline: read(`${dir}usp_TransferRequest_GetTimeline.sql`),
};
const list = read(`${dir}usp_TransferRequest_List.sql`);
const snapshot = read('database/procedures/position/usp_Position_LoadSnapshot.sql');
const listBatches = read('database/procedures/import/usp_Import_ListBatches.sql');
const listIssues = read('database/procedures/import/usp_Import_ListIssues.sql');
const migration = read('database/migrations/010_transfer_request_erp.sql');
const schema = read('database/schema/PremixTrack_V3_Schema.sql');
const erd = read('database/schema/PremixTrack_V3_ERD.mermaid');
const baseline = JSON.parse(read('database/baseline.json')) as { v3: { columns: number; check: number; tableColumns: Record<string, string[]> } };

function procedureFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) return procedureFiles(full);
    return full.endsWith('.sql') ? [full] : [];
  });
}

describe('AC-SUP-14.29: migration 010, schema, ERD, baseline khớp nhau (G2)', () => {
  it('AC-SUP-14.29: cột PlannedShipDate là DATE NULL ở migration và schema; chạy lại được', () => {
    const code = noComments(migration);
    expect(code).toMatch(/IF COL_LENGTH\(N'dbo\.fact_Transfer_Request', N'PlannedShipDate'\) IS NULL\s+ALTER TABLE dbo\.fact_Transfer_Request ADD PlannedShipDate DATE NULL/);
    expect(noComments(schema)).toMatch(/PlannedShipDate\s+DATE\s+NULL,/);
    expect(summarizeSchema(schema).tables.fact_Transfer_Request.at(-1)).toBe('PlannedShipDate'); // cuối bảng, khớp ALTER TABLE ADD trên DB thật
  });

  it('AC-SUP-14.29: CK_Batch_Type nhận ERP_API ở cả migration và schema, giữ đủ 7 loại cũ; chỉ tạo lại khi chưa có ERP_API', () => {
    const types = ['MASTER', 'ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST', 'ERP_API'];
    const rule = (text: string) => /CONSTRAINT CK_Batch_Type\s+CHECK \(BatchType IN \(([\s\S]*?)\)\)/.exec(noComments(text))![1];
    for (const text of [migration, schema]) expect([...rule(text).matchAll(/N'(\w+)'/g)].map((m) => m[1])).toEqual(types);
    const code = noComments(migration);
    expect(code).toMatch(/IF NOT EXISTS \(SELECT 1 FROM sys\.check_constraints[\s\S]*definition LIKE N'%ERP\[_\]API%'/);
    expect(code).toMatch(/WITH CHECK ADD CONSTRAINT CK_Batch_Type/);
    expect('ERP_API'.length).toBeLessThanOrEqual(12); // vừa cột BatchType NVARCHAR(12)
  });

  it('AC-SUP-14.29: migration có một transaction, TRY/CATCH/THROW, đúng DB và phần hoàn tác', () => {
    const code = noComments(migration);
    expect(code).toMatch(/USE PremixTrack_V3/);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN TRANSACTION[\s\S]*COMMIT TRANSACTION[\s\S]*BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW/);
    expect(code).not.toMatch(/DROP\s+COLUMN|DROP\s+TABLE|\bDELETE\b|TRUNCATE/i); // phần xóa cột chỉ nằm ở hướng dẫn hoàn tác
    expect(migration).toMatch(/Hoàn tác[\s\S]*BatchType = N'ERP_API'[\s\S]*DROP COLUMN PlannedShipDate/);
  });

  it('AC-SUP-14.29: baseline 263 cột, 76 CHECK; ERD có cột mới và loại ERP_API', () => {
    // Migration 012 (Q-130) thêm 1 cột, 1 CHECK nên tổng là mức sàn của migration 010, không phải số cố định.
    expect(baseline.v3.columns).toBeGreaterThanOrEqual(263);
    expect(baseline.v3.check).toBeGreaterThanOrEqual(76);
    expect(baseline.v3.tableColumns.fact_Transfer_Request.at(-1)).toBe('PlannedShipDate');
    expect(erd).toMatch(/DATE PlannedShipDate/);
    expect(erd).toMatch(/BatchType "[^"]*ERP_API"/);
  });
});

describe('AC-SUP-14.29: 4 SP mới đúng quy ước (G3, G7, G10)', () => {
  it.each(Object.entries(sp))('AC-SUP-14.29: %s có TRY/CATCH/THROW, không RAISERROR, không GETDATE, không công thức dự phóng', (_name, text) => {
    const code = noComments(text);
    expect(code).toMatch(/SET NOCOUNT ON/);
    expect(code).toMatch(/BEGIN\s+TRY/i);
    expect(code).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
    expect(code).not.toMatch(/RAISERROR|GETDATE\s*\(|SYSDATETIME\s*\(|GREATEST\s*\(|LEAST\s*\(|DATETRUNC\s*\(/i);
    expect(code).not.toMatch(/TransferLeadDays|DATEADD\s*\(|DATEDIFF\s*\(|WipIssueQtyKg|SohQtyKg/i); // P + L và dự phóng chỉ ở domain
  });

  it('AC-SUP-14.29: chỉ báo lỗi bằng THROW 504xx đúng từng SP', () => {
    expect(thrown(sp.begin)).toEqual(['50400', '50404', '50409']);
    expect(thrown(sp.confirm)).toEqual(['50400', '50404', '50409']);
    expect(thrown(sp.failure)).toEqual(['50400', '50404']);
    expect(thrown(sp.timeline)).toEqual(['50404']);
  });

  it('AC-SUP-14.29: _ConfirmErpTransfer ghi lần ghi, dòng TO, đề nghị và nhật ký trong MỘT transaction', () => {
    const code = noComments(sp.confirm);
    expect([...code.matchAll(/BEGIN TRANSACTION/g)]).toHaveLength(1);
    const order = [
      code.search(/BEGIN TRANSACTION/),
      code.search(/INSERT INTO dbo\.sys_Import_Batch/),
      code.search(/INSERT INTO dbo\.fact_Internal_Transfer/),
      code.search(/UPDATE dbo\.fact_Transfer_Request/),
      code.indexOf('usp_Audit_Write'),
      code.search(/COMMIT TRANSACTION/),
    ];
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(code).toMatch(/IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION/);
  });

  it('AC-SUP-14.29: SP đọc _GetTimeline không ghi; _LogErpFailure không đổi trạng thái đề nghị', () => {
    expect(noComments(sp.timeline)).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE)\b|BEGIN\s+TRANSACTION/i);
    expect(noComments(sp.failure)).not.toMatch(/UPDATE\s+dbo\.|INSERT\s+INTO\s+dbo\./i);
  });
});

describe('usp_TransferRequest_BeginApprove (AC-SUP-14.2, AC-SUP-14.5)', () => {
  it('AC-SUP-14.5: khóa dòng; thứ tự kiểm 404 → 409 → 400 → UPDATE → hai dòng nhật ký → COMMIT', () => {
    expect(declaredParams(sp.begin, 'usp_TransferRequest_BeginApprove')).toEqual([
      ['TransferRequestID', 'INT'], ['PlannedShipDate', 'DATE'], ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
    const code = noComments(sp.begin);
    expect(code).toMatch(/fact_Transfer_Request r WITH \(UPDLOCK, HOLDLOCK\)/);
    const order = [
      code.search(/THROW 50404/),
      code.search(/THROW 50409/),
      code.search(/THROW 50400/),
      code.search(/UPDATE dbo\.fact_Transfer_Request/),
      code.indexOf(`N'transfer-request.approve'`),
      code.indexOf(`N'transfer-request.erp-send'`),
      code.search(/COMMIT TRANSACTION/),
    ];
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('AC-SUP-14.12: chỉ lưu ngày, KHÔNG chuyển MATCHED trước khi có kết quả ERP', () => {
    expect(noComments(sp.begin)).toMatch(/SET PlannedShipDate = @PlannedShipDate\s+WHERE TransferRequestID = @TransferRequestID/);
    expect(noComments(sp.begin)).not.toMatch(/RequestStatus\s*=\s*N'MATCHED'/);
  });
});

describe('usp_TransferRequest_ConfirmErpTransfer (AC-SUP-14.11, .12, .13, .22, .23)', () => {
  const code = noComments(sp.confirm);

  it('AC-SUP-14.12: khóa dòng; thứ tự kiểm 404 → khác SENT 409 → thiếu dữ liệu 400 → số TO trùng 409 → ghi', () => {
    expect(declaredParams(sp.confirm, 'usp_TransferRequest_ConfirmErpTransfer')).toEqual([
      ['TransferRequestID', 'INT'], ['TransferNumber', 'NVARCHAR'], ['TransactionDate', 'DATE'], ['PlannedShipDate', 'DATE'], ['IdempotentReplay', 'BIT'],
      ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
    expect(code).toMatch(/fact_Transfer_Request r WITH \(UPDLOCK, HOLDLOCK\)/);
    const order = [
      code.search(/THROW 50404/),
      code.search(/THROW 50409, N'Đề nghị không còn/),
      code.search(/THROW 50400, N'Thiếu số TO/),
      code.search(/THROW 50400, N'Thiếu ngày giao dịch/),
      code.search(/THROW 50409, N'Số TO này đã gắn/),
      code.search(/THROW 50409, N'Số TO này đã có/),
      code.search(/INSERT INTO dbo\.sys_Import_Batch/),
    ];
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('AC-SUP-14.22 (BR-70): lần ghi ERP_API mang ngày giao dịch ERP làm ngày chốt, CutoffDate NULL, tên ERP_API:<mã đề nghị>, 1 dòng hợp lệ', () => {
    expect(code).toMatch(/VALUES \(N'ERP_API', @TransactionDate, NULL, N'ERP_API:' \+ @RequestCode, 1, 1, 0, @ActorUserID\)/);
  });

  it('AC-SUP-14.23: dòng TO đã có thì giữ nguyên: không UPDATE fact_Internal_Transfer, chỉ thêm khi chưa có khóa', () => {
    expect(code).not.toMatch(/UPDATE\s+(?:\w+\s+)?dbo\.fact_Internal_Transfer|UPDATE\s+t\b/i);
    expect(code).toMatch(/IF NOT EXISTS \(SELECT 1 FROM dbo\.fact_Internal_Transfer t WITH \(UPDLOCK, HOLDLOCK\)\s+WHERE t\.TransferNumber = @To AND t\.MaterialID = @MaterialID\)/);
    expect(code).toMatch(/N'Created', NULL, NULL, @QtyKg, @BatchID/);
  });

  it('AC-SUP-14.11 (Q-109): lưu ngày ERP trả về, ERP không trả thì giữ ngày đã lưu; nhật ký ghi idempotentReplay', () => {
    expect(code).toMatch(/@Planned DATE = ISNULL\(@PlannedShipDate, @OldPlanned\)/);
    expect(code).toMatch(/SET RequestStatus = N'MATCHED', MatchedTransferNumber = @To, PlannedShipDate = @Planned/);
    expect(code).toContain(`N',"idempotentReplay":'`);
    expect(code).toContain(`@Action = N'transfer-request.erp-result'`);
    expect(code).toContain(`@Result = N'SUCCESS'`);
  });

  it('AC-SUP-14.13: số TO đã có ở tuyến hoặc nguyên liệu khác → 409, không ghi đè TO cũ', () => {
    expect(code).toMatch(/t\.MaterialID <> @MaterialID OR t\.FromFactoryID <> @FromFactoryID OR t\.ToFactoryID <> @ToFactoryID/);
  });
});

describe('usp_TransferRequest_LogErpFailure, usp_TransferRequest_GetTimeline (AC-SUP-14.8, .25, .26)', () => {
  it('AC-SUP-14.8: ghi FAILURE kèm mã lỗi; không có tham số nhận URL, khóa hay thân phản hồi', () => {
    expect(declaredParams(sp.failure, 'usp_TransferRequest_LogErpFailure')).toEqual([
      ['TransferRequestID', 'INT'], ['ErrorCode', 'NVARCHAR'], ['ErpErrorCode', 'NVARCHAR'], ['TransferNumber', 'NVARCHAR'],
      ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
    expect(noComments(sp.failure)).toContain(`@Result = N'FAILURE'`);
  });

  it('AC-SUP-14.26: dòng thời gian không trả IpAddress; chỉ đọc nhật ký của đúng đề nghị', () => {
    const code = noComments(sp.timeline);
    expect(code).not.toMatch(/IpAddress/i);
    expect(code).toMatch(/a\.EntityType = N'fact_Transfer_Request'\s+AND a\.EntityKey = @Key\s+AND a\.Action LIKE N'transfer-request\.%'/);
    expect(code).toMatch(/ORDER BY a\.AuditID ASC/);
  });
});

describe('SP sửa giữ tương thích với API hiện tại', () => {
  it('AC-SUP-14.3: usp_TransferRequest_List thêm PlannedShipDate là cột CUỐI và sắp xếp được theo cột này', () => {
    const code = noComments(list);
    expect(code).toMatch(/cu\.Username AS CreatedByName, r\.CreatedAt,\s+r\.PlannedShipDate\s+FROM #Matched x/);
    for (const dir of ['0', '1']) expect(code).toContain(`@SortDesc = ${dir} AND @SortColumn = N'plannedShipDate'`);
  });

  it('AC-SUP-14.16 (BR-69): tập 17 đứng cuối, chỉ TO Created gắn đề nghị MATCHED có ngày xuất dự kiến, tính cả hai chiều, không tính ngày về (G3)', () => {
    const code = noComments(snapshot);
    const s17 = snapshot.slice(snapshot.indexOf('-- 17. PlannedTransfers'));
    expect(code.indexOf('SUM(r.RequestedQtyKg) AS SentQtyKg')).toBeLessThan(code.indexOf('t.TransferQtyKg, r.PlannedShipDate'));
    expect(s17).toMatch(/r\.RequestStatus = N'MATCHED'/);
    expect(s17).toMatch(/r\.PlannedShipDate IS NOT NULL/);
    expect(s17).toMatch(/t\.TransferStatus = N'Created'/);
    expect(s17).toMatch(/t\.TransferNumber = r\.MatchedTransferNumber AND t\.MaterialID = r\.MaterialID/);
    expect(s17).toMatch(/p\.FactoryID IN \(t\.FromFactoryID, t\.ToFactoryID\)/); // nhà máy cho HOẶC nhà máy nhận
    expect(s17).not.toMatch(/@SnapshotDate|TransferLeadDays|DATEADD/); // Q-117 d: không lọc theo ngày chốt; P + L ở domain
  });
});

describe('AC-SUP-14.24 (Q-118): lần ghi ERP_API không lộ ra nơi đọc lần nạp', () => {
  it('AC-SUP-14.24: Lịch sử nạp luôn ẩn ERP_API, kể cả khi lọc đúng loại này', () => {
    expect(noComments(listBatches)).toMatch(/WHERE b\.BatchType <> N'ERP_API'\s+AND \(@BatchType IS NULL OR b\.BatchType = @BatchType\)/);
  });

  it('AC-SUP-14.24: chi tiết lần nạp theo BatchID cũng ẩn ERP_API (tránh lỗi 500 khi mở file gốc của loại không có thư mục)', () => {
    expect(noComments(listIssues)).toMatch(/WHERE b\.BatchID = @BatchID\s+AND b\.BatchType <> N'ERP_API'/);
  });

  it('AC-SUP-14.24: mọi SP lấy ngày chốt lớn nhất đều lọc theo danh sách loại file, danh sách không có ERP_API', () => {
    const files = procedureFiles(path.join(root, 'database/procedures'));
    const readers = files.map((f) => ({ f, code: noComments(readFileSync(f, 'utf8')) })).filter(({ code }) => /MAX\(b\.SnapshotDate\)[\s\S]{0,80}FROM dbo\.sys_Import_Batch/i.test(code));
    expect(readers.map(({ f }) => path.basename(f, '.sql')).sort()).toEqual([
      'usp_DataFreshness_Get', 'usp_Import_GetLatest', 'usp_Report_ForecastChanges', 'usp_Report_InboundSchedule', 'usp_Report_MaterialConsumption', 'usp_Transfer_GetByNumber', 'usp_Transfer_List',
    ]);
    for (const { f, code } of readers) {
      expect(code, f).toMatch(/b\.BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'/);
      expect(code, f).not.toContain('ERP_API');
    }
  });
});
