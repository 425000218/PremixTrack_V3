import { describe, expect, it } from 'vitest';
import { movementReportDates } from '../../src/modules/import/domain/dates.js';
import { resolveMovementRows, type MovementRow } from '../../src/modules/import/domain/movement.js';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';
import { dailyMovement } from '../../src/modules/position/domain/dailyMovement.js';

describe('ngày từ tên file Movement (AC-T8.02)', () => {
  it('"Inventory Movement Report 061026" → C 2026-10-05, D 2026-10-06', () => {
    expect(movementReportDates('Inventory Movement Report 061026.xlsx')).toEqual({ cutoffDate: '2026-10-06', snapshotDate: '2026-10-05' });
  });

  it('tên không đúng mẫu → null', () => {
    expect(movementReportDates('Movement.xlsx')).toBeNull();
    expect(movementReportDates('Inventory Movement Report 321026.xlsx')).toBeNull();
  });
});

const ref: ReferenceData = {
  factoryIdByCode: new Map(), factoryIdByWarehouse: new Map([['BD', 2]]),
  materialIdByCode: new Map([['2300138', 11]]),
  plantItemPairs: new Set(['2|11']),
};
const qty = { begin: 72703.429, receive: 60135, wipIssue: 42834.469, transferIn: 0, transferOut: 0, adjust: -1.5, closed: 90003.96 };
const row = (over: Partial<MovementRow> = {}): MovementRow => ({ sheet: 'INV46', row: 3, orgCode: 'BD', materialCode: '2300138', uom: 'Kg', qty, ...over });

describe('resolveMovementRows', () => {
  it('tra mã, làm tròn từng cột (Q-023); Adjust được âm', () => {
    const r = resolveMovementRows([row()], ref);
    expect(r.errors).toEqual([]);
    expect(r.records).toEqual([
      { factoryId: 2, materialId: 11, qty: { begin: 72703, receive: 60135, wipIssue: 42834, transferIn: 0, transferOut: 0, adjust: -2, closed: 90004 } },
    ]);
  });

  it('mã lạ, UOM khác Kg, số âm ở cột không được âm → lỗi; không ghi dòng đó', () => {
    const r = resolveMovementRows(
      [row({ orgCode: 'ZZ' }), row({ row: 4, uom: 'Tấn' }), row({ row: 5, qty: { ...qty, wipIssue: -1 } })],
      ref,
    );
    expect(r.records).toEqual([]);
    expect(r.errors.map((e) => `${e.row}|${e.column}`)).toEqual(['3|Org Code', '4|UOM', '5|Wip Issue Qty']);
  });

  it('trùng cặp → lỗi; cặp không có trong Plant Items → cảnh báo', () => {
    const noPair: ReferenceData = { ...ref, plantItemPairs: new Set() };
    const r = resolveMovementRows([row(), row({ row: 9 })], noPair);
    expect(r.errors).toEqual([{ sheet: 'INV46', row: 9, column: 'Org Code + Item code', message: 'Trùng với dòng 3' }]);
    expect(r.warnings).toHaveLength(1);
    expect(r.records).toHaveLength(1);
  });
});

describe('dailyMovement (AC-T8.04, BR-15a)', () => {
  const flows = (wipIssue: number, receive = 0) => ({ receive, wipIssue, transferIn: 0, transferOut: 0, adjust: 0 });

  it('ngày giữa tháng: hiệu với ngày chốt trước cùng tháng', () => {
    const d = dailyMovement({ snapshotDate: '2026-10-05', mtd: flows(500, 80) }, { snapshotDate: '2026-10-04', mtd: flows(420, 50) });
    expect(d).toEqual({ flows: flows(80, 30), basis: 'DIFF' });
  });

  it('không có ngày chốt trước: lấy nguyên MTD', () => {
    expect(dailyMovement({ snapshotDate: '2026-10-01', mtd: flows(100) }, null)).toEqual({ flows: flows(100), basis: 'MTD' });
  });

  it('ngày chốt trước thuộc tháng trước: lấy nguyên MTD', () => {
    const d = dailyMovement({ snapshotDate: '2026-10-01', mtd: flows(100) }, { snapshotDate: '2026-09-30', mtd: flows(9000) });
    expect(d).toEqual({ flows: flows(100), basis: 'MTD' });
  });

  it('ngày chốt trước không nhỏ hơn ngày chốt → lỗi', () => {
    expect(() => dailyMovement({ snapshotDate: '2026-10-05', mtd: flows(1) }, { snapshotDate: '2026-10-05', mtd: flows(1) })).toThrow(RangeError);
  });
});
