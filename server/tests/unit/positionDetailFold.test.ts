// Khung chi tiết cặp về đúng trần chiều cao (US-POS-01 AC-POS-01.27 sửa 18/11/2026, AC-POS-01.28, AC-POS-01.35, AC-POS-01.38; trần AC-POS-01.29, .33).
// Cùng thông lệ với positionDetailLayout.test.ts: hàm thuần import thẳng từ client/src (đáp án tính tay); phần React kiểm bằng quét mã nguồn.
// Số đo trình duyệt (1536 × 730, 375 × 812, không cuộn ngang, khoảng cách nhãn mức) ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FOLD_KEYS, foldToOpenOnJump, jumpKeysFor, type FoldKey } from '../../../client/src/position/detailLogic.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

const none: Record<FoldKey, boolean> = { transit: false, receipts: false, sources: false, requests: false };
const only = (...keys: FoldKey[]): Record<FoldKey, boolean> => ({ ...none, ...Object.fromEntries(keys.map((k) => [k, true])) });

describe('AC-POS-01.27: TO đang đi đường và Phiếu nhận là khối đóng mặc định (sửa 30/11/2026, UI-5)', () => {
  const body = read('position/PositionDetailBody.tsx');
  const pair = read('position/PairTransferSections.tsx');

  it('đóng mặc định, đổi cặp thì đóng lại', () => {
    expect(body).toContain('const [transitOpen, setTransitOpen] = useState(false);');
    expect(body).toContain('const [receiptsOpen, setReceiptsOpen] = useState(false);');
    expect(body).toContain('    setTransitOpen(false);\n    setReceiptsOpen(false);\n  }, [factoryId, materialId, snapshotDate]);');
  });

  it('khung trượt và trang đầy đủ cùng một danh sách khối (không còn rẽ nhánh theo layout, không còn hàng nút gập)', () => {
    expect(body).not.toMatch(/drawer && [^\n]*(transit|receipts)Section/);
    expect(body).not.toContain('TransferToggleRow');
    expect(pair).not.toContain('TransferToggleRow');
    expect(body).toMatch(/<JumpTarget id="transfer">\s*\{transitSection\}\s*\{receiptsSection\}/);
  });

  it('mỗi khối có nút aria-expanded, aria-controls trỏ tới thân khối', () => {
    const block = read('position/FoldBlock.tsx');
    expect(block).toContain('aria-expanded={open}');
    expect(block).toContain('aria-controls={bodyId}');
    expect(block).toContain('<div id={bodyId} className="min-w-0" hidden={!open && !moving}>');
    expect(body).toContain('open={transitOpen}');
    expect(body).toContain('onToggle={() => setTransitOpen((o) => !o)}');
    expect(body).toContain('onToggle={() => setReceiptsOpen((o) => !o)}');
  });

  it('mục không có dữ liệu không thành khối (chỉ một dòng chữ, AC-POS-01.27 giữ nguyên); mục có dữ liệu giữ bảng cũ, kể cả ô lọc kho đi', () => {
    expect(body).toContain('const transitSection = !transitEmpty && (');
    expect(body).toContain('const receiptsSection = !receiptsEmpty && (');
    expect(body).toContain('d.transit.filterFactory');
  });

  it('tiêu đề khối có số dòng (VI và EN); tổng kg đi đường lấy số server, giao diện không tự cộng (G3)', () => {
    expect(posVi.detail.transit.title(2)).toBe('TO đang đi đường (2)');
    expect(posVi.detail.receipts.title(4)).toBe('Phiếu nhận sau ngày chốt (4)');
    expect(posEn.detail.transit.title(2)).toBe('TOs in transit (2)');
    expect(body).toContain('kg(p?.inTransitKg ?? 0)');
    expect(body).not.toMatch(/\.reduce\(/);
  });
});

describe('AC-POS-01.28: "Chuyển" trên thanh nhảy mục đưa tới nội dung TO và phiếu nhận (đáp án tính tay)', () => {
  it('chưa mục nào mở thì mở mục đầu tiên có dữ liệu, theo thứ tự TO, Phiếu nhận, Nguồn, Đề nghị', () => {
    expect(FOLD_KEYS).toEqual(['transit', 'receipts', 'sources', 'requests']);
    expect(foldToOpenOnJump(only('transit', 'receipts', 'sources', 'requests'), none)).toBe('transit');
    expect(foldToOpenOnJump(only('receipts', 'sources'), none)).toBe('receipts');
    expect(foldToOpenOnJump(only('sources', 'requests'), none)).toBe('sources');
    expect(foldToOpenOnJump(only('requests'), none)).toBe('requests');
  });

  it('đã có mục đang mở (có dữ liệu) thì không đổi gì, không đóng mục người dùng đang xem', () => {
    expect(foldToOpenOnJump(only('transit', 'receipts'), only('receipts'))).toBeNull();
    expect(foldToOpenOnJump(only('transit', 'sources'), only('sources'))).toBeNull();
  });

  it('không mục nào có dữ liệu thì không mở gì', () => {
    expect(foldToOpenOnJump(none, none)).toBeNull();
  });

  it('thanh nhảy có "Chuyển" khi có khối điều chuyển (kể cả chỉ có TO hoặc phiếu nhận), không thì y như cũ', () => {
    expect(jumpKeysFor(true)).toEqual(['stock', 'demand', 'projection', 'orders', 'transfer', 'blocks']);
    expect(jumpKeysFor(false)).toEqual(['stock', 'demand', 'projection', 'orders', 'blocks']);
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('const showTransferBlocks = hasTransferSection || !transitEmpty || !receiptsEmpty;');
    expect(body).toContain('const jumpKeys = jumpKeysFor(showTransferBlocks);');
    expect(body).toContain("if (key !== 'transfer') {");
    expect(body).toContain('foldToOpenOnJump(');
  });
});

describe('AC-POS-01.35: nhãn mức không bị thanh nhảy mục che', () => {
  const body = read('position/PositionDetailBody.tsx');

  it('thanh nhảy trả lại chỗ đã bù bằng lề âm (mb-3), nên nhãn cách thanh ≥ 8 px ở mọi bề rộng', () => {
    const nav = body.slice(body.indexOf('<nav aria-label={d.jump.label}'), body.indexOf('{jumpKeys.map('));
    expect(nav).toContain('-mt-3 mb-3 flex');
    expect(nav).toContain('sticky top-0 z-10');
  });

  it('nhãn mức vẫn là chữ + biểu tượng (không đổi nghĩa), nằm ở đầu khối đầu trang', () => {
    expect(body).toContain('<LevelBadge level={p.level} />');
  });
});

describe('AC-POS-01.38: thanh nhảy mục của khung trượt kèm mã nhà máy · mã nguyên liệu — tên', () => {
  const body = read('position/PositionDetailBody.tsx');
  const nav = body.slice(body.indexOf('<nav aria-label={d.jump.label}'), body.indexOf('</nav>'));
  const afterButtons = nav.slice(nav.indexOf('))}') + 3);
  const label = '{p.factoryCode} · {p.materialCode} — {p.materialName}';

  it('AC-POS-01.38: chữ nằm trong <nav>, sau các nút, cùng hàng; ẩn dưới 640 px; tên dài cắt ba chấm, title đủ chuỗi', () => {
    expect(afterButtons).toContain(label);
    expect(afterButtons).toContain('hidden');
    expect(afterButtons).toContain('sm:block');
    expect(afterButtons).toContain('truncate');
    expect(afterButtons).toContain('text-right');
    expect(afterButtons).toContain('title={`${p.factoryCode} · ${p.materialCode} — ${p.materialName}`}');
    // chỉ nhận phần dư của hàng: không đẩy nút co hay xuống dòng
    expect(afterButtons).toContain('min-w-0 flex-1 basis-0');
  });

  it('AC-POS-01.38: aria-hidden (tiêu đề khung đã đọc nội dung này) và không nằm trong nút nhảy mục', () => {
    expect(afterButtons).toContain('aria-hidden="true"');
    const buttons = nav.slice(nav.indexOf('{jumpKeys.map('), nav.indexOf('))}'));
    expect(buttons).not.toContain('factoryCode');
    expect(buttons).not.toContain('materialName');
  });

  it('AC-POS-01.38: trang đầy đủ không có thanh nhảy mục (giữ nguyên), dưới 640 px thanh giữ lớp của AC-POS-01.32', () => {
    expect(body).toContain('{showJumpBar(layout) && (');
    expect(nav).toContain('max-sm:py-px sm:flex-wrap');
    expect(nav).toContain('max-sm:min-w-0 max-sm:flex-1');
  });
});
