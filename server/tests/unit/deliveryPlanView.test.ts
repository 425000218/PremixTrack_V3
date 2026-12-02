// Lưới Kế hoạch giao: lọc NCC và ô Tìm chỉ ẨN dòng, Lưu vẫn gửi đủ dòng (Q-062, chủ dự án chốt 04/11/2026; AC-SUP-06.4, AC-SUP-06.5).
// client/src/delivery-plans/planView.ts là hàm thuần nên chạy được ở đây (client chưa có bộ chạy test riêng). Đáp án tính tay ghi cạnh từng ca.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface DraftLine {
  key: string;
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  poNumber: string | null;
  note: string | null;
  cells: string[];
  received: number[];
  short: number[] | null;
}
interface ViewFilter {
  supplierId: string;
  search: string;
}
interface PlanViewModule {
  visibleLines(draft: DraftLine[], f: ViewFilter): { rows: DraftLine[]; summary: { shown: number; total: number; hidden: number } };
  isFiltering(f: ViewFilter): boolean;
  buildSaveLines(draft: DraftLine[]): { sent: { draft: DraftLine; line: { supplierId: number; poNumber: string | null; planned: (number | null)[] } }[]; invalidCells: Set<string> };
  toBaseline(lines: DraftLine[]): Record<string, string[]>;
  countChangedCells(draft: DraftLine[], baseline: Record<string, string[]>): number;
  cellChanged(baseline: Record<string, string[]>, key: string, day: number, value: string): boolean;
  dayTotals(rows: DraftLine[]): { planned: number[]; received: number[] };
  todayIn(timeZone: string, now?: Date): string;
  editedWarningKeys(draft: DraftLine[], baseline: Record<string, string[]>): Set<string>;
  orderWarnings(w: Warning[], edited: Set<string>): { items: { warning: Warning; edited: boolean }[]; editedCount: number };
}
interface Warning {
  factoryCode: string;
  materialCode: string;
  poNumber: string;
  plannedAfter: number;
  remaining: number;
  snapshotDate: string;
}
const clientDir = path.resolve(__dirname, '../../../client/src/delivery-plans');
const view = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientDir, 'planView.ts')).href)) as PlanViewModule;

const NONE: ViewFilter = { supplierId: '', search: '' };
const cells = (...v: string[]) => [...v, ...Array(7 - v.length).fill('')];

function line(key: string, o: Partial<DraftLine> = {}): DraftLine {
  return {
    key,
    factoryId: 1,
    factoryCode: 'HG',
    materialId: 10,
    materialCode: 'NL-A',
    materialName: 'Bột cá',
    supplierId: 100,
    supplierCode: 'NCC1',
    supplierName: 'Công ty Đại Phát',
    poNumber: 'PO-1',
    note: null,
    cells: cells('1', '2'),
    received: Array(7).fill(0),
    short: Array(7).fill(0),
    ...o,
  };
}

// Một nguyên liệu NL-A có 3 dòng NCC/PO khác nhau (đúng nhu cầu của Q-062) + 1 dòng của NL-B.
const draft = (): DraftLine[] => [
  line('s0', { supplierId: 100, supplierCode: 'NCC1', poNumber: 'PO-1', cells: cells('1', '2') }),
  line('s1', { supplierId: 200, supplierCode: 'NCC2', supplierName: 'Hải Sản Việt', poNumber: 'PO-2', note: 'giao buổi sáng', cells: cells('', '3', '4') }),
  line('s2', { supplierId: 200, supplierCode: 'NCC2', supplierName: 'Hải Sản Việt', poNumber: 'PO-3', cells: cells('5') }),
  line('s3', { materialId: 11, materialCode: 'NL-B', materialName: 'Khô dầu', supplierId: 300, supplierCode: 'NCC3', supplierName: 'Thành Công', poNumber: null, cells: cells('', '', '7') }),
];

