// Use case: trạng thái phía ERP của một đề nghị mua cho khung chi tiết (AC-SUP-07.25). Không lưu trạng thái gửi trong CSDL nên mỗi lần mở
// khung tra GET /requests/{mã} với timeout ngắn (~3 s); lỗi hay quá giờ đều thành "chưa rõ", không làm hỏng khung chi tiết.
// "Có PO xxx" chỉ để biết: đề nghị trong V3 vẫn chuyển MATCHED qua khớp PO như cũ (BR-27b, BR-27a), không tự đổi ở đây.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../../../common/errors.js';
import { canAccessFactory, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { ErpStatusView } from '../domain/erpPurchaseRequest.js';
import {
  ERP_PURCHASE_GATEWAY,
  PURCHASE_REQUEST_REPOSITORY,
  type ErpPurchaseGateway,
  type PurchaseRequestRepository,
} from '../ports.js';
import { FACTORY_OUT_OF_SCOPE, REQUEST_NOT_FOUND } from './change-request-status.service.js';

@Injectable()
export class GetPurchaseRequestErpStatusService {
  constructor(
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(ERP_PURCHASE_GATEWAY) private readonly erp: ErpPurchaseGateway,
  ) {}

  async execute(input: { user: AuthUser; requestId: number }): Promise<ErpStatusView> {
    const request = await this.requests.findById(input.requestId);
    if (!request) throw new NotFoundError(REQUEST_NOT_FOUND);
    if (!canAccessFactory(input.user, request.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    if (!this.erp.isConfigured()) return { state: 'NOT_CONFIGURED', poNo: null, receivedAt: null, correlationId: null };
    try {
      const call = await this.erp.find(request.requestCode);
      if (!call.ok)
        return {
          state: call.code === 'ERP_NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'UNKNOWN',
          poNo: null,
          receivedAt: null,
          correlationId: call.correlationId,
        };
      if (call.value === null)
        return { state: 'NOT_FOUND', poNo: null, receivedAt: null, correlationId: call.correlationId };
      return {
        state: call.value.status,
        poNo: call.value.poNo,
        receivedAt: call.value.receivedAt,
        correlationId: call.correlationId,
      };
    } catch {
      return { state: 'UNKNOWN', poNo: null, receivedAt: null, correlationId: null };
    }
  }
}
