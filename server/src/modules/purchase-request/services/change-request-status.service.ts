// Use case: đổi trạng thái đề nghị mua (US-SUP-07; BR-27, BR-27a, đặc tả 6.4). Thứ tự kiểm: dữ liệu (400: trạng thái đích, MATCHED bắt buộc số PO)
// → đề nghị có (404) → phạm vi nhà máy (403, G5) → đã ở trạng thái cuối (409). SP kiểm lại dưới khóa (UPDLOCK, HOLDLOCK) nên hai người đổi
// cùng lúc thì người sau nhận 409. Chưa làm cảnh báo BR-27c (số PO không có trong PO Pending): không thuộc đặc tả 5.8 (xem docs/tien-do.md).
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { canChangeStatus, parseStatusBody } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, type PurchaseRequestRecord, type PurchaseRequestRepository } from '../ports.js';

export const REQUEST_NOT_FOUND = 'Không có đề nghị mua này';
export const REQUEST_ALREADY_FINAL = 'Đề nghị đã ở trạng thái cuối, không đổi được nữa';
export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ChangeRequestStatusInput {
  user: SessionUser;
  ipAddress: string | null;
  requestId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class ChangeRequestStatusService {
  constructor(@Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository) {}

  async execute(input: ChangeRequestStatusInput): Promise<PurchaseRequestRecord> {
    const parsed = parseStatusBody(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đổi trạng thái không hợp lệ', parsed.errors);

    const request = await this.requests.findById(input.requestId);
    if (!request) throw new NotFoundError(REQUEST_NOT_FOUND);
    if (!canAccessFactory(toAuthUser(input.user), request.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    if (!canChangeStatus(request.requestStatus)) throw new ConflictError(REQUEST_ALREADY_FINAL);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    await this.requests.changeStatus(request.requestId, parsed.status, parsed.poNumber, actor);
    const changed = await this.requests.findById(request.requestId);
    if (!changed) throw new Error(`Không đọc lại được đề nghị ${request.requestId} vừa đổi`);
    return changed;
  }
}
