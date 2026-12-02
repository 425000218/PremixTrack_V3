// Quy tắc lưới kế hoạch giao (TASK-028): tuần, tấn ↔ kg (BR-26c), kiểm body, trùng PO (AC-T28.02),
// gom dòng lưới (AC-07.01), thay đổi tối thiểu khi lưu, đối chiếu POR (BR-26b; AC-07.02, AC-T28.03 → T28.05).
import { describe, expect, it } from 'vitest';
import {
  gridToRows,
  isMonday,
  mondayOf,
  overRemaining,
  parseSaveBody,
  planChanges,
  rowsToGrid,
  tonsToKg,
  weekDays,
  type GridLine,
  type PlanDayRow,
} from '../../src/modules/delivery-plan/domain/planRules.js';
import { reconcile, type PlanReceipt } from '../../src/modules/delivery-plan/domain/reconcile.js';

const MON = '2026-10-05'; // Thứ 2
const TUE = '2026-10-06';
const empty = () => Array<number | null>(7).fill(null);
const line = (over: Partial<GridLine> = {}): GridLine => ({ factoryId: 1, materialId: 2, supplierId: 3, poNumber: null, note: null, plannedKg: empty(), ...over });
const receipt = (over: Partial<PlanReceipt> = {}): PlanReceipt => ({
  factoryId: 1,
  materialId: 2,
  supplierId: 3,
  poNumber: 'PO-X',
  pagNumber: null,
  inventoryDate: MON,
  receivedKg: 0,
  ...over,
});
const withKg = (d: number, kg: number) => {
  const a = empty();
  a[d] = kg;
  return a;
};

describe('tuần Thứ 2 → CN', () => {
  it('nhận Thứ 2, tìm Thứ 2 của tuần, 7 ngày', () => {
    expect(isMonday(MON)).toBe(true);
    expect(isMonday(TUE)).toBe(false);
    expect(mondayOf('2026-10-11')).toBe(MON); // Chủ nhật thuộc tuần bắt đầu Thứ 2 trước đó
    expect(mondayOf(MON)).toBe(MON);
    expect(weekDays(MON)).toEqual(['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11']);
  });
});

describe('tấn → kg (AC-T28.01)', () => {
  it('1,5 tấn → 1.500 kg; 0,001 tấn → 1 kg', () => {
    expect(tonsToKg(1.5)).toBe(1500);
    expect(tonsToKg(0.001)).toBe(1);
    expect(tonsToKg(20)).toBe(20000);
  });
  it('≤ 0, không phải số, quá 3 số lẻ → null', () => {
    for (const v of [0, -1, '1', NaN, Infinity, 1.0005, null]) expect(tonsToKg(v)).toBeNull();
  });
});

describe('parseSaveBody', () => {
  const ok = { weekStart: MON, lines: [{ factoryId: 1, materialId: 2, supplierId: 3, poNumber: ' PO-X ', note: '', planned: [1.5, null, null, null, null, null, null] }] };

  it('chuẩn hóa: kg, PO bỏ khoảng trắng, ghi chú rỗng → null', () => {
    const r = parseSaveBody(ok);
    expect(r).toEqual({ weekStart: MON, lines: [{ factoryId: 1, materialId: 2, supplierId: 3, poNumber: 'PO-X', note: null, plannedKg: withKg(0, 1500) }] });
  });

  it('weekStart không phải Thứ 2 → lỗi; ô sai → lỗi theo vị trí', () => {
    const r = parseSaveBody({ ...ok, weekStart: TUE, lines: [{ ...ok.lines[0], planned: [0, 'a', 1.2345, null, null, null, null] }] });
    expect('errors' in r && r.errors.map((e) => e.field)).toEqual(['weekStart', 'lines[0].planned[0]', 'lines[0].planned[1]', 'lines[0].planned[2]']);
  });

  it('dòng trống hết các ngày, thiếu 7 ô, ngoài phạm vi lọc → lỗi', () => {
    const r = parseSaveBody({
      weekStart: MON,
      factoryId: 9,
      lines: [{ ...ok.lines[0], factoryId: 9, planned: empty() }, { ...ok.lines[0], factoryId: 9, planned: [1] }, ok.lines[0]],
    });
    expect('errors' in r && r.errors.map((e) => e.field)).toEqual(['lines[0].planned', 'lines[1].planned', 'lines[2].factoryId']);
  });
});

