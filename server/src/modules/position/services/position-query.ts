// Lọc, tìm, sắp xếp các dòng vị thế SAU KHI đã tính (đặc tả E.2: mức và DOI là kết quả của domain nên không lọc, sắp xếp ở SQL).
// Hàm thuần trên mảng; cắt trang bằng paginateArray của common/pagination.
import type { AlertLevel, DataWarning } from '../domain/calculatePosition.js';
import type { PositionRow } from './position-row.js';

export const POSITION_SORT_COLUMNS = [
  'level',
  'factoryCode',
  'materialCode',
  'materialName',
  'category',
  'materialGroup',
  'sohKg',
  'blockedKg',
  'availableKg',
  'demandMonthKg',
  'mtdUsageKg',
  'prevMonthUsageKg',
  'usageProgressPct',
  'delivery7dKg',
  'forecastMonthKg',
  'dailyKg',
  'actualDailyKg', // AC-POS-01.43: khóa phụ của cột gộp "Tiêu hao/ngày"
  'stdDailyKg',
  'activeDays', // AC-POS-01.41: khóa phụ của cột gộp "Tiêu hao MTD"
  'doi',
  'coverDoi',
  'stockoutDate',
  'needByDate',
  'orderByDate',
  'inTransitKg',
  'poPendingKg',
] as const;
export type PositionSortColumn = (typeof POSITION_SORT_COLUMNS)[number];

/** Thứ tự nghiêm trọng khi sắp theo mức: CRITICAL trước, NO_DEMAND cuối. */
const LEVEL_RANK: Record<AlertLevel, number> = { CRITICAL: 0, WARNING: 1, OVERSTOCK: 2, BALANCED: 3, NO_DEMAND: 4 };
export const levelRank = (level: AlertLevel) => LEVEL_RANK[level];

export interface PositionFilter {
  factoryId?: number;
  category?: string;
  materialGroup?: string;
  /** Cặp thuộc một trong các mức này (AC-POS-01.72); bỏ trống hoặc mảng rỗng = mọi mức. */
  level?: readonly AlertLevel[];
  flag?: DataWarning;
  /** true: chỉ cặp có tồn khóa, blockedKg > 0 (AC-POS-01.73). Chỉ lọc hiển thị, không đổi mức, DOI (BR-10). */
  blocked?: boolean;
  search?: string;
}

const lower = (s: string) => s.toLocaleLowerCase('vi');

export function filterRows<T extends PositionRow>(rows: T[], f: PositionFilter): T[] {
  const search = f.search ? lower(f.search) : null;
  return rows.filter(
    (r) =>
      (f.factoryId === undefined || r.factoryId === f.factoryId) &&
      (f.category === undefined || lower(r.category) === lower(f.category)) &&
      (f.materialGroup === undefined || lower(r.materialGroup) === lower(f.materialGroup)) &&
      (f.level === undefined || f.level.length === 0 || f.level.includes(r.level)) &&
      (f.blocked !== true || r.blockedKg > 0) &&
      (f.flag === undefined || r.dataWarnings.includes(f.flag)) &&
      (search === null || lower(r.materialCode).includes(search) || lower(r.materialName).includes(search)),
  );
}

function sortValue(r: PositionRow, column: PositionSortColumn): string | number | null {
  // needByDate, orderByDate chỉ có ở dòng của GET /position (ListedPosition); dòng thiếu mốc coi là rỗng, xếp cuối.
  return column === 'level' ? levelRank(r.level) : (((r as unknown as Record<string, unknown>)[column] ?? null) as string | number | null);
}

function compareValues(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'vi');
}

/** Giá trị rỗng (DOI, ngày hết hàng của NO_DEMAND...) luôn xếp cuối, bất kể chiều sắp xếp. Cùng giá trị: mức, nhà máy, mã NL (sắp theo nhà máy: mã NL, mức). */
export function sortRows<T extends PositionRow>(rows: T[], column: PositionSortColumn, order: 'asc' | 'desc'): T[] {
  const dir = order === 'desc' ? -1 : 1;
  return [...rows].sort((x, y) => {
    const a = sortValue(x, column);
    const b = sortValue(y, column);
    if (a === null && b !== null) return 1;
    if (a !== null && b === null) return -1;
    const main = a === null || b === null ? 0 : compareValues(a, b) * dir;
    // Sắp theo nhà máy (mặc định, AC-POS-01.71): cùng nhà máy thì theo mã NL, như đọc bảng Excel; cột khác: cùng giá trị thì mức nặng trước.
    if (column === 'factoryCode') return main || x.materialCode.localeCompare(y.materialCode, 'vi') || levelRank(x.level) - levelRank(y.level);
    return (
      main ||
      levelRank(x.level) - levelRank(y.level) ||
      x.factoryCode.localeCompare(y.factoryCode, 'vi') ||
      x.materialCode.localeCompare(y.materialCode, 'vi')
    );
  });
}
