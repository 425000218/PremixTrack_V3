// Use case: danh sách đề nghị mua (US-SUP-07; BR-27). Quyết phạm vi nhà máy (G5) và gọi repository; SP lọc, tìm, sắp xếp, cắt trang.
// Quyền purchase-request.view kiểm ở Guard (route). Nhà máy được lọc ngoài phạm vi → 403.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { RequestStatus } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, type PurchaseRequestRecord, type PurchaseRequestRepository, type RequestSortColumn } from '../ports.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ListPurchaseRequestsInput {
  user: AuthUser;
  page: PageRequest;
  status?: RequestStatus;
  factoryId?: number;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable()
export class ListPurchaseRequestsService {
  constructor(@Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository) {}

  async execute(input: ListPurchaseRequestsInput): Promise<{ items: PurchaseRequestRecord[]; meta: PageMeta }> {
    const { user, page } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    const { items, totalItems } = await this.requests.list({
      search: page.search,
      status: input.status,
      factoryId: input.factoryId,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      onlyUserId: scope === null ? null : user.userId,
      // Controller đã giới hạn sort theo REQUEST_SORT_COLUMNS. Mặc định: số đề nghị giảm dần (AC-SUP-07.37).
      sort: (page.sort as RequestSortColumn | undefined) ?? 'requestCode',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
    return { items: items.filter((r) => canAccessFactory(user, r.factoryId)), meta: buildPageMeta(page, totalItems) };
  }
}
