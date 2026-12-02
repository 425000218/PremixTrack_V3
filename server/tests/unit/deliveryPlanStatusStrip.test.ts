// Dải trạng thái một dòng của Kế hoạch giao (chủ dự án duyệt 02/12/2026, phương án A): AC-DEL-03.24 → .27.
// Client chưa có bộ chạy test riêng nên đọc mã nguồn dạng văn bản; riêng planDraft.ts là hàm thuần nên import chạy thật.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientDir = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => fs.readFileSync(path.join(clientDir, rel), 'utf8');
const page = read('delivery-plans/DeliveryPlanPage.tsx');
const strip = read('delivery-plans/PlanStatusStrip.tsx');
const week = read('delivery-plans/WeekView.tsx');
const messages = read('i18n/messages/deliveryPlans.ts');

interface Row {
  cells: string[];
  hints?: Record<number, unknown>;
}
const draftMod = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientDir, 'delivery-plans/planDraft.ts')).href)) as { countSuggestedCells(rows: Row[]): number };

describe('AC-DEL-03.24: một dải trạng thái thay ba khối thông báo', () => {
  it('trang không còn ba khối cũ: ALERT_INFO "đang lọc", ALERT_OK "đã điền", ShortagePanel', () => {
    expect(page).toContain('<PlanStatusStrip');
    expect(page).not.toContain('ShortagePanel');
    expect(page).not.toContain('suggestNotes');
    expect(page).not.toContain('ALERT_OK');
    expect(page).not.toContain('ALERT_WARN');
    expect(messages).not.toContain('hiddenBanner');
    expect(messages).not.toContain('Đã điền ${n} ô nháp');
  });

  it('dải: chip lọc chỉ khi có dòng ẩn, nút Bỏ lọc, ⓘ giải thích bằng HelpButton; chip thiếu nguồn đếm số cặp (không cộng tấn)', () => {
    expect(page).toMatch(/hidden=\{filtering && view\.summary\.hidden > 0 \? view\.summary : null\}/);
    expect(strip).toContain('dp.hiddenChip(');
    expect(strip).toContain('<HelpButton');
    expect(strip).toContain('dp.suggestScope');
    expect(strip).toContain('sp.chip(fmt.int(pairs.length))');
  });

  it('bấm Đề xuất khi có dòng ẩn → hộp xác nhận nhắc phạm vi trước khi chạy', () => {
    expect(page).toMatch(/view\.summary\.hidden > 0 \? setConfirmSuggest\(true\) : void suggest\(\)/);
    expect(page).toContain('dp.suggestConfirm.ok');
    expect(page).toMatch(/setConfirmSuggest\(false\);\s*void suggest\(\);/);
  });
});

describe('AC-DEL-03.25: kết quả Đề xuất không còn khối xanh lá', () => {
  it('thanh nổi ghi "(m từ Đề xuất)" từ countSuggestedCells; thông tin khác vào toast', () => {
    expect(page).toContain('countSuggestedCells(draft)');
    expect(page).toContain('dp.floatBar.fromSuggest(');
    expect(page).toContain('toast.warn(');
    expect(page).toContain('toast.info(');
    expect(page).not.toContain('suggestion.filled');
  });

  it('countSuggestedCells đếm ô có số do Đề xuất điền (đáp án tính tay)', () => {
    const rows: Row[] = [
      { cells: ['', '20', '', '', '', '', ''], hints: { 1: {} } }, // 1
      { cells: ['5', '', '10', '', '', '', ''], hints: { 0: {}, 2: {} } }, // 2 (ô 0 do Đề xuất điền)
      { cells: ['', '', '', '', '', '', ''], hints: { 3: {} } }, // người dùng xóa ô → không tính
      { cells: ['7', '', '', '', '', '', ''] }, // không có hints → không tính
    ];
    expect(draftMod.countSuggestedCells(rows)).toBe(3);
    expect(draftMod.countSuggestedCells([])).toBe(0);
  });
});

describe('AC-DEL-03.26: chip thiếu nguồn mở bảng nổi', () => {
  it('nút aria-expanded + aria-controls, bảng role=dialog focus vào, Esc/bấm ngoài đóng, portal, dưới 640 px dùng Dialog', () => {
    expect(strip).toContain('aria-haspopup="dialog"');
    expect(strip).toContain('aria-expanded={open}');
    expect(strip).toContain('aria-controls={open ? panelId : undefined}');
    expect(strip).toContain('panelRef.current?.focus()');
    expect(strip).toContain("e.key !== 'Escape'");
    expect(strip).toContain("document.addEventListener('mousedown'");
    expect(strip).toContain('createPortal(');
    expect(strip).toContain("useMediaQuery('(max-width: 639px)')");
    expect(strip).toContain('<Dialog');
  });

  it('bảng nổi giữ nút "Đưa vào danh sách cần mua" (addNeed, cần purchase-need.edit) và "Cách tính" ở cuối; không đổi API', () => {
    expect(strip).toContain("addNeed(factoryId, materialId)");
    expect(strip).toContain('disabled={!canAddNeed');
    expect(strip).toContain('topic="delivery.shortage"');
    expect(strip).not.toMatch(/\/\s*30|\*\s*30/);
  });

  it('không dùng animation fill both/forwards (stacking context, #285) trong dải', () => {
    expect(strip).not.toMatch(/animation[^\n]*(both|forwards)/);
  });
});

describe('AC-DEL-03.27: đánh dấu ⚠ trong lưới', () => {
  it('tab Bảng: biểu tượng ở ô "Nhà máy · Nguyên liệu" kèm chữ sr-only; tab Tuần: ⚠ trên thẻ chuyến', () => {
    expect(page).toContain('shortage={shortageByLine.get(l.key)}');
    expect(page).toMatch(/<AlertTriangle[^>]*aria-hidden="true"/);
    expect(page).toContain('<span className="sr-only">{shortage}</span>');
    expect(page).toContain('shortageByLine={shortageByLine}');
    expect(week).toContain('warn={shortageByLine?.get(trip.lineKey)}');
    expect(week).toContain('<span className="sr-only"> ({warn})</span>');
  });

  it('số và ngày thiếu lấy từ dữ liệu server (suggestion.pairs), không tính lại (G3)', () => {
    expect(page).toContain('p.shortage.fromDate');
    expect(page).toContain('p.shortage.tons');
  });

  it('chữ có đủ VI và EN', () => {
    for (const k of ['hiddenChip:', 'hiddenHelp:', 'suggestConfirm:', 'fromSuggest:', 'gridMark:', 'panelTitle:', 'statusStrip:']) expect(messages.split(k).length - 1, k).toBe(2);
  });
});
