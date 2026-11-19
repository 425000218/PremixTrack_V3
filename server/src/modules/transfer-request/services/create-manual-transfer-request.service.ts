// Use case: tạo đề nghị bằng luồng Chuyển hàng (US-SUP-15; BR-71, BR-72, BR-73, BR-66; Q-120). Thứ tự: phạm vi ALL (403) → dữ liệu (400) → cặp đang xem (404)
// → nhà máy còn lại đang theo dõi (400) → TÍNH LẠI trần (400 kèm số kg tối đa) → xác nhận dưới mức Cảnh báo (400 kèm số liệu) → usp_TransferRequest_Create.
// Luôn truyền tổng SENT đi đã dùng để kiểm: SP đọc lại dưới khóa, lệch thì 50409 → 409, nên hai người tạo cùng lúc không thể cùng vượt tồn (AC-SUP-15.12).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { checkManualTransfer, manualAuditContext, parseManualBody } from '../domain/manualTransfer.js';
import { defaultNeedByDate } from '../domain/requestRules.js';
import { TRANSFER_REQUEST_REPOSITORY, type TransferRequestRecord, type TransferRequestRepository } from '../ports.js';
import { requireAllFactories } from './access.js';
import { LoadDonorFactsService } from './load-donor-facts.service.js';

export const PARTNER_NOT_TRACKED = 'Nhà máy còn lại không theo dõi nguyên liệu này (BR-71)';

export interface CreateManualTransferRequestInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

@Injectable()
export class CreateManualTransferRequestService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(LoadDonorFactsService) private readonly facts: LoadDonorFactsService,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: CreateManualTransferRequestInput): Promise<TransferRequestRecord> {
    const user = toAuthUser(input.user);
    requireAllFactories(user);

    const today = this.clock.today();
    const { transferLeadDays } = await this.config.execute();
    const command = parseManualBody(input.body, today, defaultNeedByDate(today, transferLeadDays));
    if ('errors' in command) throw new ValidationError('Dữ liệu chuyển hàng không hợp lệ', command.errors);

    // Ngày chốt mới nhất (Q-122): cùng đường tính với hộp thoại.
    const { donors } = await this.facts.execute({ user, factoryId: command.factoryId, materialId: command.request.materialId });
    if (!donors.some((d) => d.factoryId === command.partnerFactoryId)) {
      throw new ValidationError('Nhà máy còn lại không hợp lệ', [{ field: 'partnerFactoryId', message: PARTNER_NOT_TRACKED }]);
    }
    const donor = donors.find((d) => d.factoryId === command.request.fromFactoryId)!; // cả hai nhà máy đã có mặt trong donors

    const check = checkManualTransfer(donor, command.request.requestedQtyKg, command.confirmBelowWarning);
    if (!check.ok) throw new ValidationError(check.message, check.errors);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const created = await this.requests.create(command.request, today, actor, {
      expectedSentOutKg: donor.sentOutKg,
      auditContext: manualAuditContext(command.direction, command.factoryId, check.impact),
    });
    const record = await this.requests.findById(created.transferRequestId);
    if (!record) throw new Error(`Không đọc lại được đề nghị ${created.transferRequestId} vừa tạo`);
    return record;
  }
}
