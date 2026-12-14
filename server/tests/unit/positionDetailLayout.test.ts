// Tối ưu khung chi tiết cặp (US-POS-01 AC-POS-01.23 → .29) và tham số mở hộp dùng một lần (US-SUP-06 AC-SUP-06.15).
// Cùng thông lệ với positionPlanLinks.test.ts: hàm thuần import thẳng từ client/src (đáp án tính tay); phần React kiểm bằng quét mã nguồn.
// Đo bằng trình duyệt (không cuộn ngang ở 1280 và 375 px, chiều cao khung ở 1536 × 730 px) ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { JUMP_KEYS, projectionEventIndexes, showJumpBar, showPoLineStatus, type ProjectionDayLike } from '../../../client/src/position/detailLogic.js';
import { decideDeliveryPlanLinkAction, deliveryPlanPath, parseDeliveryPlanLink, withoutOneShotParams } from '../../../client/src/position/pairLinks.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const q = (query: string) => new URLSearchParams(query);

const OK = 'OK';
const day = (over: Partial<ProjectionDayLike> = {}): ProjectionDayLike => ({ plannedKg: 0, inTransitKg: 0, plannedOutKg: 0, plannedInKg: 0, suggestedKg: 0, state1: OK, state2: OK, ...over });

describe('AC-POS-01.25: chọn ngày có sự kiện của bảng dự phóng (đáp án tính tay)', () => {
  it('ngày đầu, ngày cuối, ngày có kế hoạch giao, ngày đổi trạng thái tồn; ngày yên lặng bị ẩn', () => {
    const days = [
      day(), // 0: ngày đầu → có
      day(), // 1: không gì → ẩn
      day({ plannedKg: 500 }), // 2: có kế hoạch giao → có
      day({ state1: 'BELOW_SAFETY' }), // 3: trạng thái theo lịch đổi OK → BELOW_SAFETY → có
      day({ state1: 'BELOW_SAFETY' }), // 4: giữ nguyên → ẩn
      day({ state1: 'BELOW_SAFETY', state2: 'NEGATIVE' }), // 5: trạng thái theo đề xuất đổi → có
      day({ state1: 'BELOW_SAFETY', state2: 'NEGATIVE' }), // 6: giữ nguyên → ẩn
      day({ state1: 'BELOW_SAFETY', state2: 'NEGATIVE' }), // 7: ngày cuối → có
    ];
    expect(projectionEventIndexes(days)).toEqual([0, 2, 3, 5, 7]);
  });

  it('TO đi đường hoặc đề xuất khác 0 cũng là sự kiện, kể cả khi trạng thái tồn không đổi', () => {
    const days = [day(), day({ inTransitKg: 120 }), day(), day({ suggestedKg: 80 }), day(), day()];
    expect(projectionEventIndexes(days)).toEqual([0, 1, 3, 5]);
  });

  it('chỉ so giá trị server trả: số âm khác 0 vẫn là sự kiện; trạng thái quay về OK cũng là đổi', () => {
    const days = [day({ state2: 'NEGATIVE' }), day({ state2: 'NEGATIVE' }), day({ state2: OK }), day({ plannedKg: -1 }), day()];
    expect(projectionEventIndexes(days)).toEqual([0, 2, 3, 4]);
  });

  it('biên: không có ngày nào, một ngày, hai ngày', () => {
    expect(projectionEventIndexes([])).toEqual([]);
    expect(projectionEventIndexes([day()])).toEqual([0]);
    expect(projectionEventIndexes([day(), day()])).toEqual([0, 1]);
  });

  it('bảng đóng mặc định sau nút "Xem bảng dự phóng" (aria-expanded); biểu đồ, mốc và chú giải vẫn hiện; mở ra mới có bảng', () => {
    const src = read('position/ProjectionSection.tsx');
    expect(src).toContain('const [tableOpen, setTableOpen] = useState(false);');
    expect(src).toContain('aria-expanded={tableOpen}');
    expect(src).toContain('aria-controls={sectionId}');
    expect(src).toContain('{tableOpen ? pj.closeTable : pj.openTable}');
    const open = src.indexOf('{tableOpen && (');
    expect(open).toBeGreaterThan(0);
    expect(src.indexOf('<table')).toBeGreaterThan(open); // bảng nằm trong nhánh đã mở
    expect(src.indexOf('<ProjectionChart ')).toBeLessThan(open); // biểu đồ nằm ngoài, luôn hiện
    expect(src.indexOf('Milestone label={pj.stockout1}')).toBeLessThan(open);
    expect(src.indexOf('pj.deliveries(projection.deliveries.length)')).toBeLessThan(open); // "Lần giao đề xuất" giữ hiện
    expect(posVi.projection.openTable).toBe('Xem bảng dự phóng');
    expect(posEn.projection.openTable).toBeTruthy();
    expect(posEn.projection.closeTable).toBeTruthy();
  });

  it('mã nguồn: nút đổi "Xem đủ N ngày" / "Thu gọn" có aria-expanded, aria-controls và số ngày đang ẩn; đổi cặp thì về mặc định', () => {
    const src = read('position/ProjectionSection.tsx');
    expect(src).toContain('aria-expanded={showAll}');
    expect(src).toContain('aria-controls={tableId}');
    expect(src).toContain('pj.showAll(projection.days.length, hidden)');
    expect(src).toContain('pj.collapse(hidden)');
    expect(src).toContain('useState(false)'); // mặc định đóng
    expect(src).toContain('hidden > 0'); // không có ngày ẩn thì không có nút
    expect(read('position/PositionDetailBody.tsx')).toContain('<ProjectionSection key={`${p.factoryId}-${p.materialId}`}');
    expect(posVi.projection.showAll(28, 20)).toBe('Xem đủ 28 ngày (đang ẩn 20)');
    expect(posVi.projection.collapse(20)).toBe('Thu gọn (ẩn 20 ngày)');
    expect(posEn.projection.showAll(28, 20)).toContain('28');
    expect(posEn.projection.showAll(28, 20)).toContain('20');
  });
});

