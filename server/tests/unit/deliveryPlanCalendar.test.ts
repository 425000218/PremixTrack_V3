// Kế hoạch giao chế độ Tuần và Tháng (US-DEL-03, M07): gom NCC, dời chuyến, hoàn tác, URL, lưới tháng, trạng thái qua `tripStatus` (G3).
// client/src/delivery-plans/planCalendar.ts là hàm thuần nên chạy được ở đây (như deliveryPlanView.test.ts). Đáp án tính tay ghi cạnh từng ca.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

type Cells = string[];
interface Line {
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
  cells: Cells;
  received: number[];
  short: number[] | null;
  hints?: Record<number, unknown>;
}
interface Trip {
  lineKey: string;
  day: number;
  tons: number;
  factoryCode: string;
  materialCode: string;
  materialName: string;
  supplierCode: string;
  supplierName: string;
  poNumber: string | null;
}
interface Mod {
  modeHeading(dp: unknown, mode: string): { title: string; subtitle: string; scrollAria: string };
  parseViewMode(v: string | null): 'week' | 'month' | 'table';
  parseMonth(v: string | null, today: string): string;
  shiftMonth(ym: string, n: number): string;
  withViewParams(p: URLSearchParams, mode: string, month?: string): URLSearchParams;
  groupDay(trips: Trip[], day: number): { supplierCode: string; tons: number; trips: Trip[] }[];
  dayCounts(trips: Trip[]): { count: number[]; tons: number[] };
  moveTrip(rows: Line[], key: string, from: number, to: number): { rows: Line[]; record: { tons: number; received: number } } | null;
  undoMove(rows: Line[], rec: unknown): Line[];
  otherDays(day: number): number[];
  weeksOfMonth(ym: string): string[];
  heatLevel(v: number, max: number): number;
  monthGrid(ym: string, weeks: Record<string, unknown>, f: { supplierId: string; search: string }): { lead: number; cells: { iso: string; day: number; tons: number; trips: number; error: boolean; level: number }[] };
}
const clientDir = path.resolve(__dirname, '../../../client/src/delivery-plans');
const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientDir, 'planCalendar.ts')).href)) as Mod;

const line = (key: string, cells: Cells, over: Partial<Line> = {}): Line => ({
  key,
  factoryId: 1,
  factoryCode: 'BD',
  materialId: 10,
  materialCode: 'M1',
  materialName: 'Vật liệu 1',
  supplierId: 5,
  supplierCode: 'S1',
  supplierName: 'NCC một',
  poNumber: null,
  note: null,
  cells,
  received: Array(7).fill(0),
  short: [0, 0, 0, 0, 0, 0, 0],
  ...over,
});
const E = ['', '', '', '', '', '', ''];
const cells = (o: Record<number, string>) => E.map((_, i) => o[i] ?? '');
const trip = (day: number, tons: number, supplierCode: string, materialCode = 'M1', factoryCode = 'BD', poNumber: string | null = null): Trip => ({
  lineKey: `${supplierCode}${materialCode}`,
  day,
  tons,
  factoryCode,
  materialCode,
  materialName: materialCode,
  supplierCode,
  supplierName: `NCC ${supplierCode}`,
  poNumber,
});

describe('AC-DEL-03.2: gom chuyến một ngày theo NCC', () => {
  it('NCC tăng dần theo mã; trong nhóm theo mã NL, nhà máy, PO (không PO trước); tổng nhóm là cộng số có sẵn', () => {
    const g = m.groupDay([trip(2, 1.1, 'S2'), trip(2, 0.2, 'S1', 'M2'), trip(2, 0.3, 'S1', 'M1', 'BD', 'PO2'), trip(2, 0.4, 'S1', 'M1', 'BD', null), trip(3, 9, 'S1')], 2);
    expect(g.map((x) => x.supplierCode)).toEqual(['S1', 'S2']);
    expect(g[0].trips.map((t) => `${t.materialCode}|${t.poNumber ?? ''}`)).toEqual(['M1|', 'M1|PO2', 'M2|']);
    expect(g[0].tons).toBe(0.9); // 0.2 + 0.3 + 0.4
    expect(g[1].tons).toBe(1.1);
  });
  it('AC-DEL-03.1: số chuyến và tổng tấn từng ngày (0 → 6), ngày trống = 0', () => {
    const c = m.dayCounts([trip(0, 1.25, 'S1'), trip(0, 2.5, 'S2'), trip(6, 0.001, 'S1')]);
    expect(c.count).toEqual([2, 0, 0, 0, 0, 0, 1]);
    expect(c.tons).toEqual([3.75, 0, 0, 0, 0, 0, 0.001]);
  });
});

