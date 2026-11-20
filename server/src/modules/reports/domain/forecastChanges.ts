// Domain R4 "Biến động dự báo" (M15 mục 3, US-RPT-04, BR-79; ngoại lệ non-goal Q-125). Hàm thuần: nhận dòng dự báo của MỘT tháng, lựa chọn
// file chốt và các (nhà máy, phiên bản) có file, do `usp_Report_ForecastChanges` trả thô, rồi dựng: dòng (phiên bản, nhà máy, nguyên liệu)
// với chênh so bản trước và so bản đầu (kg, %), nhãn "đang dùng" (chọn bằng `pickForecastVersion` của BR-55, dùng lại, không chép) và khối chart
// (trục ngang là ngày lập phiên bản, mỗi nhà máy một đường). SP không tính, giao diện không tính (G3, AC-RPT-00.10); "hôm nay" không có ở đây.
//
// Quy ước (BR-79): "bản trước" và "bản đầu" là phiên bản liền trước và đầu tiên CỦA CHÍNH NHÀ MÁY (file riêng của một nhà máy, BR-56, không
// tạo phiên bản cho nhà máy khác). Nhà máy có file ở phiên bản nhưng nguyên liệu không có dòng → dòng "không có dự báo" (qty null, chênh null),
// không lấy số của phiên bản khác. Chênh = số này − số bản so sánh; % = chênh ÷ số bản so sánh × 100, 1 chữ số lẻ; null khi một trong hai số
// vắng hoặc bản so sánh bằng 0.
import { pickForecastVersion, type ForecastSelectionRaw, type ForecastSource, type ForecastVersionRef } from '../../position/domain/forecastSelection.js';
import { summarizeChart, type ReportChart, type ReportPoint, type ReportSeries } from './reportChart.js';
import type { ReportPeriod } from './reportPeriod.js';

/** Một dòng dự báo thô (tập 2 của SP). Ngày dạng YYYY-MM-DD. */
export interface ForecastLine {
  versionDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  forecastQtyKg: number;
}

export interface ForecastChangesInput {
  /** Ngày 1 của tháng đang xem (YYYY-MM-01). */
  periodMonth: string;
  /** Ngày chốt C; null khi chưa nạp gì. */
  snapshotDate: string | null;
  lines: ForecastLine[];
  /** Lựa chọn file chốt của tháng (tập 3). */
  selections: ForecastSelectionRaw[];
  /** (Nhà máy, phiên bản) có file trong tháng, không lọc nguyên liệu (tập 4). */
  versions: ForecastVersionRef[];
}

/** Một dòng bảng: (phiên bản, nhà máy, nguyên liệu) (AC-RPT-04.1). */
export interface ForecastChangeRow {
  versionDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** null = nhà máy có file ở phiên bản này nhưng nguyên liệu không có dòng ("không có dự báo", BR-79). */
  forecastQtyKg: number | null;
  /** Phiên bản liền trước của nhà máy; null ở phiên bản đầu. */
  prevVersionDate: string | null;
  diffPrevKg: number | null;
  diffPrevPct: number | null;
  /** Phiên bản đầu của nhà máy (null ở chính phiên bản đầu). */
  firstVersionDate: string | null;
  diffFirstKg: number | null;
  diffFirstPct: number | null;
  /** Phiên bản đang dùng của nhà máy tại C (BR-55); null = không phải bản đang dùng hoặc tháng khác tháng của C (AC-RPT-04.4). */
  inUse: ForecastSource | null;
  /** Khác bản liền trước (số khác, hoặc có/không có dòng khác nhau); phiên bản đầu luôn false. Dùng cho "chỉ dòng có thay đổi". */
  changed: boolean;
}

