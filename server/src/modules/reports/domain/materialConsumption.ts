// Domain R3 "Tiêu hao" (M15 mục 3, US-RPT-03, BR-78). Hàm thuần: nhận dòng Movement MTD, dự báo và lựa chọn file chốt thô do SP trả về,
// rồi (1) tách tiêu hao từng ngày bằng `dailyMovement` (BR-15a, dùng lại từ position/domain, không chép), (2) chọn dự báo bằng
// `selectForecast` (BR-55, cũng dùng lại), (3) gom kỳ, đếm ngày chạy máy, tính % dự báo bằng `usageProgressPct` (BR-54, "như BR-37").
// SP không tính, giao diện không tính (G3, AC-RPT-00.10). "Hôm nay" không có ở đây: ngày chốt C là tham số.
import { dailyMovement, type MtdSnapshot } from '../../position/domain/dailyMovement.js';
import { selectForecast, type ForecastRowRaw, type ForecastSelectionRaw, type ForecastVersionRef } from '../../position/domain/forecastSelection.js';
import { usageProgressPct } from '../../position/domain/calculatePosition.js';
import { summarizeChart, type ReportChart, type ReportPoint, type ReportSeries } from './reportChart.js';
import { buildPeriods, inRange, periodKeyOf, previousMonth, type ReportRange } from './reportPeriod.js';

/** Một dòng Movement thô (usp_Report_MaterialConsumption tập 2): Wip Issue MTD của một ngày chốt; ngày dạng YYYY-MM-DD. */
export interface ConsumptionMovement {
  snapshotDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  wipIssueQtyKg: number;
}

/** Một dòng dự báo thô (tập 3): `periodMonth` là ngày 1 của tháng (YYYY-MM-DD). */
export interface ConsumptionForecastLine {
  periodMonth: string;
  versionDate: string;
  factoryId: number;
  materialId: number;
  forecastQtyKg: number;
}

/** Một dòng lựa chọn file chốt thô (tập 4). `versionDate` null = "về mặc định" (BR-55). */
export interface ConsumptionForecastSelection {
  selectionId: number;
  periodMonth: string;
  factoryId: number;
  versionDate: string | null;
  effectiveDate: string;
}

/** Một dòng bảng: (kỳ, nhà máy, nguyên liệu) (AC-RPT-03.1). */
export interface ConsumptionRow {
  periodKey: string;
  periodLabel: string;
  partial: boolean;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  /** Tiêu hao kỳ = tổng tiêu hao ngày trong kỳ (kg). */
  consumedQtyKg: number;
  /** Số ngày có tiêu hao ngày > 0 (như BR-06). */
  runDays: number;
  /** MTD tại ngày chốt cuối cùng của kỳ (trong khoảng). */
  mtdQtyKg: number;
  /** Dự báo tháng chứa ngày chốt cuối kỳ (BR-55); null khi không có hoặc bằng 0 (AC-RPT-03.5). */
  forecastQtyKg: number | null;
  /** MTD cuối kỳ ÷ dự báo × 100, 1 chữ số lẻ; null khi không có dự báo. */
  forecastPercent: number | null;
  /** Kỳ có ngày chốt "gộp" (ngày chốt đầu tiên của tháng nhưng không phải ngày 1, BR-78). */
  merged: boolean;
  /** Ngày 1 của tháng bị gộp (YYYY-MM-DD) của ngày gộp sớm nhất trong kỳ; null khi không gộp. */
  mergedFrom: string | null;
}

export interface MaterialConsumptionReport {
  chart: ReportChart;
  rows: ConsumptionRow[];
}

/** Mặc định (Q-128, AC-RPT-03.6): từ ngày 1 của tháng trước tháng chứa C đến C, kỳ tuần. */
export function defaultConsumptionRange(snapshotDate: string): ReportRange {
  return { from: `${previousMonth(snapshotDate)}-01`, to: snapshotDate, granularity: 'week' };
}

/** Nhãn đường dự báo của kỳ tháng (AC-RPT-03.3). */
export const FORECAST_SERIES_SUFFIX = 'Dự báo tháng';

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const month = (iso: string) => iso.slice(0, 7);
const snap = (r: ConsumptionMovement): MtdSnapshot => ({
  snapshotDate: r.snapshotDate,
  mtd: { receive: 0, wipIssue: r.wipIssueQtyKg, transferIn: 0, transferOut: 0, adjust: 0 },
});

interface DayUsage {
  date: string;
  usage: number;
  mtd: number;
  merged: boolean;
}

