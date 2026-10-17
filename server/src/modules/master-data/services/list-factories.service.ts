// Use case: danh sách nhà máy (A5: mọi người đã đăng nhập, dùng làm ô chọn; GV-08 phân trang, sắp xếp, lọc, tìm).
// Dữ liệu lọc theo phạm vi nhà máy của người gọi (đặc tả 3.4): phạm vi ASSIGNED chỉ thấy nhà máy được gán (domain factoryScope).
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { FACTORY_REPOSITORY, type Factory, type FactoryRepository, type FactorySortColumn, type Region } from '../ports.js';

export interface ListFactoriesInput {
  user: AuthUser;
  page: PageRequest;
  region?: Region;
  isActive?: boolean;
}

@Injectable()
export class ListFactoriesService {
  constructor(@Inject(FACTORY_REPOSITORY) private readonly factories: FactoryRepository) {}

  async execute(input: ListFactoriesInput): Promise<{ items: Factory[]; meta: PageMeta }> {
    const { page } = input;
    const { items, totalItems } = await this.factories.list({
      search: page.search,
      region: input.region,
      isActive: input.isActive,
      onlyUserId: factoryScope(input.user) === null ? null : input.user.userId,
      // Controller đã giới hạn sort theo FACTORY_SORT_COLUMNS.
      sort: (page.sort as FactorySortColumn | undefined) ?? 'factoryCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
