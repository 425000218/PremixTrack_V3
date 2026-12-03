// Kế hoạch giao: bộ lọc "Trạng thái giao" (AC-DEL-03.28) và sửa ghi chú tại chỗ (AC-DEL-03.29), chủ dự án yêu cầu 02/12/2026.
// Client chưa có bộ chạy test riêng: planView.ts, planCalendar.ts là hàm thuần nên import chạy thật; phần giao diện (.tsx) đọc mã nguồn dạng văn bản.
// Đáp án tính tay ghi cạnh từng ca.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

type State = 'none' | 'partial' | 'full';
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
  cells: string[];
  received: number[];
  short: number[] | null;
}
interface Filter {
  supplierId: string;
  search: string;
  delivery?: State | '';
}
interface ViewModule {
  deliveryState(planned: number, received: number): State;
  lineDeliveryState(l: Pick<Line, 'cells' | 'received' | 'short'>): State;
  visibleLines(draft: Line[], f: Filter): { rows: Line[]; summary: { shown: number; total: number; hidden: number } };
  isFiltering(f: Filter): boolean;
  normalizeNote(s: string | null | undefined): string | null;
  toNoteBaseline(lines: Line[]): Record<string, string | null>;
  noteChanged(b: Record<string, string | null>, l: Pick<Line, 'key' | 'note'>): boolean;
  countChangedNotes(draft: Line[], b: Record<string, string | null>): number;
  countChangedCells(draft: Line[], baseline: Record<string, string[]>): number;
  toBaseline(lines: Line[]): Record<string, string[]>;
  buildSaveLines(draft: Line[]): { sent: { line: { note: string | null } }[] };
  NOTE_MAX: number;
}
interface CalendarModule {
  monthGrid(ym: string, weeks: Record<string, unknown>, f: Filter): { cells: { tons: number; trips: number }[] };
  weeksOfMonth(ym: string): string[];
}

const clientDir = path.resolve(__dirname, '../../../client/src');
const delivery = path.join(clientDir, 'delivery-plans');
const view = (await import(/* @vite-ignore */ pathToFileURL(path.join(delivery, 'planView.ts')).href)) as ViewModule;
const cal = (await import(/* @vite-ignore */ pathToFileURL(path.join(delivery, 'planCalendar.ts')).href)) as CalendarModule;
const read = (rel: string) => fs.readFileSync(path.join(clientDir, rel), 'utf8');

const cells = (...v: string[]) => [...v, ...Array(7 - v.length).fill('')];
const recv = (...v: number[]) => [...v, ...Array(7 - v.length).fill(0)];
function line(key: string, o: Partial<Line> = {}): Line {
  return {
    key,
    factoryId: 1,
    factoryCode: 'HG',
    materialId: 10,
    materialCode: 'NL-A',
    materialName: 'Bột cá',
    supplierId: 100,
    supplierCode: 'NCC1',
    supplierName: 'Đại Phát',
    poNumber: 'PO-1',
    note: null,
    cells: cells('4', '6'), // kế hoạch cả tuần 10 tấn
    received: recv(),
    short: Array(7).fill(0),
    ...o,
  };
}

// Kế hoạch 10 t mỗi dòng. s0 chưa nhận; s1 nhận 4 t (một phần); s2 nhận đúng 10 t; s3 nhận 11 t (giao dư); s4 là dòng mới chưa lưu.
const draft = (): Line[] => [
  line('s0'),
  line('s1', { received: recv(4) }),
  line('s2', { received: recv(0, 10) }),
  line('s3', { received: recv(5, 6) }),
  line('s4', { short: null, cells: cells('3') }),
];
const NONE: Filter = { supplierId: '', search: '' };
const keys = (f: Filter) => view.visibleLines(draft(), f).rows.map((l) => l.key);

describe('AC-DEL-03.28: trạng thái giao theo tổng tuần của dòng', () => {
  it('deliveryState: đã nhận 0 → none; 0 < nhận < kế hoạch → partial; nhận ≥ kế hoạch → full (10 t: 0 → none, 4 → partial, 10 → full, 11 → full)', () => {
    expect(view.deliveryState(10, 0)).toBe('none');
    expect(view.deliveryState(10, 4)).toBe('partial');
    expect(view.deliveryState(10, 9.999)).toBe('partial');
    expect(view.deliveryState(10, 10)).toBe('full');
    expect(view.deliveryState(10, 11)).toBe('full');
  });

  it('lệch số thực: 0.1 + 0.2 nhận so với 0.3 kế hoạch vẫn là full (làm tròn 3 số lẻ như BR-33)', () => {
    expect(view.deliveryState(0.3, 0.1 + 0.2)).toBe('full');
    expect(view.deliveryState(0.1 + 0.2, 0.3)).toBe('full');
  });

  it('bù trừ lệch ngày (BR-26b): kế hoạch T2 = 4, T3 = 6; nhận T2 = 5, T3 = 5 → tổng 10 = kế hoạch → full dù từng ngày lệch', () => {
    const l = line('x', { received: recv(5, 5) });
    expect(view.lineDeliveryState(l)).toBe('full');
  });

  it('dòng nháp chưa lưu (short = null) luôn là none; ô nhập dở không phải số không làm hỏng phép tính', () => {
    expect(view.lineDeliveryState(line('n', { short: null, received: recv(99) }))).toBe('none');
    expect(view.lineDeliveryState(line('y', { cells: cells('4', 'abc'), received: recv(4) }))).toBe('full'); // kế hoạch tính 4 t, nhận 4 t
  });

  it('kế hoạch đang sửa dở tính theo ô đang nhập: nhận 4 t, sửa kế hoạch từ 10 xuống 4 → full', () => {
    expect(view.lineDeliveryState(line('z', { received: recv(4), cells: cells('4') }))).toBe('full');
  });
});

