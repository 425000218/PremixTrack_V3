// Use case: danh mục nguyên liệu, chỉ đọc (BR-31; A5: mọi người đã đăng nhập; GV-08 phân trang, sắp xếp, lọc, tìm).
// Lọc Category, Nhóm (BR-32). NL là danh mục chung: không lọc theo phạm vi nhà máy, như bản FE (plan TASK-B03 E2).
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { CATALOG_REPOSITORY, type CatalogRepository, type Material, type MaterialGroup, type MaterialSortColumn } from '../ports.js';

export interface ListMaterialsInput {
  page: PageRequest;
  category?: string;
  materialGroup?: MaterialGroup;
  isActive?: boolean;
}

@Injectable()
export class ListMaterialsService {
  constructor(@Inject(CATALOG_REPOSITORY) private readonly catalog: CatalogRepository) {}

  async execute(input: ListMaterialsInput): Promise<{ items: Material[]; meta: PageMeta }> {
    const { page } = input;
    const { items, totalItems } = await this.catalog.listMaterials({
      search: page.search,
      category: input.category,
      materialGroup: input.materialGroup,
      isActive: input.isActive,
      // Controller đã giới hạn sort theo MATERIAL_SORT_COLUMNS.
      sort: (page.sort as MaterialSortColumn | undefined) ?? 'materialCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
