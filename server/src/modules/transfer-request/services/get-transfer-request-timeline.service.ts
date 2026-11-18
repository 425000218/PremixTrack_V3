// Use case: dòng thời gian của một đề nghị điều chuyển (US-SUP-14; AC-SUP-14.7, .25, .26; Q-114). Quyền transfer-request.view kiểm ở Guard;
// phạm vi BR-66 kiểm ở đây (ngoài phạm vi → 403). Service chỉ ghép dữ liệu thô, dựng bước ở domain/timeline.ts; API chỉ trả danh sách trường cho phép.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { buildTimeline, classifyAutoIssue, type TimelineAutoIssue, type TimelineStep } from '../domain/timeline.js';
import type { TransferRequestStatus } from '../domain/requestRules.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, type ErpTransferGateway, type TransferRequestRepository } from '../ports.js';
import { canSeeRequest, REQUEST_OUT_OF_SCOPE } from './access.js';

export interface TransferRequestTimeline {
  transferRequestId: number;
  requestCode: string;
  requestStatus: TransferRequestStatus;
  matchedTransferNumber: string | null;
  plannedShipDate: string | null;
  steps: TimelineStep[];
  /** Cảnh báo tự xuất, tự nhận của ERP đã phân loại; null khi không có hoặc không tra được. */
  autoIssue: TimelineAutoIssue | null;
}

@Injectable()
export class GetTransferRequestTimelineService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(ERP_TRANSFER_GATEWAY) private readonly gateway: ErpTransferGateway,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: { user: AuthUser; transferRequestId: number }): Promise<TransferRequestTimeline> {
    const { request, audit, transfer } = await this.requests.getTimeline(input.transferRequestId);
    if (!canSeeRequest(input.user, request)) throw new ForbiddenError(REQUEST_OUT_OF_SCOPE);

    // Chỉ hỏi ERP khi TO do Đồng ý tạo ra chưa nhận xong: đây là lúc cảnh báo tự xuất, tự nhận còn có ý nghĩa.
    const askErp = request.matchedTransferNumber !== null && request.plannedShipDate !== null && !transfer?.receivedDate;
    const order = askErp ? await this.gateway.findOrderHint(request.requestCode) : null;

    return {
      transferRequestId: request.transferRequestId,
      requestCode: request.requestCode,
      requestStatus: request.requestStatus,
      matchedTransferNumber: request.matchedTransferNumber,
      plannedShipDate: request.plannedShipDate,
      steps: buildTimeline({ request, audit, transfer, timeZone: this.clock.timeZone }),
      autoIssue: classifyAutoIssue(order?.autoIssue ?? null),
    };
  }
}
