// Use case R5 chi tiết "Theo dõi PO" (M15, US-RPT-05): đọc dữ liệu thô, domain gom PO, tính tuổi, trễ, chưa có lịch, rồi lọc "chỉ PO trễ",
// "chỉ chưa có lịch", sắp xếp và cắt trang các dòng đã gom (Q-124). Khối `chart` (xu hướng theo NCC) không đổi khi đổi trang.
// Quyền report.view kiểm ở Guard (route); phạm vi nhà máy (BR-75) kiểm trong loadPoTracking.
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { buildPoTrendChart, filterPoRows, sortPoRows, type PoSortColumn, type PoTrackingRow } from '../domain/poTracking.js';
import type { ReportChart } from '../domain/reportChart.js';
import type { PoTrackingQueryDto } from '../dto/po-tracking.dto.js';
import { PO_TRACKING_REPOSITORY, type PoTrackingRepository } from '../po-tracking.ports.js';
import { loadPoTracking } from './po-tracking-load.js';
import { toReportPageRequest } from './report-query.js';

export interface PoTrackingResult {
  data: {
    snapshotDate: string | null;
    /** Mốc tính tuổi PO: ngày chốt hoặc hôm nay theo cấu hình (BR-19c). */
    refDate: string;
    trendRange: { from: string; to: string };
    chart: ReportChart;
    rows: PoTrackingRow[];
  };
  meta: PageMeta;
}

@Injectable()
export class GetPoTrackingService {
  constructor(
    @Inject(PO_TRACKING_REPOSITORY) private readonly repo: PoTrackingRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(user: AuthUser, query: PoTrackingQueryDto): Promise<PoTrackingResult> {
    const page = toReportPageRequest(query);
    const loaded = await loadPoTracking(this.repo, this.clock, user, {
      snapshotDate: query.snapshotDate,
      withTrend: true,
      trendFrom: query.trendFrom,
      trendTo: query.trendTo,
      factoryId: query.factoryId,
      supplierId: query.supplierId,
      materialId: query.materialId,
      search: page.search,
    });
    const filtered = filterPoRows(loaded.rows, { onlyLate: query.onlyLate, onlyUnscheduled: query.onlyUnscheduled });
    const sorted = sortPoRows(filtered, query.sort as PoSortColumn | undefined, page.order);
    const paged = paginateArray(sorted, page);
    return {
      data: {
        snapshotDate: loaded.snapshotDate,
        refDate: loaded.refDate,
        trendRange: loaded.trendRange as { from: string; to: string },
        chart: buildPoTrendChart(loaded.trend),
        rows: paged.items,
      },
      meta: paged.meta,
    };
  }
}
