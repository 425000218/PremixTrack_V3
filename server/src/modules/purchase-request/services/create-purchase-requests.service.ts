// Use case: tạo đề nghị mua từ các dòng đã chọn (US-SUP-07; BR-27, đặc tả 5.8). Kiểm bằng domain parseCreateBody (kg > 0, ngày cần ≥ hôm nay,
// không trùng cặp), phạm vi nhà máy (G5), rồi gọi usp_PurchaseRequest_Create: SP sinh mã duy nhất dưới khóa, ghi các dòng và nhật ký trong
// MỘT transaction; một dòng lỗi → không ghi dòng nào. "Hôm nay" (ngày tạo) lấy từ AppClock (G9). Trạng thái ban đầu luôn là SENT.
// Sau khi tạo xong mới gửi từng đề nghị sang ERP (AC-SUP-07.21, .22): best-effort, song song, timeout ngắn; ERP lỗi thì đề nghị vẫn đã tạo,
// kết quả gửi đi kèm từng đề nghị trong trường `erp`.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { sendFailure, type ErpSendResult } from '../domain/erpPurchaseRequest.js';
import { parseCreateBody } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, type PurchaseRequestRecord, type PurchaseRequestRepository } from '../ports.js';
import { SendPurchaseRequestToErpService } from './send-purchase-request-to-erp.service.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';
/** Gửi ERP ngay sau khi tạo không được giữ người dùng lâu: tối đa 5 s (hoặc ERP_TIMEOUT_MS nếu nhỏ hơn); quá giờ thì bấm "Gửi ERP" sau. */
export const ERP_SEND_AFTER_CREATE_TIMEOUT_MS = 5000;

export interface CreatePurchaseRequestsInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

export type CreatedPurchaseRequest = PurchaseRequestRecord & { erp: ErpSendResult };

@Injectable()
export class CreatePurchaseRequestsService {
  constructor(
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(SendPurchaseRequestToErpService) private readonly erpSender: SendPurchaseRequestToErpService,
  ) {}

  async execute(input: CreatePurchaseRequestsInput): Promise<CreatedPurchaseRequest[]> {
    const today = this.clock.today();
    const parsed = parseCreateBody(input.body, today);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đề nghị mua không hợp lệ', parsed.errors);

    const user = toAuthUser(input.user);
    const outOfScope = parsed.lines.findIndex((l) => !canAccessFactory(user, l.factoryId));
    if (outOfScope >= 0) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const created = await this.requests.create(parsed.lines, today, actor);
    const records = await this.requests.getByIds(
      created.map((c) => c.requestId),
      null,
    );
    // Đề nghị đã ghi xong (transaction đã commit): từ đây không lỗi nào được làm hỏng phản hồi tạo.
    const results = await Promise.all(
      records.map((r) => this.erpSender.send(r, actor, ERP_SEND_AFTER_CREATE_TIMEOUT_MS).catch(() => sendFailure('FAILED', 'ERP_BAD_RESPONSE', null))),
    );
    return records.map((r, i) => ({ ...r, erp: results[i] }));
  }
}
