// Phần thuần của thanh công cụ Kế hoạch giao (AC-DEL-03.31 → .34): chọn bậc thu gọn theo số đo, đếm bộ lọc, thẻ lọc, ô gõ để tìm NCC.
// Không React, không đọc DOM (số đo là tham số); không công thức nghiệp vụ (G3): chỉ đếm chuyến đang có trong nháp.
import { normalizeText } from './planView';

/** 0: hiện hết; 1: Nhà máy, NCC vào "Lọc thêm"; 2: thêm tab chỉ còn biểu tượng; 3: chốt chặn ở khung quá hẹp (ô tìm co, thanh cuộn ngang, vẫn một hàng). */
export type ToolbarLevel = 0 | 1 | 2 | 3;
export const MAX_LEVEL: ToolbarLevel = 3;

/** Bậc kế tiếp từ số đo của thanh ở bậc đang vẽ: tràn (sai số làm tròn 1px) thì lên một bậc. Ô tìm có bề rộng tối thiểu nên thiếu chỗ cho nó cũng là tràn. */
export function nextLevel(level: ToolbarLevel, scrollWidth: number, clientWidth: number): ToolbarLevel {
  if (clientWidth <= 0 || scrollWidth <= clientWidth + 1) return level;
  return Math.min(level + 1, MAX_LEVEL) as ToolbarLevel;
}

export interface ToolbarFilters {
  factoryId: string;
  supplierId: string;
  materialId: string;
  delivery: string;
}

export type FilterKey = 'factory' | 'supplier' | 'material' | 'delivery';

const FIELD: Record<FilterKey, keyof ToolbarFilters> = { factory: 'factoryId', supplier: 'supplierId', material: 'materialId', delivery: 'delivery' };

/** Các bộ lọc đang bật, theo thứ tự trên thanh. */
export const activeFilterKeys = (f: ToolbarFilters): FilterKey[] => (['factory', 'supplier', 'material', 'delivery'] as const).filter((k) => f[FIELD[k]] !== '');

/** Bộ lọc nằm trong "Lọc thêm" ở bậc này: NL và trạng thái giao luôn; Nhà máy, NCC từ bậc 1. */
const inMore = (key: FilterKey, level: ToolbarLevel) => level >= 1 || key === 'material' || key === 'delivery';

/** Số hiện trên nút "Lọc thêm". */
export const moreFilterCount = (f: ToolbarFilters, level: ToolbarLevel): number => activeFilterKeys(f).filter((k) => inMore(k, level)).length;

/** Thẻ lọc dưới thanh: khi có bộ lọc bị khuất trong "Lọc thêm" thì liệt kê mọi bộ lọc đang bật; không thì không cần (giá trị đã đọc được trên thanh). */
export function chipKeys(f: ToolbarFilters, level: ToolbarLevel): FilterKey[] {
  const all = activeFilterKeys(f);
  return all.length > 1 || all.some((k) => inMore(k, level)) ? all : [];
}

export interface SupplierOption {
  supplierId: number;
  code: string;
  name: string;
  shortName: string | null;
  /** Số chuyến của NCC trong tuần đang xem. */
  trips: number;
}

export const supplierOptionLabel = (o: SupplierOption): string => o.shortName?.trim() || o.name || o.code;

/** NCC có chuyến trong tuần: gom các chuyến theo mã NCC (mã là khóa tự nhiên); `ids` đổi mã → supplierId (giá trị của bộ lọc). */
export function weekSupplierOptions(trips: readonly { supplierCode: string; supplierName: string; supplierShortName: string | null }[], ids: ReadonlyMap<string, number>): SupplierOption[] {
  const byCode = new Map<string, SupplierOption>();
  for (const t of trips) {
    const supplierId = ids.get(t.supplierCode);
    if (supplierId === undefined) continue;
    const found = byCode.get(t.supplierCode);
    if (found) found.trips += 1;
    else byCode.set(t.supplierCode, { supplierId, code: t.supplierCode, name: t.supplierName, shortName: t.supplierShortName, trips: 1 });
  }
  return [...byCode.values()].sort((a, b) => supplierOptionLabel(a).localeCompare(supplierOptionLabel(b), 'vi'));
}

/** Khớp tên viết tắt, tên đầy đủ hoặc mã, bỏ dấu ("muoi" khớp "Muối"). NCC khớp từ đầu chuỗi xếp trước; còn lại giữ thứ tự đầu vào. */
export function matchSuppliers(options: readonly SupplierOption[], query: string): SupplierOption[] {
  const q = normalizeText(query.trim());
  if (q === '') return [...options];
  const rank = (o: SupplierOption) => {
    const fields = [o.shortName ?? '', o.name, o.code].map(normalizeText);
    if (fields.some((x) => x.startsWith(q))) return 0;
    return fields.some((x) => x.includes(q)) ? 1 : 2;
  };
  return options
    .map((o) => ({ o, r: rank(o) }))
    .filter((x) => x.r < 2)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.o);
}

/** Phím ↑ ↓ trong danh sách: dừng ở hai đầu; danh sách rỗng = 0. */
export const moveActive = (active: number, key: 'ArrowUp' | 'ArrowDown', count: number): number => Math.max(0, Math.min(active + (key === 'ArrowDown' ? 1 : -1), count - 1));
