// Domain R4 "Biến động dự báo" (M15, US-RPT-04, BR-79): đáp án tính tay theo AC-RPT-04.2 → .4 (G4).
// Số liệu: tháng 11/2026 có ba phiên bản 01/10 (BD, LA), 15/10 (chỉ BD, BR-56), 01/11 (BD, LA).
// BD·X 1.000, 1.200, 900. LA·X 01/10 500, 01/11 600. BD·Y 01/10 400, 15/10 400, 01/11 không có dòng.
import { describe, expect, it } from 'vitest';
import {
  buildForecastChangesReport,
  filterForecastRows,
  round1,
  sortForecastRows,
  type ForecastChangesInput,
  type ForecastLine,
} from '../../src/modules/reports/domain/forecastChanges.js';

const BD = { factoryId: 1, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 2, factoryCode: 'LA', factoryName: 'Long An' };
const X = { materialId: 10, materialCode: 'X', materialName: 'Vitamin X' };
const Y = { materialId: 11, materialCode: 'Y', materialName: 'Khoáng Y' };
const line = (versionDate: string, f: typeof BD, m: typeof X, forecastQtyKg: number): ForecastLine => ({ versionDate, ...f, ...m, forecastQtyKg });

const MONTH = '2026-11-01';
const lines: ForecastLine[] = [
  line('2026-10-01', BD, X, 1000), line('2026-10-15', BD, X, 1200), line('2026-11-01', BD, X, 900),
  line('2026-10-01', LA, X, 500), line('2026-11-01', LA, X, 600),
  line('2026-10-01', BD, Y, 400), line('2026-10-15', BD, Y, 400),
];
const versions = [
  { factoryId: 1, versionDate: '2026-10-01' }, { factoryId: 1, versionDate: '2026-10-15' }, { factoryId: 1, versionDate: '2026-11-01' },
  { factoryId: 2, versionDate: '2026-10-01' }, { factoryId: 2, versionDate: '2026-11-01' },
];
const input = (over: Partial<ForecastChangesInput> = {}): ForecastChangesInput => ({
  periodMonth: MONTH, snapshotDate: '2026-11-18', lines, selections: [], versions, ...over,
});
const find = (rows: ReturnType<typeof buildForecastChangesReport>['rows'], f: string, m: string, v: string) =>
  rows.find((r) => r.factoryCode === f && r.materialCode === m && r.versionDate === v)!;

describe('AC-RPT-04.2: chênh so bản trước và bản đầu (đáp án tính tay)', () => {
  const { rows } = buildForecastChangesReport(input());

  it('BD·X: 01/10 1.000 không có chênh; 15/10 1.200 (+200, +20.0%; so bản đầu +200, +20.0%)', () => {
    const a = find(rows, 'BD', 'X', '2026-10-01');
    expect([a.forecastQtyKg, a.diffPrevKg, a.diffPrevPct, a.diffFirstKg, a.diffFirstPct, a.prevVersionDate, a.firstVersionDate]).toEqual([1000, null, null, null, null, null, null]);
    const b = find(rows, 'BD', 'X', '2026-10-15');
    expect([b.forecastQtyKg, b.diffPrevKg, b.diffPrevPct, b.diffFirstKg, b.diffFirstPct]).toEqual([1200, 200, 20, 200, 20]);
  });

  it('BD·X 01/11: 900 (−300, −25.0% so bản trước 15/10; −100, −10.0% so bản đầu)', () => {
    const c = find(rows, 'BD', 'X', '2026-11-01');
    expect([c.forecastQtyKg, c.diffPrevKg, c.diffPrevPct, c.diffFirstKg, c.diffFirstPct, c.prevVersionDate, c.firstVersionDate]).toEqual([
      900, -300, -25, -100, -10, '2026-10-15', '2026-10-01',
    ]);
  });

  it('LA·X: chỉ 01/10 500 và 01/11 600 (+100, +20.0% so 01/10); KHÔNG có điểm 15/10 vì LA không có file 15/10', () => {
    const la = rows.filter((r) => r.factoryCode === 'LA');
    expect(la.map((r) => r.versionDate)).toEqual(['2026-10-01', '2026-11-01']);
    const n = find(rows, 'LA', 'X', '2026-11-01');
    expect([n.forecastQtyKg, n.diffPrevKg, n.diffPrevPct, n.prevVersionDate]).toEqual([600, 100, 20, '2026-10-01']);
  });
});

