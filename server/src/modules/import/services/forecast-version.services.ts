// Use case: file chốt dự báo (US-SUP-11; BR-55, BR-56, BR-57; Q-068 → Q-075).
//   ListForecastVersionsService     GET /imports/forecast/versions   (import.view)  danh sách version theo (tháng, nhà máy) + cột "Đang dùng"
//   ListForecastSelectionsService   GET /imports/forecast/selections (import.view)  lịch sử chọn
//   SelectForecastFinalService      PUT /imports/forecast/selection  (import.run, phạm vi ALL)  chọn file chốt / về mặc định
// Quy tắc nằm ở domain: chọn dự báo ở position/domain/forecastSelection.ts (một nơi, G3), tháng được chọn, ngày hiệu lực và giới hạn ở
// import/domain/forecastSelectionRules.ts. Ngày chốt mới nhất lấy từ dữ liệu đã nạp (không dùng giờ máy), nên không cần "hôm nay" (G9).
// Danh sách phân trang / sắp xếp / lọc / tìm ở SP (GV-08). Lựa chọn thêm dòng + nhật ký forecast.select / forecast.reset trong
// MỘT transaction của usp_Forecast_SelectFinal (BR-53).
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ValidationError } from '../../../common/errors.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { parseMonth } from '../../demand-override/domain/overrideRules.js';
import type { SessionUser } from '../../auth/ports.js';
import type { ForecastSource } from '../../position/domain/forecastSelection.js';
import { checkNewSelection, isSelectable, usageOfVersion } from '../domain/forecastSelectionRules.js';
import {
  FORECAST_VERSION_REPOSITORY,
  type ForecastSelectionRow,
  type ForecastVersionRepository,
  type ForecastVersionRow,
  type ForecastVersionSortColumn,
} from '../ports.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';

export interface ForecastVersionView extends ForecastVersionRow {
  /** Version này đang được dùng tại ngày chốt mới nhất của tháng ấy: SELECTED (đã chọn), DEFAULT (mặc định), null (không dùng). */
  usage: ForecastSource | null;
  /** Nút "Chọn làm file chốt" bật được (tháng chọn được, ngày bản không sau ngày chốt mới nhất). */
  selectable: boolean;
}

export interface ListForecastVersionsInput {
  page: PageRequest;
  /** Tháng `YYYY-MM`. */
  month?: string;
  factoryId?: number;
}

@Injectable()
export class ListForecastVersionsService {
  constructor(@Inject(FORECAST_VERSION_REPOSITORY) private readonly forecasts: ForecastVersionRepository) {}

  async execute(input: ListForecastVersionsInput): Promise<{ items: ForecastVersionView[]; meta: PageMeta }> {
    const { page } = input;
    let periodMonth: string | undefined;
    if (input.month !== undefined) {
      const parsed = parseMonth(input.month);
      if (!parsed) throw new ValidationError('Tháng không hợp lệ', [{ field: 'month', message: 'Dạng YYYY-MM' }]);
      periodMonth = parsed;
    }
    const latest = await this.forecasts.latestSnapshotDate();
    const { items, totalItems } = await this.forecasts.listVersions({
      periodMonth,
      factoryId: input.factoryId,
      search: page.search,
      // Controller đã giới hạn sort theo FORECAST_VERSION_SORT_COLUMNS; mặc định tháng mới nhất trước.
      sort: (page.sort as ForecastVersionSortColumn | undefined) ?? 'periodMonth',
      order: page.sort ? page.order : 'desc',
      offset: page.offset,
      limit: page.limit,
    });
    // "Đang dùng" cần mọi version và mọi dòng chọn của (tháng, nhà máy), không chỉ trang đang xem.
    const [all, selections] = await Promise.all([
      this.forecasts.listVersions({ periodMonth, factoryId: input.factoryId, sort: 'periodMonth', order: 'asc', offset: 0, limit: null }),
      this.forecasts.listSelections({ periodMonth, factoryId: input.factoryId }),
    ]);
    const versionRefs = all.items.map((v) => ({ periodMonth: v.periodMonth, factoryId: v.factoryId, versionDate: v.versionDate }));
    const selectionRefs = selections.map((s) => ({
      periodMonth: s.periodMonth,
      selectionId: s.selectionId,
      factoryId: s.factoryId,
      versionDate: s.versionDate,
      effectiveDate: s.effectiveDate,
    }));
    const views = items.map(
      (row): ForecastVersionView => ({
        ...row,
        usage: usageOfVersion(row, latest, versionRefs, selectionRefs),
        selectable: isSelectable(row.periodMonth, row.versionDate, latest),
      }),
    );
    return { items: views, meta: buildPageMeta(page, totalItems) };
  }
}

