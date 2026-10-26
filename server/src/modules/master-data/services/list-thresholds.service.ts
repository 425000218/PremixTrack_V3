// Use case: danh sách ngưỡng ghi đè theo cặp (US-SUP-09; A5: mọi người đã đăng nhập; GV-08 phân trang, sắp xếp, lọc, tìm).
// Phạm vi nhà máy (G5): factoryId ngoài phạm vi → 403; phạm vi ASSIGNED chỉ thấy ngưỡng của nhà máy được gán.
// Trả giá trị ghi đè thô; ngưỡng hiệu lực của cặp do vị thế tính (G3).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { CONFIG_REPOSITORY, type ConfigRepository, type ThresholdRecord, type ThresholdSortColumn } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './write-support.js';

export interface ListThresholdsInput {
  user: AuthUser;
  page: PageRequest;
  factoryId?: number;
  materialId?: number;
}

@Injectable()
export class ListThresholdsService {
  constructor(@Inject(CONFIG_REPOSITORY) private readonly config: ConfigRepository) {}

  async execute(input: ListThresholdsInput): Promise<{ items: ThresholdRecord[]; meta: PageMeta }> {
    const { page, user } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const { items, totalItems } = await this.config.listThresholds({
      search: page.search,
      factoryId: input.factoryId,
      materialId: input.materialId,
      onlyUserId: factoryScope(user) === null ? null : user.userId,
      // Controller đã giới hạn sort theo THRESHOLD_SORT_COLUMNS.
      sort: (page.sort as ThresholdSortColumn | undefined) ?? 'factoryCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
