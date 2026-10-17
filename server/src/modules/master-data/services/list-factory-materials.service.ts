// Use case: cặp nhà máy – nguyên liệu kèm trạng thái theo dõi (DM-09, BR-31; A5; GV-08 phân trang, sắp xếp, lọc, tìm).
// Phạm vi nhà máy (đặc tả 3.4, như bản FE ListFactoryMaterialsService): factoryId ngoài phạm vi → 403;
// không truyền factoryId thì phạm vi ASSIGNED chỉ thấy cặp của nhà máy được gán (plan TASK-B03 E6).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import {
  CATALOG_REPOSITORY,
  type CatalogRepository,
  type FactoryMaterial,
  type FactoryMaterialSortColumn,
  type MaterialGroup,
} from '../ports.js';

export interface ListFactoryMaterialsInput {
  user: AuthUser;
  page: PageRequest;
  factoryId?: number;
  category?: string;
  materialGroup?: MaterialGroup;
  isTracked?: boolean;
  isActive?: boolean;
}

@Injectable()
export class ListFactoryMaterialsService {
  constructor(@Inject(CATALOG_REPOSITORY) private readonly catalog: CatalogRepository) {}

  async execute(input: ListFactoryMaterialsInput): Promise<{ items: FactoryMaterial[]; meta: PageMeta }> {
    const { page, user } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) {
      throw new ForbiddenError('Nhà máy ngoài phạm vi được giao');
    }
    const { items, totalItems } = await this.catalog.listFactoryMaterials({
      search: page.search,
      factoryId: input.factoryId,
      category: input.category,
      materialGroup: input.materialGroup,
      isTracked: input.isTracked,
      isActive: input.isActive,
      onlyUserId: factoryScope(user) === null ? null : user.userId,
      // Controller đã giới hạn sort theo FACTORY_MATERIAL_SORT_COLUMNS.
      sort: (page.sort as FactoryMaterialSortColumn | undefined) ?? 'factoryCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
