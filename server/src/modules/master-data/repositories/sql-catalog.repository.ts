// Lớp 3: danh mục chỉ xem — gọi usp_Material_List, usp_Material_ListCategories, usp_Supplier_List,
// usp_FactoryMaterial_List qua ProcedureService (GV-03), tham số khai kiểu. Không chứa quy tắc nghiệp vụ.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type {
  CatalogRepository,
  FactoryMaterial,
  FactoryMaterialListFilter,
  Material,
  MaterialListFilter,
  Supplier,
  SupplierListFilter,
} from '../ports.js';

export interface MaterialRow {
  MaterialID: number;
  MaterialCode: string;
  MaterialName: string;
  Category: string;
  MaterialGroup: string;
  PackingSpec: string | null;
  BagKg: number | null;
  ItemType: string | null;
  PIC: string | null;
  DisplayDecimals: number;
  IsActive: boolean;
}

export interface SupplierRow {
  SupplierID: number;
  SupplierCode: string;
  SupplierName: string;
  VendorGroup: string | null;
  Country: string | null;
  SupplierType: string;
  LeadTimeDays: number | null;
  IsActive: boolean;
  ShortName: string | null;
}

export interface FactoryMaterialRow {
  FactoryID: number;
  FactoryCode: string;
  FactoryName: string | null;
  MaterialID: number;
  MaterialCode: string;
  MaterialName: string;
  Category: string;
  MaterialGroup: string;
  IsTracked: boolean;
  IsActive: boolean;
}

export function toMaterial(row: MaterialRow): Material {
  return {
    materialId: row.MaterialID,
    materialCode: row.MaterialCode,
    materialName: row.MaterialName,
    category: row.Category,
    materialGroup: row.MaterialGroup,
    packingSpec: row.PackingSpec,
    bagKg: row.BagKg === null ? null : Number(row.BagKg),
    itemType: row.ItemType,
    pic: row.PIC,
    displayDecimals: Number(row.DisplayDecimals),
    isActive: Boolean(row.IsActive),
  };
}

export function toSupplier(row: SupplierRow): Supplier {
  return {
    supplierId: row.SupplierID,
    supplierCode: row.SupplierCode,
    supplierName: row.SupplierName,
    vendorGroup: row.VendorGroup,
    country: row.Country,
    supplierType: row.SupplierType,
    leadTimeDays: row.LeadTimeDays === null ? null : Number(row.LeadTimeDays),
    isActive: Boolean(row.IsActive),
    shortName: row.ShortName ?? null,
  };
}

export function toFactoryMaterial(row: FactoryMaterialRow): FactoryMaterial {
  return {
    factoryId: row.FactoryID,
    factoryCode: row.FactoryCode,
    factoryName: row.FactoryName,
    materialId: row.MaterialID,
    materialCode: row.MaterialCode,
    materialName: row.MaterialName,
    category: row.Category,
    materialGroup: row.MaterialGroup,
    isTracked: Boolean(row.IsTracked),
    isActive: Boolean(row.IsActive),
  };
}

/** Tham số phân trang, sắp xếp chung của các SP danh sách. */
function windowParams(filter: { search?: string; sort: string; order: 'asc' | 'desc'; offset: number; limit: number | null }): ProcParams {
  return {
    Search: { type: sql.NVarChar(100), value: filter.search ?? null },
    SortColumn: { type: sql.NVarChar(20), value: filter.sort },
    SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
    Offset: { type: sql.Int, value: filter.offset },
    Limit: { type: sql.Int, value: filter.limit },
  };
}

@Injectable()
export class SqlCatalogRepository implements CatalogRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  /** SP danh sách trả 2 tập kết quả: (1) TotalItems; (2) các dòng của trang. */
  private async page<R, T>(procedure: string, params: ProcParams, map: (row: R) => T): Promise<{ items: T[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti(procedure, params);
    const totalItems = Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0);
    return { items: ((rows ?? []) as unknown as R[]).map(map), totalItems };
  }

  listMaterials(filter: MaterialListFilter): Promise<{ items: Material[]; totalItems: number }> {
    return this.page('usp_Material_List', {
      Category: { type: sql.NVarChar(50), value: filter.category ?? null },
      MaterialGroup: { type: sql.NVarChar(20), value: filter.materialGroup ?? null },
      IsActive: { type: sql.Bit, value: filter.isActive ?? null },
      ...windowParams(filter),
    }, toMaterial);
  }

  async listMaterialCategories(): Promise<string[]> {
    const rows = await this.procedures.query<{ Category: string }>('usp_Material_ListCategories');
    return rows.map((r) => r.Category);
  }

  listSuppliers(filter: SupplierListFilter): Promise<{ items: Supplier[]; totalItems: number }> {
    return this.page('usp_Supplier_List', {
      SupplierType: { type: sql.NVarChar(10), value: filter.supplierType ?? null },
      IsActive: { type: sql.Bit, value: filter.isActive ?? null },
      MissingShortName: { type: sql.Bit, value: filter.missingShortName ?? null },
      ...windowParams(filter),
    }, toSupplier);
  }

  listFactoryMaterials(filter: FactoryMaterialListFilter): Promise<{ items: FactoryMaterial[]; totalItems: number }> {
    return this.page('usp_FactoryMaterial_List', {
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      Category: { type: sql.NVarChar(50), value: filter.category ?? null },
      MaterialGroup: { type: sql.NVarChar(20), value: filter.materialGroup ?? null },
      IsTracked: { type: sql.Bit, value: filter.isTracked ?? null },
      IsActive: { type: sql.Bit, value: filter.isActive ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      ...windowParams(filter),
    }, toFactoryMaterial);
  }
}
