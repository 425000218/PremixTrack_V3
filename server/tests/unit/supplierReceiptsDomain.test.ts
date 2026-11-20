// Domain R2 "Nhập theo NCC" (M15 bước B3, US-RPT-02): đáp án tính tay theo AC-RPT-02.2 và .3 (G4).
import { describe, expect, it } from 'vitest';
import {
  buildSupplierReceiptsReport,
  defaultSupplierReceiptsRange,
  OTHER_SERIES_LABEL,
  sortSupplierReceiptRows,
  type SupplierReceipt,
} from '../../src/modules/reports/domain/supplierReceipts.js';
import { OTHER_SERIES_KEY } from '../../src/modules/reports/domain/topSeries.js';

const rec = (no: string, date: string, sup: string, kg: number, extra: Partial<SupplierReceipt> = {}): SupplierReceipt => ({
  receiptNumber: no,
  inventoryDate: date,
  factoryId: 1,
  factoryCode: 'BD',
  factoryName: 'Bình Dương',
  supplierId: Number(sup.slice(1)),
  supplierCode: sup,
  supplierName: `NCC ${sup}`,
  materialId: 10,
  materialCode: 'M01',
  materialName: 'Vitamin A',
  receivedQtyKg: kg,
  ...extra,
});

// AC-RPT-02.2: khoảng 01/11 – 18/11/2026. A: 03/11 4.000 (1 phiếu); 16/11 5.000 + 18/11 4.500 = 9.500 (2 phiếu); B: 17/11 2.000 (1 phiếu).
// Thêm phiếu ngoài khoảng (30/10 và 19/11) phải bị bỏ.
const A = 'S1';
const B = 'S2';
const receipts = [
  rec('P1', '2026-11-03', A, 4000),
  rec('P2', '2026-11-16', A, 5000),
  rec('P3', '2026-11-18', A, 4500),
  rec('P4', '2026-11-17', B, 2000),
  rec('P5', '2026-10-30', A, 700),
  rec('P6', '2026-11-19', A, 800),
];
const weekRange = { from: '2026-11-01', to: '2026-11-18', granularity: 'week' as const };

describe('AC-RPT-02.2: gom R2 theo kỳ tuần', () => {
  const { rows, chart } = buildSupplierReceiptsReport(receipts, weekRange);

  it('AC-RPT-02.2: tuần 02/11: A 4.000 kg 1 phiếu; tuần 16/11 (không trọn): A 9.500 kg 2 phiếu, B 2.000 kg 1 phiếu; tuần 26/10 và 09/11 không có dòng', () => {
    expect(rows.map((r) => [r.periodKey, r.supplierCode, r.receivedQtyKg, r.receiptCount, r.partial])).toEqual([
      ['2026-11-02', A, 4000, 1, false],
      ['2026-11-16', A, 9500, 2, true],
      ['2026-11-16', B, 2000, 1, true],
    ]);
    expect(chart.periods.map((p) => [p.key, p.partial])).toEqual([
      ['2026-10-26', true],
      ['2026-11-02', false],
      ['2026-11-09', false],
      ['2026-11-16', true],
    ]);
  });

  it('AC-RPT-02.1: biểu đồ cột chồng theo NCC mỗi kỳ; tóm tắt = kỳ lớn nhất 16/11 (11.500), tổng 15.500', () => {
    expect(chart.series).toEqual([
      { key: A, label: `NCC ${A}` },
      { key: B, label: `NCC ${B}` },
    ]);
    expect(chart.points).toEqual([
      { period: '2026-11-02', series: A, value: 4000 },
      { period: '2026-11-16', series: A, value: 9500 },
      { period: '2026-11-16', series: B, value: 2000 },
    ]);
    expect(chart.summary).toEqual({ maxPeriod: '2026-11-16', maxValue: 11500, total: 15500 });
  });

  it('AC-RPT-02.2: kỳ tháng 11/2026: A 13.500 kg 3 phiếu; B 2.000 kg 1 phiếu', () => {
    const month = buildSupplierReceiptsReport(receipts, { ...weekRange, granularity: 'month' });
    expect(month.rows.map((r) => [r.periodKey, r.supplierCode, r.receivedQtyKg, r.receiptCount])).toEqual([
      ['2026-11', A, 13500, 3],
      ['2026-11', B, 2000, 1],
    ]);
  });

  it('kỳ ngày: mỗi ngày một kỳ, phiếu cùng ngày cùng NCC cộng lại', () => {
    const day = buildSupplierReceiptsReport([rec('P7', '2026-11-18', A, 100), rec('P8', '2026-11-18', A, 250)], { ...weekRange, granularity: 'day' });
    expect(day.rows).toHaveLength(1);
    expect(day.rows[0]).toMatchObject({ periodKey: '2026-11-18', receivedQtyKg: 350, receiptCount: 2 });
  });

  it('một số phiếu nhiều dòng nguyên liệu: đếm phiếu theo số phiếu, không theo dòng; tách dòng theo nhà máy, nguyên liệu', () => {
    const r = buildSupplierReceiptsReport(
      [rec('P9', '2026-11-03', A, 100), rec('P9', '2026-11-03', A, 50, { materialId: 11, materialCode: 'M02' }), rec('P10', '2026-11-04', A, 30, { factoryId: 2, factoryCode: 'DN' })],
      weekRange,
    );
    expect(r.rows.map((x) => [x.factoryCode, x.materialCode, x.receivedQtyKg, x.receiptCount])).toEqual([
      ['BD', 'M01', 100, 1],
      ['BD', 'M02', 50, 1],
      ['DN', 'M01', 30, 1],
    ]);
  });

  it('AC-RPT-02.6: khoảng không có phiếu → bảng rỗng, biểu đồ không điểm, tổng 0', () => {
    const empty = buildSupplierReceiptsReport([], weekRange);
    expect(empty.rows).toEqual([]);
    expect(empty.chart.series).toEqual([]);
    expect(empty.chart.summary).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
    expect(empty.chart.periods).toHaveLength(4);
  });
});

