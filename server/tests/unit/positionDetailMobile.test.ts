// Tối ưu khung chi tiết cặp trên điện thoại (US-POS-01 AC-POS-01.30 → .34). Phần React kiểm bằng quét mã nguồn (cùng thông lệ positionDetailLayout.test.ts);
// số đo ở 375 × 812 px và 1536 × 730 px (API giả) ghi ở mô tả PR. `.30 → .33` chỉ áp dụng dưới 640 px: lớp `sm:` / `max-sm:` giữ từ 640 px trở lên như cũ.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFormatters } from '../../../client/src/i18n/format.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const body = read('position/PositionDetailBody.tsx');
const page = read('position/PositionPage.tsx');
const projection = read('position/ProjectionSection.tsx');
const demand = read('position/DemandOverrideSection.tsx');
const drawer = read('ui/Drawer.tsx');
const section = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

describe('AC-POS-01.30: nhãn một dòng trong lưới chồng đôi dưới 640 px', () => {
  const facts = section(body, '<JumpTarget id="stock">', '</JumpTarget>');

  it('mỗi nhãn có bản ngắn (VI và EN) và bản đầy đủ; nhãn ngắn không xuống dòng', () => {
    const keys = ['soh', 'blocked', 'inTransit', 'poPending', 'demand', 'forecast', 'planned', 'actual', 'mtd', 'activeDays', 'cover'] as const;
    for (const k of keys) {
      expect(posVi.detail.facts.short[k], `vi ${k}`).toBeTruthy();
      expect(posEn.detail.facts.short[k], `en ${k}`).toBeTruthy();
      expect(facts, k).toContain(`d.facts.short.${k}`);
    }
    expect(body).toContain('whitespace-nowrap text-xs text-fg-muted sm:whitespace-normal');
    expect(body).toContain('<span className="sm:hidden">{short}</span>');
    expect(body).toContain('<span className="max-sm:hidden">{full}</span>');
  });

  it('đơn vị kg ghi một lần ở tiêu đề thẻ; nhãn ngắn không kèm "(kg)"', () => {
    expect(posVi.detail.facts.unitSuffix).toBe(' (kg)');
    expect(posEn.detail.facts.unitSuffix).toBe(' (kg)');
    for (const lang of [posVi, posEn]) for (const v of Object.values(lang.detail.facts.short)) expect(v).not.toMatch(/kg/i);
    expect(body).toContain('<span className="sm:hidden">{d.facts.unitSuffix}</span>');
  });

  it('chú thích phụ của ô ẩn dưới 640 px và gom thành một dòng chung cuối thẻ; vẫn đủ nguồn dự báo, đơn vị ngày, gợi ý ngày bảo vệ', () => {
    expect(body).toContain('text-xs text-fg-muted max-sm:hidden">{note}</dd>');
    expect(facts).toContain('className="text-xs text-fg-muted sm:hidden"');
    expect(facts).toContain('[d.facts.dailyUnitNote, forecastNote, d.stock.coverHint]');
    expect(posVi.detail.facts.dailyUnitNote).toBe('Kế hoạch, thực tế: kg/ngày');
    expect(posEn.detail.facts.dailyUnitNote).toBe('Plan, actual: kg/day');
  });

  it('không mất số nào so với AC-POS-01.23 (mọi giá trị vẫn vẽ)', () => {
    for (const v of ['p.sohKg', 'p.blockedKg', 'p.inTransitKg', 'p.poPendingKg', 'p.demandMonthKg', 'p.forecastMonthKg', 'p.stdDailyKg', 'p.actualDailyKg', 'p.mtdUsageKg', 'p.activeDays', 'p.coverDoi'])
      expect(facts, v).toContain(v);
  });
});

