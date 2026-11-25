// Gọi API tra cứu danh mục (F02a, plan TASK-B03): /factories, /materials, /materials/categories, /suppliers, /factory-materials.
// A5: mọi người đã đăng nhập gọi được; phạm vi nhà máy lọc ở server. Danh mục chỉ xem, không có hàm ghi (BR-31).
import { apiGet, type ApiSuccess } from '../api/client';

export interface Factory {
  factoryId: number;
  factoryCode: string;
  warehouseCode: string;
  factoryName: string | null;
  region: string;
  plantType: string | null;
  isActive: boolean;
}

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
  leadTimeDays: number | null;
  isActive: boolean;
  /** Tên viết tắt hiển thị ở ô hẹp (Q-130); null = chưa có. */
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
  isTracked: boolean;
  isActive: boolean;
}

/** Đường dẫn danh sách → kiểu dòng. */
export interface CatalogLists {
  '/factories': Factory;
  '/materials': Material;
  '/suppliers': Supplier;
  '/factory-materials': FactoryMaterial;
}

export function listCatalog<P extends keyof CatalogLists>(path: P, queryString: string, signal?: AbortSignal): Promise<ApiSuccess<CatalogLists[P][]>> {
  return apiGet<CatalogLists[P][]>(`${path}?${queryString}`, signal);
}

export async function listMaterialCategories(): Promise<string[]> {
  return (await apiGet<string[]>('/materials/categories')).data;
}

/** Mọi nhà máy người gọi được thấy (A5), dùng làm ô lọc của tab Cặp theo dõi. */
export async function listFactoryOptions(): Promise<Factory[]> {
  return (await apiGet<Factory[]>('/factories?pageSize=all')).data;
}
