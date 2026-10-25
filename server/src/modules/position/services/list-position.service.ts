// Use case: bảng vị thế (US-POS-01, US-VIE-02). Đọc dữ liệu thô, tính từng cặp bằng domain, rồi lọc, sắp xếp, cắt trang.
// Phạm vi nhà máy (G5): nhà máy ngoài phạm vi → 403; ASSIGNED chỉ nhận dòng nhà máy được gán (SP lọc theo tài khoản, service lọc lại).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { AlertLevel, DataWarning } from '../domain/calculatePosition.js';
import { POSITION_REPOSITORY, type PositionRepository } from '../ports.js';
import { buildPosition, type PositionRow } from './position-row.js';
import { filterRows, sortRows, type PositionSortColumn } from './position-query.js';
import { resolveSnapshotDate } from './resolve-snapshot-date.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ListPositionInput {
  user: AuthUser;
  page: PageRequest;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
  factoryId?: number;
  category?: string;
  materialGroup?: string;
  level?: AlertLevel;
  flag?: DataWarning;
}

@Injectable()
export class ListPositionService {
  constructor(
    @Inject(POSITION_REPOSITORY) private readonly positions: PositionRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListPositionInput): Promise<{ items: PositionRow[]; meta: PageMeta }> {
    const { user, page } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const snapshotDate = resolveSnapshotDate(await this.positions.listSnapshotDates(), input.snapshotDate);
    const scope = factoryScope(user);
    const snapshot = await this.positions.loadSnapshot(snapshotDate, {
      factoryId: input.factoryId,
      onlyUserId: scope === null ? null : user.userId,
    });

    const today = this.clock.today();
    const rows = snapshot.pairs
      .filter((p) => canAccessFactory(user, p.factoryId))
      .map((p) => buildPosition(snapshotDate, today, snapshot.config, snapshot.poPendingLoaded, p).row);

    const filtered = filterRows(rows, { ...input, search: page.search });
    // Controller đã giới hạn sort theo POSITION_SORT_COLUMNS; mặc định: mức nặng trước.
    const sorted = sortRows(filtered, (page.sort as PositionSortColumn | undefined) ?? 'level', page.sort ? page.order : 'asc');
    const { items } = paginateArray(sorted, page);
    return { items, meta: buildPageMeta(page, sorted.length) };
  }
}