describe('gridToRows (AC-T28.02)', () => {
  it('hai dòng không PO cùng ngày, cùng NM, NL, NCC → được (BR-26a)', () => {
    const r = gridToRows(MON, [line({ plannedKg: withKg(0, 1000) }), line({ plannedKg: withKg(0, 2000) })]);
    expect(r.duplicates).toEqual([]);
    expect(r.rows.map((x) => x.plannedKg)).toEqual([1000, 2000]);
  });
  it('hai dòng cùng PO cùng ngày (ghi chú khác) → trùng', () => {
    const r = gridToRows(MON, [line({ poNumber: 'PO-X', plannedKg: withKg(1, 1) }), line({ poNumber: 'PO-X', note: 'xe 2', plannedKg: withKg(1, 2) })]);
    expect(r.duplicates).toHaveLength(1);
    expect(r.duplicates[0].field).toBe('lines[1].planned[1]');
  });
});

describe('rowsToGrid (AC-07.01)', () => {
  const row = (planDate: string, plannedKg: number, over: Partial<PlanDayRow> = {}): PlanDayRow => ({
    factoryId: 1,
    materialId: 2,
    supplierId: 3,
    poNumber: null,
    note: null,
    planDate,
    plannedKg,
    ...over,
  });
  it('gom cùng khóa thành một dòng; không PO trùng ngày → dòng thứ 2; khác ghi chú → dòng riêng; lưu rồi gom lại giống lưới', () => {
    const grid = rowsToGrid(MON, [row(MON, 1000), row(TUE, 2000), row(MON, 3000), row(MON, 5000, { note: 'xe' })]);
    expect(grid.map((l) => [l.note, l.plannedKg.slice(0, 2)])).toEqual([
      [null, [1000, 2000]],
      [null, [3000, null]],
      ['xe', [5000, null]],
    ]);
    const back = rowsToGrid(MON, gridToRows(MON, grid).rows);
    expect(back.map((l) => l.plannedKg)).toEqual(grid.map((l) => l.plannedKg));
  });
});

describe('planChanges', () => {
  const r = (planDate: string, plannedKg: number, over: Partial<PlanDayRow> = {}): PlanDayRow => ({
    factoryId: 1,
    materialId: 2,
    supplierId: 3,
    poNumber: 'PO-X',
    note: null,
    planDate,
    plannedKg,
    ...over,
  });
  it('giữ dòng không đổi, sửa lượng, xóa dòng bỏ, thêm dòng mới', () => {
    const existing = [{ ...r(MON, 1000), planId: 1 }, { ...r(TUE, 2000), planId: 2 }, { ...r('2026-10-07', 3000), planId: 3 }];
    const c = planChanges(existing, [r(MON, 1000), r(TUE, 2500), r('2026-10-08', 4000)]);
    expect(c).toEqual({ deletes: [3], updates: [{ planId: 2, plannedKg: 2500, note: null }], inserts: [r('2026-10-08', 4000)] });
  });
  it('dòng không PO trùng khóa: ghép đúng ghi chú trước', () => {
    const existing = [{ ...r(MON, 1000, { poNumber: null, note: 'a' }), planId: 1 }, { ...r(MON, 2000, { poNumber: null, note: 'b' }), planId: 2 }];
    const c = planChanges(existing, [r(MON, 2000, { poNumber: null, note: 'b' }), r(MON, 1000, { poNumber: null, note: 'a' })]);
    expect(c).toEqual({ deletes: [], updates: [], inserts: [] });
  });
  it('AC-DEL-03.29: chỉ đổi ghi chú dòng có PO (lượng giữ nguyên) → cập nhật Note của MỌI ngày có lượng của dòng, không xóa, không thêm', () => {
    const existing = [{ ...r(MON, 1000, { note: 'cũ' }), planId: 1 }, { ...r(TUE, 2000, { note: 'cũ' }), planId: 2 }];
    const c = planChanges(existing, [r(MON, 1000, { note: 'giao sáng' }), r(TUE, 2000, { note: 'giao sáng' })]);
    expect(c).toEqual({
      deletes: [],
      updates: [
        { planId: 1, plannedKg: 1000, note: 'giao sáng' },
        { planId: 2, plannedKg: 2000, note: 'giao sáng' },
      ],
      inserts: [],
    });
    // xóa ghi chú: null
    expect(planChanges(existing, [r(MON, 1000), r(TUE, 2000)]).updates.map((u) => u.note)).toEqual([null, null]);
  });
});

