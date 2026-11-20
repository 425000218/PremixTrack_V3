// Domain R5 "Theo dõi PO" (M15 mục 3, US-RPT-05, BR-19c, BR-74, BR-77, BR-80). Hàm thuần: nhận dòng PO Pending bản S, tổng kế hoạch giao
// sau S và tổng còn lại theo (ngày chốt, NCC) do SP trả về; gom (PO, nhà máy, NL), tính tuổi PO và cờ trễ bằng `poAge` của vị thế (BR-19c, một nơi duy nhất),
// phần chưa có lịch = còn lại − kế hoạch sau S (không âm, BR-80), tóm tắt theo NCC, dựng biểu đồ xu hướng (nhóm "Khác", BR-77).
// SP không tính, giao diện không cộng (G3, AC-RPT-00.10). "Hôm nay" không có ở đây: ngày chốt S, mốc tuổi và ngưỡng là tham số (G9).
import { addDays } from '../../import/domain/dates.js';
import { isPoLateReceipt, oldestLateAge, poAge, type PoAgeLine } from '../../position/domain/poAge.js';
import { summarizeChart, type ReportChart, type ReportPoint, type ReportSeries } from './reportChart.js';
import { periodLabel, periodShortLabel, type ReportPeriod } from './reportPeriod.js';
import { OTHER_SERIES_KEY, seriesKeyFor, topSeries } from './topSeries.js';

/** Một dòng PO Pending bản S (usp_Report_PoTracking, tập 2). `createdDate` là cột DeliveryDate = ngày tạo PO (BR-19c). */
export interface PoLine {
  docType: string;
  poNumber: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  orderedQtyKg: number;
  receivedQtyKg: number;
  remainingQtyKg: number;
  createdDate: string | null;
}

/** Tổng kế hoạch giao có PlanDate > S theo (PO, nhà máy, NL) (tập 3). */
export interface PoPlannedAfter {
  poNumber: string;
  factoryId: number;
  materialId: number;
  plannedQtyKg: number;
}

/** Tổng còn lại của một NCC ở một ngày chốt (tập 4). */
export interface PoTrendPoint {
  snapshotDate: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  remainingQtyKg: number;
}

/** Dòng bảng chi tiết: mỗi (PO, nhà máy, NL) một dòng (AC-RPT-05.1). */
export interface PoTrackingRow {
  poNumber: string;
  docType: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Ngày tạo PO sớm nhất của các dòng gom; null = file không ghi. */
  createdDate: string | null;
  /** Tuổi PO tới mốc (BR-19c); null khi không có ngày tạo hoặc ngày tạo sau mốc. */
  ageMonths: number | null;
  ageDays: number | null;
  late: boolean;
  orderedQtyKg: number;
  receivedQtyKg: number;
  remainingQtyKg: number;
  plannedAfterKg: number;
  /** max(0, còn lại − kế hoạch sau S) (BR-80). */
  unscheduledKg: number;
  /** Kế hoạch sau S vượt phần còn lại của PO. */
  planExceedsPo: boolean;
}

/** Dòng bảng tóm tắt theo NCC (AC-RPT-05.2). */
export interface PoSupplierSummaryRow {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  poCount: number;
  remainingQtyKg: number;
  unscheduledKg: number;
  latePoCount: number;
  /** Tuổi của dòng trễ có ngày tạo sớm nhất; null = không có PO trễ. */
  oldestLateMonths: number | null;
  oldestLateDays: number | null;
}

