// Domain chung của Báo cáo (F10, M15 bước B1): kỳ và khoảng ngày (BR-74, Q-128), nhóm "Khác" (BR-77), tóm tắt biểu đồ (AC-RPT-00.9).
// Đáp án tính tay theo AC trong docs/chuyen-giao/USER-STORIES.md phân hệ 5 (G4).
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/common/errors.js';
import { summarizeChart } from '../../src/modules/reports/domain/reportChart.js';
import {
  buildPeriods,
  daysInclusive,
  inRange,
  periodKeyOf,
  periodLabel,
  periodShortLabel,
  previousMonth,
  validateReportRange,
  weekStartOf,
} from '../../src/modules/reports/domain/reportPeriod.js';
import { MAX_SERIES, OTHER_SERIES_KEY, seriesKeyFor, topSeries } from '../../src/modules/reports/domain/topSeries.js';

function fieldsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    return (e as ValidationError).details.map((d) => d.field ?? '');
  }
  throw new Error('không ném lỗi');
}

describe('reportPeriod: kỳ ngày, tuần (Thứ 2 → CN), tháng (BR-74)', () => {
  it('AC-RPT-02.2: 03/11/2026 thuộc tuần 02/11 – 08/11; 18/11 (Thứ 4) và 22/11 (CN) thuộc tuần 16/11; 23/11 sang tuần mới', () => {
    expect(weekStartOf('2026-11-03')).toBe('2026-11-02');
    expect(weekStartOf('2026-11-18')).toBe('2026-11-16');
    expect(weekStartOf('2026-11-22')).toBe('2026-11-16');
    expect(weekStartOf('2026-11-23')).toBe('2026-11-23');
    expect(periodKeyOf('2026-11-18', 'week')).toBe('2026-11-16');
    expect(periodKeyOf('2026-11-18', 'month')).toBe('2026-11');
    expect(periodKeyOf('2026-11-18', 'day')).toBe('2026-11-18');
  });

  it('BR-74: nhãn kỳ ngày dd/MM/yyyy, tuần "dd/MM – dd/MM/yyyy", tháng MM/yyyy; tuần vắt năm lấy năm của Chủ nhật', () => {
    expect(periodLabel('2026-11-18', '2026-11-18', 'day')).toBe('18/11/2026');
    expect(periodLabel('2026-11-16', '2026-11-22', 'week')).toBe('16/11 – 22/11/2026');
    expect(periodLabel('2026-11-01', '2026-11-30', 'month')).toBe('11/2026');
    expect(buildPeriods({ from: '2026-12-30', to: '2027-01-03', granularity: 'week' })[0].label).toBe('28/12 – 03/01/2027');
  });

  it('AC-RPT-02.2: khoảng 01/11 – 18/11, kỳ tuần → 4 kỳ; tuần 26/10 – 01/11 và 16/11 – 22/11 không trọn, hai tuần giữa trọn', () => {
    const periods = buildPeriods({ from: '2026-11-01', to: '2026-11-18', granularity: 'week' });
    expect(periods.map((p) => [p.key, p.label, p.partial])).toEqual([
      ['2026-10-26', '26/10 – 01/11/2026', true],
      ['2026-11-02', '02/11 – 08/11/2026', false],
      ['2026-11-09', '09/11 – 15/11/2026', false],
      ['2026-11-16', '16/11 – 22/11/2026', true],
    ]);
    expect(periods[3]).toMatchObject({ start: '2026-11-16', end: '2026-11-22' });
  });

  it('AC-RPT-01.1, .6: khoảng 16/11 – 29/11 → hai tuần trọn; 18/11 – 29/11 → T1 không trọn, chỉ ngày 18/11 → 22/11 nằm trong khoảng', () => {
    expect(buildPeriods({ from: '2026-11-16', to: '2026-11-29', granularity: 'week' }).map((p) => [p.key, p.partial])).toEqual([
      ['2026-11-16', false],
      ['2026-11-23', false],
    ]);
    const range = { from: '2026-11-18', to: '2026-11-29', granularity: 'week' as const };
    expect(buildPeriods(range)[0]).toMatchObject({ key: '2026-11-16', partial: true });
    expect(inRange('2026-11-17', range)).toBe(false); // phiếu 17/11 của NCC A không tính (AC-RPT-01.6)
    expect(inRange('2026-11-18', range)).toBe(true);
    expect(inRange('2026-11-29', range)).toBe(true);
  });

  it('AC-RPT-02.2: kỳ tháng 01/11 – 18/11 → một kỳ 11/2026 không trọn; 01/11 – 30/11 → trọn; vắt năm có tháng 12 và 01', () => {
    expect(buildPeriods({ from: '2026-11-01', to: '2026-11-18', granularity: 'month' })).toEqual([
      { key: '2026-11', label: '11/2026', shortLabel: '11/2026', start: '2026-11-01', end: '2026-11-30', partial: true },
    ]);
    expect(buildPeriods({ from: '2026-11-01', to: '2026-11-30', granularity: 'month' })[0].partial).toBe(false);
    expect(buildPeriods({ from: '2026-12-15', to: '2027-01-10', granularity: 'month' }).map((p) => p.key)).toEqual(['2026-12', '2027-01']);
    expect(buildPeriods({ from: '2028-02-01', to: '2028-02-29', granularity: 'month' })[0]).toMatchObject({ end: '2028-02-29', partial: false }); // năm nhuận
  });

  it('BR-74: kỳ ngày mỗi ngày một kỳ, không có kỳ không trọn; mỗi ngày thuộc đúng một kỳ', () => {
    const days = buildPeriods({ from: '2026-11-16', to: '2026-11-18', granularity: 'day' });
    expect(days.map((p) => [p.key, p.label, p.partial])).toEqual([
      ['2026-11-16', '16/11/2026', false],
      ['2026-11-17', '17/11/2026', false],
      ['2026-11-18', '18/11/2026', false],
    ]);
    expect(daysInclusive('2026-11-16', '2026-11-16')).toBe(1);
    expect(daysInclusive('2026-11-01', '2026-11-30')).toBe(30);
  });

  it('AC-RPT-00.8: nhãn ngắn của trục: tuần lấy ngày đầu kỳ "16/11", ngày "18/11", tháng "11/2026"; buildPeriods đặt sẵn shortLabel', () => {
    expect(periodShortLabel('2026-11-16', 'week')).toBe('16/11');
    expect(periodShortLabel('2026-11-18', 'day')).toBe('18/11');
    expect(periodShortLabel('2026-11-01', 'month')).toBe('11/2026');
    expect(buildPeriods({ from: '2026-11-01', to: '2026-11-18', granularity: 'week' }).map((p) => p.shortLabel)).toEqual(['26/10', '02/11', '09/11', '16/11']);
    expect(buildPeriods({ from: '2026-12-15', to: '2027-01-10', granularity: 'month' }).map((p) => p.shortLabel)).toEqual(['12/2026', '01/2027']);
  });

  it('Q-128: mặc định R3 bắt đầu từ ngày 1 tháng trước (tháng 1 → tháng 12 năm trước)', () => {
    expect(previousMonth('2026-11-18')).toBe('2026-10');
    expect(previousMonth('2027-01-05')).toBe('2026-12');
  });
});

