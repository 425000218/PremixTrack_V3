// Use case: bảng vị thế (US-POS-01, US-VIE-02). Đọc dữ liệu thô, tính từng cặp bằng domain (LoadPositionRowsService),
// rồi lọc, sắp xếp, cắt trang. Phạm vi nhà máy (G5) kiểm trong LoadPositionRowsService.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import type { AlertLevel, DataWarning } from '../domain/calculatePosition.js';
import { LoadPositionRowsService, pairKey } from './load-position-rows.service.js';
import type { PositionSchedule } from './pair-projection.js';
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
  level?: readonly AlertLevel[];
  flag?: DataWarning;
  blocked?: boolean;
}

/** Dòng của GET /position: dòng vị thế + hai mốc dự phóng. */
export type ListedPosition = PositionRow & PositionSchedule;
const NO_SCHEDULE: PositionSchedule = { needByDate: null, orderByDate: null, orderByMissing: null };

@Injectable()
export class ListPositionService {
  constructor(@Inject(LoadPositionRowsService) private readonly loader: LoadPositionRowsService) {}

  async execute(input: ListPositionInput): Promise<{ items: ListedPosition[]; meta: PageMeta; snapshotDate: string }> {
    const { page } = input;
    const { rows: filtered, snapshotDate } = await this.filtered(input);
    // Controller đã giới hạn sort theo POSITION_SORT_COLUMNS; mặc định: nhà máy rồi mã NL (AC-POS-01.71, chủ dự án duyệt 27/11/2026).
    const sorted = sortRows(filtered, (page.sort as PositionSortColumn | undefined) ?? 'factoryCode', page.sort ? page.order : 'asc');
    const { items } = paginateArray(sorted, page);
    return { items, meta: buildPageMeta(page, sorted.length), snapshotDate };
  }

  /** Mọi dòng khớp bộ lọc và ô tìm (chưa sắp, chưa cắt trang). Dùng chung cho bảng và hàng tổng (GET /position/summary) để hai bên luôn cùng tập dòng. */
  async filtered(input: ListPositionInput): Promise<{ rows: ListedPosition[]; snapshotDate: string }> {
    const loaded = await this.loader.execute({ user: input.user, snapshotDate: input.snapshotDate, factoryId: input.factoryId, withSchedule: true });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_YET);
    // Gắn hai mốc dự phóng trước khi lọc, sắp xếp để sắp theo "Cần hàng về trước", "Đặt muộn nhất" được trên cả danh sách.
    const listed = loaded.rows.map((r): ListedPosition => ({ ...r, ...(loaded.schedules.get(pairKey(r.factoryId, r.materialId)) ?? NO_SCHEDULE) }));
    return { rows: filterRows(listed, { ...input, search: input.page.search }), snapshotDate: loaded.snapshotDate };
  }
}