export interface PoAgeContext {
  /** Mốc tính tuổi: S (SNAPSHOT) hoặc hôm nay (TODAY), do service chọn bằng `poAgeRefDate`. */
  refDate: string;
  lateMonths: number;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Ngày tạo sớm trước, không có ngày tạo xếp cuối (AC-RPT-05.6: tuổi xếp theo ngày tạo). */
const cmpCreated = (a: string | null, b: string | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : cmp(a, b));

/** Gom dòng PO theo (PO, nhà máy, NL), loại dòng có tổng còn lại = 0 (P4 không hiện, AC-RPT-05.2). Sắp: ngày tạo ↑ (PO cũ trước). */
export function buildPoTrackingRows(lines: readonly PoLine[], planned: readonly PoPlannedAfter[], ctx: PoAgeContext): PoTrackingRow[] {
  const plannedBy = new Map<string, number>();
  for (const p of planned) {
    const key = `${p.poNumber}|${p.factoryId}|${p.materialId}`;
    plannedBy.set(key, (plannedBy.get(key) ?? 0) + p.plannedQtyKg);
  }
  const groups = new Map<string, { head: PoLine; lines: PoLine[] }>();
  for (const l of lines) {
    const key = `${l.poNumber}|${l.factoryId}|${l.materialId}`;
    const g = groups.get(key);
    if (g) g.lines.push(l);
    else groups.set(key, { head: l, lines: [l] });
  }
  const rows: PoTrackingRow[] = [];
  for (const [key, { head, lines: group }] of groups) {
    const remainingQtyKg = group.reduce((s, l) => s + l.remainingQtyKg, 0);
    if (remainingQtyKg <= 0) continue;
    const dates = group.map((l) => l.createdDate).filter((d): d is string => d !== null);
    const createdDate = dates.length === 0 ? null : dates.reduce((a, b) => (b < a ? b : a));
    const line: PoAgeLine = { remainingKg: remainingQtyKg, createdDate };
    const age = createdDate === null ? null : poAge(createdDate, ctx.refDate);
    const plannedAfterKg = plannedBy.get(key) ?? 0;
    rows.push({
      poNumber: head.poNumber,
      docType: head.docType,
      factoryId: head.factoryId,
      factoryCode: head.factoryCode,
      factoryName: head.factoryName,
      supplierId: head.supplierId,
      supplierCode: head.supplierCode,
      supplierName: head.supplierName,
      materialId: head.materialId,
      materialCode: head.materialCode,
      materialName: head.materialName,
      createdDate,
      ageMonths: age?.months ?? null,
      ageDays: age?.days ?? null,
      late: isPoLateReceipt(line, ctx.refDate, ctx.lateMonths),
      orderedQtyKg: group.reduce((s, l) => s + l.orderedQtyKg, 0),
      receivedQtyKg: group.reduce((s, l) => s + l.receivedQtyKg, 0),
      remainingQtyKg,
      plannedAfterKg,
      unscheduledKg: Math.max(0, remainingQtyKg - plannedAfterKg),
      planExceedsPo: plannedAfterKg > remainingQtyKg,
    });
  }
  rows.sort((a, b) => cmpCreated(a.createdDate, b.createdDate) || cmp(a.poNumber, b.poNumber) || cmp(a.factoryCode, b.factoryCode) || cmp(a.materialCode, b.materialCode));
  return rows;
}

/** Bộ lọc "chỉ PO trễ", "chỉ phần chưa có lịch > 0" (AC-RPT-05.6); không bật thì giữ nguyên. */
export function filterPoRows(rows: readonly PoTrackingRow[], opts: { onlyLate?: boolean; onlyUnscheduled?: boolean }): PoTrackingRow[] {
  return rows.filter((r) => (!opts.onlyLate || r.late) && (!opts.onlyUnscheduled || r.unscheduledKg > 0));
}

/** Tóm tắt theo NCC từ dòng chi tiết (BR-80): số PO khác nhau, còn lại, chưa có lịch, số PO trễ, tuổi trễ cũ nhất. Sắp: còn lại ↓, mã NCC ↑. */
export function buildPoSupplierSummary(rows: readonly PoTrackingRow[], ctx: PoAgeContext): PoSupplierSummaryRow[] {
  const bySupplier = new Map<string, PoTrackingRow[]>();
  for (const r of rows) {
    const list = bySupplier.get(r.supplierCode);
    if (list) list.push(r);
    else bySupplier.set(r.supplierCode, [r]);
  }
  const out: PoSupplierSummaryRow[] = [];
  for (const list of bySupplier.values()) {
    const head = list[0];
    const oldest = oldestLateAge(list.map((r): PoAgeLine => ({ remainingKg: r.remainingQtyKg, createdDate: r.createdDate })), ctx.refDate, ctx.lateMonths);
    out.push({
      supplierId: head.supplierId,
      supplierCode: head.supplierCode,
      supplierName: head.supplierName,
      poCount: new Set(list.map((r) => r.poNumber)).size,
      remainingQtyKg: list.reduce((s, r) => s + r.remainingQtyKg, 0),
      unscheduledKg: list.reduce((s, r) => s + r.unscheduledKg, 0),
      latePoCount: new Set(list.filter((r) => r.late).map((r) => r.poNumber)).size,
      oldestLateMonths: oldest?.months ?? null,
      oldestLateDays: oldest?.days ?? null,
    });
  }
  out.sort((a, b) => b.remainingQtyKg - a.remainingQtyKg || cmp(a.supplierCode, b.supplierCode));
  return out;
}

/** Nhãn của chuỗi gom các NCC ngoài top 8 (BR-77). */
export const OTHER_SERIES_LABEL = 'Khác';

/** Khoảng xu hướng mặc định (AC-RPT-05.4): 30 ngày đến ngày chốt S. */
export function defaultTrendRange(snapshotDate: string): { from: string; to: string } {
  return { from: addDays(snapshotDate, -30), to: snapshotDate };
}

/**
 * Biểu đồ đường "PO còn lại qua các ngày chốt" theo NCC (AC-RPT-05.4). Chỉ có kỳ ở ngày có bản PO Pending, không nội suy ngày thiếu;
 * tối đa 8 NCC có tổng lớn nhất + "Khác" (BR-77). `summary.total` cộng mức tồn nhiều ngày nên giao diện không dùng; chỉ dùng kỳ và giá trị lớn nhất.
 */
export function buildPoTrendChart(points: readonly PoTrendPoint[]): ReportChart {
  const dates = [...new Set(points.map((p) => p.snapshotDate))].sort(cmp);
  const periods: ReportPeriod[] = dates.map((d) => ({
    key: d,
    label: periodLabel(d, d, 'day'),
    shortLabel: periodShortLabel(d, 'day'),
    start: d,
    end: d,
    partial: false,
  }));
  const names = new Map<string, string>();
  const totals = new Map<string, number>();
  for (const p of points) {
    names.set(p.supplierCode, p.supplierName);
    totals.set(p.supplierCode, (totals.get(p.supplierCode) ?? 0) + p.remainingQtyKg);
  }
  const top = topSeries([...totals].map(([key, total]) => ({ key, total })));
  const series: ReportSeries[] = top.kept.map((key) => ({ key, label: names.get(key) ?? key }));
  if (top.otherTotal !== null) series.push({ key: OTHER_SERIES_KEY, label: OTHER_SERIES_LABEL });

  const pointMap = new Map<string, ReportPoint>();
  for (const p of points) {
    const seriesKey = seriesKeyFor(p.supplierCode, top);
    const key = `${p.snapshotDate}|${seriesKey}`;
    const existing = pointMap.get(key);
    if (existing) existing.value += p.remainingQtyKg;
    else pointMap.set(key, { period: p.snapshotDate, series: seriesKey, value: p.remainingQtyKg });
  }
  const order = new Map(series.map((s, i) => [s.key, i]));
  const out = [...pointMap.values()].sort((a, b) => cmp(a.period, b.period) || (order.get(a.series) ?? 0) - (order.get(b.series) ?? 0));
  return { periods, series, points: out, summary: summarizeChart(periods, out) };
}

export const PO_SORT_COLUMNS = [
  'poNumber',
  'docType',
  'supplierCode',
  'supplierName',
  'factoryCode',
  'materialCode',
  'materialName',
  'age',
  'late',
  'orderedQtyKg',
  'receivedQtyKg',
  'remainingQtyKg',
  'plannedAfterKg',
  'unscheduledKg',
] as const;
export type PoSortColumn = (typeof PO_SORT_COLUMNS)[number];

export const PO_SUMMARY_SORT_COLUMNS = ['supplierCode', 'supplierName', 'poCount', 'remainingQtyKg', 'unscheduledKg', 'latePoCount', 'oldestLate'] as const;
export type PoSummarySortColumn = (typeof PO_SUMMARY_SORT_COLUMNS)[number];

function sortBy<T>(rows: readonly T[], value: ((r: T) => string | number | null) | undefined, order: 'asc' | 'desc'): T[] {
  if (!value) return [...rows];
  const sign = order === 'desc' ? -1 : 1;
  // Giá trị null (không có ngày tạo, không có PO trễ) luôn xếp cuối, bất kể chiều sắp xếp.
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : cmp(String(x), String(y)));
  });
}

