// Use case: PO còn lại của một cặp (nhà máy, NL) để chọn vào dòng kế hoạch (US-LOC-01; đặc tả 5.7). Quyền delivery-plan.view kiểm ở Guard.
// Nhà máy ngoài phạm vi → 403 (G5). Lượng trả tấn (BR-33); xếp FIFO theo ngày tạo PO do SP làm.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory, type AuthUser } from '../../auth/domain/AuthUser.js';
import { kgToTons } from '../domain/planRules.js';
import { DELIVERY_PLAN_REPOSITORY, type DeliveryPlanRepository, type PoOptionRecord } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './get-plan-week.service.js';

export type PlanPoOption = Omit<PoOptionRecord, 'remainingKg'> & { remaining: number };

@Injectable()
export class ListPoOptionsService {
  constructor(@Inject(DELIVERY_PLAN_REPOSITORY) private readonly plans: DeliveryPlanRepository) {}

  async execute(input: { user: AuthUser; factoryId: number; materialId: number }): Promise<PlanPoOption[]> {
    if (!canAccessFactory(input.user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const options = await this.plans.poOptions(input.factoryId, input.materialId);
    return options.map(({ remainingKg, ...o }) => ({ ...o, remaining: kgToTons(remainingKg) }));
  }
}
