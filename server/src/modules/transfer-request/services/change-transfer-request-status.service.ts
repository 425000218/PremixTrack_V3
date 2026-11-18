// Use case: đổi trạng thái đề nghị điều chuyển (US-SUP-13; BR-63, BR-65, BR-66; AC-SUP-13.7, .8, .10). Quyền transfer-request.status kiểm ở Guard.
// Thứ tự: phạm vi ALL (403) → dữ liệu (400: trạng thái đích, MATCHED bắt buộc số TO) → đề nghị có (404) → đã ở trạng thái cuối (409).
// SP kiểm lại dưới khóa (UPDLOCK, HOLDLOCK) và kiểm "số TO đã gắn đề nghị MATCHED khác" (409): hai người đổi cùng lúc thì người sau nhận 409.
// Nhật ký cũ và mới do SP ghi cùng transaction, không ghi lần hai ở đây.
// Q-108 (AC-SUP-14.13): Hủy hoặc Hết hạn một đề nghị đã từng gửi ERP phải tra ERP trước. ERP có TO → đồng bộ thành MATCHED, trả 409 kèm số TO;
// ERP chưa có → đổi như thường; không tra được → 424, giữ SENT. Đề nghị chưa từng gửi ERP không gọi ERP (AC-SUP-14.15).
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError, ValidationError } from '../../../common/errors.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { erpFailure, orderMatchesRequest } from '../domain/erpTransfer.js';
import { canChangeStatus, parseStatusBody } from '../domain/requestRules.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, type ErpTransferGateway, type TransferRequestRecord, type TransferRequestRepository } from '../ports.js';
import { requireAllFactories } from './access.js';
import { conflictWithTransfer } from './approve-transfer-request.service.js';
import { TRANSFER_REQUEST_NOT_FOUND } from './list-match-candidates.service.js';

export const TRANSFER_REQUEST_ALREADY_FINAL = 'Đề nghị đã ở trạng thái cuối, không đổi được nữa';

export interface ChangeTransferRequestStatusInput {
  user: SessionUser;
  ipAddress: string | null;
  transferRequestId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class ChangeTransferRequestStatusService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(ERP_TRANSFER_GATEWAY) private readonly gateway: ErpTransferGateway,
  ) {}

  async execute(input: ChangeTransferRequestStatusInput): Promise<TransferRequestRecord> {
    requireAllFactories(toAuthUser(input.user));
    const parsed = parseStatusBody(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đổi trạng thái không hợp lệ', parsed.errors);

    const request = await this.requests.findById(input.transferRequestId);
    if (!request) throw new NotFoundError(TRANSFER_REQUEST_NOT_FOUND);
    if (!canChangeStatus(request.requestStatus)) throw new ConflictError(TRANSFER_REQUEST_ALREADY_FINAL);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    if (parsed.status !== 'MATCHED' && request.plannedShipDate !== null) await this.syncFromErp(request, actor);
    await this.requests.changeStatus(request.transferRequestId, parsed.status, parsed.transferNumber, actor);
    const changed = await this.requests.findById(request.transferRequestId);
    if (!changed) throw new Error(`Không đọc lại được đề nghị ${request.transferRequestId} vừa đổi`);
    return changed;
  }

  /** Q-108: ném 409 khi ERP đã có TO (sau khi đồng bộ), ném 424 khi không tra được. Trả về bình thường = ERP không có TO còn hiệu lực. */
  private async syncFromErp(request: TransferRequestRecord, actor: AuditActor): Promise<void> {
    if (!this.gateway.isConfigured()) throw erpFailure('ERP_NOT_CONFIGURED');
    const receipt = await this.gateway.findByRequestCode(request.requestCode);
    if (receipt === null || receipt.order.status === 'Cancelled') return;
    if (!orderMatchesRequest(receipt.order, request)) throw erpFailure('ERP_BAD_RESPONSE');
    await this.requests.confirmErpTransfer(request.transferRequestId, receipt, actor);
    throw conflictWithTransfer(receipt.order.transferNumber, 'ERP đã có TO cho đề nghị này nên không hủy được; đã đồng bộ số TO');
  }
}
