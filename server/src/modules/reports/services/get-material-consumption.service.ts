// Use case R3 "Tiêu hao" (M15, US-RPT-03): kiểm khoảng (BR-74) và phạm vi nhà máy (BR-75), lấy dòng thô từ repository, domain tách ngày,
// chọn dự báo, gom kỳ và dựng biểu đồ, rồi sắp xếp và cắt trang (Q-124). Khối `chart` tính trên TOÀN BỘ dòng, không theo trang.
// Quyền report.view kiểm ở Guard (route).
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import {
  buildMaterialConsumptionReport,
  defaultConsumptionRange,
  sortConsumptionRows,
  type ConsumptionRow,
  type ConsumptionSortColumn,
} from '../domain/materialConsumption.js';
import type { ReportChart } from '../domain/reportChart.js';
import type { ReportRange } from '../domain/reportPeriod.js';
import type { MaterialConsumptionQueryDto } from '../dto/material-consumption.dto.js';
import { MATERIAL_CONSUMPTION_REPOSITORY, type MaterialConsumptionRepository } from '../material-consumption.ports.js';
import { resolveReportRange, toReportPageRequest } from './report-query.js';
import { resolveReportScope } from './report-scope.js';

export interface MaterialConsumptionResult {
  data: { snapshotDate: string | null; range: ReportRange; chart: ReportChart; rows: ConsumptionRow[] };
  meta: PageMeta;
}

@Injectable()
export class GetMaterialConsumptionService {
  constructor(
    @Inject(MATERIAL_CONSUMPTION_REPOSITORY) private readonly consumption: MaterialConsumptionRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(user: AuthUser, query: MaterialConsumptionQueryDto): Promise<MaterialConsumptionResult> {
    const scope = resolveReportScope(user, query.factoryId);
    const { from, to, granularity } = query;
    // Mặc định từ ngày 1 tháng trước đến C, kỳ tuần (Q-128); chỉ đọc ngày chốt khi người dùng bỏ trống một trong from, to, granularity.
    const defaults = from !== undefined && to !== undefined && granularity !== undefined ? { from, to, granularity } : await this.defaultRange();
    const range = resolveReportRange(query, defaults);
    const page = toReportPageRequest(query);

    const data = await this.consumption.load({
      from: range.from,
      to: range.to,
      factoryId: scope.factoryId,
      materialId: query.materialId,
      category: query.category,
      materialGroup: query.materialGroup,
      search: page.search,
      onlyUserId: scope.onlyUserId,
    });
    const report = buildMaterialConsumptionReport(data.movements, data.forecasts, data.selections, range, data.snapshotDate);
    const sorted = sortConsumptionRows(report.rows, query.sort as ConsumptionSortColumn | undefined, page.order);
    const paged = paginateArray(sorted, page);
    return { data: { snapshotDate: data.snapshotDate, range, chart: report.chart, rows: paged.items }, meta: paged.meta };
  }

  private async defaultRange(): Promise<ReportRange> {
    const snapshot = await this.consumption.latestSnapshotDate();
    return defaultConsumptionRange(snapshot ?? this.clock.today());
  }
}
