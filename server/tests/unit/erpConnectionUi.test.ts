// B3b phía giao diện (AC-SUP-04.27, .28, .31, .26): không có môi trường React riêng nên quét mã nguồn + khóa chữ (thông lệ importDropZone.test.ts);
// chạy thật trên trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

describe('AC-SUP-04.31: mục "Chi tiết kết nối"', () => {
  it('AC-SUP-04.31: chữ VI và EN cùng đủ khóa (kể cả tiêu đề cột)', () => {
    expect(Object.keys(en.daily.erp.connection).sort()).toEqual(Object.keys(vi.daily.erp.connection).sort());
    expect(Object.keys(en.daily.erp.connection.col).sort()).toEqual(['method', 'ms', 'path', 'sha256', 'size', 'status']);
    expect(Object.keys(vi.daily.erp.connection.col).sort()).toEqual(['method', 'ms', 'path', 'sha256', 'size', 'status']);
  });

  it('AC-SUP-04.27: giao diện không tự kiểm quyền: chỉ hiện khi server trả connection; component không đọc quyền người dùng', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect(tab).toContain('{connection && <ErpConnectionDetails');
    expect(tab).toContain('p.connection ?? null');
    expect(tab).toContain('erpResult?.connection ?? null');
    expect(tab).not.toMatch(/system-config|permissions/);
    expect(src('imports/ErpConnectionDetails.tsx')).not.toMatch(/system-config|permissions|useAuth/);
  });

  it('AC-SUP-04.31: mục gập đóng mặc định, bảng nằm trong khung cuộn ngang riêng, đường dẫn dài tự xuống dòng, vùng chạm ≥ 40px ở màn hẹp', () => {
    const c = src('imports/ErpConnectionDetails.tsx');
    expect(c).toContain('<details');
    expect(c).not.toMatch(/<details[^>]*\bopen\b/);
    expect(c).toContain('overflow-x-auto');
    expect(c).toContain('break-all');
    expect(c).toContain('max-md:min-h-10');
  });

  it('AC-SUP-04.28: chỉ hiện phương thức, đường dẫn, mã, ms, kích thước, SHA-256; không có header, khóa', () => {
    const c = src('imports/ErpConnectionDetails.tsx');
    expect(c).not.toMatch(/apiKey|api-key|X-API-Key|headers/i);
    expect(src('imports/importsApi.ts')).toMatch(/export interface ErpCall \{\s+method: string;\s+path: string;\s+status: number;\s+ms: number;\s+size: number;\s+sha256\?: string;\s+\}/);
  });

  it('AC-SUP-04.28: đổi nguồn file hoặc đổi sang thư mục xóa chi tiết kết nối cũ', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect(tab).toMatch(/setSource\(null\);\s+setConnection\(null\);/);
    expect(tab).toMatch(/setConnection\(null\);\s+setFolderIgnored\(p\.folder\.ignored\);/);
  });
});
