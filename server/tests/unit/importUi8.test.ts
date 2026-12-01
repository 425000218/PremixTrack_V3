// UI-8 (AC-SUP-04.41 → .45, kế hoạch giao diện chủ dự án duyệt 30/11/2026): bố cục tab Bộ ngày chốt của màn Nạp dữ liệu.
// Không có môi trường React riêng nên quét mã nguồn + hàm thuần (thông lệ importDropZone.test.ts); đo trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';
import { DAILY_TYPES, FILE_PATTERN, latestBatchQuery } from '../../../client/src/imports/dailyFileLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

describe('UI-8: tab Bộ ngày chốt', () => {
  it('AC-SUP-04.41: bảng đủ 5 loại của bộ theo thứ tự, mỗi dòng có loại, mẫu tên file, lần nạp gần nhất, kết quả', () => {
    expect([...DAILY_TYPES]).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']);
    expect(Object.keys(FILE_PATTERN).sort()).toEqual([...DAILY_TYPES].sort());
    expect(src('imports/dailyFileLogic.ts')).not.toMatch(/from 'react'|\.tsx'|^import (?!type)/m); // CI server không cài thư viện của client
    const table = src('imports/DailyFileTable.tsx');
    for (const k of ['f.col.type', 'f.col.pattern', 'f.col.last', 'f.col.result']) expect(table).toContain(k);
    expect(src('imports/DailySetTab.tsx')).toContain('<DailyFileTable reloadKey={historyKey} />');
    expect(src('imports/DailySetTab.tsx')).toContain('setHistoryKey((k) => k + 1)'); // ghi xong thì tải lại lần nạp gần nhất
  });

  it('AC-SUP-04.41: lần nạp gần nhất lấy từ API lịch sử nạp sẵn có (lọc loại, mới nhất trước), không thêm API; chỉ hiện số server trả (G3)', () => {
    const q = new URLSearchParams(latestBatchQuery('POR'));
    expect(q.get('batchType')).toBe('POR');
    expect(q.get('sort')).toBe('importedAt');
    expect(q.get('order')).toBe('desc');
    expect(['10', '20', '50', 'all']).toContain(q.get('pageSize')); // cỡ trang server nhận (GV-08)
    const table = src('imports/DailyFileTable.tsx');
    expect(table).toContain('listImportBatches(latestBatchQuery(bt)');
    expect(table).toContain('res.data[0] ?? null');
    expect(table).not.toMatch(/fetch\(|apiGet|apiRequest/);
    expect(table).not.toMatch(/validRows\s*[-+*/]|totalRows\s*[-+*/]|\/\s*b\.totalRows/); // không tự tính tỷ lệ hay hiệu
    expect(table).toContain("() => [bt, 'error' as const]"); // lỗi gọi chỉ làm ô hiện "—", không chặn nạp
  });

  it('AC-SUP-04.42: 375 px không cuộn ngang trang: từ 640 px là bảng, dưới 640 px là danh sách; khung chờ .skeleton khi đang tải', () => {
    const table = src('imports/DailyFileTable.tsx');
    expect(table).toContain('max-sm:hidden');
    expect(table).toContain('<ul className="divide-y divide-line sm:hidden"');
    expect(table).toContain('<Skeleton');
    expect(table).toContain('aria-busy={loading || undefined}');
    expect(table).not.toMatch(/gradient/);
  });

  it('AC-SUP-04.43: ba cách nạp là ba tab của Tabs chung trong khối "Nạp bộ mới"; tab thư mục/ERP chỉ có khi server trả trạng thái', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect(tab).toContain('<Tabs<SourceTab> label={d.source.label} idPrefix="daily-source"');
    expect(tab).toContain("...(folderDates !== null ? [{ id: 'folder' as const");
    expect(tab).toContain("...(erpStatus !== null ? [{ id: 'erp' as const");
    for (const id of ['file', 'folder', 'erp']) expect(tab).toContain(`<TabPanel idPrefix="daily-source" id="${id}">`);
    for (const card of ['FolderPullCard.tsx', 'ErpPullCard.tsx']) expect(src(`imports/${card}`), card).not.toMatch(/rounded-card border border-line bg-surface p-3/);
  });

  it('AC-SUP-04.43: nút "Ghi dữ liệu" ở khối xem trước, dùng chung cho cả ba nguồn, cùng điều kiện bật như trước (canCommit, nạp bù, đang bận)', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect((tab.match(/t\.imports\.common\.writeData/g) ?? []).length).toBe(1);
    const write = tab.slice(tab.indexOf('<Button variant="primary" disabled={(files.length === 0 && !source)'));
    expect(write).toMatch(/^<Button variant="primary" disabled=\{\(files\.length === 0 && !source\) \|\| !preview\.canCommit \|\| backfillBlocked \|\| busy !== null\} onClick=\{\(\) => run\('commit'\)\}/);
    expect(tab.indexOf("run('commit')")).toBeGreaterThan(tab.indexOf('{preview && ('));
  });

  it('AC-SUP-04.44: lỗi theo dòng nằm trong FoldBlock, tiêu đề kèm số lỗi; ít lỗi (≤ 10) mở sẵn, nhiều hơn thì gập; thông báo từ chối luôn hiện', () => {
    const tab = src('imports/DailySetTab.tsx');
    expect(tab).toContain('const ISSUES_OPEN_MAX = 10;');
    expect(tab).toContain('errors.length <= ISSUES_OPEN_MAX');
    expect(tab).toMatch(/<FoldBlock\s+title=\{d\.issuesTitle\}\s+summary=\{d\.issuesSummary\(num\(errors\.length\)\)\}/);
    expect(tab).toContain('<IssueTable issues={errors} />');
    expect(tab).toContain('{errors.length > 0 && <p role="alert" className={ALERT_ERROR}>{d.rejected(num(errors.length))}</p>}');
  });

  it('AC-SUP-04.45: chữ mới đủ khóa ở VI và EN; câu "nạp bằng file" trỏ tới tab File Excel thay cho "ở trên"', () => {
    expect(Object.keys(en.daily.files).sort()).toEqual(Object.keys(vi.daily.files).sort());
    expect(Object.keys(en.daily.files.col).sort()).toEqual(Object.keys(vi.daily.files.col).sort());
    expect(Object.keys(en.daily.source).sort()).toEqual(Object.keys(vi.daily.source).sort());
    expect(vi.daily.files.rows('1,842', '1,842')).toBe('1,842/1,842 dòng hợp lệ');
    for (const s of [vi.daily.erp.notConfigured, vi.daily.folder.empty, vi.daily.erp.unreachable('h')]) expect(s).toContain('"File Excel"');
    for (const s of [en.daily.erp.notConfigured, en.daily.folder.empty, en.daily.erp.unreachable('h')]) expect(s).toContain('"Excel files"');
  });
});