describe('AC-DEL-03.4: dời chuyến = đổi hai ô của cùng dòng', () => {
  it('chuyển sang ô trống: nguồn để trống, đích nhận số', () => {
    const r = m.moveTrip([line('a', cells({ 1: '2.5' }))], 'a', 1, 3)!;
    expect(r.rows[0].cells).toEqual(cells({ 3: '2.5' }));
    expect(r.record.tons).toBe(2.5);
  });
  it('đích đã có số thì cộng dồn, làm tròn 3 số lẻ (0.1 + 0.2 = 0.3)', () => {
    const r = m.moveTrip([line('a', cells({ 0: '0.1', 4: '0.2' }))], 'a', 0, 4)!;
    expect(r.rows[0].cells[4]).toBe('0.3');
    expect(r.rows[0].cells[0]).toBe('');
  });
  it('chấp nhận dấu phẩy thập phân', () => {
    const r = m.moveTrip([line('a', cells({ 0: '1,5' }))], 'a', 0, 2)!;
    expect(r.rows[0].cells[2]).toBe('1.5');
  });
  it('không dời (null): cùng ngày, ngày ngoài 0 → 6, không có dòng, nguồn trống, nguồn sai, đích nhập dở', () => {
    const rows = [line('a', cells({ 1: '2', 2: 'abc' }))];
    expect(m.moveTrip(rows, 'a', 1, 1)).toBeNull();
    expect(m.moveTrip(rows, 'a', 1, 7)).toBeNull();
    expect(m.moveTrip(rows, 'a', -1, 2)).toBeNull();
    expect(m.moveTrip(rows, 'zz', 1, 2)).toBeNull();
    expect(m.moveTrip(rows, 'a', 0, 2)).toBeNull(); // nguồn trống
    expect(m.moveTrip(rows, 'a', 2, 3)).toBeNull(); // nguồn không phải số
    expect(m.moveTrip(rows, 'a', 1, 2)).toBeNull(); // đích nhập dở
  });
  it('không đụng dòng khác và không đổi số đã nhận (BR-26b)', () => {
    const a = line('a', cells({ 1: '2' }), { received: [0, 1.5, 0, 0, 0, 0, 0] });
    const b = line('b', cells({ 1: '7' }));
    const r = m.moveTrip([a, b], 'a', 1, 2)!;
    expect(r.rows[1]).toBe(b);
    expect(r.rows[0].received).toEqual([0, 1.5, 0, 0, 0, 0, 0]);
  });
  it('Q-096: ghi lại tấn đã nhận của ô nguồn để báo "chuyến đã nhận X t"', () => {
    const a = line('a', cells({ 1: '2' }), { received: [0, 1.5, 0, 0, 0, 0, 0] });
    expect(m.moveTrip([a], 'a', 1, 2)!.record.received).toBe(1.5);
    expect(m.moveTrip([line('a', cells({ 1: '2' }))], 'a', 1, 2)!.record.received).toBe(0);
  });
  it('ghi chú đề xuất đi theo ô được dời', () => {
    const a = line('a', cells({ 1: '2' }), { hints: { 1: { milestoneDate: 'x' } } });
    const r = m.moveTrip([a], 'a', 1, 4)!;
    expect(r.rows[0].hints).toEqual({ 4: { milestoneDate: 'x' } });
  });
});

