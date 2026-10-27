// Use case: xem lưới kế hoạch giao một tuần (US-SUP-06, US-LOC-01, US-VIE-03; BR-26b, BR-26c). Quyền delivery-plan.view kiểm ở Guard (route).
// Phạm vi nhà máy (G5) quyết ở đây: FACTORY chỉ thấy nhà máy được gán, lọc nhà máy ngoài phạm vi → 403; VIEWER, PLANNER, ADMIN thấy mọi nhà máy.
// Bỏ trống tuần → tuần chứa "hôm nay" (AppClock, G9). SP lọc, ghép phiếu nhận; domain gom dòng, đối chiếu, đổi tấn.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { isMonday, mondayOf } from '../domain/planRules.js';
import { DELIVERY_PLAN_REPOSITORY, type DeliveryPlanRepository } from '../ports.js';
import { buildPlanWeek, type DeliveryPlanWeek } from './plan-week.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface GetPlanWeekInput {
  user: AuthUser;
  weekStart?: string;
  factoryId?: number;
  materialId?: number;
  supplierId?: number;
  search?: string;
}

@Injectable()
export class GetPlanWeekService {
  constructor(
    @Inject(DELIVERY_PLAN_REPOSITORY) private readonly plans: DeliveryPlanRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: GetPlanWeekInput): Promise<DeliveryPlanWeek> {
    const { user } = input;
    if (input.weekStart !== undefined && !isMonday(input.weekStart)) {
      throw new ValidationError('Tham số không hợp lệ', [{ field: 'weekStart', message: 'Phải là Thứ 2 (BR-26c)' }]);
    }
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const weekStart = input.weekStart ?? mondayOf(this.clock.today());
    const scope = factoryScope(user);
    const data = await this.plans.getWeek({
      weekStart,
      factoryId: input.factoryId,
      materialId: input.materialId,
      supplierId: input.supplierId,
      search: input.search,
      onlyUserId: scope === null ? null : user.userId,
    });
    // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
    return buildPlanWeek(weekStart, { ...data, rows: data.rows.filter((r) => canAccessFactory(user, r.factoryId)) });
  }
}