describe('AC-RPT-00.7: kiểm khoảng ngày và kiểu kỳ (BR-74, Q-128) → 400 kèm trường lỗi', () => {
  it('AC-RPT-00.7: khoảng hợp lệ trả lại ngày đã chuẩn hóa', () => {
    expect(validateReportRange({ from: '2026-11-16', to: '2026-11-29', granularity: 'week' })).toEqual({ from: '2026-11-16', to: '2026-11-29', granularity: 'week' });
    expect(validateReportRange({ from: '2026-11-18', to: '2026-11-18', granularity: 'day' }).from).toBe('2026-11-18'); // from = to được
  });

  it('AC-RPT-00.7: from > to → lỗi trường from', () => {
    expect(fieldsOf(() => validateReportRange({ from: '2026-11-20', to: '2026-11-19', granularity: 'day' }))).toEqual(['from']);
  });

  it('AC-RPT-00.7: kỳ ngày tối đa 92 ngày (01/09 – 01/12 = 92 được, thêm 1 ngày → 400); tuần, tháng tối đa 366 ngày', () => {
    expect(daysInclusive('2026-09-01', '2026-12-01')).toBe(92);
    expect(validateReportRange({ from: '2026-09-01', to: '2026-12-01', granularity: 'day' }).to).toBe('2026-12-01');
    expect(fieldsOf(() => validateReportRange({ from: '2026-09-01', to: '2026-12-02', granularity: 'day' }))).toEqual(['to']);
    expect(validateReportRange({ from: '2026-01-01', to: '2027-01-01', granularity: 'week' }).to).toBe('2027-01-01'); // 366 ngày
    expect(fieldsOf(() => validateReportRange({ from: '2026-01-01', to: '2027-01-02', granularity: 'month' }))).toEqual(['to']);
    expect(validateReportRange({ from: '2026-09-01', to: '2026-12-02', granularity: 'week' }).granularity).toBe('week');
  });

  it('AC-RPT-00.7: kiểu kỳ lạ, thiếu, ngày sai dạng hoặc không có thật → 400, báo từng trường', () => {
    expect(fieldsOf(() => validateReportRange({ from: '2026-11-01', to: '2026-11-18', granularity: 'quarter' }))).toEqual(['granularity']);
    expect(fieldsOf(() => validateReportRange({ from: '2026-11-01', to: '2026-11-18' }))).toEqual(['granularity']);
    expect(fieldsOf(() => validateReportRange({ from: '18/11/2026', to: '2026-02-30', granularity: 'day' }))).toEqual(['from', 'to']);
    expect(fieldsOf(() => validateReportRange({}))).toEqual(['from', 'to', 'granularity']);
  });
});

