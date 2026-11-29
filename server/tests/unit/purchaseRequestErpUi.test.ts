// Kiểm tĩnh giao diện gửi đề nghị mua sang ERP (AC-SUP-07.21 → .26, .30) và cột X-Request-Id ở "Chi tiết kết nối" (AC-SUP-04.40).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(join(__dirname, '../../../client/src', p), 'utf8').replace(/\r\n/g, '\n');
// Gộp khoảng trắng để kiểm không phụ thuộc cách xuống dòng của prettier.
const section = read('purchase-requests/ErpStatusSection.tsx').replace(/\s+/g, ' ');
const page = read('purchase-requests/PurchaseRequestsPage.tsx');
const listTab = read('purchase-requests/RequestListTab.tsx');
const msg = read('i18n/messages/purchaseRequests.ts');

describe('AC-SUP-07.25, .26: mục ERP trong khung chi tiết đề nghị', () => {
  it('AC-SUP-07.25: hỏi server GET /purchase-requests/:id/erp (không gọi ERP trực tiếp), lỗi coi như "chưa rõ"', () => {
    expect(read('purchase-requests/purchaseRequestApi.ts')).toContain('`/purchase-requests/${requestId}/erp`');
    expect(section).toContain('getErpStatus(request.requestId, ctrl.signal)');
    expect(section).toContain("setStatus({ state: 'UNKNOWN'");
    expect(section).not.toMatch(/api\/erp\/v1|X-API-Key|fetch\(/);
  });

  it('AC-SUP-07.26: nút "Gửi ERP" chỉ khi có quyền tạo, đề nghị SENT và ERP chưa có (hoặc chưa rõ); gửi xong tải lại trạng thái', () => {
    expect(section).toContain(
      "canSend && request.requestStatus === 'SENT' && status !== null && (status.state === 'NOT_FOUND' || status.state === 'UNKNOWN')",
    );
    expect(section).toContain('setResult(await sendToErp(request.requestId));');
    expect(section).toContain('setReload((k) => k + 1);');
    expect(listTab).toContain('erp={<ErpStatusSection request={detail} canSend={canCreate} />}');
    expect(page).toMatch(/<RequestListTab\s+canCreate=\{canCreate\}/);
  });

  it('AC-SUP-07.25: có PO chỉ để biết, nói rõ đề nghị chuyển "Đã có PO" qua khớp PO như cũ (BR-27b); hiện X-Request-Id', () => {
    expect(section).toContain(
      'status?.state === \'PO_CREATED\' && <p className="text-xs text-fg-muted">{e.poHint}</p>',
    );
    expect(section).toContain('e.correlation(');
    expect(section).not.toMatch(/changeRequestStatus|'MATCHED'/);
  });
});

describe('AC-SUP-07.21 → .24: kết quả gửi ERP sau khi tạo', () => {
  it('AC-SUP-07.22: thông báo "Đã tạo" vẫn hiện; thêm dòng đếm đã gửi / đã có / chưa gửi được và lý do từng mã', () => {
    expect(page).toContain('<CreatedErpSummary created={created} />');
    expect(page).toContain("count((r) => r.erp!.outcome === 'SENT')");
    expect(page).toContain("count((r) => r.erp!.outcome === 'REPLAY')");
    expect(page).toContain('e.failedLine(r.requestCode, erpResultText(t, r.erp!))');
  });

  it('AC-SUP-07.30: chữ VI và EN đủ khóa, thông báo lỗi dịch theo mã ở client', () => {
    for (const k of [
      'NOT_CONFIGURED:',
      'NOT_FOUND:',
      'RECEIVED:',
      'PO_CREATED:',
      'UNKNOWN:',
      'poHint:',
      'send:',
      'summary:',
      'REQUEST_CODE_REUSED:',
      'ERP_INCOMPLETE_REQUEST:',
      'ERP_TIMEOUT:',
    ]) {
      expect(msg.split(k).length - 1, k).toBeGreaterThanOrEqual(2);
    }
    expect(msg).toContain("send: 'Gửi ERP'");
    expect(msg).toContain("send: 'Send to ERP'");
    expect(section).toContain('errors[code]');
  });
});

describe('AC-SUP-04.40: cột X-Request-Id ở "Chi tiết kết nối"', () => {
  it('AC-SUP-04.40: hiện mã đầy đủ cạnh đường dẫn, mã HTTP, ms; nhãn VI/EN', () => {
    const details = read('imports/ErpConnectionDetails.tsx');
    expect(details).toContain("(['method', 'path', 'status', 'ms', 'size', 'requestId', 'sha256'] as const)");
    expect(details).toContain("{r.requestId || '—'}");
    expect(read('imports/importsApi.ts')).toContain('requestId: string;');
    expect(read('i18n/messages/imports.ts').split("requestId: 'X-Request-Id'").length - 1).toBe(2);
  });
});
