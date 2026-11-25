// Interface lớp Repository của module F02 Danh mục (Controller → Service ← Repository, đặc tả E.0).
// Bước 2: danh sách nhà máy (ô chọn ở màn hình Tài khoản, plan TASK-B02 D2). Bước 3: NL, NCC, cặp chỉ xem (plan TASK-B03).

import type { AuditActor } from '../auth/ports.js';
import type { MaterialAttributes } from './domain/catalogRules.js';
import type { FullSystemConfig, SystemConfigUpdate } from './domain/fullSystemConfig.js';

export const REGIONS = ['SOUTH', 'NORTH', 'CENTRAL'] as const;
export type Region = (typeof REGIONS)[number];

export interface Factory {
  factoryId: number;
  factoryCode: string;
  warehouseCode: string;
  factoryName: string | null;
  region: string;
  plantType: string | null;
  isActive: boolean;
}

export const FACTORY_SORT_COLUMNS = ['factoryCode', 'warehouseCode', 'factoryName', 'region', 'plantType', 'isActive'] as const;
export type FactorySortColumn = (typeof FACTORY_SORT_COLUMNS)[number];

export interface FactoryListFilter {
  search?: string;
  region?: Region;
  isActive?: boolean;
  /** Khác null → chỉ nhà máy gán cho tài khoản này (phạm vi ASSIGNED, A3, A5). */
  onlyUserId: number | null;
  sort: FactorySortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = tất cả. */
  limit: number | null;
}

export interface FactoryRepository {
  /** usp_Factory_List. */
  list(filter: FactoryListFilter): Promise<{ items: Factory[]; totalItems: number }>;
}

export const FACTORY_REPOSITORY = Symbol('FactoryRepository');

// ---- Bước 3: danh mục chỉ xem (BR-31). NL, NCC là danh mục chung, không lọc theo phạm vi nhà máy (plan TASK-B03 E2). ----

/** Giá trị cột "Nhóm" (CHECK CK_dim_Material_Group, BR-32). */
export const MATERIAL_GROUPS = ['Premix', 'Ngoài premix'] as const;
export type MaterialGroup = (typeof MATERIAL_GROUPS)[number];

/** Giá trị SupplierType (CHECK CK_dim_Supplier_Type, DM-08). */
export const SUPPLIER_TYPES = ['LOCAL', 'IMPORT'] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];

export interface Material {
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  packingSpec: string | null;
  bagKg: number | null;
  itemType: string | null;
  pic: string | null;
  displayDecimals: number;
  isActive: boolean;
}

export interface Supplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  vendorGroup: string | null;
  country: string | null;
  supplierType: string;
  /** null = chưa có (không thay mặc định ở đây, G3). */
  leadTimeDays: number | null;
  isActive: boolean;
  /** Tên viết tắt hiển thị ở ô hẹp (Q-130); null = chưa có, giao diện hiện tên đầy đủ. */
  shortName: string | null;
}

export interface FactoryMaterial {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  /** Web bật/tắt theo dõi (BR-31). */
  isTracked: boolean;
  /** Cặp còn dùng theo Master (BR-31a). */
  isActive: boolean;
}

export const MATERIAL_SORT_COLUMNS = ['materialCode', 'materialName', 'category', 'materialGroup', 'isActive'] as const;
export type MaterialSortColumn = (typeof MATERIAL_SORT_COLUMNS)[number];
export const SUPPLIER_SORT_COLUMNS = ['supplierCode', 'supplierName', 'supplierType', 'shortName', 'leadTimeDays', 'isActive'] as const;
export type SupplierSortColumn = (typeof SUPPLIER_SORT_COLUMNS)[number];
export const FACTORY_MATERIAL_SORT_COLUMNS = ['factoryCode', 'materialCode', 'materialName', 'category', 'isTracked'] as const;
export type FactoryMaterialSortColumn = (typeof FACTORY_MATERIAL_SORT_COLUMNS)[number];

/** Phần phân trang, sắp xếp chung của các bộ lọc danh mục. `limit` null = tất cả. */
interface ListWindow<S extends string> {
  search?: string;
  sort: S;
  order: 'asc' | 'desc';
  offset: number;
  limit: number | null;
}

export interface MaterialListFilter extends ListWindow<MaterialSortColumn> {
  category?: string;
  materialGroup?: MaterialGroup;
  isActive?: boolean;
}

export interface SupplierListFilter extends ListWindow<SupplierSortColumn> {
  supplierType?: SupplierType;
  isActive?: boolean;
  /** true = chỉ NCC chưa có tên viết tắt; false = chỉ NCC đã có (Q-130). */
  missingShortName?: boolean;
}

export interface FactoryMaterialListFilter extends ListWindow<FactoryMaterialSortColumn> {
  factoryId?: number;
  category?: string;
  materialGroup?: MaterialGroup;
  isTracked?: boolean;
  isActive?: boolean;
  /** Khác null → chỉ cặp của nhà máy gán cho tài khoản này (phạm vi ASSIGNED, A3, A5). */
  onlyUserId: number | null;
}

