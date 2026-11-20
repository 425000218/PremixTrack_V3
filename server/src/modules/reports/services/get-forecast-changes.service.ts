// Use case R4 "Biến động dự báo" (M15, US-RPT-04): kiểm phạm vi nhà máy (BR-75), lấy dòng thô của MỘT tháng từ repository, domain dựng
// phiên bản, chênh, nhãn "đang dùng" (BR-55, BR-79) và biểu đồ, rồi lọc "chỉ dòng có thay đổi", sắp xếp, cắt trang (Q-124).
// Khối `chart` tính trên TOÀN BỘ dòng sau lọc, không theo trang. Quyền report.view kiểm ở Guard (route).
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { buildForecastChangesReport, filterForecastRows, sortForecastRows, type ForecastChangeRow, type ForecastSortColumn } from '../domain/forecastChanges.js';
import type { ReportChart } from '../domain/reportChart.js';
import type { ForecastChangesQueryDto } from '../dto/forecast-changes.dto.js';
import { FORECAST_CHANGES_REPOSITORY, type ForecastChangesRepository } from '../forecast-changes.ports.js';
import { toReportPageRequest } from './report-query.js';
import { resolveReportScope } from './report-scope.js';

export interface ForecastChangesResult {
  data: { periodMonth: string; snapshotDate: string | null; chart: ReportChart; rows: ForecastChangeRow[] };
  meta: PageMeta;
}

@Injectable()
export class GetForecastChangesService {
  constructor(
    @Inject(FORECAST_CHANGES_REPOSITORY) private readonly repo: ForecastChangesRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(user: AuthUser, query: ForecastChangesQueryDto): Promise<ForecastChangesResult> {
    const scope = resolveReportScope(user, query.factoryId);
    const page = toReportPageRequest(query);
    // Bỏ trống tháng → tháng của ngày chốt C (chưa nạp gì thì tháng của hôm nay, G9).
    const month = query.periodMonth ?? ((await this.repo.latestSnapshotDate()) ?? this.clock.today()).slice(0, 7);
    const periodMonth = `${month}-01`;

    const data = await this.repo.load({ periodMonth, factoryId: scope.factoryId, materialId: query.materialId, search: page.search, onlyUserId: scope.onlyUserId });
    const report = buildForecastChangesReport({ periodMonth, snapshotDate: data.snapshotDate, lines: data.lines, selections: data.selections, versions: data.versions });
    const filtered = filterForecastRows(report.rows, { changedOnly: query.changedOnly });
    const sorted = sortForecastRows(filtered, query.sort as ForecastSortColumn | undefined, page.order);
    const paged = paginateArray(sorted, page);
    return { data: { periodMonth: month, snapshotDate: data.snapshotDate, chart: report.chart, rows: paged.items }, meta: paged.meta };
  }
}

/** Danh sách tháng có dự báo cho ô chọn tháng (không phân trang, tối đa vài chục tháng). Phạm vi theo BR-75. */
@Injectable()
export class ListForecastMonthsService {
  constructor(@Inject(FORECAST_CHANGES_REPOSITORY) private readonly repo: ForecastChangesRepository) {}

  async execute(user: AuthUser): Promise<{ periodMonth: string; versionCount: number }[]> {
    const scope = resolveReportScope(user);
    const rows = await this.repo.months(scope.onlyUserId);
    return rows.map((r) => ({ periodMonth: r.periodMonth.slice(0, 7), versionCount: r.versionCount }));
  }
}
