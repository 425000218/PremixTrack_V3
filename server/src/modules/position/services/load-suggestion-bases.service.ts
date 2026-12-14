// Use case dùng chung (chỉ đọc): đầu vào đề xuất lịch giao của mọi cặp trong bộ lọc và phạm vi nhà máy tại ngày chốt MỚI NHẤT (BR-36b).
// Dùng lại usp_Position_LoadSnapshot và buildPosition (cùng số với bảng vị thế, G3); Service Kế hoạch giao chỉ điền E, H rồi gọi domain.
// Phạm vi nhà máy (G5): nhà máy ngoài phạm vi → 403; ASSIGNED chỉ nhận cặp nhà máy được gán.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { POSITION_REPOSITORY, type PositionRepository } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-position.service.js';
import { buildPosition } from './position-row.js';
import { suggestionBaseOf, type SuggestionBase } from './pair-projection.js';

export interface PairSuggestionBase {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  base: SuggestionBase;
}

export interface SuggestionBases {
  snapshotDate: string;
  pairs: PairSuggestionBase[];
}

export interface LoadSuggestionBasesInput {
  user: AuthUser;
  factoryId?: number;
  materialId?: number;
}

@Injectable()
export class LoadSuggestionBasesService {
  constructor(
    @Inject(POSITION_REPOSITORY) private readonly positions: PositionRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  /** null khi chưa nạp ngày chốt nào. */
  async execute(input: LoadSuggestionBasesInput): Promise<SuggestionBases | null> {
    const { user } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const dates = await this.positions.listSnapshotDates();
    if (dates.length === 0) return null;
    const snapshotDate = dates[0];
    const scope = factoryScope(user);
    const snapshot = await this.positions.loadSnapshot(snapshotDate, {
      factoryId: input.factoryId,
      materialId: input.materialId,
      onlyUserId: scope === null ? null : user.userId,
    });
    const today = this.clock.today();
    const pairs = snapshot.pairs
      .filter((p) => canAccessFactory(user, p.factoryId))
      .map((p): PairSuggestionBase => {
        // snapshotDate = dates[0]: luôn là ngày chốt mới nhất.
        const { row } = buildPosition(snapshotDate, today, snapshot, p, true);
        return {
          factoryId: p.factoryId,
          factoryCode: p.factoryCode,
          materialId: p.materialId,
          materialCode: p.materialCode,
          materialName: p.materialName,
          base: suggestionBaseOf(snapshotDate, snapshot.config, p, row),
        };
      });
    return { snapshotDate, pairs };
  }
}
