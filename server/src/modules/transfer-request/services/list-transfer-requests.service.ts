// Use case: danh sách đề nghị điều chuyển (US-SUP-13; BR-63, BR-66; AC-SUP-13.9, .10). Quyết phạm vi nhà máy (G5) và gọi repository;
// SP lọc, tìm, sắp xếp, cắt trang. Quyền transfer-request.view kiểm ở Guard. ASSIGNED chỉ thấy đề nghị có bên cho hoặc bên nhận thuộc nhà máy gán;
// bộ lọc `factoryId` (bên cho hoặc bên nhận) ngoài phạm vi → 403. Lọc riêng bên cho / bên nhận không báo 403: kết quả vẫn bị giới hạn theo phạm vi.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { TransferRequestStatus } from '../domain/requestRules.js';
import { TRANSFER_REQUEST_REPOSITORY, type TransferRequestRecord, type TransferRequestRepository, type TransferRequestSortColumn } from '../ports.js';
import { canSeeRequest, FACTORY_OUT_OF_SCOPE, onlyUserIdOf } from './access.js';

export interface ListTransferRequestsInput {
  user: AuthUser;
  page: PageRequest;
  status?: TransferRequestStatus;
  fromFactoryId?: number;
  toFactoryId?: number;
  factoryId?: number;
  materialId?: number;
  dateFrom?: string;
  dateTo?: string;
}

@Injectable()
export class ListTransferRequestsService {
  constructor(@Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository) {}

  async execute(input: ListTransferRequestsInput): Promise<{ items: TransferRequestRecord[]; meta: PageMeta }> {
    const { user, page } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const { items, totalItems } = await this.requests.list({
      search: page.search,
      status: input.status,
      fromFactoryId: input.fromFactoryId,
      toFactoryId: input.toFactoryId,
      factoryId: input.factoryId,
      materialId: input.materialId,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      onlyUserId: onlyUserIdOf(user),
      // Controller đã giới hạn sort theo TRANSFER_REQUEST_SORT_COLUMNS. Mặc định: đề nghị mới nhất trước.
      sort: (page.sort as TransferRequestSortColumn | undefined) ?? 'createdAt',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
    return { items: items.filter((r) => canSeeRequest(user, r)), meta: buildPageMeta(page, totalItems) };
  }
}