describe('AC-DEL-03.5: hoàn tác trả đúng hai ô', () => {
  it('dời rồi hoàn tác = trạng thái cũ; ô khác sửa sau đó giữ nguyên', () => {
    const a = line('a', cells({ 0: '0.1', 4: '0.2', 5: '9' }), { hints: { 0: { k: 1 } } });
    const moved = m.moveTrip([a], 'a', 0, 4)!;
    const edited = moved.rows.map((r) => ({ ...r, cells: r.cells.map((c, i) => (i === 6 ? '3' : c)) }));
    const undone = m.undoMove(edited, moved.record)[0];
    expect(undone.cells).toEqual(cells({ 0: '0.1', 4: '0.2', 5: '9', 6: '3' }));
    expect(undone.hints).toEqual({ 0: { k: 1 } });
  });
  it('nhiều bước theo thứ tự ngược về đúng ban đầu', () => {
    const a = line('a', cells({ 1: '2' }));
    const s1 = m.moveTrip([a], 'a', 1, 2)!;
    const s2 = m.moveTrip(s1.rows, 'a', 2, 5)!;
    const back = m.undoMove(m.undoMove(s2.rows, s2.record), s1.record);
    expect(back[0].cells).toEqual(a.cells);
  });
  it('dòng đã bị xóa thì hoàn tác không đổi gì', () => {
    const s = m.moveTrip([line('a', cells({ 1: '2' }))], 'a', 1, 2)!;
    expect(m.undoMove([], s.record)).toEqual([]);
  });
});

describe('AC-DEL-03.6: danh sách "Dời sang ngày…"', () => {
  it('sáu ngày còn lại theo thứ tự cột', () => {
    expect(m.otherDays(2)).toEqual([0, 1, 3, 4, 5, 6]);
    expect(m.otherDays(0)).toHaveLength(6);
  });
});

