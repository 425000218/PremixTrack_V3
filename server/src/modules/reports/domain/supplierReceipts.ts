// Domain R2 "Nhập theo NCC" (M15 mục 3, US-RPT-02, BR-74, BR-77). Hàm thuần: nhận từng dòng phiếu nhận SP trả về, gom theo kỳ
// (tuần Thứ 2 → CN, tháng, ngày) bằng reportPeriod, cộng kg, đếm phiếu, chọn chuỗi biểu đồ bằng topSeries (nhóm "Khác").
// SP không gom, giao diện không cộng (G3, AC-RPT-00.10). "Hôm nay" không có ở đây: ngày chốt C là tham số.
import { addDays } from '../../import/domain/dates.js';
import { summarizeChart, type ReportChart, type ReportPoint, type ReportSeries } from './reportChart.js';
import { buildPeriods, inRange, periodKeyOf, weekStartOf, type ReportRange } from './reportPeriod.js';
import { OTHER_SERIES_KEY, seriesKeyFor, topSeries } from './topSeries.js';

/** Một dòng phiếu nhận thô (usp_Report_SupplierReceipts); ngày dạng YYYY-MM-DD. */
export interface SupplierReceipt {
  receiptNumber: string;
  inventoryDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  receivedQtyKg: number;
}

/** Một dòng bảng: (kỳ, NCC, nhà máy, nguyên liệu) với kg đã nhận và số phiếu (AC-RPT-02.1). */
export interface SupplierReceiptRow {
  periodKey: string;
  periodLabel: string;
  partial: boolean;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  receivedQtyKg: number;
  receiptCount: number;
}

export interface SupplierReceiptsReport {
  chart: ReportChart;
  rows: SupplierReceiptRow[];
}

/** Nhãn của chuỗi gom các NCC ngoài top 8 (BR-77). */
export const OTHER_SERIES_LABEL = 'Khác';

/** Mặc định (Q-128, AC-RPT-02.4): 8 tuần kết thúc ở C, bắt đầu Thứ 2 của tuần chứa C lùi 7 tuần, kỳ tuần. */
export function defaultSupplierReceiptsRange(snapshotDate: string): ReportRange {
  return { from: addDays(weekStartOf(snapshotDate), -49), to: snapshotDate, granularity: 'week' };
}

/** So chuỗi theo mã (không phụ thuộc ngôn ngữ máy). */
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Gom phiếu nhận trong khoảng thành bảng và biểu đồ (AC-RPT-02.1 → .3). Phiếu ngoài khoảng bị bỏ (kỳ không trọn chỉ cộng phần trong khoảng).
 * Dòng bảng: mỗi (kỳ, NCC, nhà máy, nguyên liệu) một dòng, sắp kỳ tăng dần rồi kg giảm dần (mặc định M15 mục 6).
 * Biểu đồ: cột chồng theo NCC mỗi kỳ; tối đa 8 NCC có tổng lớn nhất cả khoảng + "Khác" (BR-77); bảng vẫn đủ từng NCC.
 */
export function buildSupplierReceiptsReport(receipts: readonly SupplierReceipt[], range: ReportRange): SupplierReceiptsReport {
  const periods = buildPeriods(range);
  const periodByKey = new Map(periods.map((p) => [p.key, p]));

  const rowMap = new Map<string, { row: SupplierReceiptRow; numbers: Set<string> }>();
  for (const r of receipts) {
    if (!inRange(r.inventoryDate, range)) continue;
    const periodKey = periodKeyOf(r.inventoryDate, range.granularity);
    const period = periodByKey.get(periodKey);
    if (!period) continue;
    const key = `${periodKey}|${r.supplierId}|${r.factoryId}|${r.materialId}`;
    let entry = rowMap.get(key);
    if (!entry) {
      entry = {
        numbers: new Set(),
        row: {
          periodKey,
          periodLabel: period.label,
          partial: period.partial,
          supplierId: r.supplierId,
          supplierCode: r.supplierCode,
          supplierName: r.supplierName,
          factoryId: r.factoryId,
          factoryCode: r.factoryCode,
          factoryName: r.factoryName,
          materialId: r.materialId,
          materialCode: r.materialCode,
          materialName: r.materialName,
          receivedQtyKg: 0,
          receiptCount: 0,
        },
      };
      rowMap.set(key, entry);
    }
    entry.row.receivedQtyKg += r.receivedQtyKg;
    entry.numbers.add(r.receiptNumber);
  }
  const rows = [...rowMap.values()].map(({ row, numbers }) => ({ ...row, receiptCount: numbers.size }));
  rows.sort((a, b) => cmp(a.periodKey, b.periodKey) || b.receivedQtyKg - a.receivedQtyKg || cmp(a.supplierCode, b.supplierCode) || cmp(a.factoryCode, b.factoryCode) || cmp(a.materialCode, b.materialCode));

  // Biểu đồ: tổng kg theo NCC cả khoảng chọn chuỗi; điểm = tổng kg theo (kỳ, chuỗi).
  const supplierName = new Map<string, string>();
  const totals = new Map<string, number>();
  for (const r of rows) {
    supplierName.set(r.supplierCode, r.supplierName);
    totals.set(r.supplierCode, (totals.get(r.supplierCode) ?? 0) + r.receivedQtyKg);
  }
  const top = topSeries([...totals].map(([key, total]) => ({ key, total })));
  const series: ReportSeries[] = top.kept.map((key) => ({ key, label: supplierName.get(key) ?? key }));
  if (top.otherTotal !== null) series.push({ key: OTHER_SERIES_KEY, label: OTHER_SERIES_LABEL });

  const pointMap = new Map<string, ReportPoint>();
  for (const r of rows) {
    const seriesKey = seriesKeyFor(r.supplierCode, top);
    const key = `${r.periodKey}|${seriesKey}`;
    const point = pointMap.get(key);
    if (point) point.value += r.receivedQtyKg;
    else pointMap.set(key, { period: r.periodKey, series: seriesKey, value: r.receivedQtyKg });
  }
  const order = new Map(series.map((s, i) => [s.key, i]));
  const points = [...pointMap.values()].sort((a, b) => cmp(a.period, b.period) || (order.get(a.series) ?? 0) - (order.get(b.series) ?? 0));

  return { chart: { periods, series, points, summary: summarizeChart(periods, points) }, rows };
}

export const SUPPLIER_RECEIPT_SORT_COLUMNS = [
  'period',
  'supplierCode',
  'supplierName',
  'factoryCode',
  'materialCode',
  'materialName',
  'receivedQtyKg',
  'receiptCount',
] as const;
export type SupplierReceiptSortColumn = (typeof SUPPLIER_RECEIPT_SORT_COLUMNS)[number];

/** Sắp xếp dòng bảng theo cột (AC-RPT-02.4: mọi cột); cột bằng nhau giữ thứ tự mặc định (kỳ ↑, kg ↓). Không sort → giữ nguyên. */
export function sortSupplierReceiptRows(rows: readonly SupplierReceiptRow[], column: SupplierReceiptSortColumn | undefined, order: 'asc' | 'desc'): SupplierReceiptRow[] {
  if (!column) return [...rows];
  const value = (r: SupplierReceiptRow): string | number => (column === 'period' ? r.periodKey : r[column]);
  const sign = order === 'desc' ? -1 : 1;
  // Array.prototype.sort ổn định: dòng bằng nhau giữ thứ tự mặc định đã có.
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : cmp(String(x), String(y)));
  });
}
