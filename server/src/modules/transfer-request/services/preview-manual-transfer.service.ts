// Use case: xem trước khi chuyển hàng (US-SUP-15; BR-83, BR-72, BR-66). Chỉ đọc: không ghi CSDL, không ghi nhật ký, không giữ chỗ (AC-SUP-15.37).
// Thứ tự kiểm giống lúc tạo: phạm vi ALL (403) → tham số (400) → cặp đang xem (404) → nhà máy còn lại (400) → trần của kho cho (400 kèm số kg tối đa).
// Quyền transfer-request.create kiểm ở Guard. Luôn tính ở ngày chốt mới nhất (Q-122).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { previewTransfer, type TransferPreview } from '../domain/manualPreview.js';
import { checkManualTransfer, parseManualBody, type ManualDirection } from '../domain/manualTransfer.js';
import { requireAllFactories } from './access.js';
import { PARTNER_NOT_TRACKED } from './create-manual-transfer-request.service.js';
import { LoadDonorFactsService } from './load-donor-facts.service.js';

export interface PreviewManualTransferInput {
  user: AuthUser;
  factoryId: number;
  partnerFactoryId: number;
  direction: string;
  materialId: number;
  requestedQtyKg: number;
}

export interface ManualTransferPreviewResult extends TransferPreview {
  snapshotDate: string;
  factoryId: number;
  partnerFactoryId: number;
  direction: ManualDirection;
  materialId: number;
  requestedQtyKg: number;
}

@Injectable()
export class PreviewManualTransferService {
  constructor(
    @Inject(LoadDonorFactsService) private readonly facts: LoadDonorFactsService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: PreviewManualTransferInput): Promise<ManualTransferPreviewResult> {
    const { user, ...params } = input;
    requireAllFactories(user);

    // Cùng quy tắc kiểm dữ liệu với lúc tạo; ngày cần không tham gia xem trước nên để hôm nay.
    const today = this.clock.today();
    const command = parseManualBody({ ...params }, today, today);
    if ('errors' in command) throw new ValidationError('Dữ liệu chuyển hàng không hợp lệ', command.errors);
    const { factoryId, partnerFactoryId, direction, request } = command;

    const { snapshotDate, donors } = await this.facts.execute({ user, factoryId, materialId: request.materialId });
    if (!donors.some((d) => d.factoryId === partnerFactoryId)) {
      throw new ValidationError('Nhà máy còn lại không hợp lệ', [{ field: 'partnerFactoryId', message: PARTNER_NOT_TRACKED }]);
    }
    const donor = donors.find((d) => d.factoryId === request.fromFactoryId)!; // cả hai nhà máy đã có mặt trong donors
    const receiver = donors.find((d) => d.factoryId === request.toFactoryId)!;

    // confirmed = true: ở đây chỉ kiểm trần BR-72; xác nhận dưới mức giữ (BR-73) là của bước tạo.
    const check = checkManualTransfer(donor, request.requestedQtyKg, true);
    if (!check.ok) throw new ValidationError(check.message, check.errors);

    return {
      snapshotDate,
      factoryId,
      partnerFactoryId,
      direction,
      materialId: request.materialId,
      requestedQtyKg: request.requestedQtyKg,
      ...previewTransfer(snapshotDate, donor, receiver, request.requestedQtyKg),
    };
  }
}
