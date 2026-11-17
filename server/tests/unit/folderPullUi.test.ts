// B2 phía giao diện (AC-SUP-04.23): không có môi trường React riêng nên quét mã nguồn + logic thuần (thông lệ importDropZone.test.ts);
// chạy thật trên trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

describe('AC-SUP-04.23: khối "Nạp từ thư mục máy chủ"', () => {
  it('AC-SUP-04.23: chữ VI và EN cùng đủ khóa, đủ lý do bỏ qua file; mọi lý do server có thể trả đều có chữ', () => {
    expect(Object.keys(en.daily.folder).sort()).toEqual(Object.keys(vi.daily.folder).sort());
    expect(Object.keys(en.daily.folder.reason).sort()).toEqual(Object.keys(vi.daily.folder.reason).sort());
    const domain = readFileSync(path.resolve(__dirname, '../../src/modules/import/domain/dailyFolder.ts'), 'utf8');
    const reasons = /export type FolderIgnoreReason =([^;]+);/.exec(domain)![1].match(/'(\w+)'/g)!.map((r) => r.slice(1, -1));
    expect(Object.keys(vi.daily.folder.reason).sort()).toEqual([...reasons].sort());
  });

  it('AC-SUP-04.23: giao diện chỉ chọn ngày trong danh sách server trả, không có ô nhập đường dẫn', () => {
    const card = src('imports/FolderPullCard.tsx');
    expect(card).toContain('<Select');
    expect(card).not.toMatch(/<Input|type="text"|type="file"|webkitdirectory|showDirectoryPicker/);
    const api = src('imports/importsApi.ts');
    expect(api).toContain("'/imports/folder/daily-set/preview', { body: { date } }");
    expect(api).toContain("'/imports/folder/daily-set', { body: { date, checksums,");
  });

  it('AC-SUP-04.23: tab Bộ ngày chốt dùng FolderPullCard; chọn file hoặc thả file xóa nguồn thư mục; có trạng thái trống và lỗi không chặn nạp bằng file', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect(tab).toContain('<FolderPullCard');
    expect(tab).toContain("kind: 'folder'");
    expect(tab).toMatch(/function acceptFiles\(next: File\[\]\) \{\s+setFiles\(next\);\s+setSource\(null\);/);
    expect(src('imports/FolderPullCard.tsx')).toContain('data-testid="folder-empty"');
    expect(tab).toContain('.catch(() => undefined)'); // lỗi danh sách ngày: ẩn khối, các cách nạp khác vẫn dùng
  });

  it('AC-SUP-04.23: không dùng File System Access API (chủ dự án chọn thư mục ở máy chủ)', () => {
    for (const f of ['imports/DailySetTab.tsx', 'imports/FolderPullCard.tsx', 'imports/DropZone.tsx', 'imports/importsApi.ts']) {
      expect(src(f), f).not.toMatch(/showDirectoryPicker|webkitGetAsEntry|getAsFileSystemHandle/);
    }
  });
});
