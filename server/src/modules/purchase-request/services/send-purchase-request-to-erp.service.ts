// Use case: gửi đề nghị mua sang ERP giả lập (US-SUP-07, AC-SUP-07.21 → .27). Best-effort: gọi SAU khi đề nghị đã tạo xong trong V3
// (giao dịch tạo không đổi), lỗi ERP không làm hỏng việc tạo; nút "Gửi ERP" gọi lại cùng mã (ERP idempotent theo mã nên không tạo trùng).
// Không lưu trạng thái gửi trong CSDL (không đổi schema): mỗi lời gọi thật ghi một dòng nhật ký (usp_Audit_Write) kèm X-Request-Id.
// V3 chỉ gửi thông tin; PO vẫn do người mua tạo ở ERP (BR-27b, BR-27a không đổi).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import {
  ERP_INCOMPLETE_REQUEST,
  sendFailure,
  sendSuccess,
  toErpPurchaseRequestBody,
  type ErpSendResult,
} from '../domain/erpPurchaseRequest.js';
import { canChangeStatus } from '../domain/requestRules.js';
import {
  ERP_PURCHASE_GATEWAY,
  PURCHASE_REQUEST_REPOSITORY,
  type ErpPurchaseGateway,
  type PurchaseRequestRecord,
  type PurchaseRequestRepository,
} from '../ports.js';
import { FACTORY_OUT_OF_SCOPE, REQUEST_NOT_FOUND } from './change-request-status.service.js';

export const ERP_SEND_AUDIT_ACTION = 'purchase-request.erp-send';
/** Chỉ đề nghị đang SENT mới gửi được sang ERP (đã có PO, hết hạn, hủy thì không còn gì để người mua làm). */
export const ERP_SEND_NOT_SENT = 'Chỉ gửi ERP được đề nghị đang ở trạng thái Đã gửi (SENT)';

export interface ResendPurchaseRequestInput {
  user: SessionUser;
  ipAddress: string | null;
  requestId: number;
}

@Injectable()
export class SendPurchaseRequestToErpService {
  constructor(
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(ERP_PURCHASE_GATEWAY) private readonly erp: ErpPurchaseGateway,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  /** Nút "Gửi ERP" (AC-SUP-07.26): 404 không có, 403 ngoài phạm vi (G5), 409 không còn SENT; lỗi ERP trả trong kết quả (200), không ném. */
  async execute(input: ResendPurchaseRequestInput): Promise<ErpSendResult> {
    const request = await this.requests.findById(input.requestId);
    if (!request) throw new NotFoundError(REQUEST_NOT_FOUND);
    if (!canAccessFactory(toAuthUser(input.user), request.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    if (!canChangeStatus(request.requestStatus)) throw new ConflictError(ERP_SEND_NOT_SENT);
    return this.send(request, { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress });
  }

  /** Gửi một đề nghị; không bao giờ ném (kể cả khi ghi nhật ký lỗi) để người gọi sau khi tạo không bị hỏng (AC-SUP-07.22). */
  async send(request: PurchaseRequestRecord, actor: AuditActor, timeoutMs?: number): Promise<ErpSendResult> {
    if (!this.erp.isConfigured()) return sendFailure('NOT_CONFIGURED', 'ERP_NOT_CONFIGURED', null);
    const body = toErpPurchaseRequestBody(request);
    if (body === null) return sendFailure('INCOMPLETE', ERP_INCOMPLETE_REQUEST, null);
    let result: ErpSendResult;
    let erpErrorCode: string | null = null;
    try {
      const call = await this.erp.send(body, timeoutMs);
      if (call.ok) result = sendSuccess(call.value.request, call.value.replay, call.correlationId);
      else {
        erpErrorCode = call.erpErrorCode;
        result = sendFailure(
          call.code === 'ERP_NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'FAILED',
          call.code,
          call.correlationId,
        );
      }
    } catch {
      result = sendFailure('FAILED', 'ERP_BAD_RESPONSE', null);
    }
    await this.log(request, actor, result, erpErrorCode);
    return result;
  }

  /** Nhật ký: ai gửi, đề nghị nào, kết quả, mã lỗi và X-Request-Id (không khóa, không URL, không thân phản hồi). */
  private async log(
    request: PurchaseRequestRecord,
    actor: AuditActor,
    result: ErpSendResult,
    erpErrorCode: string | null,
  ): Promise<void> {
    if (result.correlationId === null) return; // không có lời gọi thật thì không có gì để ghi
    const ok = result.outcome === 'SENT' || result.outcome === 'REPLAY';
    const parts = [
      `Gửi ERP: ${result.outcome}`,
      result.code,
      erpErrorCode ? `ERP: ${erpErrorCode}` : null,
      `X-Request-Id ${result.correlationId}`,
    ];
    try {
      await this.audit.write({
        userId: actor.userId,
        username: actor.username,
        action: ERP_SEND_AUDIT_ACTION,
        entityType: 'PurchaseRequest',
        entityKey: request.requestCode,
        result: ok ? 'SUCCESS' : 'FAILURE',
        detail: parts.filter((p) => p !== null).join(' · '),
        ipAddress: actor.ipAddress,
      });
    } catch {
      // Nhật ký hỏng không đổi kết quả gửi đã có (best-effort).
    }
  }
}