describe('reconcile (BR-26b)', () => {
  it('AC-07.02: kế hoạch 20 tấn ngày D, POR 15.000 kg ngày D cùng PO → đã nhận 15.000, còn thiếu 5.000', () => {
    const { lines } = reconcile(MON, [line({ poNumber: 'PO-X', plannedKg: withKg(0, 20000) })], [receipt({ receivedKg: 15000 })]);
    expect(lines[0].receivedKg[0]).toBe(15000);
    expect(lines[0].shortKg[0]).toBe(5000);
    expect(lines[0].shortTotalKg).toBe(5000);
  });

  it('AC-T28.03: giao lệch ngày → hiện ở ngày nhận; tổng tuần bù trừ', () => {
    const { lines } = reconcile(MON, [line({ poNumber: 'PO-X', plannedKg: withKg(0, 20000) })], [receipt({ inventoryDate: TUE, receivedKg: 20000 })]);
    expect(lines[0].shortKg.slice(0, 2)).toEqual([20000, -20000]);
    expect(lines[0].receivedKg[1]).toBe(20000);
    expect(lines[0].shortTotalKg).toBe(0);
  });

  it('AC-T28.04: khớp theo PAGNumber; mỗi phiếu tính một lần', () => {
    const lines = [line({ poNumber: 'PAG-1', plannedKg: withKg(0, 5000) }), line({ poNumber: 'PAG-1', note: 'xe 2', plannedKg: withKg(1, 5000) })];
    const r = reconcile(MON, lines, [receipt({ poNumber: 'PO-777', pagNumber: 'PAG-1', receivedKg: 3000 })]);
    expect(r.lines.map((l) => l.receivedTotalKg)).toEqual([3000, 0]);
  });

  it('AC-T28.05: phiếu không khớp PO → dòng không PO cùng NCC; không có → không tính', () => {
    const lines = [line({ poNumber: 'PO-A', plannedKg: withKg(0, 1000) }), line({ plannedKg: withKg(0, 1000) })];
    const r = reconcile(MON, lines, [receipt({ poNumber: 'PO-B', receivedKg: 700 }), receipt({ poNumber: 'PO-C', supplierId: 99, receivedKg: 50 })]);
    expect(r.lines.map((l) => l.receivedTotalKg)).toEqual([0, 700]);
    expect(r.unmatched.map((x) => x.poNumber)).toEqual(['PO-C']);
  });

  it('nhiều dòng cùng khớp: dòng có kế hoạch đúng ngày nhận; không dòng nào có → dòng đầu tiên', () => {
    const lines = [line({ plannedKg: withKg(0, 1000) }), line({ note: 'xe 2', plannedKg: withKg(1, 1000) })];
    const r = reconcile(MON, lines, [receipt({ poNumber: 'X', inventoryDate: TUE, receivedKg: 400 }), receipt({ poNumber: 'X', inventoryDate: '2026-10-08', receivedKg: 100 })]);
    expect(r.lines.map((l) => l.receivedKg.slice(0, 4))).toEqual([
      [0, 0, 0, 100], // Thứ 5: không dòng nào có kế hoạch → dòng đầu tiên
      [0, 400, 0, 0], // Thứ 3: dòng "xe 2" có kế hoạch Thứ 3
    ]);
  });

  it('phiếu ngoài tuần hoặc cặp khác → không tính', () => {
    const r = reconcile(MON, [line({ plannedKg: withKg(0, 1000) })], [receipt({ inventoryDate: '2026-10-12', receivedKg: 1 }), receipt({ materialId: 8, receivedKg: 1 })]);
    expect(r.lines[0].receivedTotalKg).toBe(0);
  });
});

describe('overRemaining (BR-26d)', () => {
  it('chỉ giữ PO có kế hoạch sau ngày chốt > còn lại', () => {
    const t = (plannedAfterKg: number, remainingKg: number) => ({ factoryId: 1, materialId: 2, poNumber: 'P', plannedAfterKg, remainingKg });
    expect(overRemaining([t(10, 10), t(11, 10)])).toEqual([t(11, 10)]);
  });
});
