// Use case: danh sách cần mua (US-SUP-10; đặc tả 5.9). Quyết phạm vi nhà máy (G5) và gọi repository; SP lọc, tìm, sắp xếp, cắt trang.
// Quyền purchase-need.view kiểm ở Guard (route). Nhà máy được lọc ngoài phạm vi → 403.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { NeedStatus } from '../domain/needRules.js';
import { PURCHASE_NEED_REPOSITORY, type NeedSortColumn, type PurchaseNeedRecord, type PurchaseNeedRepository } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-purchase-requests.service.js';

export interface ListPurchaseNeedsInput {
  user: AuthUser;
  page: PageRequest;
  status?: NeedStatus;
  factoryId?: number;
}

@Injectable()
export class ListPurchaseNeedsService {
  constructor(@Inject(PURCHASE_NEED_REPOSITORY) private readonly needs: PurchaseNeedRepository) {}

  async execute(input: ListPurchaseNeedsInput): Promise<{ items: PurchaseNeedRecord[]; meta: PageMeta }> {
    const { user, page } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    const { items, totalItems } = await this.needs.list({
      search: page.search,
      status: input.status,
      factoryId: input.factoryId,
      onlyUserId: scope === null ? null : user.userId,
      // Controller đã giới hạn sort theo NEED_SORT_COLUMNS. Mặc định: dòng mới nhất trước.
      sort: (page.sort as NeedSortColumn | undefined) ?? 'createdAt',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
    return { items: items.filter((n) => canAccessFactory(user, n.factoryId)), meta: buildPageMeta(page, totalItems) };
  }
}