export const FORECAST_SELECTION_SORT_COLUMNS = ['periodMonth', 'factoryCode', 'versionDate', 'effectiveDate', 'selectedAt', 'selectedBy'] as const;
export type ForecastSelectionSortColumn = (typeof FORECAST_SELECTION_SORT_COLUMNS)[number];

export interface ListForecastSelectionsInput {
  page: PageRequest;
  month?: string;
  factoryId?: number;
}

const sortKey: Record<ForecastSelectionSortColumn, (r: ForecastSelectionRow) => string | number> = {
  periodMonth: (r) => r.periodMonth,
  factoryCode: (r) => r.factoryCode,
  versionDate: (r) => r.versionDate ?? '',
  effectiveDate: (r) => r.effectiveDate,
  selectedAt: (r) => r.selectedAt,
  selectedBy: (r) => r.selectedByUsername,
};

@Injectable()
export class ListForecastSelectionsService {
  constructor(@Inject(FORECAST_VERSION_REPOSITORY) private readonly forecasts: ForecastVersionRepository) {}

  async execute(input: ListForecastSelectionsInput): Promise<{ items: ForecastSelectionRow[]; meta: PageMeta }> {
    const { page } = input;
    let periodMonth: string | undefined;
    if (input.month !== undefined) {
      const parsed = parseMonth(input.month);
      if (!parsed) throw new ValidationError('Tháng không hợp lệ', [{ field: 'month', message: 'Dạng YYYY-MM' }]);
      periodMonth = parsed;
    }
    const rows = await this.forecasts.listSelections({ periodMonth, factoryId: input.factoryId });
    // Lịch sử chọn nhỏ (chỉ thêm khi người dùng chọn): tìm, sắp xếp, cắt trang ở tầng ứng dụng; SP đã trả theo thứ tự mới nhất trước.
    const needle = page.search?.toLowerCase();
    const filtered = needle
      ? rows.filter((r) =>
          [r.factoryCode, r.factoryName ?? '', r.selectedByUsername, r.selectedByName, r.reason ?? '', r.versionDate ?? 'mặc định'].some((v) => v.toLowerCase().includes(needle)),
        )
      : rows;
    const column = page.sort as ForecastSelectionSortColumn | undefined;
    const sorted = column
      ? [...filtered].sort((a, b) => {
          const x = sortKey[column](a);
          const y = sortKey[column](b);
          const cmp = x < y ? -1 : x > y ? 1 : 0;
          return (page.order === 'desc' ? -cmp : cmp) || b.selectionId - a.selectionId;
        })
      : filtered;
    return paginateArray(sorted, page);
  }
}

export interface SelectForecastFinalInput {
  user: SessionUser;
  ipAddress: string | null;
  body: { periodMonth: string; factoryId: number; versionDate: string | null; effectiveDate?: string; reason?: string };
}

@Injectable()
export class SelectForecastFinalService {
  constructor(@Inject(FORECAST_VERSION_REPOSITORY) private readonly forecasts: ForecastVersionRepository) {}

  async execute(input: SelectForecastFinalInput): Promise<ForecastSelectionRow> {
    const { user, body } = input;
    requireAllFactoriesScope(user, 'Forecast (chọn file chốt)');
    const periodMonth = parseMonth(body.periodMonth);
    if (!periodMonth) throw new ValidationError('Dữ liệu chọn file chốt không hợp lệ', [{ field: 'periodMonth', message: 'Dạng YYYY-MM' }]);

    const [latestSnapshotDate, history] = await Promise.all([
      this.forecasts.latestSnapshotDate(),
      this.forecasts.listSelections({ periodMonth, factoryId: body.factoryId }),
    ]);
    const check = checkNewSelection(
      { periodMonth, versionDate: body.versionDate, effectiveDate: body.effectiveDate ?? null },
      latestSnapshotDate,
      history[0] ? { versionDate: history[0].versionDate, effectiveDate: history[0].effectiveDate } : null,
    );
    if ('errors' in check) throw new ValidationError('Dữ liệu chọn file chốt không hợp lệ', check.errors);
    if ('conflict' in check) throw new ConflictError(check.conflict);

    // SP ném 50404 khi nhà máy hoặc version không có → 404; ghi dòng chọn và nhật ký trong một transaction (BR-53).
    const selectionId = await this.forecasts.selectFinal(
      { periodMonth, factoryId: body.factoryId, versionDate: body.versionDate, effectiveDate: check.ok.effectiveDate, reason: body.reason?.trim() || null },
      { userId: user.userId, username: user.username, ipAddress: input.ipAddress },
    );
    const after = await this.forecasts.listSelections({ periodMonth, factoryId: body.factoryId });
    const created = after.find((s) => s.selectionId === selectionId);
    if (!created) throw new Error(`Không đọc lại được dòng chọn file chốt ${selectionId} vừa thêm`);
    return created;
  }
}
