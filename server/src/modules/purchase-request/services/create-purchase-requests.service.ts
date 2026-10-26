// Use case: tạo đề nghị mua từ các dòng đã chọn (US-SUP-07; BR-27, đặc tả 5.8). Kiểm bằng domain parseCreateBody (kg > 0, ngày cần ≥ hôm nay,
// không trùng cặp), phạm vi nhà máy (G5), rồi gọi usp_PurchaseRequest_Create: SP sinh mã duy nhất dưới khóa, ghi các dòng và nhật ký trong
// MỘT transaction; một dòng lỗi → không ghi dòng nào. "Hôm nay" (ngày tạo) lấy từ AppClock (G9). Trạng thái ban đầu luôn là SENT.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { parseCreateBody } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, type PurchaseRequestRecord, type PurchaseRequestRepository } from '../ports.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface CreatePurchaseRequestsInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

@Injectable()
export class CreatePurchaseRequestsService {
  constructor(
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: CreatePurchaseRequestsInput): Promise<PurchaseRequestRecord[]> {
    const today = this.clock.today();
    const parsed = parseCreateBody(input.body, today);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đề nghị mua không hợp lệ', parsed.errors);

    const user = toAuthUser(input.user);
    const outOfScope = parsed.lines.findIndex((l) => !canAccessFactory(user, l.factoryId));
    if (outOfScope >= 0) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const created = await this.requests.create(parsed.lines, today, actor);
    return this.requests.getByIds(
      created.map((c) => c.requestId),
      null,
    );
  }
}
