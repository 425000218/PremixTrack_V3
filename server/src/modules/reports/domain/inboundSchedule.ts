// R1 "Lịch nhập" (F10, Gói M15; BR-76, BR-74, BR-75): đặt từng dòng thô của SP vào đúng ngày, gom theo kỳ, tính chênh, tổng và khối chart.
// Hàm thuần: ngày chốt C và L = TransferLeadDays là THAM SỐ (G9), không đọc thời gian hệ thống. Chép công thức vào MỘT nơi này (G3):
// SP chỉ trả dòng thô theo ngày, giao diện chỉ vẽ.
//
// Quy tắc đặt ngày (BR-76), C = ngày chốt, L = TransferLeadDays, kg:
//  - NCC, ngày d ≤ C: đã nhận = mọi phiếu nhận; kế hoạch đến C = kế hoạch giao ngày d (chỉ để so). d > C: kế hoạch sau C.
//    Kế hoạch ngày ≤ C chưa nhận KHÔNG dời sang sau C (chỉ hiện ở chênh = đã nhận − kế hoạch đến C).
//  - Nội bộ đến: TO đã nhận → ReceivedQtyKg ở ReceivedDate; TO đã xuất chưa nhận đến C → ShippedQtyKg ở max(ShippedDate + L, C+1);
//    TO Created có ngày xuất dự kiến P → TransferQtyKg ở max(P + L, C+1); đề nghị SENT → RequestedQtyKg ở max(NeedByDate, C+1).
//  - Xuất nội bộ của nhà máy cho: ShippedQtyKg ở ShippedDate ≤ C; TO Created có P → max(P, C+1); đề nghị SENT → max(NeedByDate, C+1).
//  - Dòng đặt ngoài khoảng from → to không tính (kỳ không trọn chỉ cộng ngày trong khoảng, BR-74).
import { addDays } from '../../import/domain/dates.js';
import { summarizeChart, type ReportChart, type ReportPoint, type ReportSeries } from './reportChart.js';
import { buildPeriods, inRange, periodKeyOf, type ReportPeriod, type ReportRange } from './reportPeriod.js';

export type InboundSourceType = 'SUPPLIER' | 'INTERNAL';

export interface FactoryRef {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
}

export interface SupplierRef {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
}

/** Kế hoạch giao NCC (SP tập 2), đã cộng theo (ngày, nhà máy, NCC). */
export interface InboundPlanRow extends FactoryRef, SupplierRef {
  planDate: string;
  plannedQtyKg: number;
}

/** Phiếu nhận NCC (SP tập 3), ngày ≤ C. */
export interface InboundReceiptRow extends FactoryRef, SupplierRef {
  inventoryDate: string;
  receivedQtyKg: number;
}

/** Dòng TO (SP tập 4). `plannedShipDate` = ngày xuất dự kiến của đề nghị MATCHED (BR-69), chỉ có nghĩa với TO Created. */
export interface InboundTransferRow {
  transferNumber: string;
  materialId: number;
  from: FactoryRef;
  to: FactoryRef;
  transferStatus: 'Created' | 'Shipped' | 'Received';
  shippedDate: string | null;
  receivedDate: string | null;
  transferQtyKg: number;
  shippedQtyKg: number;
  receivedQtyKg: number;
  plannedShipDate: string | null;
}

/** Đề nghị điều chuyển SENT (SP tập 5). */
export interface InboundRequestRow {
  requestCode: string;
  materialId: number;
  from: FactoryRef;
  to: FactoryRef;
  requestedQtyKg: number;
  needByDate: string;
}

export interface InboundScheduleInput {
  range: ReportRange;
  /** Ngày chốt C; null khi chưa nạp gì (không có gì "đã xảy ra": mọi dòng là kế hoạch, dự kiến). */
  snapshotDate: string | null;
  /** TransferLeadDays hiện hành (L). */
  leadDays: number;
  plans: readonly InboundPlanRow[];
  receipts: readonly InboundReceiptRow[];
  transfers: readonly InboundTransferRow[];
  requests: readonly InboundRequestRow[];
  /** Nhà máy được thấy (BR-75); null = mọi nhà máy (phạm vi ALL). */
  visibleFactoryIds: readonly number[] | null;
  /** Nhà máy người dùng chọn ở ô lọc; null = mọi nhà máy trong phạm vi. */
  factoryId: number | null;
}

export interface InboundScheduleRow {
  periodKey: string;
  periodLabel: string;
  periodPartial: boolean;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  sourceType: InboundSourceType;
  /** Mã NCC (SUPPLIER) hoặc nhà máy bên kia (INTERNAL). */
  sourceId: number;
  sourceCode: string;
  sourceName: string | null;
  /** Kế hoạch giao ngày ≤ C trong kỳ (chỉ NCC; để so với đã nhận). */
  plannedToSnapshotKg: number;
  /** Đã nhận thật (ngày ≤ C): NCC = mọi phiếu nhận, nội bộ = TO đã nhận. */
  receivedKg: number;
  /** Đã nhận − kế hoạch đến C; chỉ NCC, nội bộ là null. */
  diffKg: number | null;
  /** Dự kiến sau C: NCC = kế hoạch giao, nội bộ = TO đang đi đường, TO Created có ngày xuất dự kiến, đề nghị SENT. */
  expectedAfterSnapshotKg: number;
  /** Tổng nhập kỳ = đã nhận + dự kiến sau C (không gồm kế hoạch ≤ C chưa nhận). */
  totalInboundKg: number;
  /** Xuất nội bộ của nhà máy này sang nhà máy nguồn (cột "Xuất nội bộ"). */
  internalShippedKg: number;
}

