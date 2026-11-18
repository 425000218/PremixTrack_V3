// Use case: Đồng ý đề nghị điều chuyển để tạo TO trên ERP giả lập (US-SUP-14; BR-67, BR-68; AC-SUP-14.2, .4 → .12, .14). Quyền transfer-request.status kiểm ở Guard.
// Thứ tự: phạm vi ALL (403) → ngày xuất dự kiến (400) → đề nghị có (404) → còn SENT (409) → đã cấu hình nguồn ghi (424) → _BeginApprove → gọi ERP → _ConfirmErpTransfer.
// Ba bước là ba lời gọi riêng: KHÔNG giữ transaction hay khóa trong lúc chờ ERP (plan mục 2). Chống trùng dựa vào hai lớp: ERP theo requestCode, SP kiểm lại dưới khóa.
// ERP lỗi: ghi FAILURE, đề nghị giữ SENT, trả 424; bấm lại an toàn (BR-68). Hai người bấm cùng lúc: người sau nhận 409 kèm số TO.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConflictError, FailedDependencyError, NotFoundError, ValidationError } from '../../../common/errors.js';
import { sqlErrorNumber } from '../../../common/http/http-exception.filter.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { ERP_TRANSFER_CONFLICT, erpFailure, ErpRejectedError, orderMatchesRequest, parseApproveBody, plannedReceiveDateOf } from '../domain/erpTransfer.js';
import { ERP_TRANSFER_GATEWAY, TRANSFER_REQUEST_REPOSITORY, type ErpTransferGateway, type ErpTransferReceipt, type TransferRequestRecord, type TransferRequestRepository } from '../ports.js';
import { requireAllFactories } from './access.js';
import { TRANSFER_REQUEST_NOT_FOUND } from './list-match-candidates.service.js';

export const REQUEST_NOT_SENT = 'Chỉ đề nghị đang gửi mới được Đồng ý';

/** 409 kèm số TO ở `details` (field `transferNumber`) để giao diện hiện cho người bấm sau (AC-SUP-14.12, .13). */
export function conflictWithTransfer(transferNumber: string | null, message = REQUEST_NOT_SENT): ConflictError {
  return new ConflictError(message, transferNumber === null ? [] : [{ field: 'transferNumber', message: transferNumber }]);
}

export interface ApproveTransferRequestInput {
  user: SessionUser;
  ipAddress: string | null;
  transferRequestId: number;
  body: Record<string, unknown>;
}

export interface ApprovedTransferRequest extends TransferRequestRecord {
  /** true: ERP đã có TO từ lần gửi trước (BR-68). */
  idempotentReplay: boolean;
  /** Ngày người dùng vừa chọn; có thể khác `plannedShipDate` (ngày ERP giữ từ lần đầu, Q-109). */
  requestedPlannedShipDate: string;
  plannedShipDateChanged: boolean;
}

@Injectable()
export class ApproveTransferRequestService {
  private readonly logger = new Logger('ApproveTransferRequestService');

  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(ERP_TRANSFER_GATEWAY) private readonly gateway: ErpTransferGateway,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ApproveTransferRequestInput): Promise<ApprovedTransferRequest> {
    requireAllFactories(toAuthUser(input.user));
    const parsed = parseApproveBody(input.body, this.clock.today());
    if ('errors' in parsed) throw new ValidationError('Dữ liệu Đồng ý không hợp lệ', parsed.errors);

    const id = input.transferRequestId;
    const request = await this.requests.findById(id);
    if (!request) throw new NotFoundError(TRANSFER_REQUEST_NOT_FOUND);
    if (request.requestStatus !== 'SENT') throw conflictWithTransfer(request.matchedTransferNumber);
    if (!this.gateway.isConfigured()) throw erpFailure('ERP_NOT_CONFIGURED');

    const { transferLeadDays } = await this.config.execute();
    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const begun = await this.rethrowConflict(id, () => this.requests.beginApprove(id, parsed.plannedShipDate, actor));

    const receipt = await this.sendToErp(begun, parsed.plannedShipDate, plannedReceiveDateOf(parsed.plannedShipDate, transferLeadDays), actor);
    await this.confirm(id, receipt, actor);

    const approved = await this.requests.findById(id);
    if (!approved) throw new Error(`Không đọc lại được đề nghị ${id} vừa Đồng ý`);
    return {
      ...approved,
      idempotentReplay: receipt.idempotentReplay,
      requestedPlannedShipDate: parsed.plannedShipDate,
      plannedShipDateChanged: approved.plannedShipDate !== parsed.plannedShipDate,
    };
  }

  /** Gọi ERP và đối chiếu phản hồi. Lỗi nào cũng ghi FAILURE trước khi trả 424 (AC-SUP-14.8 → .10). */
  private async sendToErp(begun: TransferRequestRecord, plannedShipDate: string, plannedReceiveDate: string, actor: AuditActor): Promise<ErpTransferReceipt> {
    try {
      const receipt = await this.gateway.createTransferOrder({
        requestCode: begun.requestCode,
        fromFactoryCode: begun.fromFactoryCode,
        toFactoryCode: begun.toFactoryCode,
        materialCode: begun.materialCode,
        qtyKg: begun.requestedQtyKg,
        plannedShipDate,
        plannedReceiveDate,
      });
      if (!orderMatchesRequest(receipt.order, begun)) throw erpFailure('ERP_BAD_RESPONSE');
      return receipt;
    } catch (err) {
      if (err instanceof FailedDependencyError) {
        await this.logFailure(begun.transferRequestId, err.code, err instanceof ErpRejectedError ? err.erpErrorCode : null, null, actor);
      }
      throw err;
    }
  }

  /** SP từ chối xác nhận (50409): đề nghị đã được người khác xử lý, hoặc số TO đã thuộc đề nghị khác. */
  private async confirm(id: number, receipt: ErpTransferReceipt, actor: AuditActor): Promise<void> {
    const transferNumber = receipt.order.transferNumber;
    try {
      await this.requests.confirmErpTransfer(id, receipt, actor);
    } catch (err) {
      if (sqlErrorNumber(err) !== 50409) throw err;
      const current = await this.requests.findById(id);
      // Người bấm trước đã xác nhận đúng TO này: không phải lỗi của ERP, không ghi FAILURE (AC-SUP-14.12).
      if (current?.requestStatus === 'MATCHED' && current.matchedTransferNumber === transferNumber) throw conflictWithTransfer(transferNumber);
      await this.logFailure(id, ERP_TRANSFER_CONFLICT, null, transferNumber, actor);
      throw conflictWithTransfer(transferNumber, 'ERP đã có TO nhưng không gắn được vào đề nghị này, cần xử lý tay');
    }
  }

  /** _BeginApprove trả 50409 khi đề nghị vừa đổi trạng thái sau bước kiểm ở trên: báo kèm số TO nếu đã có. */
  private async rethrowConflict<T>(id: number, action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (err) {
      if (sqlErrorNumber(err) !== 50409) throw err;
      throw conflictWithTransfer((await this.requests.findById(id))?.matchedTransferNumber ?? null);
    }
  }

  /** Ghi nhật ký không được che lỗi gốc của ERP: người dùng vẫn phải nhận đúng mã 424. */
  private async logFailure(id: number, errorCode: string, erpErrorCode: string | null, transferNumber: string | null, actor: AuditActor): Promise<void> {
    try {
      await this.requests.logErpFailure(id, { errorCode, erpErrorCode, transferNumber }, actor);
    } catch {
      this.logger.error(`Không ghi được nhật ký lỗi ERP của đề nghị ${id} (mã ${errorCode})`);
    }
  }
}
