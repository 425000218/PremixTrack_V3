// AC-POS-01.69 → .71 (chủ dự án duyệt 27/11/2026): Ngưỡng % so với nhịp (BR-37, chép test của bản FE `usageVsForecast.test.ts`),
// hàng tổng của bảng Vị thế (đáp án tính tay), sắp xếp mặc định theo nhà máy rồi mã NL.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculatePosition, NO_SUPPLY, type PositionInput } from '../../src/modules/position/domain/calculatePosition.js';
import { summarizePositions, type SummarizableRow } from '../../src/modules/position/domain/positionSummary.js';
import { daysInMonth, usageVsForecast } from '../../src/modules/position/domain/usageVsForecast.js';
import type { SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { sortRows } from '../../src/modules/position/services/position-query.js';
import type { PositionRow } from '../../src/modules/position/services/position-row.js';

const C = '2026-10-10'; // nhịp 10/31 = 32,3%

describe('AC-POS-01.69: usageVsForecast (BR-37, chép từ bản FE)', () => {
  it('ba cặp mẫu ngày chốt 10/10/2026', () => {
    expect(usageVsForecast(20155, 47588, C)).toEqual({ pct: 42.4, pacePct: 32.3, status: 'ABOVE' });
    expect(usageVsForecast(2715, 8986, C)).toEqual({ pct: 30.2, pacePct: 32.3, status: 'ON_PACE' });
    expect(usageVsForecast(196, 1019, C)).toEqual({ pct: 19.2, pacePct: 32.3, status: 'BELOW' });
  });

  it('thiếu MTD hoặc nhu cầu tháng null / ≤ 0 → không có Ngưỡng %; nhịp vẫn trả về', () => {
    expect(usageVsForecast(null, 47588, C)).toEqual({ pct: null, pacePct: 32.3, status: null });
    expect(usageVsForecast(100, 0, C)).toEqual({ pct: null, pacePct: 32.3, status: null });
    expect(usageVsForecast(100, -5, C), 'bản 3: khớp usageProgressPct (BR-54), nhu cầu âm cũng trống').toEqual({ pct: null, pacePct: 32.3, status: null });
    expect(usageVsForecast(100, null, C)).toEqual({ pct: null, pacePct: 32.3, status: null });
  });

  it('MTD 0 có nhu cầu → 0%, dưới nhịp', () => {
    expect(usageVsForecast(0, 1000, C)).toEqual({ pct: 0, pacePct: 32.3, status: 'BELOW' });
  });

  it('biên: chênh đúng +10 và −10 điểm → ON_PACE; vượt 0,1 điểm → ABOVE / BELOW', () => {
    const end = '2026-10-31'; // nhịp 100%
    expect(usageVsForecast(110, 100, end)).toEqual({ pct: 110, pacePct: 100, status: 'ON_PACE' });
    expect(usageVsForecast(90, 100, end)).toEqual({ pct: 90, pacePct: 100, status: 'ON_PACE' });
    expect(usageVsForecast(1101, 1000, end).status).toBe('ABOVE');
    expect(usageVsForecast(899, 1000, end).status).toBe('BELOW');
    expect(usageVsForecast(600, 1000, '2026-11-15')).toEqual({ pct: 60, pacePct: 50, status: 'ON_PACE' });
    expect(usageVsForecast(400, 1000, '2026-11-15')).toEqual({ pct: 40, pacePct: 50, status: 'ON_PACE' });
  });

  it('nhịp theo ngày lịch của C: cuối tháng 100%, tháng 2 thường và nhuận, ngày 1', () => {
    expect(usageVsForecast(1, 1, '2026-10-31').pacePct).toBe(100);
    expect(usageVsForecast(1, 1, '2027-02-28').pacePct).toBe(100);
    expect(usageVsForecast(1, 1, '2028-02-28').pacePct).toBe(96.6); // 28/29
    expect(usageVsForecast(1, 1, '2026-10-01').pacePct).toBe(3.2); // 1/31
    expect(usageVsForecast(1, 1, '2026-11-25').pacePct).toBe(83.3); // 25/30, ngày chốt production 27/11/2026
    expect([daysInMonth('2027-02-01'), daysInMonth('2028-02-10'), daysInMonth('2026-04-30'), daysInMonth('2026-12-31')]).toEqual([28, 29, 30, 31]);
  });

  it('Ngưỡng % của calculatePosition (BR-54) trùng pct của usageVsForecast; mẫu số là số sửa tay khi có', () => {
    const config: SystemConfig = {
      standardMonthDays: 28, criticalDays: 7, warningDays: 15, overstockDays: 75, overstockDaysLowUsage: 90, lowUsageKgPerMonth: 1000,
      minActiveDays: 3, actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT', deliveryDays: 7, bulkDeliveryKg: 30000,
    };
    const input = (over: Partial<PositionInput> = {}): PositionInput => ({
      snapshotDate: C, today: '2026-10-12', sohKg: 2800, forecastMonthKg: 2800, forecastVersionDate: null, demandOverride: null,
      usage: { mtdUsageKg: 1000, activeDays: 5 }, config, override: null, supply: NO_SUPPLY, ...over,
    });
    const a = calculatePosition(input());
    expect([a.usageProgressPct, usageVsForecast(a.mtdUsageKg, a.demandMonthKg, C).status]).toEqual([35.7, 'ON_PACE']);
    const b = calculatePosition(input({ demandOverride: { demandKg: 2000, effectiveDate: '2026-10-01' } as PositionInput['demandOverride'] }));
    expect([b.demandMonthKg, b.usageProgressPct, usageVsForecast(b.mtdUsageKg, b.demandMonthKg, C).status]).toEqual([2000, 50, 'ABOVE']);
  });
});

const row = (over: Partial<SummarizableRow>): SummarizableRow => ({
  sohKg: 0, blockedKg: 0, availableKg: 0, prevMonthUsageKg: null, mtdUsageKg: null, forecastMonthKg: null, demandMonthKg: null,
  dailyKgExact: 0, actualDailyKg: 0, stdDailyKg: null, inTransitKg: 0, delivery7dKg: 0, poPendingKg: 0, orderByDate: null, needByDate: null, ...over,
});

describe('AC-POS-01.70: summarizePositions, đáp án tính tay', () => {
  // Ngày chốt 25/11/2026 → nhịp 25/30 = 83,3%.
  const A = row({ sohKg: 1000, blockedKg: 100, availableKg: 900, prevMonthUsageKg: 600, mtdUsageKg: 500, forecastMonthKg: 600, demandMonthKg: 600,
    dailyKgExact: 20, actualDailyKg: 18, stdDailyKg: 21.43, inTransitKg: 50, delivery7dKg: 30, poPendingKg: 200, orderByDate: '2026-12-01', needByDate: '2026-12-05' });
  const B = row({ sohKg: 300, availableKg: 300, mtdUsageKg: 100, forecastMonthKg: 400, demandMonthKg: 400, dailyKgExact: 10, actualDailyKg: 5, stdDailyKg: 14.29, orderByDate: '2026-11-28' });
  const NO_DEMAND = row({ sohKg: 50, availableKg: 50 }); // không MTD, không dự báo, tiêu hao/ngày 0

  it('cộng cột kg trên mọi dòng; tỷ lệ, DOI tính lại từ tổng (không trung bình các dòng)', () => {
    expect(summarizePositions([A, B, NO_DEMAND], '2026-11-25')).toEqual({
      rowCount: 3,
      sohKg: 1350, blockedKg: 100, availableKg: 1250, prevMonthUsageKg: 600, mtdUsageKg: 600, forecastMonthKg: 1000, demandMonthKg: 1000,
      dailyKg: 30, actualDailyKg: 23, stdDailyKg: 35.72, inTransitKg: 50, delivery7dKg: 30, poPendingKg: 200,
      // (500 + 100) ÷ (600 + 400) = 60,0%; trung bình hai dòng (83,3% và 25%) sẽ ra 54,2% — sai
      usagePct: 60, pacePct: 83.3, usagePaceStatus: 'BELOW',
      // DOI chỉ trên dòng có tiêu hao/ngày: (900 + 300) ÷ (20 + 10) = 40; 25/11 + 40 ngày = 04/01/2027. 50 kg của dòng NO_DEMAND không cộng vào.
      doi: 40, stockoutDate: '2027-01-04',
      coverDoi: 48.3, // (1200 + 50 + 200) ÷ 30 = 48,33
      coverStockoutDate: '2027-01-12', // AC-POS-01.75: 25/11 + 48 ngày (phần nguyên của 48,33) = 12/01/2027
      earliestOrderByDate: '2026-11-28', earliestNeedByDate: '2026-12-05',
    });
  });

  it('Ngưỡng % gộp vượt nhịp quá 10 điểm → ABOVE; đúng +10 → ON_PACE', () => {
    const hot = row({ mtdUsageKg: 900, demandMonthKg: 1000 });
    expect(summarizePositions([hot], '2026-11-10').usagePaceStatus, '90% so nhịp 33,3%').toBe('ABOVE');
    expect(summarizePositions([row({ mtdUsageKg: 600, demandMonthKg: 1000 })], '2026-11-15').usagePaceStatus, '60% so nhịp 50%').toBe('ON_PACE');
    // dòng có MTD nhưng không có nhu cầu không làm phồng tử số
    expect(summarizePositions([hot, row({ mtdUsageKg: 5000 })], '2026-11-10').usagePct).toBe(90);
  });

  it('không dòng nào (lọc ra rỗng) → tổng 0, tỷ lệ, DOI, mốc rỗng; nhịp vẫn có', () => {
    expect(summarizePositions([], '2026-11-25')).toMatchObject({ rowCount: 0, sohKg: 0, usagePct: null, pacePct: 83.3, usagePaceStatus: null, doi: null, stockoutDate: null, coverDoi: null, coverStockoutDate: null, earliestOrderByDate: null });
  });
});

describe('AC-POS-01.71: sắp theo nhà máy, cùng nhà máy theo mã NL', () => {
  it('khóa factoryCode: nhà máy rồi mã NL (không xếp mức nặng lên trước trong cùng nhà máy)', () => {
    const r = (factoryCode: string, materialCode: string, level: PositionRow['level']) => ({ factoryCode, materialCode, level }) as unknown as PositionRow;
    const sorted = sortRows([r('BD1', '100', 'BALANCED'), r('BD', '300', 'CRITICAL'), r('BD', '100', 'BALANCED'), r('BD', '200', 'WARNING')], 'factoryCode', 'asc');
    expect(sorted.map((x) => `${x.factoryCode}-${x.materialCode}`)).toEqual(['BD-100', 'BD-200', 'BD-300', 'BD1-100']);
  });
});

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');

describe('AC-POS-01.69, .70, .71: giao diện Vị thế (kiểm tĩnh)', () => {
  it('Ngưỡng % chỉ tô đỏ ▲ khi server trả ABOVE; ô nhịp chuẩn lấy pacePct của server', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain("const above = paceStatus === 'ABOVE';");
    expect(ui).toContain("above ? 'font-semibold text-mc-critical-fg' : 'text-fg-muted'");
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('paceStatus={r.usagePaceStatus}');
    expect(page).toContain('value={`${doi(totals.pacePct)}%`}');
    // Một hàng 7 thẻ (sửa 01/12/2026, AC-POS-01.82): cột rộng theo nội dung thay cho 7 cột đều `xl:grid-cols-7` (nhãn bị xuống dòng ở 1280 px).
    expect(read('ui/LevelStrip.tsx')).toContain('@min-[940px]:grid-cols-[repeat(7,minmax(0,auto))]');
  });

  it('hàng tổng: DataTable vẽ hàng TRÊN hàng tiêu đề (như row 16 Excel, chủ dự án 27/11/2026), dính mép trên, tiêu đề dính ngay dưới; số lấy từ GET /position/summary, không tự cộng ở giao diện (G3)', () => {
    const table = read('ui/DataTable.tsx');
    expect(table).toContain('<tr ref={sumRowRef} data-summary-row aria-label={props.summaryLabel}>');
    expect(table).toContain('style={{ ...pin.style, top: 0 }}');
    expect(table).toContain('style={hasSummary ? { ...pin.style, top: sumRowH } : pin.style}');
    expect(table.indexOf('data-summary-row'), 'hàng tổng đứng trước hàng tiêu đề trong thead').toBeLessThan(table.indexOf('aria-sort={active'));
    expect(table).toContain('new ResizeObserver(measure)');
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('getPositionSummary(totalsQuery, controller.signal)');
    expect(page, 'đổi trang, sắp xếp không tải lại hàng tổng').toContain('toQueryString({ ...DEFAULT_TABLE_QUERY, search: query.search }, { ...filters })');
    expect(page).toContain('summaryLabel={p.summary.label}');
    expect(page, 'không cộng các dòng ở giao diện').not.toMatch(/rows\.(reduce|filter)\(/);
    expect(read('position/positionApi.ts')).toContain('/position/summary?');
  });

  it('mặc định sắp theo nhà máy ở cả giao diện và server', () => {
    expect(read('position/PositionPage.tsx')).toContain("useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'factoryCode' })");
    const svc = readFileSync(path.resolve(__dirname, '../../src/modules/position/services/list-position.service.ts'), 'utf8');
    expect(svc).toContain("?? 'factoryCode'");
  });
});
