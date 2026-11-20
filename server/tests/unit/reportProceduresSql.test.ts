// Test tĩnh mọi SP usp_Report_* (M15 mục 9 "SQL tĩnh"): không cần CSDL. Quét cả thư mục database/procedures/report/
// nên SP báo cáo thêm sau tự được kiểm. Bản chạy trên DB thật: tests/db/reportSupplierReceipts.db.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../../database/procedures/report');
const code = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));

describe('SP báo cáo (database/procedures/report/)', () => {
  it('có ít nhất một SP, tên file dạng usp_Report_<HànhĐộng>', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(f).toMatch(/^usp_Report_[A-Za-z0-9]+\.sql$/);
  });

  it.each(files)('%s: TRY/CATCH, chỉ THROW 504xx, chỉ đọc (không transaction, không ghi)', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).toMatch(/BEGIN\s+TRY/i);
    expect(text).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
    for (const m of text.matchAll(/\bTHROW\s+(\d+)/gi)) expect(['50400', '50403', '50404']).toContain(m[1]);
    expect(text, 'báo cáo chỉ đọc, không mở transaction').not.toMatch(/\bBEGIN\s+TRAN(?:SACTION)?\b|\bCOMMIT\b|\bROLLBACK\b/i);
    expect(text, 'báo cáo chỉ đọc').not.toMatch(/\b(?:INSERT\s+INTO\s+dbo\.|UPDATE\s+dbo\.|DELETE\s+FROM\s+dbo\.|MERGE\s+dbo\.|TRUNCATE\s+TABLE)/i);
  });

  it.each(files)('%s: không công thức nghiệp vụ, không phép trừ ngày, không giờ hệ thống (G3, G9)', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).not.toMatch(/\/\s*(?:30|28)(?:\.0*)?\b|\*\s*30(?:\.0*)?\b/);
    expect(text).not.toMatch(/ISNULL\s*\(\s*\w*\.?LeadTimeDays\s*,/i);
    expect(text).not.toMatch(/\bGETDATE\s*\(|\bSYSDATETIME\s*\(|\bSYSUTCDATETIME\s*\(|\bCURRENT_TIMESTAMP\b/i);
    expect(text, 'không DATEDIFF / DATEADD / DATEPART trong SP báo cáo: gom kỳ ở domain').not.toMatch(/\b(?:DATEDIFF|DATEADD|DATEPART|DATENAME)\s*\(/i);
  });

  it.each(files)('%s: không nối chuỗi SQL động', (f) => {
    const text = code(readFileSync(path.join(dir, f), 'utf8'));
    expect(text).not.toMatch(/\bsp_executesql\b|\bEXEC(?:UTE)?\s*\(\s*@/i);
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
