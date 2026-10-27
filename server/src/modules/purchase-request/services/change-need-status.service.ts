// Use case: đổi trạng thái một dòng danh sách cần mua (US-SUP-10, AC-SUP-10.3; đặc tả 5.9). Thứ tự kiểm: dữ liệu (400: trạng thái đích)
// → dòng có (404) → phạm vi nhà máy (403, G5) → đã ở trạng thái cuối (409). SP kiểm lại dưới khóa (UPDLOCK, HOLDLOCK) nên hai người đổi
// cùng lúc thì người sau nhận 409. ĐÃ CHUYỂN chỉ là nhãn người dùng đặt: không tự tạo đề nghị mua.
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { canChangeNeedStatus, parseNeedStatusBody } from '../domain/needRules.js';
import { PURCHASE_NEED_REPOSITORY, type PurchaseNeedRecord, type PurchaseNeedRepository } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-purchase-requests.service.js';

export const NEED_NOT_FOUND = 'Không có dòng cần mua này';
export const NEED_ALREADY_FINAL = 'Dòng cần mua đã ở trạng thái cuối, không đổi được nữa';

export interface ChangeNeedStatusInput {
  user: SessionUser;
  ipAddress: string | null;
  needId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class ChangeNeedStatusService {
  constructor(@Inject(PURCHASE_NEED_REPOSITORY) private readonly needs: PurchaseNeedRepository) {}

  async execute(input: ChangeNeedStatusInput): Promise<PurchaseNeedRecord> {
    const parsed = parseNeedStatusBody(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đổi trạng thái không hợp lệ', parsed.errors);

    const need = await this.needs.findById(input.needId);
    if (!need) throw new NotFoundError(NEED_NOT_FOUND);
    if (!canAccessFactory(toAuthUser(input.user), need.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    if (!canChangeNeedStatus(need.needStatus)) throw new ConflictError(NEED_ALREADY_FINAL);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    await this.needs.changeStatus(need.needId, parsed.status, actor);
    const changed = await this.needs.findById(need.needId);
    if (!changed) throw new Error(`Không đọc lại được dòng cần mua ${need.needId} vừa đổi`);
    return changed;
  }
}
