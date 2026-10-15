// Dữ liệu Master Data đã đọc từ file và quy tắc kiểm (BR-02, BR-22a, BR-31, BR-32, Q-019).
// Hàm thuần: không đọc file, không chạm CSDL.
import type { RowIssue } from './rowIssue.js';

export type { RowIssue };

export type Region = 'SOUTH' | 'NORTH' | 'CENTRAL';
export type MaterialGroup = 'Premix' | 'Ngoài premix';
export type SupplierType = 'LOCAL' | 'IMPORT';

export const REGIONS: readonly Region[] = ['SOUTH', 'NORTH', 'CENTRAL'];
export const MATERIAL_GROUPS: readonly MaterialGroup[] = ['Premix', 'Ngoài premix'];

/** Vị trí dòng trong file để báo lỗi dễ tìm (row đánh số như Excel, bắt đầu từ 1). */
export interface RowRef {
  sheet: string;
  row: number;
}

export interface MasterPlant extends RowRef {
  factoryCode: string;
  factoryName: string | null;
  region: string;
  plantType: string | null;
  warehouseCode: string;
}

export interface MasterItem extends RowRef {
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  packingSpec: string | null;
  /** null = hàng xá (ô "Bao (kg)" rỗng) */
  bagKg: number | null;
  uom: string;
  itemType: string | null;
}

export interface MasterPlantItem extends RowRef {
  warehouseCode: string;
  materialCode: string;
}

export interface MasterVendor extends RowRef {
  supplierCode: string;
  supplierName: string;
  vendorGroup: string;
  country: string | null;
}

export interface MasterData {
  plants: MasterPlant[];
  items: MasterItem[];
  plantItems: MasterPlantItem[];
  vendors: MasterVendor[];
}

/** Độ dài tối đa theo cột của schema (database/lean/PremixTrack_Lean_Schema.sql). */
export const MAX_LENGTH = {
  factoryCode: 10,
  warehouseCode: 10,
  factoryName: 200,
  plantType: 20,
  materialCode: 20,
  materialName: 250,
  category: 50,
  packingSpec: 50,
  itemType: 10,
  supplierCode: 20,
  supplierName: 250,
  vendorGroup: 20,
  country: 50,
} as const;

/** AC-T2.01: Group bắt đầu LOC_ → LOCAL, FOR_ → IMPORT; khác → null (lỗi dòng). */
export function supplierTypeFromGroup(group: string): SupplierType | null {
  const upper = group.trim().toUpperCase();
  if (upper.startsWith('LOC_')) return 'LOCAL';
  if (upper.startsWith('FOR_')) return 'IMPORT';
  return null;
}

/** Kiểm toàn bộ dữ liệu Master; trả danh sách lỗi (rỗng = hợp lệ). */
export function validateMasterData(data: MasterData): RowIssue[] {
  const issues: RowIssue[] = [];
  const add = (ref: RowRef, column: string, message: string) =>
    issues.push({ sheet: ref.sheet, row: ref.row, column, message });

  const checkLength = (ref: RowRef, column: string, value: string | null, max: number) => {
    if (value !== null && value.length > max) add(ref, column, `Dài quá ${max} ký tự`);
  };

  const checkDuplicate = <T extends RowRef>(rows: T[], keyOf: (r: T) => string, column: string) => {
    const seen = new Map<string, number>();
    for (const r of rows) {
      const key = keyOf(r).toUpperCase();
      const first = seen.get(key);
      if (first !== undefined) add(r, column, `Trùng với dòng ${first}`);
      else seen.set(key, r.row);
    }
  };

  // Plants
  for (const p of data.plants) {
    if (!REGIONS.includes(p.region as Region)) add(p, 'Region', `Giá trị "${p.region}" không thuộc ${REGIONS.join(', ')}`);
    if (/[\s,;]/.test(p.warehouseCode)) add(p, 'Org codes', 'Một nhà máy chỉ có một mã kho (Q-019)');
    checkLength(p, 'Mã nhà máy', p.factoryCode, MAX_LENGTH.factoryCode);
    checkLength(p, 'Org codes', p.warehouseCode, MAX_LENGTH.warehouseCode);
    checkLength(p, 'Tên nhà máy', p.factoryName, MAX_LENGTH.factoryName);
    checkLength(p, 'Type', p.plantType, MAX_LENGTH.plantType);
  }
  checkDuplicate(data.plants, (p) => p.factoryCode, 'Mã nhà máy');
  checkDuplicate(data.plants, (p) => p.warehouseCode, 'Org codes');

  // Items
  for (const i of data.items) {
    if (!MATERIAL_GROUPS.includes(i.materialGroup as MaterialGroup)) {
      add(i, 'Nhóm', `Giá trị "${i.materialGroup}" không thuộc ${MATERIAL_GROUPS.join(', ')}`);
    }
    if (i.bagKg !== null && !(Number.isFinite(i.bagKg) && i.bagKg > 0)) add(i, 'Bao (kg)', 'Phải là số dương hoặc để trống');
    if (i.uom.trim().toLowerCase() !== 'kg') add(i, 'UOM', `Đơn vị "${i.uom}" không phải Kg`);
    checkLength(i, 'Item code', i.materialCode, MAX_LENGTH.materialCode);
    checkLength(i, 'Item name', i.materialName, MAX_LENGTH.materialName);
    checkLength(i, 'Category', i.category, MAX_LENGTH.category);
    checkLength(i, 'Quy cách', i.packingSpec, MAX_LENGTH.packingSpec);
    checkLength(i, 'Item type', i.itemType, MAX_LENGTH.itemType);
  }
  checkDuplicate(data.items, (i) => i.materialCode, 'Item code');

  // Vendors
  for (const v of data.vendors) {
    if (supplierTypeFromGroup(v.vendorGroup) === null) add(v, 'Group', `Group "${v.vendorGroup}" phải bắt đầu bằng LOC_ hoặc FOR_`);
    checkLength(v, 'Vendor account', v.supplierCode, MAX_LENGTH.supplierCode);
    checkLength(v, 'Vendor name', v.supplierName, MAX_LENGTH.supplierName);
    checkLength(v, 'Group', v.vendorGroup, MAX_LENGTH.vendorGroup);
    checkLength(v, 'Country', v.country, MAX_LENGTH.country);
  }
  checkDuplicate(data.vendors, (v) => v.supplierCode, 'Vendor account');

  // Plant Items: mã kho và mã NL phải có trong sheet Plants, Items của cùng file (BR-02, BR-21)
  const warehouses = new Set(data.plants.map((p) => p.warehouseCode.toUpperCase()));
  const materials = new Set(data.items.map((i) => i.materialCode.toUpperCase()));
  for (const pi of data.plantItems) {
    if (!warehouses.has(pi.warehouseCode.toUpperCase())) add(pi, 'Org code', `Mã kho "${pi.warehouseCode}" không có trong sheet Plants`);
    if (!materials.has(pi.materialCode.toUpperCase())) add(pi, 'Item code', `Mã "${pi.materialCode}" không có trong sheet Items`);
  }
  checkDuplicate(data.plantItems, (pi) => `${pi.warehouseCode}|${pi.materialCode}`, 'Org code + Item code');

  return issues;
}
