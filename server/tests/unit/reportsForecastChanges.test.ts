// Domain R4 "Biến động dự báo" (M15, US-RPT-04, BR-79 bản 25/11/2026, Q-131): đáp án tính tay theo AC-RPT-04.1 → .6 (G4).
// Số liệu (khớp tests/support/forecastChangesFakes.ts): bốn lần nạp 01/10 và 15/10 (dự báo T10; 15/10 chỉ có BD, BR-56), 01/11 và 08/11 (dự báo T11).
// Cột theo thứ tự [08/11, 01/11, 15/10, 01/10]; bản mới mặc định 08/11, bản trước 01/11.
//   BD·X [945, 900, 1200, 1000]   BD·Y [150, —, 400, 400]   BD·W [50, 0, —, —]   BD·V [300, 300, —, —]   LA·X [480, 600, —, 500]   LA·Z [—, 80, —, 200]
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/common/errors.js';
import {
  buildForecastCompareReport,
  buildForecastRows,
  compareForecast,
  filterForecastRows,
  resolveForecastVersions,
  round1,
  sortForecastRows,
  totalForecastRows,
  type ForecastLine,
  type ForecastVersion,
} from '../../src/modules/reports/domain/forecastChanges.js';

const BD = { factoryId: 1, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 2, factoryCode: 'LA', factoryName: 'Long An' };
const X = { materialId: 10, materialCode: 'X', materialName: 'Vitamin X', materialGroup: 'Premix', category: 'Vitamin' };
const Y = { materialId: 11, materialCode: 'Y', materialName: 'Khoáng Y', materialGroup: 'Premix', category: 'Khoáng vi lượng' };
const Z = { materialId: 12, materialCode: 'Z', materialName: 'Enzyme Z', materialGroup: 'Premix', category: 'Enzyme' };
const W = { materialId: 13, materialCode: 'W', materialName: 'Muối W', materialGroup: 'Ngoài premix', category: 'Khoáng đa lượng' };
const V = { materialId: 14, materialCode: 'V', materialName: 'Vitamin V', materialGroup: 'Premix', category: 'Vitamin' };
const month = (v: string) => (v < '2026-11-01' ? '2026-10-01' : '2026-11-01');
const line = (versionDate: string, f: typeof BD, m: typeof X, forecastQtyKg: number): ForecastLine => ({ versionDate, periodMonth: month(versionDate), ...f, ...m, forecastQtyKg });

const lines: ForecastLine[] = [
  line('2026-10-01', BD, X, 1000), line('2026-10-15', BD, X, 1200), line('2026-11-01', BD, X, 900), line('2026-11-08', BD, X, 945),
  line('2026-10-01', BD, Y, 400), line('2026-10-15', BD, Y, 400), line('2026-11-08', BD, Y, 150),
  line('2026-11-01', BD, W, 0), line('2026-11-08', BD, W, 50),
  line('2026-11-01', BD, V, 300), line('2026-11-08', BD, V, 300),
  line('2026-10-01', LA, X, 500), line('2026-11-01', LA, X, 600), line('2026-11-08', LA, X, 480),
  line('2026-10-01', LA, Z, 200), line('2026-11-01', LA, Z, 80),
];
const available: ForecastVersion[] = [
  { versionDate: '2026-10-01', periodMonth: '2026-10' },
  { versionDate: '2026-10-15', periodMonth: '2026-10' },
  { versionDate: '2026-11-01', periodMonth: '2026-11' },
  { versionDate: '2026-11-08', periodMonth: '2026-11' },
];
const selection = resolveForecastVersions(available, {});
const key = (r: { factoryCode: string; materialCode: string }) => `${r.factoryCode}·${r.materialCode}`;