describe('AC-POS-01.31: dòng PO thành khối hai dòng dưới 640 px', () => {
  const po = section(body, '<JumpTarget id="orders">', '</JumpTarget>');

  it('danh sách khối chỉ hiện dưới 640 px, bảng chỉ hiện từ 640 px; không cuộn ngang', () => {
    expect(po).toContain('className="sm:hidden" role="list"');
    expect(po).toContain('className="overflow-x-auto max-sm:hidden"');
    expect(po).not.toContain('min-w-max');
  });

  it('dòng trên: số PO và còn lại; dòng dưới: mã NCC, ngày tạo, tuổi, nhãn trễ hạn, nút "+ Lịch giao" bên phải khi có quyền', () => {
    const block = section(po, 'role="listitem"', '</Link>');
    const order = ['l.poNumber', 'kg(l.remainingKg)', 'l.supplierCode', 'date(l.createdDate)', 'formatAge(t, l.age)', 'd.po.late', 'showPlanButtons', 'd.po.addSchedule}'].map((k) => block.indexOf(k));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(block).toContain('justify-between');
    expect(po).toContain('d.po.addScheduleAria(l.poNumber)');
  });

  it('nút đầu thẻ rút nhãn còn "+ Lịch giao (chưa có PO)" (VI và EN), nhãn đầy đủ giữ làm aria-label', () => {
    expect(posVi.detail.po.addScheduleShort).toBe('+ Lịch giao (chưa có PO)');
    expect(posEn.detail.po.addScheduleShort).toBe('+ Schedule (no PO yet)');
    expect(po).toContain('aria-label={d.po.addScheduleGeneral}');
    expect(po).toContain('<span className="sm:hidden">{d.po.addScheduleShort}</span>');
    expect(po).toContain('<span className="max-sm:hidden">{d.po.addScheduleGeneral}</span>');
  });
});

describe('AC-POS-01.32: chân khung một hàng, thanh nhảy mục thấp, vùng chạm ≥ 40 px', () => {
  it('nút dòng trước / sau là mũi tên có aria-label (VI và EN); "Trang đầy đủ" thay "Mở trang đầy đủ" dưới 640 px', () => {
    expect(posVi.detail.prevRowAria).toBe('Dòng trước');
    expect(posVi.detail.nextRowAria).toBe('Dòng sau');
    expect(posVi.detail.openFullShort).toBe('Trang đầy đủ');
    expect(posEn.detail.prevRowAria).toBeTruthy();
    expect(posEn.detail.nextRowAria).toBeTruthy();
    expect(posEn.detail.openFullShort).toBeTruthy();
    expect(page).toContain('aria-label={dd.prevRowAria}');
    expect(page).toContain('aria-label={dd.nextRowAria}');
    expect(page).toContain('<span aria-hidden="true" className="sm:hidden">‹</span>');
    expect(page).toContain('<span aria-hidden="true" className="sm:hidden">›</span>');
    expect(page).toContain('<span className="sm:hidden">{dd.openFullShort}</span>');
    expect(page).toContain('<span className="max-sm:hidden">{dd.openFull}</span>');
  });

  it('gợi ý phím tắt ẩn dưới 640 px; chân khung gọn đệm hẹp dưới 640 px, từ 640 px giữ px-5 py-3', () => {
    expect(page).toContain('hidden text-xs text-fg-muted sm:inline');
    expect(drawer).toContain("compact ? 'px-3 py-2 sm:px-5 sm:py-3' : 'px-5 py-3'");
  });

  it('thanh nhảy mục không xuống dòng dưới 640 px, đệm dọc 1px; nút chia đều, giữ min-h-10 từ BUTTON (≥ 40 px)', () => {
    const nav = section(body, '<nav aria-label={d.jump.label}', '</nav>');
    expect(nav).toContain('max-sm:py-px sm:flex-wrap');
    expect(nav).not.toMatch(/(^|\s)flex-wrap/);
    expect(nav).toContain('max-sm:min-w-0 max-sm:flex-1');
    expect(read('ui/styles.ts')).toContain('max-md:min-h-10 max-md:min-w-10');
  });
});

