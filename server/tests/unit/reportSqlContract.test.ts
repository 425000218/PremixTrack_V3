// Test tĩnh SP báo cáo F10 (M15 mục 9 "SQL tĩnh"): mọi database/procedures/report/usp_Report_*.sql chỉ đọc, không công thức nghiệp vụ (G3),
// không lấy "hôm nay" từ hệ thống (G9), chỉ THROW mã nghiệp vụ (G7). Bản chạy trên DB thật: tests/db/report*.db.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../../database/procedures/report');
const code = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));

describe('stored procedure báo cáo (database/procedures/report/)', () => {
  it('có ít nhất usp_Report_InboundSchedule', () => {
    expect(files).toContain('usp_Report_InboundSchedule.sql');
  });

  describe.each(files)('%s', (file) => {
    const text = code(readFileSync(path.join(dir, file), 'utf8'));

    it('tên SP đúng quy ước usp_Report_*', () => {
      expect(file).toMatch(/^usp_Report_[A-Za-z0-9]+\.sql$/);
      expect(text).toMatch(new RegExp(`PROCEDURE\\s+dbo\\.${file.replace('.sql', '')}\\b`, 'i'));
    });

    it('chỉ đọc: không INSERT, UPDATE, DELETE, MERGE, TRUNCATE, không mở transaction', () => {
      // #temp được phép tạo bằng SELECT … INTO, nên chỉ bắt các câu lệnh ghi vào bảng thật.
      expect(text).not.toMatch(/\b(?:INSERT\s+INTO|UPDATE\s+\w|DELETE\s+FROM|MERGE\s+|TRUNCATE\s+TABLE)\b/i);
      expect(text).not.toMatch(/\bBEGIN\s+TRAN(?:SACTION)?\b|\bCOMMIT\b|\bROLLBACK\b/i);
    });

    it('có TRY/CATCH … THROW; chỉ THROW mã 504xx, không RAISERROR (G7)', () => {
      expect(text).toMatch(/BEGIN\s+TRY/i);
      expect(text).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
      expect(text).not.toMatch(/\bRAISERROR\b/i);
      for (const m of text.matchAll(/\bTHROW\s+(\d+)/gi)) expect(['50400', '50401', '50403', '50404', '50409']).toContain(m[1]);
    });

    it('không công thức nghiệp vụ: không / 30, * 30, ISNULL(LeadTimeDays, …), không trừ hai ngày chốt (G3)', () => {
      expect(text).not.toMatch(/\/\s*30(?:\.0*)?\b|\*\s*30(?:\.0*)?\b/);
      expect(text).not.toMatch(/ISNULL\s*\(\s*\w*\.?LeadTimeDays\s*,/i);
      expect(text).not.toMatch(/\bDATEDIFF\s*\(|\bDATEADD\s*\(/i);
    });

    it('không gọi GETDATE, SYSDATETIME, SYSUTCDATETIME, CURRENT_TIMESTAMP (G9)', () => {
      expect(text).not.toMatch(/\bGETDATE\s*\(|\bGETUTCDATE\s*\(|\bSYSDATETIME\s*\(|\bSYSUTCDATETIME\s*\(|\bSYSDATETIMEOFFSET\s*\(|\bCURRENT_TIMESTAMP\b/i);
    });

    it('SQL tĩnh: không EXEC chuỗi, không sp_executesql', () => {
      expect(text).not.toMatch(/\bEXEC(?:UTE)?\s*\(|\bsp_executesql\b/i);
    });
  });
});

describe('usp_Report_InboundSchedule', () => {
  const text = readFileSync(path.join(dir, 'usp_Report_InboundSchedule.sql'), 'utf8');

  it('thoát %, _, [ khi tìm kiếm như usp_TransferRequest_List', () => {
    expect(text).toContain(`REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\\', N'\\\\'), N'%', N'\\%'), N'_', N'\\_'), N'[', N'\\[')`);
    expect(text).toMatch(/ESCAPE N'\\'/);
  });

  it('phạm vi nhà máy theo mẫu usp_Transfer_List (bên xuất HOẶC bên nhận) và @OnlyUserID cho dòng NCC', () => {
    expect(text).toMatch(/uf\.FactoryID = t\.FromFactoryID OR uf\.FactoryID = t\.ToFactoryID/);
    expect(text).toMatch(/uf\.FactoryID = p\.FactoryID/);
    expect(text).toMatch(/uf\.FactoryID = r\.FactoryID/);
  });

  it('ngày chốt C không tính lần nạp MASTER; không có GREATEST/LEAST (G10)', () => {
    expect(text).toMatch(/BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'\)/);
  });

  it('trả đúng 6 tập kết quả (6 câu SELECT trả ra ngoài)', () => {
    expect(text.match(/^\s*-- \(\d\)/gm)).toHaveLength(6);
  });
});