/**
 * Tiêu hao từng ngày của MỘT cặp (nhà máy, nguyên liệu) trong khoảng (AC-RPT-03.2, .4). `rows` đã sắp theo ngày tăng dần và có thể
 * mở đầu bằng dòng ngày chốt liền trước `from` cùng tháng: dòng đó chỉ để trừ, không hiện (AC-RPT-03.4: 19/10 không hiện khi khoảng từ 20/10).
 * Ngày không có ngày chốt trước cùng tháng lấy nguyên MTD (`dailyMovement` basis MTD); là "gộp" khi ngày đó không phải ngày 1 (BR-78).
 */
function dailyUsage(rows: readonly ConsumptionMovement[], range: ReportRange): DayUsage[] {
  const out: DayUsage[] = [];
  rows.forEach((row, i) => {
    if (!inRange(row.snapshotDate, range)) return;
    const d = dailyMovement(snap(row), i > 0 ? snap(rows[i - 1]) : null);
    out.push({ date: row.snapshotDate, usage: d.flows.wipIssue, mtd: row.wipIssueQtyKg, merged: d.basis === 'MTD' && !row.snapshotDate.endsWith('-01') });
  });
  return out;
}

/**
 * Gom Movement trong khoảng thành bảng và biểu đồ (AC-RPT-03.1 → .5).
 * `snapshotDate` là ngày chốt mới nhất C (chặn trên của ngày chốt dùng để chọn dự báo tháng, BR-78); null = chưa nạp ngày nào.
 */
export function buildMaterialConsumptionReport(
  movements: readonly ConsumptionMovement[],
  forecasts: readonly ConsumptionForecastLine[],
  selections: readonly ConsumptionForecastSelection[],
  range: ReportRange,
  snapshotDate: string | null,
): MaterialConsumptionReport {
  const periods = buildPeriods(range);
  const periodByKey = new Map(periods.map((p) => [p.key, p]));

  // C_M của tháng M = ngày chốt lớn nhất của tháng M có Movement (trong dữ liệu đã nạp cho khoảng), không quá C (BR-78).
  const lastDateOfMonth = new Map<string, string>();
  for (const m of movements) {
    if (snapshotDate !== null && m.snapshotDate > snapshotDate) continue;
    const key = month(m.snapshotDate);
    const cur = lastDateOfMonth.get(key);
    if (cur === undefined || m.snapshotDate > cur) lastDateOfMonth.set(key, m.snapshotDate);
  }

  const forecastCache = new Map<string, number | null>();
  const forecastOf = (monthKey: string, factoryId: number, materialId: number): number | null => {
    const key = `${monthKey}|${factoryId}|${materialId}`;
    if (forecastCache.has(key)) return forecastCache.get(key) ?? null;
    const asOf = lastDateOfMonth.get(monthKey);
    let qty: number | null = null;
    if (asOf !== undefined) {
      const lines = forecasts.filter((f) => month(f.periodMonth) === monthKey);
      const versions: ForecastVersionRef[] = lines.map((f) => ({ factoryId: f.factoryId, versionDate: f.versionDate }));
      const rows: ForecastRowRaw[] = lines.map((f) => ({ factoryId: f.factoryId, materialId: f.materialId, versionDate: f.versionDate, qtyKg: f.forecastQtyKg }));
      const sel: ForecastSelectionRaw[] = selections
        .filter((s) => month(s.periodMonth) === monthKey)
        .map((s) => ({ selectionId: s.selectionId, factoryId: s.factoryId, versionDate: s.versionDate, effectiveDate: s.effectiveDate }));
      const picked = selectForecast(factoryId, materialId, asOf, versions, rows, sel).qtyKg;
      qty = picked !== null && picked > 0 ? picked : null;
    }
    forecastCache.set(key, qty);
    return qty;
  };

  // Theo cặp (nhà máy, nguyên liệu), ngày tăng dần.
  const byPair = new Map<string, ConsumptionMovement[]>();
  for (const m of movements) {
    const key = `${m.factoryId}|${m.materialId}`;
    const list = byPair.get(key);
    if (list) list.push(m);
    else byPair.set(key, [m]);
  }

  const rows: ConsumptionRow[] = [];
  for (const list of byPair.values()) {
    list.sort((a, b) => cmp(a.snapshotDate, b.snapshotDate));
    const head = list[0];
    const byPeriod = new Map<string, DayUsage[]>();
    for (const day of dailyUsage(list, range)) {
      const key = periodKeyOf(day.date, range.granularity);
      const bucket = byPeriod.get(key);
      if (bucket) bucket.push(day);
      else byPeriod.set(key, [day]);
    }
    for (const [periodKey, days] of byPeriod) {
      const period = periodByKey.get(periodKey);
      if (!period) continue;
      const last = days[days.length - 1];
      const forecastQtyKg = forecastOf(month(last.date), head.factoryId, head.materialId);
      const mergedDays = days.filter((d) => d.merged);
      rows.push({
        periodKey,
        periodLabel: period.label,
        partial: period.partial,
        factoryId: head.factoryId,
        factoryCode: head.factoryCode,
        factoryName: head.factoryName,
        materialId: head.materialId,
        materialCode: head.materialCode,
        materialName: head.materialName,
        category: head.category,
        materialGroup: head.materialGroup,
        consumedQtyKg: days.reduce((t, d) => t + d.usage, 0),
        runDays: days.filter((d) => d.usage > 0).length,
        mtdQtyKg: last.mtd,
        forecastQtyKg,
        forecastPercent: usageProgressPct(last.mtd, forecastQtyKg),
        merged: mergedDays.length > 0,
        mergedFrom: mergedDays.length > 0 ? `${month(mergedDays[0].date)}-01` : null,
      });
    }
  }
  rows.sort((a, b) => cmp(a.periodKey, b.periodKey) || cmp(a.factoryCode, b.factoryCode) || cmp(a.materialCode, b.materialCode));

  return { chart: buildChart(rows, periods, range), rows };
}

