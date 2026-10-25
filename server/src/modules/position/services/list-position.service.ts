// Use case: bảng vị thế (US-POS-01, US-VIE-02). Đọc dữ liệu thô, tính từng cặp bằng domain (LoadPositionRowsService),
// rồi lọc, sắp xếp, cắt trang. Phạm vi nhà máy (G5) kiểm trong LoadPositionRowsService.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import type { AlertLevel, DataWarning } from '../domain/calculatePosition.js';
import { LoadPositionRowsService } from './load-position-rows.service.js';
import { filterRows, sortRows, type PositionSortColumn } from './position-query.js';
import type { PositionRow } from './position-row.js';
import { NO_SNAPSHOT_YET } from './resolve-snapshot-date.js';

export { FACTORY_OUT_OF_SCOPE } from './load-position-rows.service.js';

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
  constructor(@Inject(LoadPositionRowsService) private readonly loader: LoadPositionRowsService) {}

  async execute(input: ListPositionInput): Promise<{ items: PositionRow[]; meta: PageMeta }> {
    const { user, page } = input;
    const loaded = await this.loader.execute({ user, snapshotDate: input.snapshotDate, factoryId: input.factoryId });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_YET);

    const filtered = filterRows(loaded.rows, { ...input, search: page.search });
    // Controller đã giới hạn sort theo POSITION_SORT_COLUMNS; mặc định: mức nặng trước.
    const sorted = sortRows(filtered, (page.sort as PositionSortColumn | undefined) ?? 'level', page.sort ? page.order : 'asc');
    const { items } = paginateArray(sorted, page);
    return { items, meta: buildPageMeta(page, sorted.length) };
  }
}
