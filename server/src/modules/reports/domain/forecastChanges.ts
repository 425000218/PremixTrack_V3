// Domain R4 "Biến động dự báo" (M15 mục 3, US-RPT-04; BR-79 bản 25/11/2026, Q-131; ngoại lệ non-goal Q-125). Hàm thuần: nhận các lần nạp Forecast
// (VersionDate) và dòng thô của các lần nạp được chọn do `usp_Report_ForecastVersions`, `usp_Report_ForecastChanges` trả, rồi dựng bảng kiểu sheet
// PV_COMPARE: mỗi dòng là (nhà máy, nguyên liệu), mỗi cột là một lần nạp, kèm so sánh giữa "bản mới" và "bản trước" (chênh kg, %, chip "Mới"),
// hàng tổng đang lọc, lọc "có thay đổi / giảm" và sắp xếp. SP không tính, giao diện không tính (G3, AC-RPT-00.10); "hôm nay" không có ở đây.
//
// Quy ước (BR-79):
//  - R4 so các LẦN NẠP với nhau, xuyên tháng (không còn ô chọn tháng). Tháng dự báo của một lần nạp là tháng SỚM NHẤT trong lần nạp đó (SP chọn).
//  - Bản không có dòng của (nhà máy, nguyên liệu) thì ô trống và KHÔNG có điểm trên đường biến động, không nội suy (file riêng nhà máy, BR-56).
//  - So sánh coi ô trống như 0: chênh = mới − trước; % = chênh ÷ trước × 100, làm tròn 1 chữ số, chỉ khi trước > 0. Trước bằng 0 hoặc trống mà
//    mới > 0 → "Mới" (isNew), không có %. Cả hai trống → không có chênh.
import { ValidationError } from '../../../common/errors.js';

/** Một dòng dự báo thô (tập 1 của SP). Ngày dạng YYYY-MM-DD. */
export interface ForecastLine {
  versionDate: string;
  /** Tháng dự báo của dòng, YYYY-MM-01. */
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Nhóm: Premix / Ngoài premix. */
  materialGroup: string;
  category: string;
  forecastQtyKg: number;
}

/** Một lần nạp Forecast: ngày lập và tháng dự báo sớm nhất của lần nạp (YYYY-MM). */
export interface ForecastVersion {
  versionDate: string;
  periodMonth: string;
}

/** Số lần nạp hiển thị mặc định (nút "6 lần gần nhất"). */
export const DEFAULT_VERSION_COUNT = 6;
/** Luôn giữ ít nhất 2 lần nạp để có gì mà so (khi CSDL có đủ). */
export const MIN_VERSION_COUNT = 2;

export interface VersionSelection {
  /** Các lần nạp hiển thị, mới nhất trước (thứ tự cột). */
  selected: string[];
  /** Hai bản đang so; null khi chỉ có dưới 2 lần nạp để so. */
  compare: { newVersion: string; oldVersion: string } | null;
}

