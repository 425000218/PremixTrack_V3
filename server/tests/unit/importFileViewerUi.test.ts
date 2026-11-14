// US-SUP-12 phía giao diện: dự án không có môi trường React riêng, nên test theo thông lệ (forecastVersionUi.test.ts): logic thuần import
// thẳng từ client/src, phần React kiểm bằng quét mã nguồn; chạy thật trên trình duyệt ghi ở mô tả PR (ảnh docs/playwright-mcp/).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';
import { cellText, columnLetter, headerLabel } from '../../../client/src/imports/importFileViewerLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

describe('Hộp xem nội dung file (logic thuần)', () => {
  it('AC-SUP-12.3: tên cột Excel A…Z, AA, AZ, BA; nhãn cột lấy dòng tiêu đề, ô trống → tên cột', () => {
    expect([0, 1, 25, 26, 51, 52, 701, 702].map(columnLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
    const header = { rowNumber: 1, cells: ['Mã NL', null, '  ', 7] };
    expect([0, 1, 2, 3, 4].map((i) => headerLabel(header, i))).toEqual(['Mã NL', 'B', 'C', '7', 'E']);
    expect(headerLabel(null, 0)).toBe('A');
  });

  it('AC-SUP-12.3: ô hiện đúng giá trị thô (số không định dạng, ngày Excel là số serial, rỗng = trống)', () => {
    expect([1234.5, 46300, true, 'RM001', null].map(cellText)).toEqual(['1234.5', '46300', 'true', 'RM001', '']);
  });
});

describe('Giao diện lịch sử nạp: nút, hộp xem, VI/EN (quét mã nguồn)', () => {
  const history = src('imports/HistoryTab.tsx');
  const viewer = src('imports/ImportFileViewer.tsx');
  const api = src('imports/importsApi.ts');

  it('AC-SUP-12.2, AC-SUP-12.3: mỗi dòng lịch sử có "Xem nội dung" và "Tải file gốc" (aria-label nêu số lần nạp); hộp xem có nút tải', () => {
    expect(history).toMatch(/onClick=\{\(\) => setViewing\(r\)\} aria-label=\{h\.file\.viewAria/);
    expect(history).toMatch(/onClick=\{\(\) => download\(r\)\}[^>]*aria-label=\{h\.file\.downloadAria/);
    expect(history).toContain('<ImportFileViewer');
    expect(viewer).toMatch(/onClick=\{download\}/);
    expect(api).toContain('`/imports/${batch.batchId}/file`');
    expect(api).toContain('`/imports/${batchId}/content?${queryString}`');
  });

  it('AC-SUP-12.3: bảng dùng DataTable (phân trang Tất cả/50/20/10, tìm ở server), đổi sheet về trang 1; không dangerouslySetInnerHTML', () => {
    expect(viewer).toContain('<DataTable');
    expect(viewer).toMatch(/toQueryString\(query, \{ sheet \}\)/);
    expect(viewer).toMatch(/setQuery\(\(q\) => \(\{ \.\.\.q, page: 1, search: '' \}\)\)/);
    expect(viewer + history).not.toContain('dangerouslySetInnerHTML');
  });

  it('AC-SUP-12.5: 404 → báo "không còn trên máy chủ" (không lỗi trang), nút tải tắt trong hộp; tải lỗi ở danh sách → báo trong thẻ', () => {
    expect(viewer).toMatch(/err\.status === 404\) setMissing\(true\)/);
    expect(viewer).toMatch(/disabled=\{missing\}/);
    expect(viewer).toMatch(/\{missing \? \(/);
    expect(history).toMatch(/err\.status === 404 \? h\.file\.missing/);
    expect(history).toMatch(/role="alert">\s*\{downloadError\}/);
  });

  it('VI/EN đủ khóa và khác nhau', () => {
    const keys = Object.keys(vi.history.file).sort();
    expect(Object.keys(en.history.file).sort()).toEqual(keys);
    expect(vi.history.file.download).toBe('Tải file gốc');
    expect(vi.history.file.view).toBe('Xem nội dung');
    expect(en.history.file.download).toBe('Download original');
    expect(vi.history.file.title('12')).not.toBe(en.history.file.title('12'));
  });
});
