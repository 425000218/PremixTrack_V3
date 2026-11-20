// Domain R3 "Tiêu hao" (F10, M15; BR-78, BR-15a, BR-55) — đáp án tính tay theo AC-RPT-03.1 → .5 trong docs/chuyen-giao/USER-STORIES.md (G4).
// Số liệu R3: cặp BD · X, Wip Issue MTD theo ngày chốt: 19/10 82.274, 20/10 91.656, 21/10 102.079, 31/10 300.500 (thiếu file 22/10 → 30/10),
// 01/11 3.000, 02/11 9.000. Dự báo BR-55: tháng 10/2026 300.000 kg, tháng 11/2026 280.000 kg.
import { describe, expect, it } from 'vitest';
import {
  buildMaterialConsumptionReport,
  defaultConsumptionRange,
  sortConsumptionRows,
  type ConsumptionForecastLine,
  type ConsumptionForecastSelection,
  type ConsumptionMovement,
} from '../../src/modules/reports/domain/materialConsumption.js';

const mv = (snapshotDate: string, wipIssueQtyKg: number, over: Partial<ConsumptionMovement> = {}): ConsumptionMovement => ({
  snapshotDate,
  factoryId: 1,
  factoryCode: 'BD',
  factoryName: 'Bình Dương',
  materialId: 10,
  materialCode: 'X',
  materialName: 'Nguyên liệu X',
  category: 'Vitamin',
  materialGroup: 'Premix',
  wipIssueQtyKg,
  ...over,
});

const MOVEMENTS: ConsumptionMovement[] = [
  mv('2026-10-19', 82274),
  mv('2026-10-20', 91656),
  mv('2026-10-21', 102079),
  mv('2026-10-31', 300500),
  mv('2026-11-01', 3000),
  mv('2026-11-02', 9000),
];
const fc = (periodMonth: string, versionDate: string, forecastQtyKg: number, over: Partial<ConsumptionForecastLine> = {}): ConsumptionForecastLine => ({
  periodMonth,
  versionDate,
  factoryId: 1,
  materialId: 10,
  forecastQtyKg,
  ...over,
});
const FORECASTS: ConsumptionForecastLine[] = [fc('2026-10-01', '2026-10-05', 300000), fc('2026-11-01', '2026-11-01', 280000)];
const C = '2026-11-02';

const run = (granularity: 'day' | 'week' | 'month', over: { from?: string; movements?: ConsumptionMovement[]; forecasts?: ConsumptionForecastLine[]; selections?: ConsumptionForecastSelection[] } = {}) =>
  buildMaterialConsumptionReport(over.movements ?? MOVEMENTS, over.forecasts ?? FORECASTS, over.selections ?? [], { from: over.from ?? '2026-10-19', to: C, granularity }, C);

describe('AC-RPT-03.2: tiêu hao ngày tách từ MTD (BR-15a), đáp án tính tay', () => {
  const days = run('day').rows;
  const byDate = (key: string) => days.find((r) => r.periodKey === key)!;

  it('19/10 = 82.274 gộp từ 01/10; 20/10 = 91.656 − 82.274 = 9.382; 21/10 = 10.423', () => {
    expect(byDate('2026-10-19').consumedQtyKg).toBe(82274);
    expect(byDate('2026-10-19').merged).toBe(true);
    expect(byDate('2026-10-19').mergedFrom).toBe('2026-10-01');
    expect(byDate('2026-10-20').consumedQtyKg).toBe(9382);
    expect(byDate('2026-10-21').consumedQtyKg).toBe(10423);
    expect(byDate('2026-10-20').merged).toBe(false);
  });

  it('31/10 = 300.500 − 102.079 = 198.421, không gắn cờ (hiệu với ngày chốt trước, Q-017)', () => {
    expect(byDate('2026-10-31').consumedQtyKg).toBe(198421);
    expect(byDate('2026-10-31').merged).toBe(false);
  });

  it('01/11 = 3.000 (ngày 1 của tháng, không cờ); 02/11 = 9.000 − 3.000 = 6.000', () => {
    expect(byDate('2026-11-01').consumedQtyKg).toBe(3000);
    expect(byDate('2026-11-01').merged).toBe(false);
    expect(byDate('2026-11-02').consumedQtyKg).toBe(6000);
  });

  it('tuần 19/10 – 25/10: 102.079 kg, 3 ngày, MTD cuối kỳ 102.079, % = 34,0', () => {
    const w = run('week').rows[0];
    expect(w.periodKey).toBe('2026-10-19');
    expect(w.partial).toBe(false);
    expect(w.consumedQtyKg).toBe(102079);
    expect(w.runDays).toBe(3);
    expect(w.mtdQtyKg).toBe(102079);
    expect(w.forecastQtyKg).toBe(300000);
    expect(w.forecastPercent).toBe(34);
    expect(w.merged).toBe(true);
    expect(w.mergedFrom).toBe('2026-10-01');
  });

  it('tuần 26/10 – 01/11: 201.421 kg, 2 ngày, MTD cuối kỳ 3.000 (tháng 11), % = 1,1; tuần 02/11 – 08/11 không trọn: 6.000 kg, 1 ngày, MTD 9.000, % = 3,2', () => {
    const [, w2, w3] = run('week').rows;
    expect(w2.consumedQtyKg).toBe(201421);
    expect(w2.runDays).toBe(2);
    expect(w2.mtdQtyKg).toBe(3000);
    expect(w2.forecastQtyKg).toBe(280000);
    expect(w2.forecastPercent).toBe(1.1);
    expect(w2.merged).toBe(false);
    expect(w3.periodKey).toBe('2026-11-02');
    expect(w3.partial).toBe(true);
    expect(w3.consumedQtyKg).toBe(6000);
    expect(w3.runDays).toBe(1);
    expect(w3.mtdQtyKg).toBe(9000);
    expect(w3.forecastPercent).toBe(3.2);
  });
});

