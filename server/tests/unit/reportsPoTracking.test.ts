// Domain R5 "Theo dõi PO" (F10, M15; BR-19c, BR-77, BR-80) — đáp án tính tay theo AC-RPT-05.2, .3, .4, .5, .6 trong
// docs/chuyen-giao/USER-STORIES.md (G4). Số liệu: bản PO Pending S = 18/11/2026; PoLateMonths = 3.
import { describe, expect, it } from 'vitest';
import {
  buildPoSupplierSummary,
  buildPoTrackingRows,
  buildPoTrendChart,
  defaultTrendRange,
  filterPoRows,
  sortPoRows,
  sortPoSupplierSummary,
  type PoLine,
  type PoPlannedAfter,
  type PoTrendPoint,
} from '../../src/modules/reports/domain/poTracking.js';

const BD = { factoryId: 1, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 2, factoryCode: 'LA', factoryName: 'Long An' };
const A = { supplierId: 1, supplierCode: 'A', supplierName: 'NCC A' };
const B = { supplierId: 2, supplierCode: 'B', supplierName: 'NCC B' };
const X = { materialId: 1, materialCode: 'X', materialName: 'Vitamin X' };
const Y = { materialId: 2, materialCode: 'Y', materialName: 'Khoáng Y' };

const line = (over: Partial<PoLine>): PoLine => ({
  docType: 'PO', poNumber: 'P', ...BD, ...A, ...X, orderedQtyKg: 0, receivedQtyKg: 0, remainingQtyKg: 0, createdDate: null, ...over,
});

/** Số liệu US-RPT-05: P1 A·BD·X còn 5.000; P2 A·BD·Y 1.000; P3 B·LA·X 4.000; P4 B còn 0. */
const lines: PoLine[] = [
  line({ poNumber: 'P1', ...BD, ...A, ...X, orderedQtyKg: 8000, receivedQtyKg: 3000, remainingQtyKg: 5000, createdDate: '2026-08-10' }),
  line({ poNumber: 'P2', ...BD, ...A, ...Y, orderedQtyKg: 2000, receivedQtyKg: 1000, remainingQtyKg: 1000, createdDate: '2026-08-18' }),
  line({ poNumber: 'P3', ...LA, ...B, ...X, orderedQtyKg: 6000, receivedQtyKg: 2000, remainingQtyKg: 4000, createdDate: '2026-08-19' }),
  line({ poNumber: 'P4', ...LA, ...B, ...Y, orderedQtyKg: 1000, receivedQtyKg: 1000, remainingQtyKg: 0, createdDate: '2026-09-01' }),
];
/** Kế hoạch sau S: P1 2.000 (kế hoạch 18/11 = 3.000 đã bị SP loại vì không sau S); P3 6.000. */
const planned: PoPlannedAfter[] = [
  { poNumber: 'P1', factoryId: 1, materialId: 1, plannedQtyKg: 2000 },
  { poNumber: 'P3', factoryId: 2, materialId: 1, plannedQtyKg: 6000 },
];
const SNAPSHOT = { refDate: '2026-11-18', lateMonths: 3 };

