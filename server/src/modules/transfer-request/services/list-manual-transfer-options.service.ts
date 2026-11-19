// Use case: dữ liệu cho hộp thoại Chuyển hàng (US-SUP-15; BR-71, BR-72, BR-73, BR-66; AC-SUP-15.3, .4, .11, .20, .24).
// Quyền transfer-request.create kiểm ở Guard; phạm vi ALL kiểm ở đây vì trả số tồn của nhà máy khác. Luôn tính ở ngày chốt mới nhất (Q-122).
// Trả sẵn bộ số của nhà máy đang xem (chiều Chuyển đi) và từng nhà máy còn lại (chiều Nhận về) để giao diện không phải tính (G3).
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { manualDonorFigures, type ManualDonorFigures } from '../domain/manualTransfer.js';
import { defaultNeedByDate } from '../domain/requestRules.js';
import type { DonorFacts } from '../domain/transferSuggestion.js';
import { requireAllFactories } from './access.js';
import { LoadDonorFactsService } from './load-donor-facts.service.js';

export interface ManualTransferFactoryRow extends ManualDonorFigures {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  level: string;
  hasStock: boolean;
  availableKg: number;
  sentOutKg: number;
  plannedOutKg: number;
}

export interface ManualTransferOptions {
  snapshotDate: string;
  factoryId: number;
  materialId: number;
  /** Ngày cần mặc định = hôm nay + TransferLeadDays (BR-64). */
  needByDate: string;
  viewed: ManualTransferFactoryRow;
  partners: ManualTransferFactoryRow[];
}

const toRow = (d: DonorFacts): ManualTransferFactoryRow => ({
  factoryId: d.factoryId,
  factoryCode: d.factoryCode,
  factoryName: d.factoryName,
  level: d.level,
  hasStock: d.hasStock,
  availableKg: d.availableKg,
  sentOutKg: d.sentOutKg,
  plannedOutKg: d.plannedOutKg,
  ...manualDonorFigures(d),
});

@Injectable()
export class ListManualTransferOptionsService {
  constructor(
    @Inject(LoadDonorFactsService) private readonly facts: LoadDonorFactsService,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: { user: AuthUser; factoryId: number; materialId: number }): Promise<ManualTransferOptions> {
    requireAllFactories(input.user);
    const { snapshotDate, donors } = await this.facts.execute(input);
    const needByDate = defaultNeedByDate(this.clock.today(), (await this.config.execute()).transferLeadDays);
    return {
      snapshotDate,
      factoryId: input.factoryId,
      materialId: input.materialId,
      needByDate,
      viewed: toRow(donors.find((d) => d.factoryId === input.factoryId)!), // LoadDonorFactsService đã bảo đảm cặp đang xem có mặt
      partners: donors
        .filter((d) => d.factoryId !== input.factoryId)
        .map(toRow)
        .sort((a, b) => a.factoryCode.localeCompare(b.factoryCode, 'vi')),
    };
  }
}