describe('AC-SUP-06.4: lọc NCC / ô Tìm chỉ ẩn dòng, nháp giữ đủ dòng', () => {
  it('không lọc → hiện đủ 4 dòng, 0 ẩn', () => {
    const r = view.visibleLines(draft(), NONE);
    expect(r.rows.map((l) => l.key)).toEqual(['s0', 's1', 's2', 's3']);
    expect(r.summary).toEqual({ shown: 4, total: 4, hidden: 0 });
    expect(view.isFiltering(NONE)).toBe(false);
  });

  it('lọc NCC2 → hiện 2/4 (s1, s2), ẩn 2; mảng nháp gốc không bị đụng', () => {
    const d = draft();
    const r = view.visibleLines(d, { supplierId: '200', search: '' });
    expect(r.rows.map((l) => l.key)).toEqual(['s1', 's2']);
    expect(r.summary).toEqual({ shown: 2, total: 4, hidden: 2 });
    expect(d).toHaveLength(4);
  });

  it('tìm không phân biệt hoa thường và dấu: "hai san" khớp NCC "Hải Sản Việt"; "ĐAI PHAT" khớp "Đại Phát"', () => {
    expect(view.visibleLines(draft(), { supplierId: '', search: 'hai san' }).rows.map((l) => l.key)).toEqual(['s1', 's2']);
    expect(view.visibleLines(draft(), { supplierId: '', search: 'ĐAI PHAT' }).rows.map((l) => l.key)).toEqual(['s0']);
  });

  it('tìm khớp số PO và ghi chú: "po-3" → s2; "buổi sáng" → s1', () => {
    expect(view.visibleLines(draft(), { supplierId: '', search: 'po-3' }).rows.map((l) => l.key)).toEqual(['s2']);
    expect(view.visibleLines(draft(), { supplierId: '', search: 'buổi sáng' }).rows.map((l) => l.key)).toEqual(['s1']);
  });

  it('lọc NCC + tìm là phép VÀ: NCC2 và "PO-2" → chỉ s1', () => {
    expect(view.visibleLines(draft(), { supplierId: '200', search: 'PO-2' }).rows.map((l) => l.key)).toEqual(['s1']);
  });

  it('dòng mới chưa lưu (short = null) luôn hiện dù không khớp bộ lọc', () => {
    const d = [...draft(), line('n1', { supplierId: 999, supplierCode: 'NCC9', short: null, cells: cells('1') })];
    const r = view.visibleLines(d, { supplierId: '200', search: '' });
    expect(r.rows.map((l) => l.key)).toEqual(['s1', 's2', 'n1']);
    expect(r.summary.hidden).toBe(2);
  });

  it('khi lọc, Lưu vẫn gửi ĐỦ dòng của nháp, kể cả dòng đang ẩn (không bị server xóa nhầm)', () => {
    const d = draft();
    const hidden = view.visibleLines(d, { supplierId: '200', search: '' });
    expect(hidden.rows).toHaveLength(2); // màn hình chỉ có 2 dòng…
    const { sent, invalidCells } = view.buildSaveLines(d); // …nhưng Lưu dựng từ cả 4
    expect(invalidCells.size).toBe(0);
    expect(sent.map((s) => s.draft.key)).toEqual(['s0', 's1', 's2', 's3']);
    expect(sent[0].line.supplierId).toBe(100); // dòng NCC1 đang ẩn vẫn có trong body
    expect(sent[0].line.planned).toEqual([1, 2, null, null, null, null, null]);
    expect(sent[3].line.planned).toEqual([null, null, 7, null, null, null, null]);
  });

  it('sửa một ô của dòng đang hiện: dòng ẩn giữ nguyên số liệu trong body', () => {
    const d = draft().map((l) => (l.key === 's1' ? { ...l, cells: cells('', '3,5', '4') } : l)); // dấu phẩy thập phân → 3.5
    const { sent } = view.buildSaveLines(d);
    expect(sent.find((s) => s.draft.key === 's1')!.line.planned).toEqual([null, 3.5, 4, null, null, null, null]);
    expect(sent.find((s) => s.draft.key === 's0')!.line.planned).toEqual([1, 2, null, null, null, null, null]);
  });

  it('dòng người dùng xóa hết số (mọi ô trống) không gửi; ô không phải số bị chặn trước khi gửi', () => {
    const d = draft().map((l) => (l.key === 's2' ? { ...l, cells: cells() } : l.key === 's0' ? { ...l, cells: cells('abc') } : l));
    const { sent, invalidCells } = view.buildSaveLines(d);
    expect(sent.map((s) => s.draft.key)).toEqual(['s0', 's1', 's3']);
    expect([...invalidCells]).toEqual(['s0:0']);
  });
});