describe('AC-POS-01.24: bảng dự phóng 3 cột chồng hai dòng, không cuộn ngang', () => {
  const src = read('position/ProjectionSection.tsx');
  const table = src.slice(src.indexOf('<table'), src.indexOf('</table>'));

  it('đúng 3 cột: Ngày, Hàng về, Tồn; không còn min-w-max và không bọc overflow-x', () => {
    expect(table.match(/<th /g)).toHaveLength(3);
    expect(table).not.toContain('min-w-max');
    expect(src).not.toMatch(/overflow-auto|overflow-x-auto/);
    expect(table).toContain('pj.col.arrive');
    expect(table).toContain('pj.col.stock');
  });

  it('đầu cột ghi rõ nghĩa dòng trên và dòng dưới (VI và EN)', () => {
    expect(posVi.projection.col.arriveHint).toBe('Trên: kế hoạch giao. Dưới: TO đi đường, đề xuất (xanh)');
    expect(posVi.projection.col.stockHint).toBe('Trên: theo lịch. Dưới: theo đề xuất');
    expect(posEn.projection.col.arriveHint).toMatch(/Top: .*Bottom:/);
    expect(posEn.projection.col.stockHint).toMatch(/Top: .*Bottom:/);
    expect(table).toContain('pj.col.arriveHint');
    expect(table).toContain('pj.col.stockHint');
  });

  it('dòng trên của "Hàng về" là kế hoạch giao; dòng dưới là TO và đề xuất (đề xuất màu xanh); tồn giữ màu theo state1, state2', () => {
    expect(table.indexOf('d.plannedKg')).toBeLessThan(table.indexOf('d.inTransitKg !== 0 &&'));
    expect(table).toMatch(/text-success[^]*d\.suggestedKg/);
    expect(table).toContain('STATE_CLASS[d.state1]');
    expect(table).toContain('STATE_CLASS[d.state2]');
    expect(table).toContain('kg(d.stock1Kg)');
    expect(table).toContain('kg(d.stock2Kg)');
    expect(table.indexOf('d.stock1Kg')).toBeLessThan(table.indexOf('d.stock2Kg')); // dòng trên theo lịch, dòng dưới theo đề xuất
  });

  it('trình đọc màn hình vẫn nghe được nhãn của từng số (sr-only)', () => {
    for (const k of ['pj.col.planned', 'pj.col.inTransit', 'pj.col.suggested', 'pj.col.stock1', 'pj.col.stock2']) expect(table).toContain(`<span className="sr-only">{${k}}`);
  });
});