describe('AC-RPT-02.3: nhóm "Khác" (BR-77)', () => {
  // 10 NCC S01 → S10, tổng 10.000, 9.000, 8.000, 7.000, 6.000, 5.000, 4.000, 3.000, 3.000, 1.000.
  const totals = [10000, 9000, 8000, 7000, 6000, 5000, 4000, 3000, 3000, 1000];
  const ten = totals.map((kg, i) => rec(`Q${i + 1}`, '2026-11-03', `S${String(i + 1).padStart(2, '0')}`, kg, { supplierId: i + 1 }));

  it('AC-RPT-02.3: 9 chuỗi S01 → S08 + "Khác" = 4.000 (S09 3.000 + S10 1.000); bảng vẫn đủ 10 NCC', () => {
    const { chart, rows } = buildSupplierReceiptsReport(ten, weekRange);
    expect(chart.series.map((s) => s.key)).toEqual(['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', OTHER_SERIES_KEY]);
    expect(chart.series.at(-1)?.label).toBe(OTHER_SERIES_LABEL);
    expect(chart.points.find((p) => p.series === OTHER_SERIES_KEY)?.value).toBe(4000);
    expect(rows).toHaveLength(10);
  });

  it('AC-RPT-02.3: từ 8 NCC trở xuống không có chuỗi "Khác"', () => {
    const { chart } = buildSupplierReceiptsReport(ten.slice(0, 8), weekRange);
    expect(chart.series).toHaveLength(8);
    expect(chart.series.some((s) => s.key === OTHER_SERIES_KEY)).toBe(false);
  });
});

describe('AC-RPT-02.4: mặc định và sắp xếp', () => {
  it('AC-RPT-02.4: C = 18/11/2026 (Thứ 4) → 8 tuần: từ Thứ 2 16/11 lùi 7 tuần = 28/09/2026, đến 18/11, kỳ tuần', () => {
    expect(defaultSupplierReceiptsRange('2026-11-18')).toEqual({ from: '2026-09-28', to: '2026-11-18', granularity: 'week' });
    // C là Thứ 2 và Chủ nhật: vẫn lùi từ Thứ 2 của tuần chứa C.
    expect(defaultSupplierReceiptsRange('2026-11-16').from).toBe('2026-09-28');
    expect(defaultSupplierReceiptsRange('2026-11-22').from).toBe('2026-09-28');
  });

  it('AC-RPT-02.4: sắp xếp theo kg giảm dần và theo mã NCC; cột bằng nhau giữ thứ tự kỳ ↑, kg ↓', () => {
    const { rows } = buildSupplierReceiptsReport(receipts, weekRange);
    expect(sortSupplierReceiptRows(rows, 'receivedQtyKg', 'desc').map((r) => r.receivedQtyKg)).toEqual([9500, 4000, 2000]);
    expect(sortSupplierReceiptRows(rows, 'supplierCode', 'desc').map((r) => r.supplierCode)).toEqual([B, A, A]);
    expect(sortSupplierReceiptRows(rows, 'supplierCode', 'asc').map((r) => r.receivedQtyKg)).toEqual([4000, 9500, 2000]);
    expect(sortSupplierReceiptRows(rows, undefined, 'asc')).toEqual(rows);
  });
});