describe('AC-SUP-06.5: dải thông tin, bỏ lọc trả lại đủ dòng, số ô đã đổi', () => {
  it('dải chỉ cần hiện khi isFiltering: NCC khác rỗng hoặc từ khóa khác rỗng (khoảng trắng không tính)', () => {
    expect(view.isFiltering({ supplierId: '200', search: '' })).toBe(true);
    expect(view.isFiltering({ supplierId: '', search: 'po' })).toBe(true);
    expect(view.isFiltering({ supplierId: '', search: '   ' })).toBe(false);
  });

  it('số trong dải: X/Y và Z ẩn khớp (lọc NCC3 → 1/4, ẩn 3)', () => {
    const r = view.visibleLines(draft(), { supplierId: '300', search: '' });
    expect(r.summary).toEqual({ shown: 1, total: 4, hidden: 3 });
  });

  it('bỏ lọc (đặt lại NCC và từ khóa rỗng) → hiện lại đủ 4 dòng, đúng thứ tự, 0 ẩn', () => {
    const d = draft();
    const filtered = view.visibleLines(d, { supplierId: '200', search: 'po-2' });
    expect(filtered.summary.hidden).toBe(3);
    const cleared = view.visibleLines(d, NONE);
    expect(cleared.rows.map((l) => l.key)).toEqual(['s0', 's1', 's2', 's3']);
    expect(cleared.summary.hidden).toBe(0);
  });

  it('lọc không khớp dòng nào → 0/4 hiện, 4 ẩn (màn hình báo không có dòng khớp, nháp vẫn đủ)', () => {
    const r = view.visibleLines(draft(), { supplierId: '', search: 'không-có-gì' });
    expect(r.summary).toEqual({ shown: 0, total: 4, hidden: 4 });
  });

  it('đếm ô đã đổi cho nút Lưu: sửa 2 ô, xóa 1 ô, dòng ẩn cũng tính; chưa sửa = 0', () => {
    const d = draft();
    const base = view.toBaseline(d);
    expect(view.countChangedCells(d, base)).toBe(0);
    const edited = d.map((l) => (l.key === 's0' ? { ...l, cells: cells('1', '9') } : l.key === 's1' ? { ...l, cells: cells('', '3', '') } : l.key === 's2' ? { ...l, cells: cells('5.000', '6') } : l));
    // s0 ngày 2: 2→9 (1 ô); s1 ngày 3: 4→trống (1 ô); s2 ngày 1 '5'→'5.000' cùng số (0 ô), ngày 2 ''→6 (1 ô) = 3
    expect(view.countChangedCells(edited, base)).toBe(3);
  });

  it('đếm ô đã đổi: dòng bị xóa tính các ô có số của nó; dòng thêm mới tính ô có số', () => {
    const d = draft();
    const base = view.toBaseline(d);
    const removed = d.filter((l) => l.key !== 's1'); // s1 có 2 ô có số (3 và 4)
    expect(view.countChangedCells(removed, base)).toBe(2);
    const added = [...d, line('n1', { short: null, cells: cells('1', '', '2') })]; // 2 ô có số
    expect(view.countChangedCells(added, base)).toBe(2);
  });

  it('tô ô đã sửa dở: cellChanged so với lúc tải, bỏ qua khác biệt định dạng số', () => {
    const base = view.toBaseline(draft());
    expect(view.cellChanged(base, 's0', 0, '1')).toBe(false);
    expect(view.cellChanged(base, 's0', 0, '1.0')).toBe(false);
    expect(view.cellChanged(base, 's0', 0, '1,5')).toBe(true);
    expect(view.cellChanged(base, 's0', 5, '')).toBe(false);
    expect(view.cellChanged(base, 's0', 5, 'x')).toBe(true);
  });

  it('tổng theo ngày chỉ cộng các dòng đang hiện: lọc NCC2 → T3 = 3, T4 = 4 + 5 ... (T2 = 5, T3 = 3, T4 = 4)', () => {
    const rows = view.visibleLines(draft(), { supplierId: '200', search: '' }).rows;
    // s1: ['', 3, 4]; s2: [5] → T2 = 5, T3 = 3, T4 = 4
    expect(view.dayTotals(rows).planned).toEqual([5, 3, 4, 0, 0, 0, 0]);
    // Không lọc: T2 = 1 + 5 = 6, T3 = 2 + 3 = 5, T4 = 4 + 7 = 11
    expect(view.dayTotals(draft()).planned).toEqual([6, 5, 11, 0, 0, 0, 0]);
  });

  it('hôm nay theo múi giờ truyền vào: 2026-11-03T20:00Z là 04/11 ở Asia/Ho_Chi_Minh, vẫn 03/11 ở UTC', () => {
    const now = new Date('2026-11-03T20:00:00Z');
    expect(view.todayIn('Asia/Ho_Chi_Minh', now)).toBe('2026-11-04');
    expect(view.todayIn('UTC', now)).toBe('2026-11-03');
  });
});