export interface InboundScheduleResult {
  periods: ReportPeriod[];
  rows: InboundScheduleRow[];
  chart: ReportChart;
}

export const INBOUND_SERIES: readonly ReportSeries[] = [
  { key: 'supplierReceived', label: 'NCC đã nhận' },
  { key: 'supplierPlanned', label: 'NCC kế hoạch' },
  { key: 'internalReceived', label: 'Nội bộ đã nhận' },
  { key: 'internalExpected', label: 'Nội bộ dự kiến' },
];

/** Cột sắp xếp cho phép của bảng R1 (AC-RPT-01.7). */
export const INBOUND_SORT_COLUMNS = [
  'period',
  'factoryCode',
  'sourceType',
  'sourceCode',
  'plannedToSnapshotKg',
  'receivedKg',
  'diffKg',
  'expectedAfterSnapshotKg',
  'totalInboundKg',
  'internalShippedKg',
] as const;
export type InboundSortColumn = (typeof INBOUND_SORT_COLUMNS)[number];

interface Cell {
  periodKey: string;
  factory: FactoryRef;
  sourceType: InboundSourceType;
  sourceId: number;
  sourceCode: string;
  sourceName: string | null;
  plannedToSnapshotKg: number;
  receivedKg: number;
  expectedAfterSnapshotKg: number;
  internalShippedKg: number;
}

const later = (a: string, b: string) => (a > b ? a : b);

