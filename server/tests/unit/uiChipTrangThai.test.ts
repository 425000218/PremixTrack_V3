// UI-4 (chủ dự án duyệt 30/11/2026): chip trạng thái bấm được ở Đề nghị mua (AC-SUP-07.34 → .36) và chip + vạch ba bước của TO
// (AC-LOC-04.6, .7). Theo thông lệ dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../../client/src/i18n/dictionary.js';
import { canChangeNeed, canChangeRequest, flashKey } from '../../../client/src/purchase-requests/statusChange.js';
import { transferSteps } from '../../../client/src/transfers/transferSteps.js';
import { transferDisplayStatus, type LineDisplayStatus } from '../../src/modules/transfer/domain/transferStatus.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

describe('AC-SUP-07.34: chip bấm được chỉ khi có quyền và dòng chưa ở trạng thái cuối', () => {
  it('đề nghị mua: chỉ SENT + purchase-request.status', () => {
    expect(canChangeRequest(true, 'SENT')).toBe(true);
    expect(canChangeRequest(false, 'SENT')).toBe(false);
    for (const s of ['MATCHED', 'EXPIRED', 'CANCELLED'] as const) expect(canChangeRequest(true, s), s).toBe(false);
  });

  it('dòng cần mua: chỉ CHỜ + purchase-need.edit', () => {
    expect(canChangeNeed(true, 'WAITING')).toBe(true);
    expect(canChangeNeed(false, 'WAITING')).toBe(false);
    for (const s of ['CONVERTED', 'DROPPED'] as const) expect(canChangeNeed(true, s), s).toBe(false);
  });

  it('quyền vẫn đọc từ mã quyền của người dùng ở trang', () => {
    const page = read('purchase-requests/PurchaseRequestsPage.tsx');
    expect(page).toContain("can(user, 'purchase-request.status')");
    expect(page).toContain("can(user, 'purchase-need.edit')");
  });

  it('chip là <button> chỉ khi có onChange, còn lại là <span> chỉ xem', () => {
    const chips = read('purchase-requests/StatusChips.tsx');
    expect(chips).toContain('if (!onChange) return <span');
    expect(chips.match(/<button /g)).toHaveLength(1);
    expect(chips).toContain('type="button"');
  });

  it('không còn nút "Đổi trạng thái" riêng; cả hai bảng và panel mở đúng hộp thoại hiện có', () => {
    for (const [file, dialog] of [['RequestListTab.tsx', '<ChangeStatusDialog'], ['NeedListTab.tsx', '<ChangeNeedDialog']] as const) {
      const src = read(`purchase-requests/${file}`);
      expect(src, file).not.toContain('pr.changeStatus');
      expect(src, file).toContain(dialog);
      expect(src.match(/StatusChip status=\{(r|detail)\./g), file).toHaveLength(2);
    }
    expect(read('purchase-requests/NeedListTab.tsx')).not.toContain("key: 'actions'");
  });
});

describe('AC-SUP-07.35: chip có nhãn đọc màn hình, vùng chạm, token màu', () => {
  const chips = read('purchase-requests/StatusChips.tsx');
  it('nhãn VI, EN nêu trạng thái hiện tại và việc bấm', () => {
    const vi = MESSAGES.vi.purchaseRequests;
    const en = MESSAGES.en.purchaseRequests;
    expect(vi.statusButton(vi.requestStatus.SENT)).toBe('Trạng thái: Đã gửi (SENT). Bấm để đổi');
    expect(en.statusButton(en.requestStatus.SENT)).toContain(en.requestStatus.SENT);
    expect(vi.statusButton(vi.needStatus.WAITING)).toBe('Trạng thái: Chờ. Bấm để đổi');
  });
  it('nút gắn aria-label, aria-haspopup, vòng focus, cao ≥ 40px ở màn hẹp', () => {
    for (const k of ['aria-label={label}', 'aria-haspopup="dialog"', 'FOCUS_RING', 'max-md:min-h-10']) expect(chips).toContain(k);
    expect(chips).not.toMatch(/#[0-9a-fA-F]{3,6}\b|text-white|bg-white/);
  });
});

describe('AC-SUP-07.36: dòng vừa đổi trạng thái sáng nhẹ; mô tả đầu trang một dòng', () => {
  it('khóa gồm trạng thái mới, nên chỉ khớp sau khi bảng tải lại', () => {
    expect(flashKey(7, 'MATCHED')).toBe('7:MATCHED');
    expect(flashKey(7, 'MATCHED')).not.toBe(flashKey(7, 'SENT'));
  });
  it('cả hai bảng bật row-flash sau khi lưu', () => {
    for (const file of ['RequestListTab.tsx', 'NeedListTab.tsx']) {
      const src = read(`purchase-requests/${file}`);
      expect(src, file).toContain('rowClassName={rowFlash.rowClassName}');
      expect(src, file).toMatch(/rowFlash\.flash\(flashKey\(/);
    }
    const hook = read('ui/useRowFlash.ts');
    expect(hook).toContain("'row-flash'");
    expect(hook).toContain('clearTimeout');
  });
  it('mô tả trang ngắn, không liệt kê mã trạng thái', () => {
    for (const lang of ['vi', 'en'] as const) {
      const s = MESSAGES[lang].purchaseRequests.page.subtitle;
      expect(s.length, s).toBeLessThanOrEqual(90);
      expect(s).not.toMatch(/SENT|MATCHED|EXPIRED|CANCELLED/);
    }
  });
});

describe('AC-LOC-04.6: vạch ba bước khớp trạng thái server tính', () => {
  it('bốn trạng thái → ba bước', () => {
    expect(transferSteps('NOT_SHIPPED')).toEqual(['done', 'todo', 'todo']);
    expect(transferSteps('IN_TRANSIT')).toEqual(['done', 'done', 'todo']);
    expect(transferSteps('PARTIAL')).toEqual(['done', 'partial', 'partial']);
    expect(transferSteps('RECEIVED')).toEqual(['done', 'done', 'done']);
  });
  it('PARTIAL đúng nghĩa ở server: vừa có dòng đã nhận vừa có dòng chưa xuất, không dòng nào đi đường', () => {
    const lines: LineDisplayStatus[] = ['RECEIVED', 'NOT_SHIPPED'];
    expect(transferDisplayStatus(lines)).toBe('PARTIAL');
    expect(transferDisplayStatus([...lines, 'IN_TRANSIT'])).toBe('IN_TRANSIT');
  });
  it('nhãn trạng thái giữ nguyên; tên bước và chữ đọc màn hình đủ VI, EN', () => {
    expect(MESSAGES.vi.transfers.status).toEqual({ NOT_SHIPPED: 'Chưa xuất', IN_TRANSIT: 'Đang đi đường', RECEIVED: 'Đã nhận', PARTIAL: 'Một phần' });
    expect(MESSAGES.vi.transfers.steps.names).toEqual(['Tạo', 'Xuất', 'Nhận']);
    expect(MESSAGES.en.transfers.steps.names).toHaveLength(3);
  });
  it('chip dùng ui/StatusChip, vạch có role img + aria-label, không đọc ngày (G3), chỉ token màu', () => {
    const s = read('transfers/TransferStatus.tsx');
    for (const k of ["from '../ui/StatusChip'", 'role="img" aria-label={label}', 'transferSteps(status)']) expect(s).toContain(k);
    expect(s + read('transfers/transferSteps.ts')).not.toMatch(/shippedDate|receivedDate|new Date|#[0-9a-fA-F]{3,6}\b/);
  });
  it('danh sách và trang chi tiết (đầu trang, từng dòng) cùng dùng TransferStatus', () => {
    expect(read('transfers/TransferListPage.tsx')).toContain('<TransferStatus status={r.displayStatus}>');
    const detail = read('transfers/TransferDetailPage.tsx');
    expect(detail).toContain('<TransferStatus status={detail.displayStatus} />');
    expect(detail).toContain('<TransferStatus status={l.displayStatus}>');
  });
});

describe('AC-LOC-04.7: số TO ở danh sách là liên kết mở chi tiết', () => {
  it('cột Số TO là Link tới /transfers/<số TO đã mã hóa>, không có nút "Chi tiết" riêng', () => {
    const list = read('transfers/TransferListPage.tsx');
    expect(list).toMatch(/<Link [^>]*to=\{`\/transfers\/\$\{encodeURIComponent\(r\.transferNumber\)\}`\}>\s*\{r\.transferNumber\}\s*<\/Link>/);
    expect(list).not.toContain("key: 'actions'");
  });
});
