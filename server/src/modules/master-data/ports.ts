// Interface lớp Repository của module F02 Danh mục (Controller → Service ← Repository, đặc tả E.0).
// Bước 2: danh sách nhà máy (ô chọn ở màn hình Tài khoản, plan TASK-B02 D2). Bước 3: NL, NCC, cặp chỉ xem (plan TASK-B03).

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
export const SUPPLIER_SORT_COLUMNS = ['supplierCode', 'supplierName', 'supplierType', 'leadTimeDays', 'isActive'] as const;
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