describe('AC-RPT-05.2: dòng chi tiết, tuổi, trễ, chưa có lịch (mốc SNAPSHOT 18/11)', () => {
  const rows = buildPoTrackingRows(lines, planned, SNAPSHOT);
  const byPo = Object.fromEntries(rows.map((r) => [r.poNumber, r]));

  it('P4 còn lại 0 không hiện; còn P1, P2, P3 theo ngày tạo tăng dần', () => {
    expect(rows.map((r) => r.poNumber)).toEqual(['P1', 'P2', 'P3']);
  });

  it('P1: 3 tháng 8 ngày, trễ, chưa có lịch 3.000 (5.000 − 2.000)', () => {
    expect(byPo.P1).toMatchObject({ ageMonths: 3, ageDays: 8, late: true, plannedAfterKg: 2000, unscheduledKg: 3000, planExceedsPo: false });
  });

  it('P2: đúng 3 tháng 0 ngày vẫn trễ (đủ 3 tháng), chưa có lịch 1.000', () => {
    expect(byPo.P2).toMatchObject({ ageMonths: 3, ageDays: 0, late: true, plannedAfterKg: 0, unscheduledKg: 1000 });
  });

  it('P3: 2 tháng 30 ngày, không trễ, chưa có lịch 0 (kế hoạch 6.000 > còn lại 4.000 → cờ vượt PO)', () => {
    expect(byPo.P3).toMatchObject({ ageMonths: 2, ageDays: 30, late: false, plannedAfterKg: 6000, unscheduledKg: 0, planExceedsPo: true });
  });

  it('giữ đủ đặt, đã nhận, còn lại', () => {
    expect(byPo.P1).toMatchObject({ orderedQtyKg: 8000, receivedQtyKg: 3000, remainingQtyKg: 5000, docType: 'PO' });
  });
});

describe('AC-RPT-05.3: mốc tuổi TODAY 19/11/2026 (BR-19c)', () => {
  it('P3 thành 3 tháng 0 ngày và trễ', () => {
    const p3 = buildPoTrackingRows(lines, planned, { refDate: '2026-11-19', lateMonths: 3 }).find((r) => r.poNumber === 'P3');
    expect(p3).toMatchObject({ ageMonths: 3, ageDays: 0, late: true });
  });

  it('không có ngày tạo, hoặc ngày tạo sau mốc → không có tuổi, không trễ', () => {
    const rows = buildPoTrackingRows(
      [line({ poNumber: 'N1', remainingQtyKg: 100, createdDate: null }), line({ poNumber: 'N2', remainingQtyKg: 100, createdDate: '2026-11-20' })],
      [],
      SNAPSHOT,
    );
    for (const r of rows) expect(r).toMatchObject({ ageMonths: null, ageDays: null, late: false });
    expect(rows.map((r) => r.poNumber)).toEqual(['N2', 'N1']); // có ngày tạo xếp trước, không có ngày xếp cuối
  });
});

describe('AC-RPT-05.5: chọn S = 16/11 (kế hoạch sau 16/11 gồm cả 18/11 của P1)', () => {
  it('P1 kế hoạch 5.000, tuổi tính tới 16/11 là 3 tháng 6 ngày, chưa có lịch 2.000 (7.000 − 5.000)', () => {
    const l16 = [line({ poNumber: 'P1', ...A, ...X, remainingQtyKg: 7000, createdDate: '2026-08-10' })];
    const p16 = [{ poNumber: 'P1', factoryId: 1, materialId: 1, plannedQtyKg: 5000 }];
    const [p1] = buildPoTrackingRows(l16, p16, { refDate: '2026-11-16', lateMonths: 3 });
    expect(p1).toMatchObject({ ageMonths: 3, ageDays: 6, plannedAfterKg: 5000, unscheduledKg: 2000 });
  });
});

describe('gom (PO, nhà máy, NL) nhiều dòng PO Pending', () => {
  it('cộng đặt, nhận, còn lại; lấy ngày tạo sớm nhất; dòng còn lại 0 trong nhóm vẫn cộng', () => {
    const rows = buildPoTrackingRows(
      [
        line({ poNumber: 'G', orderedQtyKg: 100, receivedQtyKg: 20, remainingQtyKg: 80, createdDate: '2026-09-10' }),
        line({ poNumber: 'G', orderedQtyKg: 50, receivedQtyKg: 50, remainingQtyKg: 0, createdDate: '2026-09-01' }),
      ],
      [],
      SNAPSHOT,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ orderedQtyKg: 150, receivedQtyKg: 70, remainingQtyKg: 80, createdDate: '2026-09-01' });
  });
});