describe('AC-RPT-04.2: chọn lần nạp hiển thị và cặp so sánh', () => {
  it('mặc định hiển thị mọi lần nạp (≤ 6), mới nhất trước; bản mới = lần nạp cuối, bản trước = kế cuối', () => {
    expect(selection.selected).toEqual(['2026-11-08', '2026-11-01', '2026-10-15', '2026-10-01']);
    expect(selection.compare).toEqual({ newVersion: '2026-11-08', oldVersion: '2026-11-01' });
  });

  it('có hơn 6 lần nạp thì mặc định chỉ 6 lần gần nhất', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ versionDate: `2026-09-${String(i + 10).padStart(2, '0')}`, periodMonth: '2026-09' }));
    const s = resolveForecastVersions(many, {});
    expect(s.selected).toEqual(['2026-09-20', '2026-09-19', '2026-09-18', '2026-09-17', '2026-09-16', '2026-09-15']);
    expect(s.compare).toEqual({ newVersion: '2026-09-20', oldVersion: '2026-09-19' });
  });

  it('chọn tay: giữ đúng các lần chọn, xếp mới nhất trước; bản trước mặc định là lần hiển thị ngay sau bản mới', () => {
    const s = resolveForecastVersions(available, { versions: ['2026-10-01', '2026-11-08', '2026-10-15'] });
    expect(s.selected).toEqual(['2026-11-08', '2026-10-15', '2026-10-01']);
    expect(s.compare).toEqual({ newVersion: '2026-11-08', oldVersion: '2026-10-15' });
  });

  it('bản mới, bản trước chưa được chọn thì tự thêm vào cột hiển thị', () => {
    const s = resolveForecastVersions(available, { versions: ['2026-11-08', '2026-11-01'], newVersion: '2026-11-08', oldVersion: '2026-10-01' });
    expect(s.selected).toEqual(['2026-11-08', '2026-11-01', '2026-10-01']);
    expect(s.compare).toEqual({ newVersion: '2026-11-08', oldVersion: '2026-10-01' });
  });

  it('bản mới không sau bản trước → ValidationError "Bản mới phải sau bản trước"', () => {
    for (const pair of [{ newVersion: '2026-11-01', oldVersion: '2026-11-08' }, { newVersion: '2026-11-01', oldVersion: '2026-11-01' }]) {
      expect(() => resolveForecastVersions(available, pair)).toThrow(ValidationError);
      expect(() => resolveForecastVersions(available, pair)).toThrow('Bản mới phải sau bản trước');
    }
  });

  it('chọn dưới 2 lần nạp (khi CSDL có đủ) hoặc ngày không có trong CSDL → ValidationError', () => {
    expect(() => resolveForecastVersions(available, { versions: ['2026-11-08'] })).toThrow('Cần chọn ít nhất 2 lần nạp');
    expect(() => resolveForecastVersions(available, { versions: ['2026-11-08', '2026-12-31'] })).toThrow('Ngày nạp không có trong danh sách');
  });

  it('chưa đủ 2 lần nạp trong CSDL: hiển thị những gì có, không có cặp so sánh', () => {
    expect(resolveForecastVersions([], {})).toEqual({ selected: [], compare: null });
    expect(resolveForecastVersions([available[0]], {})).toEqual({ selected: ['2026-10-01'], compare: null });
  });
});

describe('AC-RPT-04.3: so sánh bản mới với bản trước (đáp án tính tay)', () => {
  const rows = buildForecastRows(lines, selection);
  const by = (k: string) => rows.find((r) => key(r) === k)!;

  it('BD·X 945 so 900: +45, +5.0%, tăng', () => {
    expect(by('BD·X').cells).toEqual([945, 900, 1200, 1000]);
    expect(by('BD·X').compare).toMatchObject({ newKg: 945, oldKg: 900, diffKg: 45, pct: 5, isNew: false, direction: 'UP' });
  });

  it('LA·X 480 so 600: −120, −20.0%, giảm; ô 15/10 trống (LA không có file 15/10, không nội suy)', () => {
    expect(by('LA·X').cells).toEqual([480, 600, null, 500]);
    expect(by('LA·X').compare).toMatchObject({ diffKg: -120, pct: -20, isNew: false, direction: 'DOWN' });
  });

  it('BD·Y: bản trước không có dòng mà bản mới 150 → chip "Mới", +150, không có %', () => {
    expect(by('BD·Y').cells).toEqual([150, null, 400, 400]);
    expect(by('BD·Y').compare).toMatchObject({ diffKg: 150, pct: null, isNew: true, direction: 'UP' });
  });

  it('BD·W: bản trước bằng 0 mà bản mới 50 → "Mới", +50, không chia cho 0', () => {
    expect(by('BD·W').compare).toMatchObject({ oldKg: 0, newKg: 50, diffKg: 50, pct: null, isNew: true });
  });

  it('BD·V 300 so 300: chênh 0, 0.0%, không đổi', () => {
    expect(by('BD·V').compare).toMatchObject({ diffKg: 0, pct: 0, isNew: false, direction: 'FLAT' });
  });

  it('LA·Z: bản mới không có dòng, bản trước 80 → coi như 0: −80, −100.0%, giảm', () => {
    expect(by('LA·Z').cells).toEqual([null, 80, null, 200]);
    expect(by('LA·Z').compare).toMatchObject({ newKg: null, oldKg: 80, diffKg: -80, pct: -100, isNew: false, direction: 'DOWN' });
  });

  it('cả hai bản đều không có dòng → không chênh, không %, không hướng, không phải "Mới"', () => {
    expect(compareForecast(null, null)).toEqual({ newKg: null, oldKg: null, diffKg: null, pct: null, isNew: false, direction: null });
    expect(compareForecast(0, null)).toMatchObject({ diffKg: 0, pct: null, isNew: false, direction: 'FLAT' });
  });

  it('làm tròn 1 chữ số, nửa ra xa số 0 (−2.25 → −2.3; 2.25 → 2.3; 1/3 → 33.3)', () => {
    expect(round1(-2.25)).toBe(-2.3);
    expect(round1(2.25)).toBe(2.3);
    expect(compareForecast(400, 300).pct).toBe(33.3);
    expect(compareForecast(1, 3).pct).toBe(-66.7);
  });

  it('không có cặp so sánh (dưới 2 lần nạp) → mọi dòng không có chênh', () => {
    const one = resolveForecastVersions([available[3]], {});
    expect(buildForecastRows(lines, one).every((r) => r.compare.diffKg === null)).toBe(true);
  });

  it('mặc định sắp theo nhà máy rồi mã nguyên liệu; dòng của lần nạp không được chọn bị bỏ', () => {
    expect(rows.map(key)).toEqual(['BD·V', 'BD·W', 'BD·X', 'BD·Y', 'LA·X', 'LA·Z']);
    const two = resolveForecastVersions(available, { versions: ['2026-11-08', '2026-11-01'] });
    expect(buildForecastRows(lines, two).find((r) => key(r) === 'LA·Z')!.cells).toEqual([null, 80]);
  });
});