describe('AC-SUP-06.4: trang không còn chế độ chỉ xem do lọc và không gửi lọc NCC/tìm lên server', () => {
  const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
  const messages = fs.readFileSync(path.resolve(clientDir, '../i18n/messages/deliveryPlans.ts'), 'utf8');

  it('getWeek chỉ nhận phạm vi lưu (tuần, nhà máy, nguyên liệu): nếu gửi supplierId/search, nháp sẽ thiếu dòng và Lưu xóa nhầm', () => {
    const call = /getWeek\(\{([^}]*)\}/.exec(page);
    expect(call).not.toBeNull();
    expect(call![1]).toContain('weekStart');
    expect(call![1]).toContain('factoryId');
    expect(call![1]).toContain('materialId');
    expect(call![1]).not.toContain('supplierId');
    expect(call![1]).not.toContain('search');
  });

  it('không còn khóa chỉ xem do lọc (filteredView, viewOnly); editable không phụ thuộc bộ lọc', () => {
    expect(page).not.toContain('filteredView');
    expect(page).not.toContain('viewOnly');
    expect(messages).not.toContain('viewOnly');
    expect(/const editable = ([^;]*);/.exec(page)![1]).not.toMatch(/filter/i);
  });

  it('Lưu dựng từ cả nháp (buildSaveLines(draft)), không từ danh sách đang hiện', () => {
    expect(page).toContain('buildSaveLines(draft)');
    expect(page).not.toMatch(/buildSaveLines\(view\./);
  });

  it('còn đủ chặn xung đột 409 (lastUpdatedAt gửi lại) và dải thông tin kèm nút Bỏ lọc, cả VI lẫn EN', () => {
    expect(page).toContain('lastUpdatedAt: week.lastUpdatedAt');
    // AC-DEL-03.24 (02/12/2026): khối xanh dương cũ `hiddenBanner` thành chip "n/m dòng · k ẩn do lọc" + Bỏ lọc ở PlanStatusStrip; câu "Lưu cả dòng ẩn" nằm sau nút ⓘ.
    const strip = fs.readFileSync(path.join(clientDir, 'PlanStatusStrip.tsx'), 'utf8');
    expect(page).toContain('<PlanStatusStrip');
    expect(page).not.toContain('hiddenBanner');
    expect(strip).toContain('dp.hiddenChip(');
    expect(strip).toContain('dp.filter.clear');
    expect(strip).toContain('dp.hiddenHelp');
    expect(messages).toContain('Lưu sẽ lưu cả dòng ẩn');
    expect(messages).toContain('Save will also save the rows hidden by the filter');
    expect(messages).toContain('Nút "Đề xuất" tác động cả nháp');
    expect(messages).toContain('acts on the whole draft');
  });
});

describe('AC-SUP-06.6: banner "Vượt PO còn lại" gọn, ưu tiên cảnh báo của dòng vừa sửa', () => {
  const w = (factoryCode: string, materialCode: string, poNumber: string): Warning => ({ factoryCode, materialCode, poNumber, plannedAfter: 5, remaining: 3, snapshotDate: '2026-11-01' });
  // Server trả cảnh báo của CẢ tuần (đã thấy 19 dòng) dù chỉ sửa 1 ô.
  const all = [w('HG', 'NL-A', 'PO-1'), w('HG', 'NL-A', 'PO-2'), w('BD', 'NL-B', 'PO-9'), w('HG', 'NL-C', 'PO-5')];

  it('chỉ dòng có ô đổi so với lúc tải mới vào danh sách "vừa sửa"; dòng không đổi thì không', () => {
    const d = draft();
    const base = view.toBaseline(d);
    d[1] = { ...d[1], cells: cells('', '3', '9') }; // s1 (NL-A, PO-2) đổi ô T4: 4 → 9
    expect([...view.editedWarningKeys(d, base)]).toEqual(['HG|NL-A|PO-2']);
    expect(view.editedWarningKeys(draft(), view.toBaseline(draft())).size).toBe(0);
  });

  it('đưa cảnh báo của dòng vừa sửa lên đầu, giữ thứ tự server trong mỗi nhóm, đếm đúng; tổng số không đổi (4)', () => {
    const r = view.orderWarnings(all, new Set(['HG|NL-A|PO-2', 'BD|NL-B|PO-9']));
    expect(r.items.map((i) => i.warning.poNumber)).toEqual(['PO-2', 'PO-9', 'PO-1', 'PO-5']);
    expect(r.items.map((i) => i.edited)).toEqual([true, true, false, false]);
    expect(r.editedCount).toBe(2);
    expect(r.items).toHaveLength(4);
  });

  it('không sửa dòng nào có cảnh báo: giữ nguyên thứ tự, editedCount = 0', () => {
    const r = view.orderWarnings(all, new Set());
    expect(r.items.map((i) => i.warning.poNumber)).toEqual(['PO-1', 'PO-2', 'PO-9', 'PO-5']);
    expect(r.editedCount).toBe(0);
  });

  it('AC-LAY-06.19/.20 (thay banner cũ): cảnh báo vượt PO thành thông báo nổi warn + mục chuông có danh sách, cảnh báo dòng vừa sửa xếp trước; chữ VI + EN', () => {
    const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
    const messages = fs.readFileSync(path.resolve(clientDir, '../i18n/messages/deliveryPlans.ts'), 'utf8');
    expect(fs.existsSync(path.join(clientDir, 'OverPoBanner.tsx'))).toBe(false); // khối ngang trong trang đã bỏ
    expect(page).not.toContain('<OverPoBanner');
    expect(page).not.toContain('dp.overPo.item');
    expect(page).toContain('editedWarningKeys(draft, baseline)');
    expect(page).toContain('notify.upsert');
    expect(page).toContain('toast.warn(');
    expect(page).toContain('notify.requestOpen(OVER_PO_KEY)');
    expect(messages).toContain('cảnh báo vượt PO còn lại');
    expect(messages).toContain('exceeds the remaining PO');
  });
});

describe('AC-SUP-06.7: lưới vừa khung, nút Xóa luôn thấy đủ', () => {
  const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
  it('tổng bề rộng cột cố định ở xl+ không vượt vùng cuộn 976px ở màn 1280px (1280 − thanh bên 240 − lề 32 − viền 2 − thanh cuộn dọc 15 − dự phòng)', () => {
    const col1 = Number(/const COL1 = '[^']*xl:w-([0-9]+)/.exec(page)![1]) * 4; // px
    const col2 = Number(/const COL2 = '[^']*xl:w-([0-9]+)/.exec(page)![1]) * 4;
    const act = Number(/const ACT = '[^']*min-w-([0-9]+)/.exec(page)![1]) * 4;
    const dayInput = Number(/h-10 min-w-([0-9]+)/.exec(page)![1]) * 4 + 8; // ô ngày: input + px-1 của td
    const total = 96; // cột Tổng (đo thực tế 96px ở 1280px)
    expect(col1 + col2 + 7 * dayInput + total + act).toBeLessThanOrEqual(976);
  });
  it('hàng nhận/thiếu và chân bảng không dùng colSpan trên cột dính (mỗi cột tự giữ bề rộng, COL2 ẩn được ở md)', () => {
    expect(page).not.toMatch(/colSpan=[{]2[}]/);
  });
  it('cột hành động chỉ dính phải từ xl, cột trái vẫn dính trái', () => {
    expect(page).toMatch(/const ACT = 'xl:sticky xl:right-0/);
    expect(page).toMatch(/const COL1 = 'sticky left-0/);
    expect(page).not.toContain('min-w-[60rem]');
  });
});