describe('AC-DEL-03.28: bộ lọc ẩn dòng như lọc NCC, giữ đủ nháp', () => {
  it('Tất cả (rỗng hoặc không có) không lọc: 5 dòng, isFiltering false', () => {
    expect(keys({ ...NONE, delivery: '' })).toEqual(['s0', 's1', 's2', 's3', 's4']);
    expect(keys(NONE)).toEqual(['s0', 's1', 's2', 's3', 's4']);
    expect(view.isFiltering({ ...NONE, delivery: '' })).toBe(false);
  });

  it('Chưa giao → s0 (+ dòng mới s4 luôn hiện); Giao một phần → s1 (+ s4); Đã giao đủ → s2, s3 (+ s4)', () => {
    expect(keys({ ...NONE, delivery: 'none' })).toEqual(['s0', 's4']);
    expect(keys({ ...NONE, delivery: 'partial' })).toEqual(['s1', 's4']);
    expect(keys({ ...NONE, delivery: 'full' })).toEqual(['s2', 's3', 's4']);
  });

  it('isFiltering và số ẩn: chọn Đã giao đủ → 3/5 dòng hiện, 2 ẩn (chip "n/m dòng · k ẩn do lọc" lấy từ summary)', () => {
    const f: Filter = { ...NONE, delivery: 'full' };
    expect(view.isFiltering(f)).toBe(true);
    expect(view.visibleLines(draft(), f).summary).toEqual({ shown: 3, total: 5, hidden: 2 });
  });

  it('kết hợp với NCC: s1 (NCC 200, nhận một phần) + s0 (NCC 100, chưa giao); chọn NCC 200 + Chưa giao → chỉ s4', () => {
    const d = draft();
    d[1] = line('s1', { supplierId: 200, received: recv(4) });
    expect(view.visibleLines(d, { supplierId: '200', search: '', delivery: 'partial' }).rows.map((l) => l.key)).toEqual(['s1', 's4']);
    expect(view.visibleLines(d, { supplierId: '200', search: '', delivery: 'none' }).rows.map((l) => l.key)).toEqual(['s4']);
  });

  it('lọc không đụng nháp: Lưu vẫn gửi đủ 4 dòng có lượng + dòng mới (buildSaveLines nhận cả nháp)', () => {
    expect(view.buildSaveLines(draft()).sent).toHaveLength(5);
  });

  it('lưới Tháng dùng cùng bộ lọc: tuần có 2 dòng (nhận 0 và nhận đủ) → Chưa giao chỉ cộng dòng chưa nhận', () => {
    const pl = (supplierId: number, planned: (number | null)[], received: number[]) => ({
      factoryId: 1, factoryCode: 'BD', materialId: 1, materialCode: 'M1', materialName: 'V1', supplierId, supplierCode: `S${supplierId}`, supplierName: `NCC ${supplierId}`,
      poNumber: null, note: null, planned, received, short: Array(7).fill(0), plannedTotal: 0, receivedTotal: 0, shortTotal: 0,
    });
    const weeks: Record<string, unknown> = {};
    for (const w of cal.weeksOfMonth('2026-11')) weeks[w] = { weekStart: w, days: [], lastUpdatedAt: null, lines: [] };
    weeks['2026-11-16'] = {
      weekStart: '2026-11-16', days: [], lastUpdatedAt: null,
      lines: [pl(1, [1.5, null, null, null, null, null, null], Array(7).fill(0)), pl(2, [0.5, null, null, null, null, null, null], [0.5, 0, 0, 0, 0, 0, 0])],
    };
    // 16/11/2026 = ngày thứ 16 của tháng → cells[15]
    expect(cal.monthGrid('2026-11', weeks, { supplierId: '', search: '', delivery: 'none' }).cells[15]).toMatchObject({ tons: 1.5, trips: 1 });
    expect(cal.monthGrid('2026-11', weeks, { supplierId: '', search: '', delivery: 'full' }).cells[15]).toMatchObject({ tons: 0.5, trips: 1 });
    expect(cal.monthGrid('2026-11', weeks, { supplierId: '', search: '' }).cells[15]).toMatchObject({ tons: 2, trips: 2 });
  });

  it('giao diện: ô chọn nằm trong khung lọc, tính vào "Bộ lọc (n)", Bỏ lọc xóa luôn; không có công thức thứ hai ở trang (dùng lineDeliveryState trong planView)', () => {
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    const toolbar = read('delivery-plans/PlanToolbar.tsx');
    expect(toolbar).toContain('dp.filter.delivery');
    expect(toolbar).toContain('const filters = { factoryId: p.factoryId, supplierId: p.supplierId, materialId: p.materialId, delivery: p.delivery };');
    expect(toolbar).toContain('countActiveFilters({ ...filters, search: p.search })');
    expect(page).toMatch(/function clearFilter\(\) \{[^}]*setDelivery\(''\)/);
    expect(page).toContain('({ supplierId, search, delivery })');
    expect(page).not.toMatch(/receivedTotal\s*[<>]=?\s*plannedTotal/);
    const msgs = read('i18n/messages/deliveryPlans.ts');
    for (const s of ['Trạng thái giao', 'Chưa giao', 'Giao một phần', 'Đã giao đủ', 'Delivery status', 'Not delivered', 'Partly delivered', 'Fully delivered']) expect(msgs).toContain(s);
  });
});

