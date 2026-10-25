// Use case: danh sách lệnh khóa (US-LOC-02, US-VIE-03; BR-28). Quyết phạm vi nhà máy (G5) và gọi repository.
// Quyền block.view kiểm ở Guard (route). Nhà máy được lọc ngoài phạm vi → 403; ASSIGNED chỉ nhận dòng nhà máy được gán.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { BLOCK_REPOSITORY, type BlockRepository, type BlockSortColumn } from '../ports.js';
import { toBlockView, type BlockView } from './block-view.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ListBlocksInput {
  user: AuthUser;
  page: PageRequest;
  factoryId?: number;
  materialId?: number;
  status?: 'ACTIVE' | 'RELEASED';
}

@Injectable()
export class ListBlocksService {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  async execute(input: ListBlocksInput): Promise<{ items: BlockView[]; meta: PageMeta }> {
    const { user, page } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    const { items, totalItems } = await this.blocks.list({
      search: page.search,
      factoryId: input.factoryId,
      materialId: input.materialId,
      status: input.status,
      onlyUserId: scope === null ? null : user.userId,
      // Controller đã giới hạn sort theo BLOCK_SORT_COLUMNS. Mặc định: lệnh mới nhất trước.
      sort: (page.sort as BlockSortColumn | undefined) ?? 'startDate',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return {
      // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
      items: items.filter((b) => canAccessFactory(user, b.factoryId)).map(toBlockView),
      meta: buildPageMeta(page, totalItems),
    };
  }
}