export function buildInboundSchedule(input: InboundScheduleInput): InboundScheduleResult {
  const { range, leadDays } = input;
  // Chưa có ngày chốt: coi C đứng ngay trước khoảng, nên mọi dòng đều là kế hoạch, dự kiến.
  const snapshot = input.snapshotDate ?? addDays(range.from, -1);
  const firstFutureDay = addDays(snapshot, 1);
  const periods = buildPeriods(range);
  const cells = new Map<string, Cell>();

  const visible = (factoryId: number) =>
    (input.visibleFactoryIds === null || input.visibleFactoryIds.includes(factoryId)) && (input.factoryId === null || input.factoryId === factoryId);

  const cell = (date: string, factory: FactoryRef, type: InboundSourceType, sourceId: number, code: string, name: string | null): Cell | null => {
    if (!inRange(date, range) || !visible(factory.factoryId)) return null;
    const periodKey = periodKeyOf(date, range.granularity);
    const key = `${periodKey}|${factory.factoryId}|${type}|${sourceId}`;
    let c = cells.get(key);
    if (!c) {
      c = { periodKey, factory, sourceType: type, sourceId, sourceCode: code, sourceName: name, plannedToSnapshotKg: 0, receivedKg: 0, expectedAfterSnapshotKg: 0, internalShippedKg: 0 };
      cells.set(key, c);
    }
    return c;
  };
  const supplier = (date: string, r: FactoryRef & SupplierRef) => cell(date, r, 'SUPPLIER', r.supplierId, r.supplierCode, r.supplierName);
  /** Dòng của nhà máy `own` với nhà máy bên kia `other`. */
  const internal = (date: string, own: FactoryRef, other: FactoryRef) => cell(date, own, 'INTERNAL', other.factoryId, other.factoryCode, other.factoryName);

  for (const p of input.plans) {
    const c = supplier(p.planDate, p);
    if (!c) continue;
    if (p.planDate <= snapshot) c.plannedToSnapshotKg += p.plannedQtyKg;
    else c.expectedAfterSnapshotKg += p.plannedQtyKg;
  }
  for (const r of input.receipts) {
    if (r.inventoryDate > snapshot) continue; // phiếu sau C không có trong dữ liệu thật; không đếm hai lần với kế hoạch
    const c = supplier(r.inventoryDate, r);
    if (c) c.receivedKg += r.receivedQtyKg;
  }

  for (const t of input.transfers) {
    const shipped = t.transferStatus !== 'Created' && t.shippedDate !== null && t.shippedDate <= snapshot;
    // Nhận thật: ReceivedDate ≤ C.
    if (t.receivedDate !== null && t.receivedDate <= snapshot) {
      const c = internal(t.receivedDate, t.to, t.from);
      if (c) c.receivedKg += t.receivedQtyKg;
    }
    if (shipped && t.shippedDate !== null) {
      // Đã xuất đến C: tính vào xuất nội bộ của nhà máy cho; chưa nhận đến C thì còn là hàng đang đi đường (BR-20).
      const out = internal(t.shippedDate, t.from, t.to);
      if (out) out.internalShippedKg += t.shippedQtyKg;
      if (t.receivedDate === null || t.receivedDate > snapshot) {
        const c = internal(later(addDays(t.shippedDate, leadDays), firstFutureDay), t.to, t.from);
        if (c) c.expectedAfterSnapshotKg += t.shippedQtyKg;
      }
    } else if (t.transferStatus === 'Created' && t.plannedShipDate !== null) {
      const ship = internal(later(t.plannedShipDate, firstFutureDay), t.from, t.to);
      if (ship) ship.internalShippedKg += t.transferQtyKg;
      const arrive = internal(later(addDays(t.plannedShipDate, leadDays), firstFutureDay), t.to, t.from);
      if (arrive) arrive.expectedAfterSnapshotKg += t.transferQtyKg;
    }
  }

  for (const q of input.requests) {
    const day = later(q.needByDate, firstFutureDay);
    const arrive = internal(day, q.to, q.from);
    if (arrive) arrive.expectedAfterSnapshotKg += q.requestedQtyKg;
    const ship = internal(day, q.from, q.to);
    if (ship) ship.internalShippedKg += q.requestedQtyKg;
  }

  const periodByKey = new Map(periods.map((p) => [p.key, p]));
  const rows: InboundScheduleRow[] = [...cells.values()].map((c) => {
    const period = periodByKey.get(c.periodKey)!;
    return {
      periodKey: c.periodKey,
      periodLabel: period.label,
      periodPartial: period.partial,
      factoryId: c.factory.factoryId,
      factoryCode: c.factory.factoryCode,
      factoryName: c.factory.factoryName,
      sourceType: c.sourceType,
      sourceId: c.sourceId,
      sourceCode: c.sourceCode,
      sourceName: c.sourceName,
      plannedToSnapshotKg: c.plannedToSnapshotKg,
      receivedKg: c.receivedKg,
      diffKg: c.sourceType === 'SUPPLIER' ? c.receivedKg - c.plannedToSnapshotKg : null,
      expectedAfterSnapshotKg: c.expectedAfterSnapshotKg,
      totalInboundKg: c.receivedKg + c.expectedAfterSnapshotKg,
      internalShippedKg: c.internalShippedKg,
    };
  });
  rows.sort((a, b) => compareRows(a, b, 'period', 'asc'));

  // Biểu đồ: bốn phần mỗi kỳ, cộng trên TOÀN BỘ dòng sau lọc (không theo trang); ô bằng 0 không có điểm.
  const sums = new Map<string, number>();
  const add = (period: string, series: string, value: number) => sums.set(`${period}|${series}`, (sums.get(`${period}|${series}`) ?? 0) + value);
  for (const r of rows) {
    const prefix = r.sourceType === 'SUPPLIER' ? 'supplier' : 'internal';
    add(r.periodKey, `${prefix}Received`, r.receivedKg);
    add(r.periodKey, r.sourceType === 'SUPPLIER' ? 'supplierPlanned' : 'internalExpected', r.expectedAfterSnapshotKg);
  }
  const points: ReportPoint[] = [];
  for (const period of periods) {
    for (const s of INBOUND_SERIES) {
      const value = sums.get(`${period.key}|${s.key}`) ?? 0;
      if (value !== 0) points.push({ period: period.key, series: s.key, value });
    }
  }
  return { periods, rows, chart: { periods, series: [...INBOUND_SERIES], points, summary: summarizeChart(periods, points) } };
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** So hai dòng theo cột `sort` (hướng `order`); luôn thêm khóa phụ để thứ tự ổn định và giống nhau giữa các trang. */
export function compareRows(a: InboundScheduleRow, b: InboundScheduleRow, sort: InboundSortColumn, order: 'asc' | 'desc'): number {
  const sign = order === 'desc' ? -1 : 1;
  let primary = 0;
  switch (sort) {
    case 'period':
      primary = byText(a.periodKey, b.periodKey);
      break;
    case 'factoryCode':
      primary = byText(a.factoryCode, b.factoryCode);
      break;
    case 'sourceType':
      primary = byText(a.sourceType, b.sourceType);
      break;
    case 'sourceCode':
      primary = byText(a.sourceCode, b.sourceCode);
      break;
    default: {
      // Cột số: ô rỗng (diffKg của dòng nội bộ) luôn đứng cuối, bất kể hướng.
      const x = a[sort];
      const y = b[sort];
      if (x === null || y === null) return x === y ? tieBreak(a, b) : x === null ? 1 : -1;
      primary = x - y;
    }
  }
  return primary * sign || tieBreak(a, b);
}

function tieBreak(a: InboundScheduleRow, b: InboundScheduleRow): number {
  return byText(a.periodKey, b.periodKey) || byText(a.factoryCode, b.factoryCode) || byText(a.sourceType, b.sourceType) || byText(a.sourceCode, b.sourceCode);
}

/** Sắp xếp một bản sao của các dòng (service gọi trước khi cắt trang, Q-124). */
export function sortInboundRows(rows: readonly InboundScheduleRow[], sort: InboundSortColumn, order: 'asc' | 'desc'): InboundScheduleRow[] {
  return [...rows].sort((a, b) => compareRows(a, b, sort, order));
}