export interface CatalogRepository {
  /** usp_Material_List. */
  listMaterials(filter: MaterialListFilter): Promise<{ items: Material[]; totalItems: number }>;
  /** usp_Material_ListCategories: Category khác nhau, đã sắp xếp. */
  listMaterialCategories(): Promise<string[]>;
  /** usp_Supplier_List. */
  listSuppliers(filter: SupplierListFilter): Promise<{ items: Supplier[]; totalItems: number }>;
  /** usp_FactoryMaterial_List. */
  listFactoryMaterials(filter: FactoryMaterialListFilter): Promise<{ items: FactoryMaterial[]; totalItems: number }>;
}

export const CATALOG_REPOSITORY = Symbol('CatalogRepository');

// ---- Bước 9 (F02b): sửa thuộc tính, bật/tắt theo dõi, cấu hình chung, ngưỡng theo cặp. Mỗi hàm ghi là MỘT SP có transaction và
// nhật ký riêng (BR-53); SP ném 50404 khi không có đối tượng, 50409 khi thiếu xác nhận BR-52. ----

export interface CatalogWriteRepository {
  /** usp_Material_UpdateAttributes: chỉ PIC và số lẻ hiển thị (BR-31). */
  updateMaterialAttributes(materialId: number, attributes: MaterialAttributes, actor: AuditActor): Promise<void>;
  /** usp_Supplier_UpdateLeadTime: null = chưa có lead time. */
  updateSupplierLeadTime(supplierId: number, leadTimeDays: number | null, actor: AuditActor): Promise<void>;
  /** usp_Supplier_UpdateShortName: null = xóa tên viết tắt; trùng NCC khác → 50409 (Q-130). */
  updateSupplierShortName(supplierId: number, shortName: string | null, actor: AuditActor): Promise<void>;
  /** usp_FactoryMaterial_SetTracking: tắt cặp còn PO Pending mà thiếu `confirmDeactivate` → SP ném 50409 (BR-52), không ghi gì. */
  setTracking(factoryId: number, materialId: number, isTracked: boolean, confirmDeactivate: boolean, actor: AuditActor): Promise<void>;
}

export const CATALOG_WRITE_REPOSITORY = Symbol('CatalogWriteRepository');

/** Dòng cfg_System kèm người sửa gần nhất (usp_Config_Get). */
export interface SystemConfigRecord extends FullSystemConfig {
  /** Tên đăng nhập người sửa gần nhất; null khi chưa ai sửa. */
  updatedByName: string | null;
  /** UTC, ISO 8601. */
  updatedAt: string | null;
}

/** Dòng cfg_Stock_Threshold kèm mã, tên (usp_Threshold_List). */
export interface ThresholdRecord {
  thresholdId: number;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  warningDays: number | null;
  overstockDays: number | null;
  safetyDays: number | null;
  deliveryDays: number | null;
  deliveryQtyKg: number | null;
  note: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
}

export const THRESHOLD_SORT_COLUMNS = [
  'factoryCode',
  'materialCode',
  'materialName',
  'warningDays',
  'overstockDays',
  'safetyDays',
  'deliveryQtyKg',
  'updatedAt',
] as const;
export type ThresholdSortColumn = (typeof THRESHOLD_SORT_COLUMNS)[number];

export interface ThresholdListFilter {
  search?: string;
  factoryId?: number;
  materialId?: number;
  /** Khác null → chỉ nhà máy gán cho tài khoản này (phạm vi ASSIGNED, G5). */
  onlyUserId: number | null;
  sort: ThresholdSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = tất cả. */
  limit: number | null;
}

/** Giá trị ghi đè của một cặp; null = dùng mặc định. */
export interface ThresholdValues {
  warningDays: number | null;
  overstockDays: number | null;
  safetyDays: number | null;
  deliveryDays: number | null;
  deliveryQtyKg: number | null;
  note: string | null;
}

export interface ConfigRepository {
  /** usp_Config_Get (không khóa). */
  getSystemConfig(): Promise<SystemConfigRecord>;
  /** usp_Threshold_List. */
  listThresholds(filter: ThresholdListFilter): Promise<{ items: ThresholdRecord[]; totalItems: number }>;
  /**
   * Một transaction: usp_Config_Get khóa dòng cấu hình → `guard(cấu hình hiện tại, MỌI ngưỡng ghi đè)` → usp_Config_Update.
   * `guard` là quy tắc của Service (domain), ném lỗi thì không ghi gì; khóa bảo đảm không ai ghi đè ngưỡng chen giữa (BR-12b).
   */
  updateSystemConfig(
    next: SystemConfigUpdate,
    actor: AuditActor,
    guard: (current: SystemConfigRecord, overrides: ThresholdRecord[]) => void,
  ): Promise<void>;
  /** Một transaction: khóa cấu hình → `guard(cấu hình hiện tại)` → usp_Threshold_Upsert. Trả ThresholdID. */
  upsertThreshold(
    factoryId: number,
    materialId: number,
    values: ThresholdValues,
    actor: AuditActor,
    guard: (current: SystemConfigRecord) => void,
  ): Promise<number>;
  /** usp_Threshold_Delete. */
  deleteThreshold(factoryId: number, materialId: number, actor: AuditActor): Promise<void>;
}

export const CONFIG_REPOSITORY = Symbol('ConfigRepository');
