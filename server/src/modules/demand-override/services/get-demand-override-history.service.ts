// Use case: lịch sử nhu cầu sửa tay của một cặp + thông tin để sửa (US-LOC-03 AC-LOC-03.4; BR-05a, BR-05b). Khung "Nhu cầu tháng"
// của chi tiết cặp gọi đây: tháng nào sửa được (tháng của ngày chốt mới nhất và tháng sau), ngày áp dụng mặc định và khoảng cho phép,
// trạng thái hiện tại của từng tháng. Mọi quy tắc nằm ở domain/overrideRules.ts và position/domain/demandOverride.ts (G3).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { latestOverride } from '../../position/domain/demandOverride.js';
import { defaultEffectiveDate, editableMonths } from '../domain/overrideRules.js';
import { DEMAND_OVERRIDE_REPOSITORY, type DemandOverrideRepository } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-demand-overrides.service.js';
import { markLatest, type DemandOverrideView } from './override-view.js';

/** Một tháng sửa được kèm trạng thái hiện tại. */
export interface EditableMonthView {
  /** Ngày 1 của tháng. */
  periodMonth: string;
  /** Ngày áp dụng mặc định và cũng là ngày muộn nhất được chọn (BR-05b). */
  defaultEffectiveDate: string;
  /** Ngày sớm nhất được chọn: ngày áp dụng của lần sửa gần nhất của tháng, không có thì ngày 1 của tháng. */
  minEffectiveDate: string;
  /** Dòng mới nhất của tháng (kể cả dòng "bỏ sửa tay", demandKg null); null = tháng chưa có lần sửa nào. */
  current: DemandOverrideView | null;
  /** Có số sửa tay đang hiệu lực (dòng mới nhất có kg): nút "Bỏ sửa tay" / "Dùng Forecast mới" chỉ có nghĩa khi true (BR-05b). */
  hasActiveOverride: boolean;
}

export interface DemandOverrideHistory {
  factoryId: number;
  materialId: number;
  /** Ngày chốt mới nhất có On Hand; null = chưa nạp ngày nào (chưa sửa được). */
  latestSnapshotDate: string | null;
  editableMonths: EditableMonthView[];
  /** Mọi dòng của cặp, tháng mới nhất trước. */
  items: DemandOverrideView[];
}

export interface GetDemandOverrideHistoryInput {
  user: AuthUser;
  factoryId: number;
  materialId: number;
}

@Injectable()
export class GetDemandOverrideHistoryService {
  constructor(@Inject(DEMAND_OVERRIDE_REPOSITORY) private readonly overrides: DemandOverrideRepository) {}

  async execute(input: GetDemandOverrideHistoryInput): Promise<DemandOverrideHistory> {
    const { user } = input;
    if (!canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    const { latestSnapshotDate, rows } = await this.overrides.history(input.factoryId, input.materialId, scope === null ? null : user.userId);
    const items = markLatest(rows).filter((o) => canAccessFactory(user, o.factoryId));

    const months: EditableMonthView[] = latestSnapshotDate
      ? editableMonths(latestSnapshotDate).map((periodMonth) => {
          const current = latestOverride(items.filter((o) => o.periodMonth === periodMonth));
          return {
            periodMonth,
            defaultEffectiveDate: defaultEffectiveDate(latestSnapshotDate, periodMonth),
            minEffectiveDate: current?.effectiveDate ?? periodMonth,
            current,
            hasActiveOverride: current !== null && current.demandKg !== null,
          };
        })
      : [];
    return { factoryId: input.factoryId, materialId: input.materialId, latestSnapshotDate, editableMonths: months, items };
  }
}
