// Use case: danh sách TO (plan TASK-TO, US-TO-01, US-TO-02, US-TO-04). Quyết phạm vi nhà máy (BR-45) và gọi repository;
// trạng thái hiển thị tính ở domain. Quyền transfer.view kiểm ở Guard (route).
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { TransferStatus } from '../domain/transferStatus.js';
import { TRANSFER_REPOSITORY, type TransferRepository, type TransferSortColumn } from '../ports.js';
import { toTransferLineView, type TransferLineView } from './transfer-view.js';

export interface ListTransfersInput {
  user: AuthUser;
  page: PageRequest;
  status?: TransferStatus;
  fromFactoryId?: number;
  toFactoryId?: number;
  materialId?: number;
  category?: string;
  materialGroup?: string;
  shippedFrom?: string;
  shippedTo?: string;
  inTransitOnly?: boolean;
}

@Injectable()
export class ListTransfersService {
  constructor(@Inject(TRANSFER_REPOSITORY) private readonly transfers: TransferRepository) {}

  async execute(input: ListTransfersInput): Promise<{ items: TransferLineView[]; meta: PageMeta }> {
    const { page, user } = input;
    const scope = factoryScope(user);
    const { items, totalItems, context } = await this.transfers.list({
      search: page.search,
      status: input.status,
      fromFactoryId: input.fromFactoryId,
      toFactoryId: input.toFactoryId,
      materialId: input.materialId,
      category: input.category,
      materialGroup: input.materialGroup,
      shippedFrom: input.shippedFrom,
      shippedTo: input.shippedTo,
      inTransitOnly: input.inTransitOnly,
      // ASSIGNED: SP lọc theo nhà máy gán của tài khoản (BR-45). ALL: không giới hạn.
      onlyUserId: scope === null ? null : user.userId,
      // Controller đã giới hạn sort theo TRANSFER_SORT_COLUMNS. Mặc định: số TO giảm dần (AC-LOC-04.8).
      sort: (page.sort as TransferSortColumn | undefined) ?? 'transferNumber',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return {
      items: items.map((line) => toTransferLineView(line, context)),
      meta: buildPageMeta(page, totalItems),
    };
  }
}
