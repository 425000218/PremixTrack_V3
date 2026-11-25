// Use case: danh mục nhà cung cấp, chỉ đọc (BR-31; A5: mọi người đã đăng nhập; GV-08 phân trang, sắp xếp, lọc, tìm).
// NCC không gắn nhà máy nên không lọc theo phạm vi, như bản FE (plan TASK-B03 E2).
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { CATALOG_REPOSITORY, type CatalogRepository, type Supplier, type SupplierSortColumn, type SupplierType } from '../ports.js';

export interface ListSuppliersInput {
  page: PageRequest;
  supplierType?: SupplierType;
  isActive?: boolean;
  missingShortName?: boolean;
}

@Injectable()
export class ListSuppliersService {
  constructor(@Inject(CATALOG_REPOSITORY) private readonly catalog: CatalogRepository) {}

  async execute(input: ListSuppliersInput): Promise<{ items: Supplier[]; meta: PageMeta }> {
    const { page } = input;
    const { items, totalItems } = await this.catalog.listSuppliers({
      search: page.search,
      supplierType: input.supplierType,
      isActive: input.isActive,
      missingShortName: input.missingShortName,
      // Controller đã giới hạn sort theo SUPPLIER_SORT_COLUMNS.
      sort: (page.sort as SupplierSortColumn | undefined) ?? 'supplierCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