describe('AC-SUP-06.9: lưới ở dưới 1280px chỉ ghim một cột trái, Xóa không ghim phải', () => {
  const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
  const col1 = /const COL1 = '([^']*)'/.exec(page)![1];
  const col2 = /const COL2 = '([^']*)'/.exec(page)![1];
  const act = /const ACT = '([^']*)'/.exec(page)![1];
  it('COL2 chỉ ghim trái từ xl, không còn md:sticky; dưới xl bị ẩn', () => {
    expect(col2).not.toMatch(/(^|\s)(md:sticky|sticky)(\s|$)/);
    expect(col2).toContain('xl:sticky');
    expect(col2).toContain('max-xl:hidden');
  });
  it('COL1 là cột ghim duy nhất ở md và rộng 160–180px', () => {
    const w = Number(/md:w-([0-9]+)/.exec(col1)![1]) * 4;
    expect(w).toBeGreaterThanOrEqual(160);
    expect(w).toBeLessThanOrEqual(180);
  });
  it('cột Xóa không sticky right dưới xl (cả ô thân, đầu, chân)', () => {
    expect(act).not.toMatch(/(^|\s)sticky(\s|$)/);
    expect(act).not.toMatch(/(^|\s)right-0/);
    expect(act).toContain('xl:sticky');
    expect(page).not.toMatch(/max-md:right-0|"sticky right-0/);
    expect(page).not.toMatch(/sticky bottom-0 right-0/);
  });
  it('NCC/PO/ghi chú gộp vào dòng phụ của COL1 chỉ ở md', () => {
    expect(page).toContain('hidden truncate max-xl:block');
  });
});

