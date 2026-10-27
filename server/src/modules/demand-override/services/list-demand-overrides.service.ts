// Use case: danh sách dòng nhu cầu sửa tay (US-LOC-03, US-VIE-02; BR-05a). Quyết phạm vi nhà máy (G5) và gọi repository.
// Quyền position.view kiểm ở Guard (route). Nhà máy được lọc ngoài phạm vi → 403; ASSIGNED chỉ nhận dòng nhà máy được gán.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, ValidationError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { parseMonth } from '../domain/overrideRules.js';
import { DEMAND_OVERRIDE_REPOSITORY, type DemandOverrideListRow, type DemandOverrideRepository, type DemandOverrideSortColumn } from '../ports.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ListDemandOverridesInput {
  user: AuthUser;
  page: PageRequest;
  factoryId?: number;
  materialId?: number;
  /** YYYY-MM hoặc YYYY-MM-01. */
  month?: string;
}

@Injectable()
export class ListDemandOverridesService {
  constructor(@Inject(DEMAND_OVERRIDE_REPOSITORY) private readonly overrides: DemandOverrideRepository) {}

  async execute(input: ListDemandOverridesInput): Promise<{ items: DemandOverrideListRow[]; meta: PageMeta }> {
    const { user, page } = input;
    let periodMonth: string | undefined;
    if (input.month !== undefined) {
      const parsed = parseMonth(input.month);
      if (!parsed) throw new ValidationError('Tham số không hợp lệ', [{ field: 'month', message: 'Dạng YYYY-MM' }]);
      periodMonth = parsed;
    }
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    const { items, totalItems } = await this.overrides.list({
      search: page.search,
      factoryId: input.factoryId,
      materialId: input.materialId,
      periodMonth,
      onlyUserId: scope === null ? null : user.userId,
      // Controller đã giới hạn sort theo DEMAND_OVERRIDE_SORT_COLUMNS. Mặc định: lần sửa mới nhất trước.
      sort: (page.sort as DemandOverrideSortColumn | undefined) ?? 'createdAt',
      order: page.sort === undefined ? 'desc' : page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return {
      // SP đã lọc theo phạm vi; lọc lại ở service là lớp an toàn (G5).
      items: items.filter((o) => canAccessFactory(user, o.factoryId)),
      meta: buildPageMeta(page, totalItems),
    };
  }
}