/** Sắp xếp bảng chi tiết (mọi cột); `age` theo ngày tạo (tăng = PO cũ trước). Không sort → giữ thứ tự mặc định. Sort ổn định. */
export function sortPoRows(rows: readonly PoTrackingRow[], column: PoSortColumn | undefined, order: 'asc' | 'desc'): PoTrackingRow[] {
  if (!column) return [...rows];
  const value = (r: PoTrackingRow): string | number | null => (column === 'age' ? r.createdDate : column === 'late' ? Number(r.late) : r[column]);
  return sortBy(rows, value, order);
}

/** Sắp xếp bảng tóm tắt NCC; `oldestLate` theo tuổi trễ cũ nhất thành khóa so sánh (tháng × 100 + ngày; ngày lẻ luôn < 100 nên đúng thứ tự). */
export function sortPoSupplierSummary(rows: readonly PoSupplierSummaryRow[], column: PoSummarySortColumn | undefined, order: 'asc' | 'desc'): PoSupplierSummaryRow[] {
  if (!column) return [...rows];
  const value = (r: PoSupplierSummaryRow): string | number | null =>
    column === 'oldestLate' ? (r.oldestLateMonths === null ? null : r.oldestLateMonths * 100 + (r.oldestLateDays ?? 0)) : r[column];
  return sortBy(rows, value, order);
}
