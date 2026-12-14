// Giao diện xem trước khi chuyển hàng (US-SUP-15, BR-83). Theo thông lệ của dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn.
// Các bề rộng màn hình, VI/EN, sáng/tối, đang tải và lỗi chạy trên trình duyệt với API giả, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/transferRequests.js';
import type { ManualPreviewParams } from '../../../client/src/transfers/transferRequestApi.js';
import { manualPreviewKey } from '../../../client/src/transfers/transferRequestLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const panel = noComments(read('transfers/ManualTransferPreviewPanel.tsx'));
const dialog = noComments(read('transfers/ManualTransferDialog.tsx'));

const params: ManualPreviewParams = { factoryId: 1, partnerFactoryId: 2, direction: 'OUT', materialId: 9, requestedQtyKg: 600 };

describe('Xem trước ở bước xem lại (BR-83)', () => {
  it('AC-SUP-15.30: khối xem trước nằm ở bước xem lại, hiện hai kho, hiện tại và sau khi chuyển, kèm câu lượng đã hứa khi > 0', () => {
    expect(dialog).toMatch(/step === 'review'[\s\S]*<ManualTransferPreviewPanel key=\{manualPreviewKey\(preview\)\} params=\{preview\} \/>/);
    expect(panel).toMatch(/factory=\{donor\}[\s\S]*factory=\{receiver\}/);
    expect(panel).toMatch(/stock=\{factory\.current\}[\s\S]*stock=\{factory\.after\}/);
    expect(panel).toContain('donor.committedKg > 0 &&');
    expect(vi.manual.previewCommitted('500', '300', '200')).toBe('Đã trừ 500 kg hứa chuyển trước đó (đề nghị 300, TO chờ xuất 200).');
    expect(en.manual.previewCommitted('500', '300', '200')).toContain('500 kg already promised');
  });

  it('AC-SUP-15.31: bước xác nhận dưới mức giữ (BR-73) giữ nguyên, không có khối xem trước', () => {
    const warning = dialog.slice(dialog.indexOf("step === 'warning'"), dialog.indexOf("step === 'review'"));
    expect(warning).toContain('m.warningRemaining');
    expect(warning).not.toContain('ManualTransferPreviewPanel');
  });

  it('AC-SUP-15.32: đổi chiều, nhà máy, nguyên liệu hoặc số kg là khối mới; request cũ bị hủy nên kết quả về muộn không hiện', () => {
    const changed: Partial<ManualPreviewParams>[] = [{ direction: 'IN' }, { partnerFactoryId: 3 }, { factoryId: 4 }, { materialId: 10 }, { requestedQtyKg: 601 }];
    for (const change of changed) expect(manualPreviewKey({ ...params, ...change })).not.toBe(manualPreviewKey(params));
    expect(panel).toContain('return () => controller.abort();');
    expect(panel.match(/if \(!controller\.signal\.aborted\)|if \(controller\.signal\.aborted\) return;/g)).toHaveLength(2);
  });

  it('AC-SUP-15.34: không nhu cầu ghi nhãn mức thay số ngày; kho chưa có số tồn ghi "chưa có tồn"', () => {
    expect(panel).toMatch(/stock\.doi === null \? \(\s*<dd>\{t\.position\.level\.NO_DEMAND\}<\/dd>/);
    expect(panel).toMatch(/stock === null \? \(\s*<dd[^>]*>\{m\.partnerNoStock\}<\/dd>/);
    expect(vi.manual.partnerNoStock).toBe('chưa có tồn');
  });

  it('AC-SUP-15.35: đang tải và lỗi có câu báo, nút thử lại; nút tạo không phụ thuộc kết quả xem trước', () => {
    expect(panel).toContain('role="status"');
    expect(panel).toContain('role="alert"');
    expect(panel).toMatch(/onClick=\{\(\) => setAttempt\(\(a\) => a \+ 1\)\}>\s*\{m\.previewRetry\}/);
    expect(dialog).toMatch(/<Button variant="primary" loading=\{busy\} onClick=\{\(\) => send\(false\)\} autoFocus>/);
    expect(vi.manual.previewError).toContain('Vẫn tạo được đề nghị');
    expect(en.manual.previewError).toContain('You can still create the request');
  });

  it('AC-SUP-15.37: giao diện không tính lượng còn lại hay số ngày', () => {
    expect(panel).not.toMatch(/(kg|doi|Kg)\s*[-+*/]\s*\w/);
    expect(panel).not.toMatch(/[-+*/]\s*(donor|receiver|stock|factory)\./);
    expect(panel).not.toContain('Math.');
  });
});
