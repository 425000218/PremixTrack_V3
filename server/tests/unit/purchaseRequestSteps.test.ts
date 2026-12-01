// Bước trạng thái ngang của Đề nghị mua (AC-SUP-07.12 → .16): vị trí bước theo trạng thái server trả, nhánh hủy/hết hạn riêng,
// bản đầy đủ ở chi tiết, bản thu gọn ở danh sách, không tính trạng thái ở giao diện (G3). requestSteps.ts là hàm thuần nên chạy ở đây;
// phần nối giao diện kiểm bằng đọc mã nguồn (client chưa có bộ chạy test riêng).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Step {
  key: string;
  state: string;
}
interface Mod {
  requestSteps(s: string): Step[];
  currentPosition(s: Step[]): number;
}
const dir = path.resolve(__dirname, '../../../client/src/purchase-requests');
const { requestSteps, currentPosition } = (await import(/* @vite-ignore */ pathToFileURL(path.join(dir, 'requestSteps.ts')).href)) as Mod;
const norm = (f: string) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const src = (f: string) => norm(path.join(dir, f));
const msg = norm(path.resolve(__dirname, '../../../client/src/i18n/messages/purchaseRequests.ts'));
const pair = (s: Step[]) => s.map((x) => `${x.key}:${x.state}`);

describe('AC-SUP-07.12: bước theo vòng đời thật (BR-27, BR-27a), không bịa trạng thái', () => {
  it('SENT → Đã gửi hiện tại, Đã có PO chưa tới', () => expect(pair(requestSteps('SENT'))).toEqual(['SENT:current', 'MATCHED:upcoming']));
  it('MATCHED → cả hai bước đã qua', () => expect(pair(requestSteps('MATCHED'))).toEqual(['SENT:done', 'MATCHED:done']));
  it('chỉ dùng bốn trạng thái của hệ thống, không có bước "Đã tạo"', () => {
    const all = ['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED'].flatMap((s) => requestSteps(s).map((x) => x.key));
    expect(new Set(all)).toEqual(new Set(['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED']));
  });
});

describe('AC-SUP-07.13: hủy và hết hạn là nhánh riêng, không vẽ như bước tiến', () => {
  it('CANCELLED thay bước Đã có PO bằng nhánh kết thúc', () => expect(pair(requestSteps('CANCELLED'))).toEqual(['SENT:done', 'CANCELLED:ended']));
  it('EXPIRED cũng là nhánh kết thúc', () => expect(pair(requestSteps('EXPIRED'))).toEqual(['SENT:done', 'EXPIRED:ended']));
  it('nhánh hủy dùng màu Nguy cấp (danger), có hình ✕ riêng', () => {
    const s = src('RequestStepper.tsx');
    expect(s).toMatch(/CANCELLED[\s\S]{0,120}border-danger bg-danger/);
    expect(s).toContain('CHIP_ICON');
  });
});

describe('AC-SUP-07.14: bản đầy đủ ở chi tiết, có chữ và ngày có sẵn', () => {
  const s = src('RequestStepper.tsx');
  it('đã qua ✓ màu success, hiện tại màu primary, chưa tới nhạt', () => {
    expect(s).toContain('border-success bg-success');
    expect(s).toContain('border-primary bg-primary');
    expect(s).toContain('border-line-strong bg-surface-raised text-fg-muted');
  });
  it('mỗi bước có chữ trạng thái (Đã qua/Hiện tại/Chưa tới/Kết thúc), aria-current cho bước hiện tại', () => {
    expect(s).toContain('s[st.state');
    expect(s).toContain('aria-current');
    for (const w of ["'Đã qua'", "'Hiện tại'", "'Chưa tới'", "'Kết thúc'", "'Done'", "'Current'", "'Upcoming'", "'Ended'"]) expect(msg).toContain(w);
  });
  it('chỉ vẽ ngày API có: thời điểm tạo cho bước Đã gửi, số PO cho bước Đã có PO', () => {
    expect(s).toContain('r.createdAt');
    expect(s).toContain('r.matchedPoNumber');
    expect(s).not.toMatch(/matchedAt|cancelledAt|expiredAt/);
  });
  it('chi tiết đề nghị dùng RequestStepper', () => expect(src('DetailPanels.tsx')).toContain('<RequestStepper request={r} />'));
});

describe('AC-SUP-07.15: bản thu gọn ở danh sách, không làm dòng cao hơn', () => {
  it('cột trạng thái có chấm nối cạnh nhãn chữ, chấm dùng cỡ cố định ≤ 10px', () => {
    const list = src('RequestListTab.tsx');
    expect(list).toMatch(/<RequestStepDots status=\{r\.requestStatus\} \/>\s*<RequestStatusChip status=\{r\.requestStatus\} /);
    const s = src('RequestStepper.tsx');
    expect(s).toContain('size-2.5');
    expect(s).toMatch(/role="img" aria-label=\{s\.compactLabel/);
  });
  it('vị trí bước nổi bật: SENT 1/2, MATCHED 2/2, CANCELLED 2/2', () => {
    expect(currentPosition(requestSteps('SENT'))).toBe(1);
    expect(currentPosition(requestSteps('MATCHED'))).toBe(2);
    expect(currentPosition(requestSteps('CANCELLED'))).toBe(2);
  });
});

describe('AC-SUP-07.16: không tính trạng thái ở giao diện (G3), song ngữ, token màu', () => {
  const s = src('RequestStepper.tsx');
  it('không so sánh ngày để suy ra trạng thái; trạng thái lấy từ r.requestStatus', () => {
    expect(s).toContain('requestSteps(r.requestStatus)');
    expect(s).not.toMatch(/new Date|Date\.now|\.getTime\(/);
  });
  it('màu chỉ qua token, không mã hex', () => expect(s).not.toMatch(/#[0-9a-fA-F]{3,6}\b/));
  it('chữ VI và EN đủ cho bốn trạng thái và tiêu đề', () => {
    for (const w of ["'Tiến trình đề nghị'", "'Request progress'", "'Đã gửi'", "'Sent'", "'Đã có PO'", "'PO received'", "'Hết hạn'", "'Expired'", "'Đã hủy'", "'Cancelled'"]) expect(msg).toContain(w);
  });
});