describe('topSeries: nhóm "Khác" của biểu đồ (BR-77)', () => {
  const ten = [10_000, 9_000, 8_000, 7_000, 6_000, 5_000, 4_000, 3_000, 3_000, 1_000].map((total, i) => ({ key: `S${String(i + 1).padStart(2, '0')}`, total }));

  it('AC-RPT-02.3: 10 NCC → giữ S01 → S08, "Khác" = 4.000 (S09 3.000 + S10 1.000); S08 = S09 nên giữ S08 (mã nhỏ hơn)', () => {
    const r = topSeries([...ten].reverse()); // thứ tự vào không ảnh hưởng
    expect(MAX_SERIES).toBe(8);
    expect(r.kept).toEqual(['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08']);
    expect(r.others).toEqual(['S09', 'S10']);
    expect(r.otherTotal).toBe(4_000);
    expect(seriesKeyFor('S08', r)).toBe('S08');
    expect(seriesKeyFor('S09', r)).toBe(OTHER_SERIES_KEY);
  });

  it('AC-RPT-02.3: có từ 8 NCC trở xuống thì không có chuỗi "Khác"', () => {
    const r = topSeries(ten.slice(0, 8));
    expect(r.kept).toHaveLength(8);
    expect(r.others).toEqual([]);
    expect(r.otherTotal).toBeNull();
    expect(topSeries([])).toEqual({ kept: [], others: [], otherTotal: null });
  });

  it('BR-77: tổng là tổng cả khoảng — cùng khóa ở nhiều kỳ được cộng trước khi xếp', () => {
    const r = topSeries([{ key: 'B', total: 3 }, { key: 'A', total: 2 }, { key: 'A', total: 2 }, { key: 'C', total: 1 }], 2);
    expect(r).toEqual({ kept: ['A', 'B'], others: ['C'], otherTotal: 1 });
  });
});

describe('summarizeChart: tóm tắt cho văn bản thay thế (AC-RPT-00.9)', () => {
  const periods = [{ key: 'T1' }, { key: 'T2' }, { key: 'T3' }];

  it('AC-RPT-00.9: kỳ có tổng mọi chuỗi lớn nhất (AC-RPT-01.2: T1 24.000 > T2 14.500), giá trị đó và tổng cả khoảng', () => {
    const points = [
      { period: 'T1', series: 'ncc', value: 19_500 },
      { period: 'T1', series: 'noi-bo', value: 4_500 },
      { period: 'T2', series: 'ncc', value: 12_000 },
      { period: 'T2', series: 'noi-bo', value: 2_500 },
    ];
    expect(summarizeChart(periods, points)).toEqual({ maxPeriod: 'T1', maxValue: 24_000, total: 38_500 });
  });

  it('AC-RPT-00.9: bằng nhau lấy kỳ sớm hơn; không có điểm → null, tổng 0', () => {
    expect(summarizeChart(periods, [{ period: 'T3', series: 'a', value: 5 }, { period: 'T2', series: 'a', value: 5 }])).toEqual({ maxPeriod: 'T2', maxValue: 5, total: 10 });
    expect(summarizeChart(periods, [])).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
  });
});