describe('AC-RPT-05.2: tóm tắt theo NCC (BR-80)', () => {
  const rows = buildPoTrackingRows(lines, planned, SNAPSHOT);
  const summary = buildPoSupplierSummary(rows, SNAPSHOT);

  it('NCC A: 2 PO, còn lại 6.000, chưa có lịch 4.000, 2 PO trễ, tuổi trễ cũ nhất 3 tháng 8 ngày', () => {
    expect(summary.find((s) => s.supplierCode === 'A')).toMatchObject({
      poCount: 2, remainingQtyKg: 6000, unscheduledKg: 4000, latePoCount: 2, oldestLateMonths: 3, oldestLateDays: 8,
    });
  });

  it('NCC B: 1 PO, 4.000, chưa có lịch 0, 0 PO trễ, không có tuổi trễ', () => {
    expect(summary.find((s) => s.supplierCode === 'B')).toMatchObject({
      poCount: 1, remainingQtyKg: 4000, unscheduledKg: 0, latePoCount: 0, oldestLateMonths: null, oldestLateDays: null,
    });
  });

  it('mặc định còn lại giảm dần: A (6.000) trước B (4.000)', () => {
    expect(summary.map((s) => s.supplierCode)).toEqual(['A', 'B']);
  });

  it('một PO nhiều dòng (nhà máy, NL) chỉ đếm một PO', () => {
    const two = buildPoTrackingRows(
      [line({ poNumber: 'M', ...X, remainingQtyKg: 10, createdDate: '2026-11-01' }), line({ poNumber: 'M', ...Y, remainingQtyKg: 20, createdDate: '2026-11-01' })],
      [],
      SNAPSHOT,
    );
    expect(buildPoSupplierSummary(two, SNAPSHOT)[0]).toMatchObject({ poCount: 1, remainingQtyKg: 30 });
  });
});