export interface ForecastChangesReport {
  chart: ReportChart;
  rows: ForecastChangeRow[];
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** 1 chữ số lẻ, làm tròn nửa ra xa số 0 (−25 → −25.0; 20 → 20.0). Không dùng Math.round trực tiếp vì Math.round(-2.5) = -2. */
export function round1(x: number): number {
  const r = Math.round(Math.abs(x) * 10) / 10;
  return x < 0 ? -r : r;
}

function diff(value: number | null, base: number | null): { kg: number | null; pct: number | null } {
  if (value === null || base === null) return { kg: null, pct: null };
  const kg = value - base;
  return { kg, pct: base === 0 ? null : round1((kg / base) * 100) };
}

const pairKey = (factoryId: number, materialId: number) => `${factoryId}:${materialId}`;

export function buildForecastChangesReport(input: ForecastChangesInput): ForecastChangesReport {
  const { periodMonth, snapshotDate, lines, selections, versions } = input;

  // Phiên bản của từng nhà máy: từ tập (4) hợp các dòng (phòng khi tập 4 thiếu), tăng dần.
  const factoryVersions = new Map<number, string[]>();
  const addVersion = (factoryId: number, versionDate: string) => {
    const list = factoryVersions.get(factoryId) ?? [];
    if (!list.includes(versionDate)) list.push(versionDate);
    factoryVersions.set(factoryId, list);
  };
  for (const v of versions) addVersion(v.factoryId, v.versionDate);
  for (const l of lines) addVersion(l.factoryId, l.versionDate);
  for (const list of factoryVersions.values()) list.sort(cmp);

  // Cặp (nhà máy, nguyên liệu) có ít nhất một dòng; mỗi cặp một bảng số theo phiên bản.
  const pairs = new Map<string, { line: ForecastLine; qty: Map<string, number> }>();
  for (const l of lines) {
    const key = pairKey(l.factoryId, l.materialId);
    const pair = pairs.get(key) ?? { line: l, qty: new Map<string, number>() };
    pair.qty.set(l.versionDate, l.forecastQtyKg);
    pairs.set(key, pair);
  }

  // Nhãn "đang dùng" chỉ khi tháng đang xem là tháng của C (AC-RPT-04.4).
  const sameMonthAsC = snapshotDate !== null && snapshotDate.slice(0, 7) === periodMonth.slice(0, 7);
  const picks = new Map<number, { versionDate: string; source: ForecastSource } | null>();
  if (sameMonthAsC) for (const factoryId of factoryVersions.keys()) picks.set(factoryId, pickForecastVersion(factoryId, snapshotDate, versions, selections));

  const rows: ForecastChangeRow[] = [];
  for (const { line, qty } of pairs.values()) {
    const list = factoryVersions.get(line.factoryId) ?? [];
    const first = qty.get(list[0]) ?? null;
    list.forEach((versionDate, i) => {
      const value = qty.get(versionDate) ?? null;
      const prevDate = i > 0 ? list[i - 1] : null;
      const prev = prevDate === null ? null : (qty.get(prevDate) ?? null);
      const dPrev = prevDate === null ? { kg: null, pct: null } : diff(value, prev);
      const dFirst = i > 0 ? diff(value, first) : { kg: null, pct: null };
      const pick = picks.get(line.factoryId);
      rows.push({
        versionDate,
        factoryId: line.factoryId,
        factoryCode: line.factoryCode,
        factoryName: line.factoryName,
        materialId: line.materialId,
        materialCode: line.materialCode,
        materialName: line.materialName,
        forecastQtyKg: value,
        prevVersionDate: prevDate,
        diffPrevKg: dPrev.kg,
        diffPrevPct: dPrev.pct,
        firstVersionDate: i > 0 ? list[0] : null,
        diffFirstKg: dFirst.kg,
        diffFirstPct: dFirst.pct,
        inUse: pick && pick.versionDate === versionDate ? pick.source : null,
        changed: prevDate !== null && value !== prev,
      });
    });
  }
  rows.sort((a, b) => cmp(a.versionDate, b.versionDate) || cmp(a.factoryCode, b.factoryCode) || cmp(a.materialCode, b.materialCode));

  return { chart: buildChart(rows), rows };
}

/** Trục ngang là ngày lập phiên bản; mỗi nhà máy một đường (tổng các nguyên liệu đang lọc). Nhà máy không có số ở phiên bản → không có điểm. */
function buildChart(rows: readonly ForecastChangeRow[]): ReportChart {
  const dates = [...new Set(rows.map((r) => r.versionDate))].sort(cmp);
  const periods: ReportPeriod[] = dates.map((d) => ({
    key: d,
    label: `${ddmm(d)}/${d.slice(0, 4)}`,
    shortLabel: ddmm(d),
    start: d,
    end: d,
    partial: false,
  }));
  const factories = new Map<number, string>();
  const sums = new Map<string, number>();
  for (const r of rows) {
    if (r.forecastQtyKg === null) continue;
    factories.set(r.factoryId, r.factoryCode);
    const key = `${r.factoryCode}|${r.versionDate}`;
    sums.set(key, (sums.get(key) ?? 0) + r.forecastQtyKg);
  }
  const series: ReportSeries[] = [...new Set(factories.values())].sort(cmp).map((code) => ({ key: code, label: code }));
  const points: ReportPoint[] = [];
  for (const [key, value] of sums) {
    const [code, period] = key.split('|');
    points.push({ period, series: code, value });
  }
  points.sort((a, b) => cmp(a.period, b.period) || cmp(a.series, b.series));
  return { periods, series, points, summary: summarizeChart(periods, points) };
}

/** AC-RPT-04.5 "chỉ dòng có thay đổi". */
export function filterForecastRows(rows: readonly ForecastChangeRow[], opts: { changedOnly?: boolean }): ForecastChangeRow[] {
  return opts.changedOnly ? rows.filter((r) => r.changed) : [...rows];
}

export const FORECAST_SORT_COLUMNS = [
  'version',
  'factoryCode',
  'materialCode',
  'materialName',
  'forecastQtyKg',
  'diffPrevKg',
  'diffPrevPct',
  'diffFirstKg',
  'diffFirstPct',
] as const;
export type ForecastSortColumn = (typeof FORECAST_SORT_COLUMNS)[number];

/** Sắp xếp theo cột (AC-RPT-04.5: mọi cột); ô trống xếp như nhỏ nhất; bằng nhau giữ thứ tự mặc định (phiên bản ↑, nhà máy, NL). */
export function sortForecastRows(rows: readonly ForecastChangeRow[], column: ForecastSortColumn | undefined, order: 'asc' | 'desc'): ForecastChangeRow[] {
  if (!column) return [...rows];
  const value = (r: ForecastChangeRow): string | number => {
    if (column === 'version') return r.versionDate;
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