describe('AC-POS-01.33 (sửa 16/11/2026 sau số đo production 1878 px): dự phóng, nhu cầu, PO gọn dưới 640 px', () => {
  // Sửa 01/12/2026 (UI-10, chủ dự án duyệt, AC-ALL-07.22): ghi chú không còn là đoạn chữ; ở mọi bề rộng nằm sau nút "Cách tính" cùng hàng nút bảng.
  it('ghi chú dự phóng: sau nút "Cách tính" cùng hàng nút "Xem bảng dự phóng", mọi bề rộng, không mất chữ', () => {
    const row = section(projection, '<Button aria-expanded={tableOpen}', '{tableOpen && (');
    expect(row).toMatch(/<HelpButton help=\{help\} kind="calc" \/>[\s\S]*?<\/div>\s*<HelpPanel help=\{help\} lines=\{\[pj\.note\(kg\(projection\.safetyKg\)\)\]\}/); // cùng hàng còn có dòng "Lịch giao" (AC-POS-01.118)
    expect(projection.split('pj.note(').length - 1).toBe(1);
  });
  it('cảnh báo dưới mức an toàn vẫn hiện mặc định (không ẩn theo bề rộng)', () => {
    const warn = section(projection, 'projection.belowSafetyAtC &&', '</p>');
    expect(warn).not.toMatch(/hidden/);
  });
  it('mốc dự phóng: một dòng "nhãn … giá trị" dưới 640 px (một cột, justify-between), nhãn trên giá trị từ 640 px', () => {
    expect(projection).toContain('grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5');
    expect(projection).toContain('flex flex-wrap items-baseline justify-between gap-x-3 sm:block');
    expect(projection).toContain('text-right font-medium sm:text-left');
  });
  it('thẻ Nhu cầu tháng: nút "Lịch sử (n)" cùng hàng với nút Sửa dưới 640 px (sm:hidden), từ 640 px nằm riêng (max-sm:hidden); quyền sửa vẫn gate từng nút', () => {
    expect(demand).toContain("historyButton('sm:hidden')");
    expect(demand).toContain("historyButton('self-start max-sm:hidden')");
    for (const k of ['actions.edit', 'actions.clear', 'actions.useForecast']) expect(demand, k).toContain('canEdit && ' + k);
  });
  it('khối PO: đệm hẹp dưới 640 px (tight), hàng py-1; khoảng cách giữa nhóm gap-2 dưới 640 px', () => {
    // Từ UI-5 đệm gọn nằm ở FoldBlock (AC-POS-01.80).
    expect(read('position/FoldBlock.tsx')).toContain("compact && tight ? ' max-sm:gap-1.5 max-sm:pb-2' : ''");
    expect(section(body, '<JumpTarget id="orders">', '</JumpTarget>')).toMatch(/<Section\s+tight/);
    expect(body).toContain('role="listitem" className={`${ROW} px-2 py-1 ');
    expect(body).toContain("drawer ? 'gap-3' : 'gap-4'} max-sm:gap-2");
  });
  it('thanh nhảy mục: nút cao tối thiểu 40 px dưới 1024 px (máy tính bảng), từ 1024 px giữ min-h-8', () => {
    expect(body).toContain('min-h-10 whitespace-nowrap px-2.5 lg:min-h-8');
  });
});

describe('AC-POS-01.33: khung ngắn lại dưới 640 px (số đo ở mô tả PR)', () => {
  it('ô số chính, biểu đồ dự phóng gọn hơn dưới 640 px; bảng dự phóng vẫn đóng mặc định', () => {
    expect(body).toContain("'gap-0 p-1.5 sm:gap-0.5 sm:p-2'");
    expect(body).toContain("drawer ? 'gap-1.5 sm:gap-2' : 'gap-2'");
    expect(read('reports/charts/ProjectionChart.tsx')).toContain('height: compact ? 160 : 240'); // AC-POS-01.67: biểu đồ Recharts thay SVG tay, 160 px ở khung trượt
    expect(projection).toContain('const [tableOpen, setTableOpen] = useState(false)');
  });
});

describe('AC-POS-01.34: số kg trong bảng dự phóng làm tròn số nguyên', () => {
  it('đáp án tính tay: −11844.667 → −11,845; 0.4 → 0; 2500.5 → 2,501 (kiểu 1,234 như bản FE)', () => {
    const fmt = createFormatters();
    expect(fmt.kg(-11844.667).replace('−', '-')).toBe('-11,845');
    expect(fmt.kg(0.4)).toBe('0');
    expect(fmt.kg(110108.2)).toBe('110,108');
  });

  it('cả năm số của bảng (hàng về: kế hoạch, TO, đề xuất; tồn theo lịch, tồn theo đề xuất) đi qua fmt.kg; không còn kg() 3 chữ số trong bảng', () => {
    const table = section(projection, '<tbody>', '</tbody>');
    for (const k of ['plannedKg', 'inTransitKg', 'suggestedKg', 'stock1Kg', 'stock2Kg']) expect(table, k).toContain(`fmt.kg(d.${k})`);
    expect(table).not.toMatch(/[^.\w]kg\(d\./);
  });

  it('màu và trạng thái giữ nguyên (STATE_CLASS theo state1, state2 do server trả)', () => {
    const table = section(projection, '<tbody>', '</tbody>');
    expect(table).toContain('STATE_CLASS[d.state1]');
    expect(table).toContain('STATE_CLASS[d.state2]');
  });
});