describe('AC-RPT-04.3: nhà máy có file nhưng nguyên liệu không có dòng → "không có dự báo"', () => {
  it('BD·Y 01/11: số null, chênh và % null; không lấy 400 của bản 15/10', () => {
    const { rows } = buildForecastChangesReport(input());
    const r = find(rows, 'BD', 'Y', '2026-11-01');
    expect([r.forecastQtyKg, r.diffPrevKg, r.diffPrevPct, r.diffFirstKg, r.diffFirstPct]).toEqual([null, null, null, null, null]);
    expect(r.changed).toBe(true);
  });

  it('khi chỉ lấy dòng của Y (lọc nguyên liệu), tập "phiên bản có file" vẫn cho dòng 01/11 của BD', () => {
    const onlyY = lines.filter((l) => l.materialCode === 'Y');
    const { rows } = buildForecastChangesReport(input({ lines: onlyY }));
    expect(rows.map((r) => [r.versionDate, r.forecastQtyKg])).toEqual([['2026-10-01', 400], ['2026-10-15', 400], ['2026-11-01', null]]);
  });
});

describe('AC-RPT-04.4: nhãn "đang dùng" (BR-55)', () => {
  it('C = 18/11 thuộc tháng 11, không có lựa chọn: bản 01/11 là "DEFAULT" cho BD và LA, bản khác không có nhãn', () => {
    const { rows } = buildForecastChangesReport(input());
    expect(rows.filter((r) => r.inUse !== null).map((r) => [r.factoryCode, r.materialCode, r.versionDate, r.inUse])).toEqual([
      ['BD', 'X', '2026-11-01', 'DEFAULT'], ['BD', 'Y', '2026-11-01', 'DEFAULT'], ['LA', 'X', '2026-11-01', 'DEFAULT'],
    ]);
  });

  it('có lựa chọn file chốt hiệu lực cho BD (bản 15/10, từ 10/11): nhãn BD ở 15/10 là "SELECTED", LA vẫn mặc định', () => {
    const selections = [{ selectionId: 1, factoryId: 1, versionDate: '2026-10-15', effectiveDate: '2026-11-10' }];
    const { rows } = buildForecastChangesReport(input({ selections }));
    expect(find(rows, 'BD', 'X', '2026-10-15').inUse).toBe('SELECTED');
    expect(find(rows, 'BD', 'X', '2026-11-01').inUse).toBeNull();
    expect(find(rows, 'LA', 'X', '2026-11-01').inUse).toBe('DEFAULT');
  });

  it('lựa chọn chưa hiệu lực tại C (từ 20/11) bị bỏ qua', () => {
    const selections = [{ selectionId: 1, factoryId: 1, versionDate: '2026-10-15', effectiveDate: '2026-11-20' }];
    const { rows } = buildForecastChangesReport(input({ selections }));
    expect(find(rows, 'BD', 'X', '2026-11-01').inUse).toBe('DEFAULT');
  });

  it('tháng khác tháng của C hoặc chưa nạp gì (C null): không có nhãn nào', () => {
    expect(buildForecastChangesReport(input({ snapshotDate: '2026-12-02' })).rows.every((r) => r.inUse === null)).toBe(true);
    expect(buildForecastChangesReport(input({ snapshotDate: null })).rows.every((r) => r.inUse === null)).toBe(true);
  });

  it('C = 05/11 (sau 01/11): bản đang dùng vẫn là 01/11', () => {
    const { rows } = buildForecastChangesReport(input({ snapshotDate: '2026-11-05' }));
    expect(find(rows, 'BD', 'X', '2026-11-01').inUse).toBe('DEFAULT');
  });
});

