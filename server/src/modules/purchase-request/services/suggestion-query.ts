// Lọc, tìm, sắp xếp các dòng gợi ý mua SAU KHI đã tính (đặc tả E.2: lượng gợi ý là kết quả của domain nên không lọc, sắp xếp ở SQL).
// Hàm thuần trên mảng; cắt trang bằng paginateArray của common/pagination.
import type { AlertLevel } from '../../position/domain/calculatePosition.js';
import { levelRank } from '../../position/services/position-query.js';

/** Một dòng gợi ý trả ra API: kết quả vị thế + lượng gợi ý (BR-25, BR-25a) + giá trị điền sẵn của form tạo (đặc tả 5.8). */
export interface SuggestionRow {
  snapshotDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  level: AlertLevel;
  doi: number | null;
  dailyKg: number;
  /** 10, 8 hoặc 0 ngày tiêu hao (BR-25). */
  coverDays: number;
  /** Lượng BR-25 = số ngày × tiêu hao/ngày. */
  baseKg: number;
  poPendingKg: number;
  /** Tổng đề nghị đang SENT của cặp. */
  sentKg: number;
  /** Tổng đề nghị điều chuyển đang SENT đến cặp (BR-62). */
  transferInboundKg: number;
  /** Tổng TO Created có ngày xuất dự kiến đến cặp (BR-69). */
  plannedTransferInKg: number;
  /** Hàng đang đi đường đến cặp (BR-20, Q-110). */
  inTransitKg: number;
  /** max(0, baseKg − poPendingKg − sentKg − transferInboundKg − plannedTransferInKg − inTransitKg) (BR-25a, BR-62, Q-110); chỉ trả dòng > 0. */
  suggestedKg: number;
  stockoutDate: string | null;
  /** "Thiếu nguồn 28 ngày" (kg nguyên): phần PO còn lại không đáp ứng của mọi lần giao k × U trong C+1 … C+28; null = không thiếu (Q-132; khác số thiếu nguồn BR-36). */
  sourceShortageKg: number | null;
  /** NCC điền sẵn = NCC của dòng PO Pending gần nhất của cặp (BR-27d); null khi chưa có. */
  supplierId: number | null;
  supplierName: string | null;
  supplierShortName: string | null;
  /** Ngày cần điền sẵn: ngày dự kiến hết hàng, sớm hơn hôm nay thì hôm nay. */
  needByDate: string;
}

export const SUGGESTION_SORT_COLUMNS = [
  'level',
  'factoryCode',
  'materialCode',
  'materialName',
  'doi',
  'dailyKg',
  'baseKg',
  'poPendingKg',
  'sentKg',
  'suggestedKg',
  'stockoutDate',
  'sourceShortageKg',
  'supplierName',
] as const;
export type SuggestionSortColumn = (typeof SUGGESTION_SORT_COLUMNS)[number];

export interface SuggestionFilter {
  level?: AlertLevel;
  search?: string;
}

const lower = (s: string) => s.toLocaleLowerCase('vi');

export function filterSuggestions(rows: SuggestionRow[], f: SuggestionFilter): SuggestionRow[] {
  const search = f.search ? lower(f.search) : null;
  return rows.filter(
    (r) =>
      (f.level === undefined || r.level === f.level) &&
      (search === null || lower(r.materialCode).includes(search) || lower(r.materialName).includes(search)),
  );
}

function sortValue(r: SuggestionRow, column: SuggestionSortColumn): string | number | null {
  return column === 'level' ? levelRank(r.level) : (r[column] as string | number | null);
}

/** Giá trị rỗng (DOI, ngày hết hàng, NCC) luôn xếp cuối, bất kể chiều sắp xếp. Cùng giá trị: mức, nhà máy, mã NL. */
export function sortSuggestions(rows: SuggestionRow[], column: SuggestionSortColumn, order: 'asc' | 'desc'): SuggestionRow[] {
  const dir = order === 'desc' ? -1 : 1;
  return [...rows].sort((x, y) => {
    const a = sortValue(x, column);
    const b = sortValue(y, column);
    if (a === null && b !== null) return 1;
    if (a !== null && b === null) return -1;
    const main = a === null || b === null ? 0 : (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'vi')) * dir;
    return (
      main ||
      levelRank(x.level) - levelRank(y.level) ||
      x.factoryCode.localeCompare(y.factoryCode, 'vi') ||
      x.materialCode.localeCompare(y.materialCode, 'vi')
    );
  });
}