/** Biểu đồ đường: mỗi nhà máy một đường (tổng các nguyên liệu đang lọc); kỳ tháng thêm đường nét đứt "Dự báo tháng" mỗi nhà máy (AC-RPT-03.1, .3). */
function buildChart(rows: readonly ConsumptionRow[], periods: ReturnType<typeof buildPeriods>, range: ReportRange): ReportChart {
  const factories = new Map<string, string>();
  for (const r of rows) factories.set(r.factoryCode, r.factoryName ?? r.factoryCode);
  const codes = [...factories.keys()].sort(cmp);
  const series: ReportSeries[] = codes.map((code) => ({ key: code, label: code }));
  const withForecast = range.granularity === 'month';
  if (withForecast) for (const code of codes) series.push({ key: `${code}:forecast`, label: `${code} · ${FORECAST_SERIES_SUFFIX}`, dashed: true });

  const consumed = new Map<string, number>();
  const forecast = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.periodKey}|${r.factoryCode}`;
    consumed.set(key, (consumed.get(key) ?? 0) + r.consumedQtyKg);
    if (withForecast && r.forecastQtyKg !== null) forecast.set(key, (forecast.get(key) ?? 0) + r.forecastQtyKg);
  }
  const usagePoints: ReportPoint[] = [];
  const forecastPoints: ReportPoint[] = [];
  for (const p of periods) {
    for (const code of codes) {
      const c = consumed.get(`${p.key}|${code}`);
      if (c !== undefined) usagePoints.push({ period: p.key, series: code, value: c });
      const f = forecast.get(`${p.key}|${code}`);
      if (f !== undefined) forecastPoints.push({ period: p.key, series: `${code}:forecast`, value: f });
    }
  }
  // Tóm tắt chỉ tính tiêu hao thật; đường dự báo không cộng vào tổng.
  return { periods, series, points: [...usagePoints, ...forecastPoints], summary: summarizeChart(periods, usagePoints) };
}

export const CONSUMPTION_SORT_COLUMNS = [
  'period',
  'factoryCode',
  'materialCode',
  'materialName',
  'consumedQtyKg',
  'runDays',
  'mtdQtyKg',
  'forecastQtyKg',
  'forecastPercent',
] as const;
export type ConsumptionSortColumn = (typeof CONSUMPTION_SORT_COLUMNS)[number];

/** Sắp xếp theo cột (AC-RPT-03.6: mọi cột); dòng không có dự báo xếp như nhỏ nhất; bằng nhau giữ thứ tự mặc định (kỳ ↑, nhà máy, NL). */
export function sortConsumptionRows(rows: readonly ConsumptionRow[], column: ConsumptionSortColumn | undefined, order: 'asc' | 'desc'): ConsumptionRow[] {
  if (!column) return [...rows];
  const value = (r: ConsumptionRow): string | number => {
    if (column === 'period') return r.periodKey;
    const v = r[column];
    return v === null ? Number.NEGATIVE_INFINITY : v;
  };
  const sign = order === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return sign * (typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : cmp(String(x), String(y)));
  });
}
