// Use case: danh sách đề nghị điều chuyển (US-SUP-13; BR-63, BR-66; AC-SUP-13.9, .10). Quyết phạm vi nhà máy (G5) và gọi repository;
// SP lọc, tìm, sắp xếp, cắt trang. Quyền transfer-request.view kiểm ở Guard. ASSIGNED chỉ thấy đề nghị có bên cho hoặc bên nhận thuộc nhà máy gán;
// bộ lọc `factoryId` (bên cho hoặc bên nhận) ngoài phạm vi → 403. Lọc riêng bên cho / bên nhận không báo 403: kết quả vẫn bị giới hạn theo phạm vi.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, type AuthUser } from '../../auth/domain/AuthUser.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { defaultPlannedShipDate } from '../domain/erpTransfer.js';
import type { TransferRequestStatus } from '../domain/requestRules.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, type ErpTransferGateway, type TransferRequestRecord, type TransferRequestRepository, type TransferRequestSortColumn } from '../ports.js';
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

/** Một dòng danh sách: thêm ngày điền sẵn ở hộp Đồng ý (Q-117 e), chỉ có ở dòng SENT để giao diện không phải tính lại (G3). */
export interface TransferRequestListItem extends TransferRequestRecord {
  defaultPlannedShipDate: string | null;
}

/** meta của danh sách: thêm cờ đã cấu hình nguồn ghi ERP (chỉ đúng/sai, không lộ địa chỉ; AC-SUP-14.14). */
export interface TransferRequestListMeta extends PageMeta {
  erpWriteConfigured: boolean;
}

@Injectable()
export class ListTransferRequestsService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(ERP_TRANSFER_GATEWAY) private readonly gateway: ErpTransferGateway,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListTransferRequestsInput): Promise<{ items: TransferRequestListItem[]; meta: TransferRequestListMeta }> {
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
      // Controller đã giới hạn sort theo TRANSFER_REQUEST_SORT_COLUMNS. Mặc định: số đề nghị giảm dần (AC-SUP-13.12).
      sort: (page.sort as TransferRequestSortColumn | undefined) ?? 'requestCode',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
    const today = this.clock.today();
    const { transferLeadDays } = await this.config.execute();
    return {
      items: items
        .filter((r) => canSeeRequest(user, r))
        .map((r) => ({ ...r, defaultPlannedShipDate: r.requestStatus === 'SENT' ? defaultPlannedShipDate(today, r.needByDate, transferLeadDays) : null })),
      meta: { ...buildPageMeta(page, totalItems), erpWriteConfigured: this.gateway.isConfigured() },
    };
  }
}