describe('AC-DEL-03.29: sửa ghi chú dòng tại chỗ, lưu cùng Lưu kế hoạch', () => {
  it('normalizeNote như server (optionalText): cắt khoảng trắng, rỗng → null', () => {
    expect(view.normalizeNote('  giao sáng  ')).toBe('giao sáng');
    expect(view.normalizeNote('   ')).toBeNull();
    expect(view.normalizeNote(null)).toBeNull();
    expect(view.NOTE_MAX).toBe(250);
  });

  it('noteChanged / countChangedNotes: đổi ghi chú 2 trong 3 dòng → 2; sửa rồi trả lại như cũ → 0; null và rỗng là một', () => {
    const d = [line('a', { note: 'cũ' }), line('b', { note: null }), line('c', { note: 'giữ' })];
    const base = view.toNoteBaseline(d);
    expect(view.countChangedNotes(d, base)).toBe(0);
    const edited = [{ ...d[0], note: 'mới' }, { ...d[1], note: 'thêm' }, d[2]];
    expect(view.countChangedNotes(edited, base)).toBe(2);
    expect(view.countChangedNotes([{ ...d[0], note: ' cũ ' }, { ...d[1], note: '' }, d[2]], base)).toBe(0);
  });

  it('dòng mới (không có trong baseline) không tính vào số ghi chú đã đổi; ô số vẫn đếm riêng', () => {
    const d = [line('a')];
    const nb = view.toNoteBaseline(d);
    const withNew = [...d, line('n1', { short: null, note: 'x' })];
    expect(view.countChangedNotes(withNew, nb)).toBe(0);
    // tổng "n ô đã thay đổi" = ô số đổi + ghi chú đổi: sửa ô T2 (4 → 5) và ghi chú → 2
    const base = view.toBaseline(d);
    const e = [{ ...d[0], cells: cells('5', '6'), note: 'ghi' }];
    expect(view.countChangedCells(e, base) + view.countChangedNotes(e, nb)).toBe(2);
  });

  it('buildSaveLines gửi ghi chú đã chuẩn hóa trong PUT: "  gọi trước  " → "gọi trước"; xóa hết chữ → null', () => {
    const d = [line('a', { note: '  gọi trước  ' }), line('b', { note: '   ' })];
    expect(view.buildSaveLines(d).sent.map((s) => s.line.note)).toEqual(['gọi trước', null]);
  });

  it('giao diện: Bảng (cột NCC · PO · Ghi chú và dòng phụ dưới 1280px) và hộp chi tiết thẻ chuyến cùng gọi setNote vào nháp, không có lệnh gọi API riêng', () => {
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(page.match(/<NoteEditor/g)).toHaveLength(2);
    expect(page).toContain('onCommit={(v) => onNote(line.key, v)}');
    expect(page).toContain('countChangedCells(draft, baseline) + countChangedNotes(draft, noteBaseline)');
    expect(page).toContain('setNoteBaseline(toNoteBaseline(lines))');
    expect(page).toMatch(/onNote=\{\(value\) => \{\s*setNote\(openTrip\.lineKey, value\)/);
    const dialog = read('delivery-plans/TripDialog.tsx');
    expect(dialog).toContain('onNote(noteText)');
    expect(dialog).toContain('!canEdit && trip.note'); // người chỉ xem: chỉ chữ
    const editor = read('delivery-plans/NoteEditor.tsx');
    expect(editor).not.toMatch(/fetch\(|saveWeek|deliveryPlanApi/);
    expect(editor).toContain("e.key === 'Enter'");
    expect(editor).toContain("e.key === 'Escape'");
    expect(editor).toContain('maxLength={NOTE_MAX}');
    expect(editor).toContain('if (!editable)'); // người chỉ xem: không có nút sửa
  });

  it('chuỗi VI và EN đủ cho ghi chú', () => {
    const msgs = read('i18n/messages/deliveryPlans.ts');
    for (const s of ['+ Ghi chú', '+ Note', 'Áp dụng ghi chú', 'Apply note']) expect(msgs).toContain(s);
  });
});