describe('AC-RPT-04.4: hàng "Tổng đang lọc" và lọc (đáp án tính tay)', () => {
  const rows = buildForecastRows(lines, selection);

  it('tổng toàn bộ: [1925, 1880, 1600, 2100]; so 1925 với 1880: +45, +2.4%', () => {
    const t = totalForecastRows(rows, selection);
    expect(t.rowCount).toBe(6);
    expect(t.cells).toEqual([1925, 1880, 1600, 2100]);
    expect(t.compare).toMatchObject({ newKg: 1925, oldKg: 1880, diffKg: 45, pct: 2.4, direction: 'UP' });
  });

  it('"Chỉ dòng có thay đổi": bỏ BD·V (chênh 0); "Chỉ dòng giảm": chỉ LA·X, LA·Z', () => {
    expect(filterForecastRows(rows, { changedOnly: true }).map(key)).toEqual(['BD·W', 'BD·X', 'BD·Y', 'LA·X', 'LA·Z']);
    expect(filterForecastRows(rows, { decreasedOnly: true }).map(key)).toEqual(['LA·X', 'LA·Z']);
  });

  it('tổng tính trên các dòng SAU lọc: chỉ dòng giảm → [480, 680, —, 700]; −200, −29.4%', () => {
    const r = buildForecastCompareReport(lines, selection, { decreasedOnly: true });
    expect(r.total.rowCount).toBe(2);
    expect(r.total.cells).toEqual([480, 680, null, 700]);
    expect(r.total.compare).toMatchObject({ diffKg: -200, pct: -29.4, direction: 'DOWN' });
  });

  it('không dòng nào sau lọc → tổng rỗng: mọi ô null, không chênh', () => {
    const r = buildForecastCompareReport([], selection, {});
    expect(r.rows).toEqual([]);
    expect(r.total).toMatchObject({ rowCount: 0, cells: [null, null, null, null], compare: { diffKg: null, pct: null } });
  });
});

describe('AC-RPT-04.5: sắp xếp mọi cột', () => {
  const rows = buildForecastRows(lines, selection);
  const order = (column: string, dir: 'asc' | 'desc') => sortForecastRows(rows, column, dir, selection).map(key);

  it('cột lần nạp: date:2026-11-01 tăng dần, ô trống như nhỏ nhất', () => {
    expect(order('date:2026-11-01', 'asc')).toEqual(['BD·Y', 'BD·W', 'LA·Z', 'BD·V', 'LA·X', 'BD·X']);
    expect(order('date:2026-11-01', 'desc')).toEqual(['BD·X', 'LA·X', 'BD·V', 'LA·Z', 'BD·W', 'BD·Y']);
  });

  it('So sánh (%): giảm dần, "Mới" và ô trống xếp cuối, bằng nhau giữ thứ tự mặc định', () => {
    expect(order('comparePct', 'desc')).toEqual(['BD·X', 'BD·V', 'LA·X', 'LA·Z', 'BD·W', 'BD·Y']);
  });

  it('Chênh (kg) giảm dần: +150, +50, +45, 0, −80, −120', () => {
    expect(order('diffKg', 'desc')).toEqual(['BD·Y', 'BD·W', 'BD·X', 'BD·V', 'LA·Z', 'LA·X']);
  });

  it('Biến động (biên độ các điểm đang hiển thị) giảm dần: 300, 250, 120, 120, 50, 0', () => {
    expect(order('trend', 'desc')).toEqual(['BD·X', 'BD·Y', 'LA·X', 'LA·Z', 'BD·W', 'BD·V']);
  });

  it('cột chữ: mã NL, nhóm, nhà máy; cột lạ → giữ thứ tự mặc định', () => {
    expect(order('materialCode', 'desc')).toEqual(['LA·Z', 'BD·Y', 'BD·X', 'LA·X', 'BD·W', 'BD·V']);
    expect(order('materialGroup', 'asc')[0]).toBe('BD·W');
    expect(order('factoryCode', 'desc').slice(0, 2)).toEqual(['LA·X', 'LA·Z']);
    expect(order('khong-co', 'asc')).toEqual(['BD·V', 'BD·W', 'BD·X', 'BD·Y', 'LA·X', 'LA·Z']);
  });
});
