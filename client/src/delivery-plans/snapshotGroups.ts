// Phạm vi và nhóm của "Chụp lịch" (US-DEL-02, AC-DEL-02.8): lọc chuyến đã lưu theo nhà máy · NCC · loại hàng ('' = tất cả), rồi chia thành các nhóm,
// mỗi nhóm một ảnh ("Xuất theo"). Chép ý từ snapshotGroups.ts và filterSnapshotTrips (planView.ts) của bản FE (TASK-050), đổi theo bản 3:
//  - nhãn nhóm NCC là MÃ NCC (không phải tên rút gọn) nên ảnh "Theo NCC" giữ đúng tên file lich-giao-<mã NCC>-<yyyyMMdd>.png của AC-DEL-02.4;
//  - tên file đi qua `fileSafe` (bỏ dấu, ký tự ngoài A-Z a-z 0-9 . _ - thành _), không dùng thẳng nhãn như FE.
// Hàm thuần: không gọi API, không đọc đồng hồ. Không tính nghiệp vụ (G3): chỉ lọc và gom chuyến server trả.
import type { Trip } from './planTrips';

export type ExportKind = 'scope' | 'factory' | 'supplier' | 'category' | 'material';
export const EXPORT_KINDS: ExportKind[] = ['scope', 'factory', 'supplier', 'category', 'material'];

export interface SnapshotScopeFilter {
  /** '' = tất cả. */
  factory: string;
  supplier: string;
  category: string;
}

export interface ExportGroup extends SnapshotScopeFilter {
  /** Nhãn ngắn để đặt tên file (chưa làm sạch; tên file dùng `groupFileName`). */
  label: string;
  /** "Mã Tên" nguyên liệu khi xuất theo nguyên liệu (ghi thêm vào dòng phạm vi trên ảnh); '' ở kiểu khác. */
  material: string;
  trips: Trip[];
}

/** Chuyến thuộc phạm vi; `categoryOf` tra loại hàng theo mã NL (danh mục nguyên liệu), không biết thì ''. */
export function filterSnapshotTrips(trips: Trip[], scope: SnapshotScopeFilter, categoryOf: (materialCode: string) => string): Trip[] {
  return trips.filter(
    (t) => (!scope.factory || t.factoryCode === scope.factory) && (!scope.supplier || t.supplierCode === scope.supplier) && (!scope.category || categoryOf(t.materialCode) === scope.category),
  );
}

/** Loại hàng có chuyến đã lưu (bỏ ''), xếp theo tên: danh sách chọn "Loại hàng". */
export function snapshotCategories(trips: Trip[], categoryOf: (materialCode: string) => string): string[] {
  return [...new Set(trips.map((t) => categoryOf(t.materialCode)))].filter((c) => c !== '').sort((a, b) => a.localeCompare(b));
}

/**
 * Chia `trips` (đã lọc theo phạm vi) thành nhóm theo kiểu xuất. "scope" = đúng một nhóm theo bộ lọc hiện tại (rỗng nếu không có chuyến).
 * Nhóm xếp theo nhãn để thứ tự file ổn định.
 */
export function groupSnapshotTrips(kind: ExportKind, trips: Trip[], scope: SnapshotScopeFilter, categoryOf: (materialCode: string) => string): ExportGroup[] {
  if (trips.length === 0) return [];
  if (kind === 'scope') {
    const label = [scope.factory, scope.supplier, scope.category].filter(Boolean).join('-') || 'tat-ca';
    return [{ label, material: '', factory: scope.factory, supplier: scope.supplier, category: scope.category, trips }];
  }
  const groups = new Map<string, ExportGroup>();
  for (const t of trips) {
    const category = categoryOf(t.materialCode);
    const keyed =
      kind === 'factory'
        ? { key: t.factoryCode, label: t.factoryCode, factory: t.factoryCode, supplier: scope.supplier, category: scope.category, material: '' }
        : kind === 'supplier'
          ? { key: t.supplierCode, label: t.supplierCode, factory: scope.factory, supplier: t.supplierCode, category: scope.category, material: '' }
          : kind === 'category'
            ? { key: category || '-', label: category || 'khac', factory: scope.factory, supplier: scope.supplier, category, material: '' }
            : { key: t.materialCode, label: t.materialCode, factory: scope.factory, supplier: scope.supplier, category: scope.category, material: `${t.materialCode} ${t.materialName}` };
    const group = groups.get(keyed.key) ?? { label: keyed.label, factory: keyed.factory, supplier: keyed.supplier, category: keyed.category, material: keyed.material, trips: [] };
    group.trips.push(t);
    groups.set(keyed.key, group);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Làm sạch một phần tên file: bỏ dấu tiếng Việt, ký tự ngoài A-Z a-z 0-9 . _ - thành _, không bắt đầu bằng dấu chấm, tối đa 60 ký tự. */
export function fileSafe(label: string): string {
  const plain = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
    .replace(/\u0110/g, 'D');
  const safe = plain.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 60);
  return safe || '_';
}

const ymd = (weekStart: string) => weekStart.split('-').join('');

/** Tên file ảnh của một nhóm: `lich-giao-<nhãn đã làm sạch>-<yyyyMMdd của Thứ 2>.png` (nhóm NCC: nhãn = mã NCC, đúng AC-DEL-02.4). */
export const groupFileName = (label: string, weekStart: string) => `lich-giao-${fileSafe(label)}-${ymd(weekStart)}.png`;

/** Tên file ZIP của "Xuất theo": `lich-giao-<kiểu>-<yyyyMMdd>.zip`. */
export const exportZipName = (kind: ExportKind, weekStart: string) => `lich-giao-${kind}-${ymd(weekStart)}.zip`;
