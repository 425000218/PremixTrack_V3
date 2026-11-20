// Test tĩnh mọi SP usp_Report_* (M15 mục 9 "SQL tĩnh"): không cần CSDL. Quét cả thư mục database/procedures/report/
// nên SP báo cáo thêm sau tự được kiểm. Bản chạy trên DB thật: tests/db/reportInboundSchedule.db.test.ts, reportSupplierReceipts.db.test.ts.
// Gộp từ hai file của B2 (R1) và B3 (R2), giữ mọi kiểm tra của cả hai (lấy bản chặt hơn khi hai bên khác nhau).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../../database/procedures/report');
const code = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));

describe('SP báo cáo (database/procedures/report/)', () => {
  it('có ít nhất một SP, tên file dạng usp_Report_<HànhĐộng>', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(files).toEqual(expect.arrayContaining(['usp_Report_InboundSchedule.sql', 'usp_Report_SupplierReceipts.sql', 'usp_Report_MaterialConsumption.sql', 'usp_Report_PoTracking.sql', 'usp_Report_ForecastMonths.sql', 'usp_Report_ForecastChanges.sql']));
    for (const f of files) expect(f).toMatch(/^usp_Report_[A-Za-z0-9]+\.sql$/);
  });

  it.each(files)('%s: tên trong file khớp tên file', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).toMatch(new RegExp(`PROCEDURE\\s+dbo\\.${f.replace('.sql', '')}\\b`, 'i'));
  });

  it.each(files)('%s: TRY/CATCH, chỉ THROW 504xx, chỉ đọc (không transaction, không ghi)', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).toMatch(/BEGIN\s+TRY/i);
    expect(text).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
    expect(text, 'không RAISERROR (G7)').not.toMatch(/\bRAISERROR\b/i);
    for (const m of text.matchAll(/\bTHROW\s+(\d+)/gi)) expect(['50400', '50403', '50404']).toContain(m[1]);
    expect(text, 'báo cáo chỉ đọc, không mở transaction').not.toMatch(/\bBEGIN\s+TRAN(?:SACTION)?\b|\bCOMMIT\b|\bROLLBACK\b/i);
    // Chặn câu lệnh ghi vào bảng thật; #temp tạo bằng SELECT … INTO vẫn được phép.
    expect(text, 'báo cáo chỉ đọc').not.toMatch(/\b(?:INSERT\s+INTO|UPDATE\s+\w|DELETE\s+FROM|MERGE\s+|TRUNCATE\s+TABLE)/i);
  });

  it.each(files)('%s: không công thức nghiệp vụ, không phép trừ ngày, không giờ hệ thống (G3, G9)', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).not.toMatch(/\/\s*(?:30|28)(?:\.0*)?\b|\*\s*30(?:\.0*)?\b/);
    expect(text).not.toMatch(/ISNULL\s*\(\s*\w*\.?LeadTimeDays\s*,/i);
    expect(text).not.toMatch(/\bGETDATE\s*\(|\bGETUTCDATE\s*\(|\bSYSDATETIME\s*\(|\bSYSUTCDATETIME\s*\(|\bSYSDATETIMEOFFSET\s*\(|\bCURRENT_TIMESTAMP\b/i);
    expect(text, 'không DATEDIFF / DATEADD / DATEPART / DATENAME trong SP báo cáo: gom kỳ ở domain').not.toMatch(/\b(?:DATEDIFF|DATEADD|DATEPART|DATENAME)\s*\(/i);
  });

  it.each(files)('%s: không nối chuỗi SQL động', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).not.toMatch(/\bsp_executesql\b|\bEXEC(?:UTE)?\s*\(/i);
  });
});

describe('usp_Report_InboundSchedule (R1, AC-RPT-01)', () => {
  const raw = readFileSync(path.join(dir, 'usp_Report_InboundSchedule.sql'), 'utf8');
  const text = code(raw);

  it('đủ tham số theo M15 mục 4', () => {
    for (const p of ['@From', '@To', '@FactoryID', '@MaterialID', '@SupplierID', '@SourceType', '@Search', '@OnlyUserID']) expect(text).toContain(p);
  });

  it('thoát \\ % _ [ khi tìm kiếm như usp_TransferRequest_List và dùng ESCAPE', () => {
    expect(text).toContain("REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')");
    expect(text).toMatch(/ESCAPE N'\\'/);
  });

  it('phạm vi nhà máy theo mẫu usp_Transfer_List (bên xuất HOẶC bên nhận) và @OnlyUserID cho dòng NCC', () => {
    expect(text).toMatch(/uf\.FactoryID = t\.FromFactoryID OR uf\.FactoryID = t\.ToFactoryID/);
    expect(text).toMatch(/uf\.FactoryID = p\.FactoryID/);
    expect(text).toMatch(/uf\.FactoryID = r\.FactoryID/);
  });

  it('ngày chốt C chỉ lấy từ bộ 5 file (không MASTER, không ERP_API)', () => {
    expect(text).toMatch(/BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'\)/);
  });

  it('trả đúng 6 tập kết quả (6 chú thích tập)', () => {
    expect(raw.match(/^\s*-- \(\d\)/gm)).toHaveLength(6);
  });
});

describe('usp_Report_SupplierReceipts (R2, AC-RPT-02)', () => {
  const text = code(readFileSync(path.join(dir, 'usp_Report_SupplierReceipts.sql'), 'utf8'));

  it('đủ tham số theo M15 mục 4', () => {
    for (const p of ['@From', '@To', '@FactoryID', '@MaterialID', '@SupplierID', '@Search', '@OnlyUserID']) expect(text).toContain(p);
  });

  it('đọc fact_PO_Receipt theo InventoryDate, hai đầu khoảng đều tính', () => {
    expect(text).toMatch(/FROM dbo\.fact_PO_Receipt/);
    expect(text).toMatch(/r\.InventoryDate >= @From/);
    expect(text).toMatch(/r\.InventoryDate <= @To/);
  });

  it('phạm vi nhà máy theo @OnlyUserID (mẫu usp_Transfer_List)', () => {
    expect(text).toMatch(/sys_User_Factory uf[\s\S]*uf\.UserID = @OnlyUserID AND uf\.FactoryID = r\.FactoryID/);
  });

  it('tìm kiếm thoát ký tự \\ % _ [ và dùng ESCAPE', () => {
    expect(text).toContain("REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')");
    expect(text).toMatch(/LIKE @Pattern ESCAPE N'\\'/);
  });

  it('không GROUP BY, không SUM: một dòng mỗi phiếu nhận (gom kỳ ở domain)', () => {
    expect(text).not.toMatch(/\bGROUP\s+BY\b|\bSUM\s*\(/i);
  });
});

describe('usp_Report_MaterialConsumption (R3, AC-RPT-03)', () => {
  const raw = readFileSync(path.join(dir, 'usp_Report_MaterialConsumption.sql'), 'utf8');
  const text = code(raw);

  it('đủ tham số theo M15 mục 4', () => {
    for (const p of ['@From', '@To', '@FactoryID', '@MaterialID', '@Category', '@MaterialGroup', '@Search', '@OnlyUserID']) expect(text).toContain(p);
  });

  it('AC-RPT-03.4: lấy thêm dòng Movement ngày chốt liền trước @From cùng tháng, riêng từng cặp (nhà máy, nguyên liệu)', () => {
    expect(text).toMatch(/MAX\(p\.SnapshotDate\)[\s\S]*p\.FactoryID = v\.FactoryID AND p\.MaterialID = v\.MaterialID[\s\S]*p\.SnapshotDate < @From/);
    expect(text).toMatch(/YEAR\(p\.SnapshotDate\) = YEAR\(@From\) AND MONTH\(p\.SnapshotDate\) = MONTH\(@From\)/);
  });

  it('phạm vi nhà máy theo @OnlyUserID (mẫu usp_Transfer_List) và tìm kiếm thoát \\ % _ [', () => {
    expect(text).toMatch(/uf\.UserID = @OnlyUserID AND uf\.FactoryID = f\.FactoryID/);
    expect(text).toContain("REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')");
    expect(text).toMatch(/LIKE @Pattern ESCAPE N'\\'/);
  });

  it('ngày chốt C chỉ lấy từ bộ 5 file (không MASTER, không ERP_API)', () => {
    expect(text).toMatch(/BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'\)/);
  });

  it('trả đúng 4 tập kết quả, không tính tiêu hao hay % trong SQL (G3)', () => {
    expect(raw.match(/^\s*-- \(\d\)/gm)).toHaveLength(4);
    expect(text).not.toMatch(/\bSUM\s*\(|\bGROUP\s+BY\b|\bLAG\s*\(|\bLEAD\s*\(/i);
  });
});

describe('usp_Report_PoTracking (R5, AC-RPT-05)', () => {
  const raw = readFileSync(path.join(dir, 'usp_Report_PoTracking.sql'), 'utf8');
  const text = code(raw);

  it('đủ tham số theo M15 mục 4', () => {
    for (const p of ['@SnapshotDate', '@TrendFrom', '@TrendTo', '@FactoryID', '@SupplierID', '@MaterialID', '@Search', '@OnlyUserID']) expect(text).toContain(p);
  });

  it('AC-RPT-05.5: ngày S không có bản PO Pending → THROW 50404; khoảng xu hướng sai → THROW 50400', () => {
    expect(text).toMatch(/THROW 50404/);
    expect(text).toMatch(/THROW 50400/);
  });

  it('ngày S mặc định lấy từ fact_PO_Pending (không đọc sys_Import_Batch, không ERP_API)', () => {
    expect(text).toMatch(/MAX\(pp\.SnapshotDate\) FROM dbo\.fact_PO_Pending/);
    expect(text).not.toContain('sys_Import_Batch');
  });

  it('kế hoạch giao chỉ lấy PlanDate > S và dòng có số PO (BR-80)', () => {
    expect(text).toMatch(/p\.PONumber IS NOT NULL/);
    expect(text).toMatch(/p\.PlanDate > @S\b/);
  });

  it('phạm vi nhà máy theo @OnlyUserID cho cả dòng PO lẫn xu hướng; tìm có thoát ký tự đại diện và dùng ESCAPE', () => {
    expect(text.match(/uf\.UserID = @OnlyUserID AND uf\.FactoryID = pp\.FactoryID/g)).toHaveLength(2);
    expect(text).toContain("REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')");
    expect(text).toMatch(/LIKE @Pattern ESCAPE N'\\'/);
  });

  it('trả đúng 4 tập kết quả (4 chú thích tập)', () => {
    expect(raw.match(/^\s*-- \(\d\)/gm)).toHaveLength(4);
  });

  it('không tính tuổi PO, trễ hay phần chưa có lịch trong SQL (G3)', () => {
    expect(text).not.toMatch(/RemainingQtyKg\s*-\s*|PlannedQtyKg\s*-\s*/i);
  });
});

describe('usp_Report_ForecastMonths (R4, AC-RPT-04.5)', () => {
  const raw = readFileSync(path.join(dir, 'usp_Report_ForecastMonths.sql'), 'utf8');
  const text = code(raw);

  it('chỉ có tham số @OnlyUserID theo M15 mục 4, phạm vi theo mẫu usp_Transfer_List', () => {
    expect(text).toMatch(/@OnlyUserID\s+INT/);
    expect(text).not.toMatch(/@(?:From|To|PeriodMonth|FactoryID|MaterialID|Search)\b/);
    expect(text).toMatch(/uf\.UserID = @OnlyUserID AND uf\.FactoryID = d\.FactoryID/);
  });

  it('đếm số VersionDate khác nhau theo tháng, tháng mới nhất trước, đọc fact_Demand_Forecast', () => {
    expect(text).toMatch(/FROM dbo\.fact_Demand_Forecast/);
    expect(text).toMatch(/COUNT\(DISTINCT d\.VersionDate\)/);
    expect(text).toMatch(/GROUP BY d\.PeriodMonth/);
  });

  it('trả đúng 1 tập kết quả (1 chú thích tập)', () => {
    expect(raw.match(/^\s*-- \(\d\)/gm)).toHaveLength(1);
  });
});

describe('usp_Report_ForecastChanges (R4, AC-RPT-04)', () => {
  const raw = readFileSync(path.join(dir, 'usp_Report_ForecastChanges.sql'), 'utf8');
  const text = code(raw);

  it('đủ tham số theo M15 mục 4', () => {
    for (const p of ['@PeriodMonth', '@FactoryID', '@MaterialID', '@Search', '@OnlyUserID']) expect(text).toContain(p);
  });

  it('tháng thiếu hoặc không phải ngày 1 → THROW 50400 (lớp phòng thủ)', () => {
    expect(text).toMatch(/@PeriodMonth IS NULL OR DAY\(@PeriodMonth\) <> 1\s+THROW 50400/);
  });

  it('chỉ lấy đúng một tháng, không DATEADD (tháng so bằng, không khoảng)', () => {
    expect(text.match(/d\.PeriodMonth = @PeriodMonth/g)).toHaveLength(2);
    expect(text).toMatch(/s\.PeriodMonth = @PeriodMonth/);
  });

  it('ngày chốt C chỉ lấy từ bộ 5 file (không MASTER, không ERP_API)', () => {
    expect(text).toMatch(/BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'\)/);
  });

  it('phạm vi nhà máy theo @OnlyUserID và tìm kiếm thoát \\ % _ [ dùng ESCAPE', () => {
    expect(text).toMatch(/uf\.UserID = @OnlyUserID AND uf\.FactoryID = f\.FactoryID/);
    expect(text).toContain("REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')");
    expect(text).toMatch(/LIKE @Pattern ESCAPE N'\\'/);
  });

  it('trả đúng 4 tập kết quả, không tính chênh, % hay chọn phiên bản trong SQL (G3)', () => {
    expect(raw.match(/^\s*-- \(\d\)/gm)).toHaveLength(4);
    expect(text).not.toMatch(/\bSUM\s*\(|\bLAG\s*\(|\bLEAD\s*\(|ForecastQtyKg\s*-\s*|\bMAX\s*\(\s*\w+\.VersionDate/i);
  });
});