describe('AC-DEL-03.11: URL chế độ xem (Q-095 mặc định Tuần)', () => {
  it('đọc view: hợp lệ giữ nguyên, thiếu hoặc sai → week', () => {
    expect(m.parseViewMode('table')).toBe('table');
    expect(m.parseViewMode('month')).toBe('month');
    expect(m.parseViewMode(null)).toBe('week');
    expect(m.parseViewMode('grid')).toBe('week');
    expect(m.parseViewMode('')).toBe('week');
  });
  it('đọc month: yyyy-MM hợp lệ, sai → tháng chứa hôm nay', () => {
    expect(m.parseMonth('2026-12', '2026-11-17')).toBe('2026-12');
    expect(m.parseMonth('2026-13', '2026-11-17')).toBe('2026-11');
    expect(m.parseMonth('abc', '2026-11-17')).toBe('2026-11');
    expect(m.parseMonth(null, '2026-11-17')).toBe('2026-11');
  });
  it('dựng URL giữ tham số khác, month chỉ có ở Tháng, không đụng add/po', () => {
    const p = new URLSearchParams('factoryId=2&weekStart=2026-11-16&from=position&add=1&po=P1&month=2026-10');
    const week = m.withViewParams(p, 'week');
    expect(week.get('view')).toBe('week');
    expect(week.has('month')).toBe(false);
    expect(week.get('factoryId')).toBe('2');
    expect(week.get('add')).toBe('1');
    expect(week.get('po')).toBe('P1');
    expect(m.withViewParams(p, 'month', '2026-12').get('month')).toBe('2026-12');
    expect(p.get('view')).toBeNull(); // không sửa bản gốc
  });
  it('tháng trước và sau, qua năm', () => {
    expect(m.shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(m.shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});

describe('AC-DEL-03.9: lưới tháng', () => {
  const week = (monday: string, lines: unknown[]) => ({ weekStart: monday, days: [], lastUpdatedAt: null, lines });
  const pl = (supplierId: number, planned: (number | null)[], over: Record<string, unknown> = {}) => ({
    factoryId: 1, factoryCode: 'BD', materialId: 1, materialCode: 'M1', materialName: 'V1', supplierId, supplierCode: `S${supplierId}`, supplierName: `NCC ${supplierId}`, poNumber: null, note: null, planned, received: Array(7).fill(0), short: Array(7).fill(0), plannedTotal: 0, receivedTotal: 0, shortTotal: 0, ...over,
  });
  it('tuần chạm tháng 11/2026: 1/11/2026 là Chủ nhật → 5 tuần Thứ 2 từ 26/10 đến 23/11 và 30/11', () => {
    expect(m.weeksOfMonth('2026-11')).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
    expect(m.weeksOfMonth('2026-02')).toEqual(['2026-01-26', '2026-02-02', '2026-02-09', '2026-02-16', '2026-02-23']);
  });
  it('cộng tấn và đếm chuyến theo ngày; ô trống = 0 chuyến; số ô đệm đầu = thứ của ngày 1', () => {
    const weeks: Record<string, unknown> = {};
    for (const w of m.weeksOfMonth('2026-11')) weeks[w] = week(w, []);
    // Thứ 2 16/11 (cột 0) và Thứ 4 18/11 (cột 2)
    weeks['2026-11-16'] = week('2026-11-16', [pl(1, [1.5, null, 2, null, null, null, null]), pl(2, [0.5, null, null, null, null, null, null])]);
    const g = m.monthGrid('2026-11', weeks, { supplierId: '', search: '' });
    expect(g.lead).toBe(6); // 1/11/2026 là Chủ nhật
    expect(g.cells).toHaveLength(30);
    const d16 = g.cells[15];
    expect(d16).toMatchObject({ iso: '2026-11-16', tons: 2, trips: 2, error: false, level: 4 }); // 1.5 + 0.5; ngày nhiều nhất
    expect(g.cells[17]).toMatchObject({ iso: '2026-11-18', tons: 2, trips: 1 });
    expect(g.cells[0]).toMatchObject({ tons: 0, trips: 0, level: 0 });
  });
  it('lọc NCC và Tìm theo bộ lọc chung của trang', () => {
    const weeks: Record<string, unknown> = {};
    for (const w of m.weeksOfMonth('2026-11')) weeks[w] = week(w, []);
    weeks['2026-11-16'] = week('2026-11-16', [pl(1, [1.5, ...Array(6).fill(null)]), pl(2, [0.5, ...Array(6).fill(null)])]);
    expect(m.monthGrid('2026-11', weeks, { supplierId: '2', search: '' }).cells[15]).toMatchObject({ tons: 0.5, trips: 1 });
    expect(m.monthGrid('2026-11', weeks, { supplierId: '', search: 'ncc 1' }).cells[15]).toMatchObject({ tons: 1.5, trips: 1 });
  });
  it('AC-DEL-03.10: tuần tải lỗi (null) hoặc chưa tải → ô báo lỗi, không phải số 0 giả', () => {
    const weeks: Record<string, unknown> = {};
    for (const w of m.weeksOfMonth('2026-11')) weeks[w] = week(w, []);
    weeks['2026-11-16'] = null;
    delete weeks['2026-11-23'];
    const g = m.monthGrid('2026-11', weeks, { supplierId: '', search: '' });
    expect(g.cells[15].error).toBe(true); // 16/11
    expect(g.cells[22].error).toBe(true); // 23/11
    expect(g.cells[8].error).toBe(false); // 9/11
  });
  it('bậc đậm nhạt: 0 khi trống, 1 → 4 theo tỉ lệ so với ngày nhiều nhất', () => {
    // tỉ lệ so với max = 4: 0 → 0; 0.9 (0.225) → 1; 1 (0.25) → 2; 2 (0.5) → 3; 3 (0.75) → 4; 5 (vượt) → 4
    expect([0, 0.9, 1, 2, 3, 5].map((v) => m.heatLevel(v, 4))).toEqual([0, 1, 2, 3, 4, 4]);
    expect(m.heatLevel(1, 0)).toBe(0);
  });
});

describe('AC-DEL-03.11: tiêu đề, mô tả và nhãn vùng cuộn theo chế độ', () => {
  const dictPath = path.resolve(__dirname, '../../../client/src/i18n/dictionary.ts');
  it('Bảng giữ nguyên chữ cũ; Tuần và Tháng có tiêu đề riêng, VI và EN, không còn "lưới kế hoạch tuần"', async () => {
    const { MESSAGES } = (await import(/* @vite-ignore */ pathToFileURL(dictPath).href)) as { MESSAGES: Record<'vi' | 'en', { deliveryPlans: { subtitle: string; grid: { title: string; scrollAria: string } } }> };
    for (const lang of ['vi', 'en'] as const) {
      const dp = MESSAGES[lang].deliveryPlans;
      const table = m.modeHeading(dp, 'table');
      expect(table).toEqual({ title: dp.grid.title, subtitle: dp.subtitle, scrollAria: dp.grid.scrollAria });
      const week = m.modeHeading(dp, 'week');
      const month = m.modeHeading(dp, 'month');
      expect(new Set([table.title, week.title, month.title]).size).toBe(3);
      expect(new Set([table.subtitle, week.subtitle, month.subtitle]).size).toBe(3);
      expect(week.scrollAria).toBe(week.title);
      expect(month.subtitle).toMatch(lang === 'vi' ? /đã lưu/ : /[Ss]aved/);
    }
    const vi = MESSAGES.vi.deliveryPlans;
    expect(m.modeHeading(vi, 'week').title).toBe('Lịch giao theo ngày');
    expect(m.modeHeading(vi, 'month').title).toBe('Lịch giao theo tháng');
  });
});

describe('AC-DEL-03.3: trạng thái chuyến chỉ qua tripStatus (G3)', () => {
  const read = (f: string) => fs.readFileSync(path.join(clientDir, f), 'utf8');
  const files = ['WeekView.tsx', 'MonthView.tsx', 'TripDialog.tsx', 'planCalendar.ts'].filter((f) => fs.existsSync(path.join(clientDir, f)));
  it('các file chế độ Tuần/Tháng có mặt', () => {
    expect(files).toEqual(expect.arrayContaining(['WeekView.tsx', 'MonthView.tsx', 'TripDialog.tsx', 'planCalendar.ts']));
  });
  it('không so received với planned/tons ở các file này (trạng thái do tripStatus ở planTrips.ts)', () => {
    for (const f of files) {
      const src = read(f).replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/received\s*(>=|<=|>|<|===)\s*(trip\.)?(tons|planned)/);
      expect(src, f).not.toMatch(/(tons|planned)\s*(>=|<=|>|<|===)\s*(trip\.)?received/);
    }
  });
  it('AC-DEL-03.4: kéo thả HTML5 gốc, thẻ chỉ draggable khi được sửa; không thêm thư viện kéo thả', () => {
    const w = read('WeekView.tsx');
    expect(w).toMatch(/draggable=\{canEdit\}/);
    expect(w).toMatch(/onDragStart/);
    const pkg = fs.readFileSync(path.resolve(__dirname, '../../../client/package.json'), 'utf8');
    expect(pkg).not.toMatch(/dnd|sortable|react-beautiful/);
  });
  it('AC-ALL-04.7: không dùng kho trình duyệt ở các file mới', () => {
    for (const f of files) expect(read(f), f).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
  });
});

describe('AC-DEL-03.15 → .16: thanh lưu nổi, cột Chủ nhật và hôm nay của lưới tuần (client)', () => {
  const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8');
  const code = page.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  it('AC-DEL-03.15: thanh nổi chỉ hiện khi có quyền sửa, có ô đổi, không ở chế độ Tháng; báo số ô bằng role="status"', () => {
    expect(code).toMatch(/editable && mode !== 'month' && dirty && \(\s*<div className="pointer-events-none sticky bottom-3 z-30/);
    expect(code).toMatch(/role="status"\s+aria-live="polite"\s+aria-label=\{dp\.floatBar\.label\}/);
    expect(code).toMatch(/dp\.floatBar\.count\(fmt\.int\(changed\)\)/);
  });
  it('AC-DEL-03.15: Lưu gọi đúng save(); Hoàn tác đi qua guard + tải lại lưới hiện có (không hàm bỏ thay đổi thứ hai)', () => {
    expect(code).toMatch(/<Button variant="primary" className="min-h-10" disabled=\{saving\} onClick=\{\(\) => void save\(\)\}>/);
    expect(code).toMatch(/onClick=\{\(\) => guard\(\(\) => setReloadKey\(\(k\) => k \+ 1\)\)\}/);
    expect((code.match(/async function save\(/g) ?? []).length).toBe(1);
  });
  it('AC-DEL-03.16: Chủ nhật gạch chéo bằng token --weekend-hatch (ngoại lệ gradient 26/11/2026); hôm nay lấy từ todayIn(timeZone), không giờ máy khách (G9)', () => {
    expect(code).toMatch(/SUNDAY_HATCH = 'bg-weekend-hatch'/);
    expect(code).toMatch(/i === SUNDAY_INDEX && d !== today \? SUNDAY_HATCH/);
    expect(code).toMatch(/const SUNDAY_INDEX = 6/);
    expect(code).toMatch(/const today = todayIn\(timeZone\)/);
    expect(code).not.toMatch(/getDay\(\)/);
    expect(code).toMatch(/d === today \? 'border-b-2 border-b-primary font-bold text-primary'/);
  });
  it('AC-DEL-03.16: có bản VI và EN cho chữ thanh nổi', () => {
    const m = fs.readFileSync(path.resolve(__dirname, '../../../client/src/i18n/messages/deliveryPlans.ts'), 'utf8');
    expect((m.match(/floatBar:/g) ?? []).length).toBe(2);
  });
});

// 30/11/2026, chủ dự án yêu cầu: tab Tuần ngày đã qua tô nhạt màu báo động, bỏ chip "Trễ", thẻ gọn; tab Bảng NCC ngắn + PO rõ.
describe('AC-DEL-03.17 → .18: ngày đã qua, nhãn PO, thẻ tuần gọn, lưới Bảng (client)', () => {
  const pc = m as unknown as {
    isPastDay(iso: string, today: string): boolean;
    poLabel(po: string | null | undefined, factory: string): { kind: 'po'; text: string; full: string } | { kind: 'later' };
  };
  const week = fs.readFileSync(path.join(clientDir, 'WeekView.tsx'), 'utf8');
  const weekCode = week.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const page = fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '');
  const msgs = fs.readFileSync(path.resolve(__dirname, '../../../client/src/i18n/messages/deliveryPlans.ts'), 'utf8');

  it('AC-DEL-03.17.1: isPastDay — trước hôm nay là đã qua; hôm nay, tương lai, chuỗi rỗng thì không', () => {
    // hôm nay 29/11/2026 (Chủ nhật): T2 23/11 → T7 28/11 đã qua, CN 29/11 là hôm nay.
    expect(pc.isPastDay('2026-11-23', '2026-11-29')).toBe(true);
    expect(pc.isPastDay('2026-11-28', '2026-11-29')).toBe(true);
    expect(pc.isPastDay('2026-11-29', '2026-11-29')).toBe(false);
    expect(pc.isPastDay('2026-11-30', '2026-11-29')).toBe(false);
    // qua năm: 31/12/2025 < 01/01/2026
    expect(pc.isPastDay('2025-12-31', '2026-01-01')).toBe(true);
    expect(pc.isPastDay('', '2026-11-29')).toBe(false);
    expect(pc.isPastDay('2026-11-23', '')).toBe(false);
  });

  it('AC-DEL-03.17.2: poLabel — bỏ tiền tố "<nhà máy>/" khi trùng chip nhà máy, giữ số đầy đủ ở full', () => {
    expect(pc.poLabel('VL2/PO/000013250', 'VL2')).toEqual({ kind: 'po', text: 'PO/000013250', full: 'VL2/PO/000013250' });
    expect(pc.poLabel('BD/PO/000014240', 'BD')).toEqual({ kind: 'po', text: 'PO/000014240', full: 'BD/PO/000014240' });
    // tiền tố khác nhà máy (BD1 ≠ BD): giữ nguyên, không cắt nhầm "BD" khỏi "BD1/…"
    expect(pc.poLabel('BD1/PO/000013250', 'BD')).toEqual({ kind: 'po', text: 'BD1/PO/000013250', full: 'BD1/PO/000013250' });
    // số PO chỉ bằng tiền tố → không để trống
    expect(pc.poLabel('BD/', 'BD')).toEqual({ kind: 'po', text: 'BD/', full: 'BD/' });
    expect(pc.poLabel('  HG/PO/1 ', 'HG')).toEqual({ kind: 'po', text: 'PO/1', full: 'HG/PO/1' });
  });

  it('AC-DEL-03.17.3: chuyến chưa có PO (null, rỗng, khoảng trắng) → "PO bổ sung sau" (VI/EN)', () => {
    expect(pc.poLabel(null, 'BD')).toEqual({ kind: 'later' });
    expect(pc.poLabel(undefined, 'BD')).toEqual({ kind: 'later' });
    expect(pc.poLabel('   ', 'BD')).toEqual({ kind: 'later' });
    expect((msgs.match(/poLater: 'PO bổ sung sau'/g) ?? []).length).toBe(2);
    expect((msgs.match(/poLater: 'PO to follow'/g) ?? []).length).toBe(2);
    expect(weekCode).toMatch(/c\.poLater/);
    expect(weekCode).not.toMatch(/c\.noPo/);
  });

  it('AC-DEL-03.17.4: tab Tuần không còn chip/cờ "Trễ" (late không có nhãn trên thẻ, không trong chú giải)', () => {
    expect(weekCode).toMatch(/const TAGGED: TripStatus\[\] = \['draft', 'done', 'partial'\]/);
    expect(weekCode).not.toMatch(/StatusChip tone=\{STATUS_TONE\[trip\.status\]\}/);
    expect(weekCode).not.toMatch(/ORDER\.map/);
    expect(weekCode).not.toMatch(/'late'\s*\]/);
  });

  it('AC-DEL-03.17.5: ngày đã qua tô bằng token --danger-soft (không mã màu tự đặt), từ isPastDay; hôm nay thắng', () => {
    expect(weekCode).toMatch(/const past = isPastDay\(iso, todayIso\)/);
    expect(weekCode).toMatch(/if \(today\)[\s\S]*if \(past\) return 'border-danger\/25 bg-danger-soft'/);
    expect(weekCode).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
    expect(weekCode).not.toMatch(/new Date\(|Date\.now\(/);
  });

  it('AC-DEL-03.18: lưới Bảng hiện tên NCC ngắn (SupplierLabel) và PO qua poLabel, không còn g.noPo', () => {
    expect(page).toMatch(/const po = poLabel\(line\.poNumber, line\.factoryCode\)/);
    expect(page).toMatch(/<SupplierLabel name=\{line\.supplierName \|\| line\.supplierCode\} shortName=\{line\.supplierShortName\} \/>/);
    expect(page).toMatch(/\{g\.poLater\}/);
    expect(page).not.toMatch(/line\.poNumber \? g\.po\(line\.poNumber\) : g\.noPo/);
    // hai dòng phụ Đã nhận, Còn thiếu vẫn còn (giữ chức năng)
    expect(page).toMatch(/\{g\.received\}<\/td>/);
    expect(page).toMatch(/\{g\.short\}<\/td>/);
  });
});

// UI-3 (chủ dự án duyệt 30/11/2026, kế hoạch UI27): thanh công cụ một nút chính + menu "Xuất ▾", Tabs chung, bỏ khung bọc quanh lịch.
describe('AC-DEL-03.19 → .21: thanh công cụ, tab chế độ xem, không khung bọc (client)', () => {
  const strip = (src: string) => src.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '').replace(/\/\/.*$/gm, '');
  const page = strip(fs.readFileSync(path.join(clientDir, 'DeliveryPlanPage.tsx'), 'utf8'));
  const menu = strip(fs.readFileSync(path.resolve(clientDir, '../imports/RowMenu.tsx'), 'utf8'));
  const tabs = fs.readFileSync(path.resolve(clientDir, '../ui/Tabs.tsx'), 'utf8');
  const msgs = fs.readFileSync(path.resolve(clientDir, '../i18n/messages/deliveryPlans.ts'), 'utf8');
  /** Phần `actions` của thanh lọc. */
  const actions = page.slice(page.indexOf('actions={'), page.indexOf('<Field label={dp.filter.factory}'));
  const items = page.slice(page.indexOf('const exportItems = ['), page.indexOf('const days = week?.days'));

  it('AC-DEL-03.19: menu "Xuất" có đúng 2 mục Xuất Excel và Chụp lịch, giữ điều kiện khóa và số "đã gửi"', () => {
    expect(items.match(/key: '/g)).toHaveLength(2);
    expect(items).toMatch(/key: 'xlsx', label: dp\.xlsx\.button, title: dp\.xlsx\.title, disabled: excelDisabled, onSelect: \(\) => void exportExcel\(\)/);
    expect(items).toMatch(/key: 'snapshot',\s+label: dp\.snap\.button,/);
    expect(items).toContain('onSelect: () => setSnapshotOpen(true)');
    expect(items).toContain('dp.snap.sentCount(fmt.int(snapSentCount))');
    expect(page).toMatch(/const excelDisabled = !week \|\| mode === 'month' \|\| exportTrips\.length === 0 \|\| exporting;/);
    expect(page).toMatch(/const snapDisabled = !week \|\| mode === 'month' \|\| \(week\.lines\.length === 0 && !factoryId && !materialId\);/);
    expect(actions).toMatch(/<RowMenu\s+label=\{dp\.exportMenu\.label\}\s+disabled=\{excelDisabled && snapDisabled\}\s+items=\{exportItems\}\s+primary=\{\{/);
    expect(msgs).toContain("button: 'Xuất ảnh', imageLabel:");
    expect(msgs).toContain("button: 'Export image', imageLabel:");
  });
  // Sửa 03/12/2026 (chủ dự án yêu cầu): nút tách, phần chính mở ngay Chụp lịch; trước đó là một nút mở menu.
  it('AC-DEL-03.19: phần chính mở hộp Chụp lịch, khóa như mục Chụp lịch, mang số đã gửi; ▾ là nút riêng mở menu', () => {
    expect(actions).toMatch(/primary=\{\{[\s\S]*?disabled: snapDisabled,\s+onClick: \(\) => setSnapshotOpen\(true\),/);
    expect(actions).toContain('badge: snapSentCount > 0 ? `✓ ${fmt.int(snapSentCount)}` : undefined');
    expect(actions).toContain('dp.snap.sentCount(fmt.int(snapSentCount))'); // trình đọc màn hình đọc đủ
    expect(menu).toContain('<button type="button" aria-label={primary.label} title={primary.label} disabled={primary.disabled} onClick={primary.onClick}');
    expect(menu).toContain('aria-label={label}');
    expect(menu).toContain('aria-expanded={open}');
    expect(menu).toContain('{trigger}');
  });
  it('AC-DEL-03.19: menu đóng bằng Esc (trả focus), đi bằng ↑ ↓ Home End, aria menu', () => {
    expect(menu).toMatch(/e\.key === 'Escape'[\s\S]*?close\(true\)/);
    expect(menu).toMatch(/e\.key === 'ArrowDown' \|\| e\.key === 'ArrowUp'/);
    expect(menu).toMatch(/e\.key === 'Home' \|\| e\.key === 'End'/);
    expect(menu).toContain('aria-haspopup="menu"');
    expect(menu).toContain('role="menu"');
    expect(menu).toContain('role="menuitem"');
  });
  it('AC-DEL-03.19: một nút chính duy nhất là Lưu, nhãn kèm số ô chưa lưu; Đề xuất, Thêm dòng là nút trơn; nút sửa chỉ khi có quyền và không ở Tháng', () => {
    expect(actions.match(/variant="primary"/g)).toHaveLength(1);
    expect(actions).toMatch(/dirty \? dp\.saveWithCount\(fmt\.int\(changed\)\) : dp\.save/);
    expect(msgs).toContain('saveWithCount: (n: string) => `Lưu kế hoạch (${n})`');
    expect(actions.match(/variant="ghost"/g)).toHaveLength(2);
    expect(actions.match(/canEdit && mode !== 'month' && \(/g)).toHaveLength(2);
    expect(actions).not.toMatch(/<Button[^>]*>\s*\{dp\.(xlsx|snap)\.button\}/);
  });
  it('AC-DEL-03.20: Tuần / Tháng / Bảng dùng Tabs chung (role=tab, thanh trượt), giữ tham số URL `view`; vùng lịch là tabpanel của tab đang chọn', () => {
    expect(page).toMatch(/<Tabs\s+idPrefix=\{VIEW_TABS\}\s+label=\{dp\.calendar\.modeGroup\}\s+tabs=\{\(\['week', 'month', 'table'\] as const\)/);
    expect(page).toMatch(/leading=\{\s+<Tabs/); // hàng riêng ở màn hẹp, không ép ô chọn tuần
    expect(fs.readFileSync(path.resolve(clientDir, '../ui/FilterCard.tsx'), 'utf8')).toMatch(/\{leading\}\s+<div className="flex items-end gap-2 sm:contents">/);
    expect(page).toContain('onChange={(next) => next !== mode && setMode(next)}');
    expect(page).toContain('<TabPanel idPrefix={VIEW_TABS} id={mode}>');
    expect(page).toContain('withViewParams(searchParams, next');
    expect(page).not.toContain('aria-pressed');
    expect(tabs).toContain('role="tab"');
    expect(tabs).toContain('data-tab-indicator');
  });
  it('AC-DEL-03.21: không còn Card bọc lịch; Tuần và Tháng vẽ thẳng, không đệm thừa', () => {
    expect(page).not.toMatch(/<Card\b/);
    for (const f of ['WeekView.tsx', 'MonthView.tsx']) expect(fs.readFileSync(path.join(clientDir, f), 'utf8'), f).toContain('<div className="flex flex-col gap-3">');
  });
});
