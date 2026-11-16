// Use case: đề xuất nguồn điều chuyển cho một cặp nhà máy nhận (US-SUP-13; BR-60, BR-61, BR-62, BR-64, BR-66; AC-SUP-13.1, .2, .10).
// Quyền transfer-request.create kiểm ở Guard; phạm vi nhà máy ALL kiểm ở đây (đề xuất lộ tồn của nhà máy khác). Dữ liệu và tính toán ở
// LoadTransferSourcesService (domain/transferSuggestion.ts); service này chỉ ráp dòng trả ra kèm ngày cần mặc định (hôm nay + TransferLeadDays).
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { defaultNeedByDate } from '../domain/requestRules.js';
import { requireAllFactories } from './access.js';
import { LoadTransferSourcesService } from './load-transfer-sources.service.js';

export interface ListTransferSourcesInput {
  user: AuthUser;
  /** Nhà máy nhận R. */
  factoryId: number;
  materialId: number;
  snapshotDate?: string;
}

/** Một dòng đề xuất trả ra API: "D → R: kg" + số liệu để người dùng đối chiếu (số do server tính, giao diện không tính lại, G3). */
export interface TransferSourceRow {
  snapshotDate: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  fromFactoryName: string | null;
  toFactoryId: number;
  materialId: number;
  /** dư(D), BR-60. */
  surplusKg: number;
  /** Lượng thiếu của nhà máy nhận (BR-61). */
  shortageKg: number;
  /** min(thiếu, dư), BR-61. */
  suggestedKg: number;
  /** Mức, tồn khả dụng, tiêu hao/ngày, số ngày Cảnh báo hiệu lực của nhà máy cho (để hiện cách ra số dư). */
  level: string;
  availableKg: number;
  dailyKg: number;
  warningDays: number;
  /** Ngày cần mặc định = hôm nay + TransferLeadDays (BR-64). */
  needByDate: string;
}

@Injectable()
export class ListTransferSourcesService {
  constructor(
    @Inject(LoadTransferSourcesService) private readonly sources: LoadTransferSourcesService,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListTransferSourcesInput): Promise<TransferSourceRow[]> {
    requireAllFactories(input.user);
    const loaded = await this.sources.execute(input);
    const needByDate = defaultNeedByDate(this.clock.today(), (await this.config.execute()).transferLeadDays);
    return loaded.lines.map((l) => ({
      snapshotDate: loaded.snapshotDate,
      fromFactoryId: l.fromFactoryId,
      fromFactoryCode: l.fromFactoryCode,
      fromFactoryName: l.fromFactoryName,
      toFactoryId: loaded.factoryId,
      materialId: loaded.materialId,
      surplusKg: l.surplusKg,
      shortageKg: loaded.shortageKg,
      suggestedKg: l.suggestedKg,
      level: l.level,
      availableKg: l.availableKg,
      dailyKg: l.dailyKg,
      warningDays: l.warningDays,
      needByDate,
    }));
  }
}