describe('AC-RPT-03.3: kỳ tháng', () => {
  const rows = run('month').rows;
  it('tháng 10 (không trọn, từ 19/10): 300.500 kg, % = 100,2; tháng 11 (không trọn, đến 02/11): 9.000 kg, % = 3,2', () => {
    expect(rows.map((r) => [r.periodKey, r.partial, r.consumedQtyKg, r.mtdQtyKg, r.forecastPercent])).toEqual([
      ['2026-10', true, 300500, 300500, 100.2],
      ['2026-11', true, 9000, 9000, 3.2],
    ]);
  });

  it('biểu đồ kỳ tháng thêm đường nét đứt "Dự báo tháng" của từng nhà máy; kỳ tuần thì không', () => {
    const chart = run('month').chart;
    expect(chart.series).toEqual([
      { key: 'BD', label: 'BD' },
      { key: 'BD:forecast', label: 'BD · Dự báo tháng', dashed: true },
    ]);
    expect(chart.points).toEqual([
      { period: '2026-10', series: 'BD', value: 300500 },
      { period: '2026-11', series: 'BD', value: 9000 },
      { period: '2026-10', series: 'BD:forecast', value: 300000 },
      { period: '2026-11', series: 'BD:forecast', value: 280000 },
    ]);
    // Tóm tắt chỉ tính tiêu hao thật, không cộng đường dự báo.
    expect(chart.summary).toEqual({ maxPeriod: '2026-10', maxValue: 300500, total: 309500 });
    expect(run('week').chart.series).toEqual([{ key: 'BD', label: 'BD' }]);
  });
});

describe('AC-RPT-03.1: biểu đồ đường mỗi nhà máy một đường, cộng các nguyên liệu đang lọc', () => {
  it('hai nguyên liệu của BD cộng vào một điểm; nhà máy khác là đường riêng', () => {
    const movements = [
      ...MOVEMENTS,
      mv('2026-10-19', 1000, { materialId: 11, materialCode: 'Y' }),
      mv('2026-10-20', 1500, { materialId: 11, materialCode: 'Y' }),
      mv('2026-10-20', 777, { factoryId: 2, factoryCode: 'DN', factoryName: 'Đồng Nai' }),
    ];
    const chart = run('week', { movements }).chart;
    expect(chart.series.map((s) => s.key)).toEqual(['BD', 'DN']);
    const w1 = chart.points.filter((p) => p.period === '2026-10-19');
    // BD: X 102.079 + Y 1.500 (MTD 1.500 cuối kỳ, 1.000 + 500) = 103.579; DN: 777 (ngày chốt đầu tiên, gộp).
    expect(w1).toEqual([
      { period: '2026-10-19', series: 'BD', value: 103579 },
      { period: '2026-10-19', series: 'DN', value: 777 },
    ]);
  });
});