describe('AC-RPT-05.6: lọc và sắp xếp', () => {
  const rows = buildPoTrackingRows(lines, planned, SNAPSHOT);

  it('chỉ PO trễ → P1, P2; chỉ phần chưa có lịch > 0 → P1, P2; cả hai tắt → đủ 3', () => {
    expect(filterPoRows(rows, { onlyLate: true }).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    expect(filterPoRows(rows, { onlyUnscheduled: true }).map((r) => r.poNumber)).toEqual(['P1', 'P2']);
    expect(filterPoRows(rows, {})).toHaveLength(3);
  });

  it('sắp xếp theo còn lại giảm dần, theo tuổi (ngày tạo) giảm dần, theo cờ trễ', () => {
    expect(sortPoRows(rows, 'remainingQtyKg', 'desc').map((r) => r.poNumber)).toEqual(['P1', 'P3', 'P2']);
    expect(sortPoRows(rows, 'age', 'desc').map((r) => r.poNumber)).toEqual(['P3', 'P2', 'P1']);
    expect(sortPoRows(rows, 'late', 'desc').map((r) => r.late)).toEqual([true, true, false]);
    expect(sortPoRows(rows, undefined, 'asc').map((r) => r.poNumber)).toEqual(['P1', 'P2', 'P3']);
  });

  it('bảng tóm tắt: sắp theo tuổi trễ cũ nhất, NCC không có PO trễ luôn cuối', () => {
    const summary = buildPoSupplierSummary(rows, SNAPSHOT);
    expect(sortPoSupplierSummary(summary, 'oldestLate', 'asc').map((s) => s.supplierCode)).toEqual(['A', 'B']);
    expect(sortPoSupplierSummary(summary, 'oldestLate', 'desc').map((s) => s.supplierCode)).toEqual(['A', 'B']);
    expect(sortPoSupplierSummary(summary, 'supplierCode', 'desc').map((s) => s.supplierCode)).toEqual(['B', 'A']);
  });
});

describe('AC-RPT-05.4: xu hướng theo NCC', () => {
  const trend: PoTrendPoint[] = [
    { snapshotDate: '2026-11-16', ...A, remainingQtyKg: 8000 },
    { snapshotDate: '2026-11-16', ...B, remainingQtyKg: 4000 },
    { snapshotDate: '2026-11-18', ...A, remainingQtyKg: 6000 },
    { snapshotDate: '2026-11-18', ...B, remainingQtyKg: 4000 },
  ];

  it('có điểm 16/11 (12.000) và 18/11 (10.000), không có kỳ 17/11 (không nội suy)', () => {
    const chart = buildPoTrendChart(trend);
    expect(chart.periods.map((p) => p.key)).toEqual(['2026-11-16', '2026-11-18']);
    expect(chart.periods[0]).toMatchObject({ label: '16/11/2026', shortLabel: '16/11', partial: false });
    const dayTotal = (d: string) => chart.points.filter((p) => p.period === d).reduce((s, p) => s + p.value, 0);
    expect(dayTotal('2026-11-16')).toBe(12000);
    expect(dayTotal('2026-11-18')).toBe(10000);
    expect(chart.series.map((s) => s.key)).toEqual(['A', 'B']);
    expect(chart.summary).toMatchObject({ maxPeriod: '2026-11-16', maxValue: 12000 });
  });

  it('quá 8 NCC thì gộp "Khác" (BR-77): S01 → S08 giữ, S09 + S10 gộp', () => {
    const many: PoTrendPoint[] = Array.from({ length: 10 }, (_, i) => ({
      snapshotDate: '2026-11-18', supplierId: i + 1, supplierCode: `S${String(i + 1).padStart(2, '0')}`, supplierName: `NCC ${i + 1}`, remainingQtyKg: 1000 - i * 10,
    }));
    const chart = buildPoTrendChart(many);
    expect(chart.series).toHaveLength(9);
    expect(chart.series.at(-1)).toEqual({ key: '__other__', label: 'Khác' });
    expect(chart.points.find((p) => p.series === '__other__')?.value).toBe(920 + 910);
  });

  it('không có dữ liệu → biểu đồ rỗng', () => {
    expect(buildPoTrendChart([])).toMatchObject({ periods: [], series: [], points: [], summary: { maxPeriod: null, total: 0 } });
  });

  it('khoảng mặc định: 30 ngày đến S (19/10 → 18/11)', () => {
    expect(defaultTrendRange('2026-11-18')).toEqual({ from: '2026-10-19', to: '2026-11-18' });
  });
});

describe('repository R5: đổi cột SP sang trường domain', () => {
  it('BR-19c: cột DeliveryDate là ngày tạo PO (Date của driver → YYYY-MM-DD, null giữ null); số DECIMAL dạng chuỗi → number', async () => {
    const { toPoLine, toPoPlanned, toPoTrendPoint } = await import('../../src/modules/reports/repositories/sql-po-tracking.repository.js');
    const raw = {
      DocType: 'PAG', PONumber: 'P1', FactoryID: 4, FactoryCode: 'BD', FactoryName: null, SupplierID: 1, SupplierCode: 'A', SupplierName: 'NCC A',
      MaterialID: 1, MaterialCode: 'X', MaterialName: 'Vitamin X', OrderedQtyKg: '8000', ReceivedQtyKg: 3000, RemainingQtyKg: '5000', DeliveryDate: new Date('2026-08-10T00:00:00Z'),
    };
    expect(toPoLine(raw)).toMatchObject({ docType: 'PAG', factoryName: null, orderedQtyKg: 8000, remainingQtyKg: 5000, createdDate: '2026-08-10' });
    expect(toPoLine({ ...raw, DeliveryDate: null }).createdDate).toBeNull();
    expect(toPoPlanned({ PONumber: 'P1', FactoryID: 4, MaterialID: 1, PlannedQtyKg: '2000' })).toEqual({ poNumber: 'P1', factoryId: 4, materialId: 1, plannedQtyKg: 2000 });
    expect(toPoTrendPoint({ SnapshotDate: new Date('2026-11-18T00:00:00Z'), SupplierID: 1, SupplierCode: 'A', SupplierName: 'NCC A', RemainingQtyKg: '6000' })).toMatchObject({ snapshotDate: '2026-11-18', remainingQtyKg: 6000 });
  });
});