describe('AC-RPT-04.1: biểu đồ — trục ngang là ngày lập phiên bản, mỗi nhà máy một đường (tổng nguyên liệu đang lọc)', () => {
  const { chart } = buildForecastChangesReport(input());

  it('ba kỳ 01/10, 15/10, 01/11; hai chuỗi BD và LA', () => {
    expect(chart.periods.map((p) => [p.key, p.shortLabel, p.label])).toEqual([
      ['2026-10-01', '01/10', '01/10/2026'], ['2026-10-15', '15/10', '15/10/2026'], ['2026-11-01', '01/11', '01/11/2026'],
    ]);
    expect(chart.series.map((s) => s.key)).toEqual(['BD', 'LA']);
  });

  it('BD = X + Y: 1.400, 1.600, 900 (Y vắng ở 01/11 nên chỉ tính X); LA: 500, 600, không có điểm 15/10', () => {
    expect(chart.points).toEqual([
      { period: '2026-10-01', series: 'BD', value: 1400 }, { period: '2026-10-01', series: 'LA', value: 500 },
      { period: '2026-10-15', series: 'BD', value: 1600 },
      { period: '2026-11-01', series: 'BD', value: 900 }, { period: '2026-11-01', series: 'LA', value: 600 },
    ]);
    expect(chart.summary.maxPeriod).toBe('2026-10-01'); // 1.400 + 500 = 1.900 là tổng lớn nhất
    expect(chart.summary.maxValue).toBe(1900);
  });
});

describe('Biên', () => {
  it('bản so sánh bằng 0 → % null (không chia cho 0), chênh kg vẫn có', () => {
    const { rows } = buildForecastChangesReport(input({
      lines: [line('2026-10-01', BD, X, 0), line('2026-11-01', BD, X, 50)],
      versions: [{ factoryId: 1, versionDate: '2026-10-01' }, { factoryId: 1, versionDate: '2026-11-01' }],
    }));
    const r = find(rows, 'BD', 'X', '2026-11-01');
    expect([r.diffPrevKg, r.diffPrevPct, r.diffFirstKg, r.diffFirstPct]).toEqual([50, null, 50, null]);
  });

  it('không có dòng nào → rỗng, biểu đồ rỗng', () => {
    const r = buildForecastChangesReport(input({ lines: [], versions: [] }));
    expect(r.rows).toEqual([]);
    expect(r.chart.periods).toEqual([]);
    expect(r.chart.summary).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
  });

  it('round1 làm tròn nửa ra xa số 0, một chữ số lẻ', () => {
    expect([round1(20), round1(-25), round1(33.333), round1(-2.25), round1(0.05)]).toEqual([20, -25, 33.3, -2.3, 0.1]);
  });
});

describe('AC-RPT-04.5: chỉ dòng có thay đổi, sắp xếp mọi cột', () => {
  const { rows } = buildForecastChangesReport(input());

  it('mặc định: phiên bản ↑, nhà máy, nguyên liệu', () => {
    expect(rows.map((r) => `${r.versionDate} ${r.factoryCode}${r.materialCode}`)).toEqual([
      '2026-10-01 BDX', '2026-10-01 BDY', '2026-10-01 LAX', '2026-10-15 BDX', '2026-10-15 BDY', '2026-11-01 BDX', '2026-11-01 BDY', '2026-11-01 LAX',
    ]);
  });

  it('chỉ dòng có thay đổi: bỏ phiên bản đầu và BD·Y 15/10 (400 → 400); giữ BD·Y 01/11 (mất dòng)', () => {
    expect(filterForecastRows(rows, { changedOnly: true }).map((r) => `${r.versionDate} ${r.factoryCode}${r.materialCode}`)).toEqual([
      '2026-10-15 BDX', '2026-11-01 BDX', '2026-11-01 BDY', '2026-11-01 LAX',
    ]);
    expect(filterForecastRows(rows, {})).toHaveLength(8);
  });

  it('sắp theo diffPrevPct giảm dần: 20, 20, −25 rồi ô trống; ô trống như nhỏ nhất', () => {
    const sorted = sortForecastRows(rows, 'diffPrevPct', 'desc').map((r) => r.diffPrevPct);
    expect(sorted.slice(0, 3)).toEqual([20, 20, 0]);
    expect(sorted.slice(-5)).toEqual([-25, null, null, null, null]);
  });

  it('sắp theo version giảm dần rồi theo forecastQtyKg tăng dần', () => {
    expect(sortForecastRows(rows, 'version', 'desc')[0].versionDate).toBe('2026-11-01');
    expect(sortForecastRows(rows, 'forecastQtyKg', 'asc')[0].forecastQtyKg).toBeNull();
    expect(sortForecastRows(rows, undefined, 'asc').map((r) => r.versionDate)).toEqual(rows.map((r) => r.versionDate));
  });
});