describe('AC-DEL-03.22: ô vừa lưu sáng nhẹ (nhận lại đúng dòng sau khi lưới tải lại)', () => {
  const m = view as unknown as {
    editedCellIds(draft: DraftLine[], baseline: Record<string, string[]>): Set<string>;
    savedCellKeys(rows: DraftLine[], saved: ReadonlySet<string>): Set<string>;
  };

  it('chỉ ô đã đổi; danh tính gồm nhà máy, nguyên liệu, NCC, PO (không PO là rỗng) và ngày', () => {
    const d = draft();
    const base = view.toBaseline(d);
    d[1] = { ...d[1], cells: cells('', '3', '9') }; // s1 đổi T4: 4 → 9
    d[3] = { ...d[3], cells: cells('', '', '') }; // s3 (không PO) xóa T4
    expect([...m.editedCellIds(d, base)]).toEqual(['1|10|200|PO-2|2', '1|11|300||2']);
    expect(m.editedCellIds(draft(), view.toBaseline(draft())).size).toBe(0);
  });

  it('lưới tải lại đổi khóa và thứ tự dòng: vẫn trỏ đúng ô theo danh tính', () => {
    const after = draft()
      .reverse()
      .map((l, i) => ({ ...l, key: `s${i}` })); // PO-2 (s1 cũ) giờ là s2
    expect([...m.savedCellKeys(after, new Set(['1|10|200|PO-2|2']))]).toEqual(['s2:2']);
    expect(m.savedCellKeys(after, new Set(['9|9|9|X|0'])).size).toBe(0);
  });

  it('trang: tính ô đã sửa TRƯỚC khi Lưu, chỉ tô khi có ô đổi và đúng tuần; thẻ Tuần và ô lưới Bảng (không phải ô dính) mang row-flash', () => {
    const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
    const week = fs.readFileSync(path.join(clientDir, 'WeekView.tsx'), 'utf8');
    expect(page.indexOf('editedCellIds(draft, baseline)')).toBeLessThan(page.indexOf('await saveWeek('));
    expect(page).toContain('setFlash(n > 0 ? { weekStart: week.weekStart, ids: editedCells } : null)');
    expect(page).toContain('week?.weekStart === flash.weekStart');
    expect(page).toMatch(/const FLASH_MS = 1400;/);
    expect(week).toContain("saved ? 'row-flash' : ''");
    expect(page).not.toMatch(/\$\{(COL1|COL2|ACT)\}[^`]*\$\{saved\}/);
  });
});