export interface VersionRequest {
  /** Danh sách lần nạp người dùng chọn; bỏ trống = 6 lần gần nhất. */
  versions?: readonly string[];
  newVersion?: string;
  oldVersion?: string;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Chọn lần nạp hiển thị và cặp so sánh (AC-RPT-04.1, .2). Mặc định 6 lần gần nhất; bản mới/bản trước mặc định là hai lần nạp mới nhất đang hiển thị.
 * Bản mới và bản trước luôn nằm trong số hiển thị (tự thêm nếu người dùng chưa chọn). Ngày không có trong CSDL, bản mới không sau bản trước,
 * hoặc chọn dưới 2 lần nạp (khi CSDL có đủ) → ValidationError (400).
 */
export function resolveForecastVersions(available: readonly ForecastVersion[], request: VersionRequest): VersionSelection {
  const all = [...new Set(available.map((v) => v.versionDate))].sort(cmp).reverse();
  const known = new Set(all);
  const unknown = [...(request.versions ?? []), ...(request.newVersion ? [request.newVersion] : []), ...(request.oldVersion ? [request.oldVersion] : [])].filter((d) => !known.has(d));
  if (unknown.length > 0) throw new ValidationError('Ngày nạp không có trong danh sách', [{ field: 'versions', message: `Không có lần nạp ngày ${unknown[0]}` }]);

  const chosen = new Set(request.versions && request.versions.length > 0 ? request.versions : all.slice(0, DEFAULT_VERSION_COUNT));
  if (request.versions && request.versions.length > 0 && chosen.size < Math.min(MIN_VERSION_COUNT, all.length)) {
    throw new ValidationError('Cần chọn ít nhất 2 lần nạp', [{ field: 'versions', message: 'Cần chọn ít nhất 2 lần nạp để so sánh' }]);
  }
  if (request.newVersion) chosen.add(request.newVersion);
  if (request.oldVersion) chosen.add(request.oldVersion);
  const selected = all.filter((d) => chosen.has(d));
  if (selected.length < 2) return { selected, compare: null };

  const newVersion = request.newVersion ?? selected[0];
  // Bản trước mặc định: lần nạp hiển thị ngay sau bản mới (cũ hơn một bậc).
  const oldVersion = request.oldVersion ?? selected[selected.indexOf(newVersion) + 1];
  if (oldVersion === undefined || newVersion <= oldVersion) {
    throw new ValidationError('Bản mới phải sau bản trước', [{ field: 'newVersion', message: 'Bản mới phải sau bản trước' }]);
  }
  return { selected, compare: { newVersion, oldVersion } };
}

/** 1 chữ số lẻ, làm tròn nửa ra xa số 0 (−25 → −25.0). Không dùng Math.round trực tiếp vì Math.round(-2.5) = -2. */
export function round1(x: number): number {
  const r = Math.round(Math.abs(x) * 10) / 10;
  return x < 0 ? -r : r;
}

export type ForecastDirection = 'UP' | 'DOWN' | 'FLAT';

/** So sánh bản mới với bản trước của một dòng (hoặc của hàng tổng). */
export interface ForecastComparison {
  newKg: number | null;
  oldKg: number | null;
  /** mới − trước (ô trống như 0); null khi cả hai trống. */
  diffKg: number | null;
  /** chênh ÷ trước × 100, 1 chữ số lẻ; null khi trước bằng 0 hoặc trống ("Mới" hoặc không có gì để so). */
  pct: number | null;
  /** Trước bằng 0 hoặc trống mà mới > 0 (chip "Mới", AC-RPT-04.3). */
  isNew: boolean;
  direction: ForecastDirection | null;
}

export function compareForecast(newKg: number | null, oldKg: number | null): ForecastComparison {
  if (newKg === null && oldKg === null) return { newKg, oldKg, diffKg: null, pct: null, isNew: false, direction: null };
  const n = newKg ?? 0;
  const o = oldKg ?? 0;
  const diffKg = n - o;
  return {
    newKg,
    oldKg,
    diffKg,
    pct: o > 0 ? round1((diffKg / o) * 100) : null,
    isNew: o === 0 && n > 0,
    direction: diffKg > 0 ? 'UP' : diffKg < 0 ? 'DOWN' : 'FLAT',
  };
}

/** Một dòng bảng: (nhà máy, nguyên liệu) qua các lần nạp (AC-RPT-04.1). */
export interface ForecastCompareRow {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  materialGroup: string;
  category: string;
  /** Số dự báo theo từng lần nạp, CÙNG thứ tự `versions` (mới nhất trước); null = lần nạp không có dòng này. */
  cells: (number | null)[];
  compare: ForecastComparison;
}

/** Hàng "Tổng đang lọc": tổng các dòng sau lọc theo từng lần nạp, có đường biến động và so sánh như một dòng. */
export interface ForecastCompareTotal {
  /** Số dòng sau lọc. */
  rowCount: number;
  cells: (number | null)[];
  compare: ForecastComparison;
}

export interface ForecastCompareReport {
  rows: ForecastCompareRow[];
  total: ForecastCompareTotal;
}

const pairKey = (factoryId: number, materialId: number) => `${factoryId}:${materialId}`;

/** Gom dòng thô thành bảng (nhà máy, nguyên liệu) × lần nạp; mặc định sắp theo nhà máy rồi mã nguyên liệu. Chưa lọc, chưa tính tổng. */
export function buildForecastRows(lines: readonly ForecastLine[], selection: VersionSelection): ForecastCompareRow[] {
  const index = new Map(selection.selected.map((d, i) => [d, i] as const));
  const pairs = new Map<string, ForecastCompareRow>();
  for (const l of lines) {
    const i = index.get(l.versionDate);
    if (i === undefined) continue;
    const key = pairKey(l.factoryId, l.materialId);
    let row = pairs.get(key);
    if (!row) {
      row = {
        factoryId: l.factoryId,
        factoryCode: l.factoryCode,
        factoryName: l.factoryName,
        materialId: l.materialId,
        materialCode: l.materialCode,
        materialName: l.materialName,
        materialGroup: l.materialGroup,
        category: l.category,
        cells: selection.selected.map(() => null),
        compare: compareForecast(null, null),
      };
      pairs.set(key, row);
    }
    row.cells[i] = l.forecastQtyKg;
  }
  const rows = [...pairs.values()];
  if (selection.compare) {
    const ni = selection.selected.indexOf(selection.compare.newVersion);
    const oi = selection.selected.indexOf(selection.compare.oldVersion);
    for (const r of rows) r.compare = compareForecast(r.cells[ni], r.cells[oi]);
  }
  return rows.sort((a, b) => cmp(a.factoryCode, b.factoryCode) || cmp(a.materialCode, b.materialCode));
}

/** Bộ lọc của domain: "chỉ dòng có thay đổi" (chênh khác 0) và "chỉ dòng giảm" (chênh < 0), theo hai bản đang so (AC-RPT-04.5). */
export function filterForecastRows(rows: readonly ForecastCompareRow[], opts: { changedOnly?: boolean; decreasedOnly?: boolean }): ForecastCompareRow[] {
  return rows.filter((r) => {
    const d = r.compare.diffKg;
    if (opts.changedOnly && (d === null || d === 0)) return false;
    if (opts.decreasedOnly && (d === null || d >= 0)) return false;
    return true;
  });
}

/** Tổng các dòng đang lọc theo từng lần nạp (ô nào không dòng nào có số thì null) và so sánh như một dòng. Cộng ở domain, SQL không cộng (G3). */
export function totalForecastRows(rows: readonly ForecastCompareRow[], selection: VersionSelection): ForecastCompareTotal {
  const cells = selection.selected.map((_, i) => {
    let sum: number | null = null;
    for (const r of rows) if (r.cells[i] !== null) sum = (sum ?? 0) + (r.cells[i] as number);
    return sum;
  });
  const compare = selection.compare
    ? compareForecast(cells[selection.selected.indexOf(selection.compare.newVersion)], cells[selection.selected.indexOf(selection.compare.oldVersion)])
    : compareForecast(null, null);
  return { rowCount: rows.length, cells, compare };
}

/** Cột sắp xếp cố định; cột lần nạp có dạng `date:YYYY-MM-DD`. */
export const FORECAST_SORT_COLUMNS = ['materialCode', 'materialName', 'materialGroup', 'category', 'factoryCode', 'trend', 'comparePct', 'diffKg'] as const;
export type ForecastFixedSortColumn = (typeof FORECAST_SORT_COLUMNS)[number];
export const FORECAST_DATE_SORT_PATTERN = /^date:\d{4}-\d{2}-\d{2}$/;
export const isForecastSortColumn = (s: string): boolean => (FORECAST_SORT_COLUMNS as readonly string[]).includes(s) || FORECAST_DATE_SORT_PATTERN.test(s);

/**
 * Sắp xếp theo cột (AC-RPT-04.5: mọi cột). `trend` = biên độ dao động (lớn nhất − nhỏ nhất) của các điểm đang hiển thị; `comparePct` = %; ô trống
 * (kể cả "Mới" không có %) xếp như nhỏ nhất; bằng nhau giữ thứ tự mặc định (nhà máy, mã nguyên liệu).
 */
export function sortForecastRows(rows: readonly ForecastCompareRow[], column: string | undefined, order: 'asc' | 'desc', selection: VersionSelection): ForecastCompareRow[] {
  if (!column || !isForecastSortColumn(column)) return [...rows];
  const dateIndex = column.startsWith('date:') ? selection.selected.indexOf(column.slice(5)) : -1;
  const value = (r: ForecastCompareRow): string | number => {
    if (dateIndex >= 0) return r.cells[dateIndex] ?? Number.NEGATIVE_INFINITY;
    if (column.startsWith('date:')) return Number.NEGATIVE_INFINITY;
    switch (column as ForecastFixedSortColumn) {
      case 'trend': {
        const pts = r.cells.filter((c): c is number => c !== null);
        return pts.length < 2 ? Number.NEGATIVE_INFINITY : Math.max(...pts) - Math.min(...pts);
      }
      case 'comparePct':
        return r.compare.pct ?? Number.NEGATIVE_INFINITY;
      case 'diffKg':
        return r.compare.diffKg ?? Number.NEGATIVE_INFINITY;
      default:
        return r[column as 'materialCode' | 'materialName' | 'materialGroup' | 'category' | 'factoryCode'];
    }
  };
  const sign = order === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return sign * (typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : cmp(String(x), String(y)));
  });
}

/** Dựng cả báo cáo từ dòng thô: gom → lọc → tổng (trên toàn bộ dòng sau lọc, không theo trang) → sắp xếp. Phân trang do service. */
export function buildForecastCompareReport(
  lines: readonly ForecastLine[],
  selection: VersionSelection,
  opts: { changedOnly?: boolean; decreasedOnly?: boolean; sort?: string; order?: 'asc' | 'desc' },
): ForecastCompareReport {
  const filtered = filterForecastRows(buildForecastRows(lines, selection), opts);
  return { rows: sortForecastRows(filtered, opts.sort, opts.order ?? 'asc', selection), total: totalForecastRows(filtered, selection) };
}
