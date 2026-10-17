// Interface lớp Repository của module F02 Danh mục (Controller → Service ← Repository, đặc tả E.0).
// Bước 2 chỉ có danh sách nhà máy (ô chọn ở màn hình Tài khoản, plan TASK-B02 D2); bước 3 thêm NL, NCC, cặp.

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

export const FACTORY_SORT_COLUMNS = ['factoryCode', 'factoryName', 'region'] as const;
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