describe('AC-POS-01.23: một thẻ lưới ô chồng đôi thay ba thẻ', () => {
  const src = read('position/PositionDetailBody.tsx');
  const facts = src.slice(src.indexOf('<JumpTarget id="stock">'), src.indexOf('</JumpTarget>', src.indexOf('<JumpTarget id="stock">')));

  it('ba thẻ cũ không còn; có đúng một thẻ gom (d.facts.title)', () => {
    expect(src).not.toContain('d.stock.title');
    expect(src).not.toContain('d.usage.title');
    expect(src).not.toContain('d.thresholds.title');
    expect(facts.match(/<Section /g)).toHaveLength(1);
    expect(src).toContain('{d.facts.title}');
    expect(facts).toContain('factsTitle');
  });

  it('sáu ô theo đúng cặp nhãn; không mất số nào đang hiện (SOH, khóa, đi đường, PO chưa giao, nhu cầu, dự báo, kế hoạch, thực tế, MTD, số ngày chạy máy, ngày được bảo vệ)', () => {
    const pairs = facts.match(/<Pair\b/g) ?? [];
    expect(pairs).toHaveLength(6);
    for (const k of [
      'd.stock.soh', 'p.sohKg', 'd.stock.blocked', 'p.blockedKg',
      'd.stock.inTransit', 'p.inTransitKg', 'd.stock.poPending', 'p.poPendingKg',
      'd.usage.demand', 'p.demandMonthKg', 'd.usage.forecast', 'p.forecastMonthKg',
      'd.usage.planned', 'p.stdDailyKg', 'd.usage.actual', 'p.actualDailyKg',
      'd.usage.mtd', 'p.mtdUsageKg', 'd.facts.activeDays', 'p.activeDays',
      'd.stock.cover', 'p.coverDoi',
    ]) expect(facts, k).toContain(k);
    // thứ tự ô: SOH/Khóa → Đi đường/PO → Nhu cầu/Dự báo → Kế hoạch/Thực tế → MTD/ngày chạy máy → ngày được bảo vệ
    const order = ['d.stock.soh', 'd.stock.inTransit', 'd.usage.demand', 'd.usage.planned', 'd.usage.mtd', 'd.stock.cover'].map((k) => facts.indexOf(k));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('nguồn dự báo (AC-POS-01.20) và dòng số sửa tay vẫn hiện; "Khóa" > 0 vẫn tô cảnh báo qua BlockedKg (AC-POS-01.9)', () => {
    expect(src).toContain('d.usage.forecastSource[p.forecastSource]');
    expect(facts).toContain('note={forecastNote}');
    expect(facts).toContain('d.usage.override(');
    expect(facts).toContain('<BlockedKg value={p.blockedKg} />');
  });

  it('ngưỡng là một dòng chữ "Nguy cấp < a · Cảnh báo < b · Tồn dư > c (nguồn)"; số lấy từ API, không tính lại (G3)', () => {
    expect(posVi.detail.facts.thresholdLine(3, 7, 30, 'Mặc định')).toBe('Ngưỡng (ngày): Nguy cấp < 3 · Cảnh báo < 7 · Tồn dư > 30 (Mặc định)');
    expect(posEn.detail.facts.thresholdLine(3, 7, 30, 'Default')).toBe('Thresholds (days): Critical < 3 · Warning < 7 · Overstock > 30 (Default)');
    expect(facts).toContain('d.facts.thresholdLine(p.thresholds.criticalDays, p.thresholds.warningDays, p.thresholds.overstockDays');
    expect(facts).not.toMatch(/[*/] ?30\b/);
  });

  it('áp dụng cho cả khung trượt và trang đầy đủ (không rẽ nhánh theo layout trong thẻ)', () => {
    expect(facts).not.toMatch(/layout|drawer/);
  });
});

describe('AC-POS-01.26: bảng "PO chưa giao" chồng ô', () => {
  const src = read('position/PositionDetailBody.tsx');
  const po = src.slice(src.indexOf('<JumpTarget id="orders">'), src.indexOf('</JumpTarget>', src.indexOf('<JumpTarget id="orders">')));

  it('không cuộn ngang: bảng không min-w-max; ô Số PO có mã NCC dòng dưới (tên đầy đủ khi rê chuột hoặc nhận tiêu điểm trong khung trượt)', () => {
    expect(po).not.toContain('min-w-max');
    expect(po).toContain('tabIndex={0} title={l.supplierName');
    expect(po).toContain('group-hover:block group-focus:block');
    expect(po.indexOf('{l.poNumber}')).toBeLessThan(po.indexOf('{l.supplierCode}'));
  });

  it('ô "Ngày tạo" có tuổi và nhãn trễ hạn ở dòng dưới; nút "+ Lịch giao" khi có quyền', () => {
    expect(po.indexOf('date(l.createdDate)')).toBeLessThan(po.indexOf('formatAge(t, l.age)'));
    expect(po).toContain('d.po.late');
    expect(po).toContain('showPlanButtons && (');
    expect(po).toContain('onClick={() => openSchedule(l)}'); // AC-POS-01.88: mở hộp tại chỗ (sửa 02/12/2026)
  });

  it('trang đầy đủ vẫn có cột "Trạng thái dòng" (AC-POS-01.21), khung trượt không', () => {
    expect(showPoLineStatus('page')).toBe(true);
    expect(showPoLineStatus('drawer')).toBe(false);
    expect(po).toContain('{showPoLineStatus(layout) && <th className={TH_C}>{d.po.status}</th>}');
    expect(po).toContain('{showPoLineStatus(layout) && <td className={TD_C}>');
  });
});

describe('AC-POS-01.27: mục rỗng thu thành một dòng', () => {
  const src = read('position/PositionDetailBody.tsx');

  it('TO và Phiếu nhận rỗng chung một dòng "tên (0) · tên (0)", không vẽ thẻ và bảng trống', () => {
    // + mục điều chuyển rỗng chung dòng (AC-SUP-13.9)
    expect(src).toContain("{transitEmpty && receiptsEmpty && emptyLine([d.transit.title(0), d.receipts.title(0), ...transferEmptyParts].join(' · '))}");
    // mục có dữ liệu: thẻ và bảng như cũ (từ 18/11/2026 ở khung trượt gập sau nút, xem positionDetailFold.test.ts)
    expect(src).toContain('const transitSection = !transitEmpty && (\n    <Section\n      title={d.transit.title(transitRows.length)}');
    expect(src).toContain('const receiptsSection = !receiptsEmpty && (\n    <Section title={d.receipts.title(receiptsAll.length)} open={receiptsOpen}');
    expect(posVi.detail.transit.title(0)).toBe('TO đang đi đường (0)');
    expect(posVi.detail.receipts.title(0)).toBe('Phiếu nhận sau ngày chốt (0)');
  });

  it('chỉ một trong hai rỗng thì mục rỗng là một dòng, mục kia hiện như cũ', () => {
    expect(src).toContain('{transitEmpty && !receiptsEmpty && emptyLine(d.transit.title(0))}');
    expect(src).toContain('{receiptsEmpty && !transitEmpty && emptyLine(d.receipts.title(0))}');
  });

  it('"Lệnh khóa (0)" là một dòng và vẫn có nút "Khóa hàng" khi có quyền (AC-LOC-02.6)', () => {
    const empty = src.slice(src.indexOf('detail.lines.blocks.length === 0 ? ('), src.indexOf(') : (', src.indexOf('detail.lines.blocks.length === 0 ? (')));
    expect(empty).toContain('d.blocks.title(0)');
    expect(empty).toContain('canShowCreateBlock(user, p.factoryId)');
    expect(empty).toContain('d.blocks.lock');
    expect(empty).not.toContain('<Section');
  });

  it('mục có dữ liệu hiển thị như hiện nay: bảng TO, bảng phiếu nhận, bảng lệnh khóa còn nguyên', () => {
    expect(src).toContain('d.transit.toNumber');
    expect(src).toContain('d.receipts.number');
    expect(src).toContain('d.blocks.release');
  });
});

describe('AC-POS-01.28: thanh nhảy mục dính đầu vùng cuộn của khung trượt', () => {
  const src = read('position/PositionDetailBody.tsx');

  it('năm mục theo thứ tự Tồn · Nhu cầu · Dự phóng · PO · Khóa; mỗi mục có vùng đích data-jump', () => {
    expect([...JUMP_KEYS]).toEqual(['stock', 'demand', 'projection', 'orders', 'blocks']);
    for (const k of JUMP_KEYS) expect(src, k).toContain(`<JumpTarget id="${k}">`);
    expect(posVi.detail.jump).toMatchObject({ stock: 'Tồn', demand: 'Nhu cầu', projection: 'Dự phóng', orders: 'PO', blocks: 'Khóa' });
    for (const k of JUMP_KEYS) expect(posEn.detail.jump[k]).toBeTruthy();
  });

  it('chỉ ở khung trượt (trang đầy đủ không có)', () => {
    expect(showJumpBar('drawer')).toBe(true);
    expect(showJumpBar('page')).toBe(false);
    expect(src).toContain('{showJumpBar(layout) && (');
  });

  it('bấm thì cuộn tới và đưa tiêu điểm vào tiêu đề mục; tôn trọng giảm chuyển động', () => {
    expect(src).toContain('target.scrollIntoView(');
    expect(src).toContain("prefers-reduced-motion: reduce");
    expect(src).toContain("target.querySelector<HTMLElement>('h2, h3, [data-jump-title]')");
    expect(src).toContain('heading.tabIndex = -1;');
    expect(src).toContain('heading.focus({ preventScroll: true });');
  });

  it('dùng được bằng bàn phím và trình đọc màn hình: thẻ <nav> có nhãn, nút là Button thật; thanh dính đầu vùng cuộn, chừa chỗ khi cuộn tới', () => {
    expect(src).toContain('<nav aria-label={d.jump.label}');
    expect(src).toMatch(/<nav [^>]*sticky top-0/);
    expect(src).toContain('<Button key={key} size="sm" onClick={jumpTo(key)}');
    expect(src).toContain('scroll-mt-14');
    expect(src).toContain('flex-wrap'); // 375 px: xuống dòng, không tràn ngang
    expect(posVi.detail.jump.label).toBe('Chuyển nhanh tới mục');
    expect(posEn.detail.jump.label).toBeTruthy();
  });
});

describe('AC-POS-01.29: giảm đệm thẻ ở khung trượt, trang đầy đủ giữ đệm', () => {
  it('khung trượt không có dòng tiêu đề nhóm (vẫn có role="group" và aria-label), trang đầy đủ có tiêu đề nhóm', () => {
    const src = read('position/PositionDetailBody.tsx');
    const group = src.slice(src.indexOf('function Group('), src.indexOf('/** Ô số chính'));
    expect(group).toContain("const compact = useContext(CompactContext);");
    expect(group).toContain("compact ? { 'aria-label': title } : { 'aria-labelledby': id }");
    expect(group).toContain('{!compact && (');
    expect(group).toMatch(/\{!compact && \(\s*<h2 id=\{id\}/); // tiêu đề h2 chỉ vẽ khi không gọn (trang đầy đủ)
    expect(group).toContain('role="group"');
    expect(src).toContain('<CompactContext.Provider value={drawer}>'); // gọn = khung trượt
    expect(src.match(/<Group title=/g)).toHaveLength(4);
  });

  it('Drawer của Vị thế đặt compact; PositionDetailBody chỉ bật chế độ gọn khi layout = drawer', () => {
    expect(read('position/PositionPage.tsx')).toMatch(/<Drawer[^>]*\n[^]*?\bcompact\b/);
    const src = read('position/PositionDetailBody.tsx');
    expect(src).toContain('<CompactContext.Provider value={drawer}>');
    // Từ UI-5 đệm của mọi khối ở một nơi (FoldBlock, AC-POS-01.80): khung trượt gọn, trang đầy đủ rộng hơn.
    expect(read('position/FoldBlock.tsx')).toContain("compact ? 'gap-2 pb-3' : 'gap-3 pb-4'");
    expect(src).toContain("drawer ? 'gap-3' : 'gap-4'");
    for (const f of ['position/ProjectionSection.tsx', 'position/DemandOverrideSection.tsx']) expect(read(f), f).toContain('compact={compact}');
    expect(src).toContain('compact={drawer}');
  });

  it('Drawer và Card: compact là tùy chọn, mặc định giữ đệm cũ (p-5, px-5 py-3)', () => {
    expect(read('ui/Drawer.tsx')).toContain("compact ? 'p-3' : 'p-5'");
    expect(read('ui/Card.tsx')).toContain("compact ? 'px-3 py-1.5' : 'px-5 py-3'");
  });
});

describe('AC-SUP-06.15: tham số `add` dùng một lần', () => {
  const pair = { factoryId: 3, materialId: 17 };

  it('liên kết "+ Lịch giao" và "Thêm lịch giao (PO bổ sung sau)" có add=1; vẫn giữ factoryId, materialId, from, snapshotDate', () => {
    for (const po of ['4500123', null]) {
      const params = new URLSearchParams(deliveryPlanPath(pair, po, '2026-10-30').split('?')[1]);
      expect(params.get('add')).toBe('1');
      expect(params.get('factoryId')).toBe('3');
      expect(params.get('materialId')).toBe('17');
      expect(params.get('from')).toBe('position');
      expect(params.get('snapshotDate')).toBe('2026-10-30');
      expect(params.get('po')).toBe(po);
    }
  });

  it('đọc tham số: chỉ add=1 mới tính; add=0, add=true, add rỗng → không; thiếu cặp → add cũng bỏ', () => {
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&add=1')).add).toBe(true);
    for (const bad of ['add=0', 'add=true', 'add=', 'add=11', 'add=1x']) expect(parseDeliveryPlanLink(q(`factoryId=3&materialId=17&${bad}`)).add, bad).toBe(false);
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17')).add).toBe(false);
    expect(parseDeliveryPlanLink(q('materialId=17&add=1')).add).toBe(false);
  });

  it('không có add=1 → chỉ lọc, không mở hộp, không tô dòng (sửa AC-SUP-06.10, .11)', () => {
    const base = { canEdit: true, factoryId: 3, materialId: 17, lines: [{ key: 's0', factoryId: 3, materialId: 17, supplierId: 9, poNumber: '4500123' }] };
    const opts = [{ poNumber: '4500123', supplierId: 9 }];
    expect(decideDeliveryPlanLinkAction({ ...base, link: { po: '4500123', add: false }, poOptions: opts })).toEqual({ kind: 'none' });
    expect(decideDeliveryPlanLinkAction({ ...base, lines: [], link: { po: '', add: false }, poOptions: [] })).toEqual({ kind: 'none' });
    // có add=1 thì như trước
    expect(decideDeliveryPlanLinkAction({ ...base, link: { po: '4500123', add: true }, poOptions: opts })).toEqual({ kind: 'highlight', lineKey: 's0' });
    expect(decideDeliveryPlanLinkAction({ ...base, lines: [], link: { po: '', add: true }, poOptions: [] }).kind).toBe('dialog');
  });

  it('xử lý xong thì gỡ add và po, giữ factoryId, materialId, from, snapshotDate (đúng thứ tự)', () => {
    const next = withoutOneShotParams(q('factoryId=3&materialId=17&po=4500123&add=1&from=position&snapshotDate=2026-10-30'));
    expect(next?.toString()).toBe('factoryId=3&materialId=17&from=position&snapshotDate=2026-10-30');
    expect(withoutOneShotParams(q('factoryId=3&materialId=17&add=1&from=position'))?.toString()).toBe('factoryId=3&materialId=17&from=position');
    expect(withoutOneShotParams(q('factoryId=3&materialId=17&po=4500123'))?.toString()).toBe('factoryId=3&materialId=17');
  });

  it('URL đã sạch thì không đổi gì (null): F5 hoặc Back về URL này không mở lại hộp và không đổi lịch sử', () => {
    expect(withoutOneShotParams(q('factoryId=3&materialId=17&from=position&snapshotDate=2026-10-30'))).toBeNull();
    expect(withoutOneShotParams(q(''))).toBeNull();
    // URL sạch đọc lại: bộ lọc và nút quay lại vẫn còn, nhưng add = false nên không mở hộp
    const again = parseDeliveryPlanLink(q('factoryId=3&materialId=17&from=position&snapshotDate=2026-10-30'));
    expect(again).toMatchObject({ factoryId: '3', materialId: '17', fromPosition: true, snapshotDate: '2026-10-30', add: false, po: '' });
  });

  it('mã nguồn: gỡ bằng thay thế (replace) sau khi xử lý, kể cả khi cặp sai hoặc thiếu quyền', () => {
    const src = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(src).toContain('const [searchParams, setSearchParams] = useSearchParams();');
    expect(src).toContain('if (next) setSearchParams(next, { replace: true });');
    expect(src).toContain('withoutOneShotParams(searchParams)');
    // một lần trong nhánh cặp sai, một lần sau khi lưới của cặp đã tải xong (trước khi mở hộp / tô dòng)
    expect(src.match(/consumeOneShotParams\.current\(\)/g)).toHaveLength(2);
    expect(src).toContain('linkPending.current = false;\n      consumeOneShotParams.current();');
  });
});