describe('AC-RPT-03.4: ngày đầu khoảng', () => {
  it('khoảng từ 20/10: 20/10 = 9.382 (dùng dòng 19/10 để trừ), không phải 91.656; 19/10 không hiện', () => {
    const { rows } = run('day', { from: '2026-10-20' });
    expect(rows[0].periodKey).toBe('2026-10-20');
    expect(rows[0].consumedQtyKg).toBe(9382);
    expect(rows[0].merged).toBe(false);
    expect(rows.some((r) => r.periodKey === '2026-10-19')).toBe(false);
  });

  it('khoảng từ 01/11 không có dòng ngày trước (khác tháng): 01/11 = MTD 3.000, không cờ', () => {
    const { rows } = run('day', { from: '2026-11-01', movements: MOVEMENTS.filter((m) => m.snapshotDate >= '2026-11-01') });
    expect(rows.map((r) => [r.periodKey, r.consumedQtyKg, r.merged])).toEqual([['2026-11-01', 3000, false], ['2026-11-02', 6000, false]]);
  });
});

describe('AC-RPT-03.5: không có dự báo', () => {
  it('tháng không có dự báo của cặp, hoặc dự báo 0: dự báo và % là null, tiêu hao vẫn có', () => {
    const none = run('month', { forecasts: [fc('2026-10-01', '2026-10-05', 300000)] }).rows;
    expect(none[1]).toMatchObject({ periodKey: '2026-11', consumedQtyKg: 9000, forecastQtyKg: null, forecastPercent: null });
    const zero = run('month', { forecasts: [fc('2026-10-01', '2026-10-05', 0), fc('2026-11-01', '2026-11-01', 280000)] }).rows;
    expect(zero[0]).toMatchObject({ consumedQtyKg: 300500, forecastQtyKg: null, forecastPercent: null });
  });

  it('dự báo của nguyên liệu khác không bị lấy thay (BR-55 bước 3)', () => {
    const rows = run('month', { forecasts: [fc('2026-10-01', '2026-10-05', 300000, { materialId: 99 })] }).rows;
    expect(rows[0].forecastQtyKg).toBeNull();
  });
});

describe('BR-55: chọn dự báo theo ngày chốt cuối của tháng', () => {
  const forecasts = [fc('2026-10-01', '2026-10-05', 300000), fc('2026-10-01', '2026-10-25', 250000), fc('2026-10-01', '2026-11-01', 111)];
  it('mặc định lấy phiên bản lớn nhất không quá ngày chốt cuối tháng 10 (31/10) = 25/10', () => {
    expect(run('month', { forecasts }).rows[0].forecastQtyKg).toBe(250000);
  });
  it('lựa chọn của người dùng có hiệu lực từ ngày <= 31/10 được dùng (SELECTED)', () => {
    const selections: ConsumptionForecastSelection[] = [{ selectionId: 1, periodMonth: '2026-10-01', factoryId: 1, versionDate: '2026-10-05', effectiveDate: '2026-10-10' }];
    expect(run('month', { forecasts, selections }).rows[0].forecastQtyKg).toBe(300000);
  });
});

describe('AC-RPT-03.6: mặc định và sắp xếp', () => {
  it('mặc định từ ngày 1 của tháng trước tháng chứa C đến C, kỳ tuần', () => {
    expect(defaultConsumptionRange('2026-11-18')).toEqual({ from: '2026-10-01', to: '2026-11-18', granularity: 'week' });
    expect(defaultConsumptionRange('2027-01-05')).toEqual({ from: '2026-12-01', to: '2027-01-05', granularity: 'week' });
  });

  it('mặc định kỳ ↑; sắp xếp theo % giảm dần, dòng không dự báo xếp cuối', () => {
    const rows = run('week', { forecasts: [fc('2026-10-01', '2026-10-05', 300000)] }).rows;
    expect(rows.map((r) => r.periodKey)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02']);
    const desc = sortConsumptionRows(rows, 'forecastPercent', 'desc');
    expect(desc.map((r) => r.forecastPercent)).toEqual([34, null, null]);
    expect(sortConsumptionRows(rows, undefined, 'asc').map((r) => r.periodKey)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02']);
  });
});

describe('AC-RPT-03.8: rỗng', () => {
  it('không có Movement trong khoảng: không dòng, không điểm, tóm tắt rỗng', () => {
    const r = run('week', { movements: [] });
    expect(r.rows).toEqual([]);
    expect(r.chart.points).toEqual([]);
    expect(r.chart.summary).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
  });
});
