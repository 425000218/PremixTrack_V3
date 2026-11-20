// Use case R1 "Lịch nhập" (US-RPT-01; BR-74 → BR-76): kiểm khoảng và phạm vi, nạp dữ liệu thô, để domain gom kỳ và tính,
// rồi sắp xếp và cắt trang các dòng đã gom (Q-124). Khối `chart` tính trên TOÀN BỘ dòng nên không đổi khi đổi trang.
// Quyền `report.view` kiểm ở Guard (route). "Hôm nay" chỉ dùng làm mốc mặc định khi chưa nạp dữ liệu nào (G9).
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { addDays } from '../../import/domain/dates.js';
import { factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { buildInboundSchedule, sortInboundRows, type InboundScheduleRow, type InboundSortColumn, type InboundSourceType } from '../domain/inboundSchedule.js';
import type { ReportChart } from '../domain/reportChart.js';
import { weekStartOf, type ReportRange } from '../domain/reportPeriod.js';
import type { ReportRangeQueryDto } from '../dto/report-query.dto.js';
import { INBOUND_SCHEDULE_REPOSITORY, type InboundScheduleRepository } from '../ports.js';
import { resolveReportRange } from './report-query.js';
import { resolveReportScope } from './report-scope.js';

export interface ListInboundScheduleInput {
  user: AuthUser;
  query: ReportRangeQueryDto & { supplierId?: number; sourceType?: InboundSourceType };
  page: PageRequest;
}

export interface InboundScheduleReport {
  snapshotDate: string | null;
  range: ReportRange;
  poRemainingKg: number;
  chart: ReportChart;
  rows: InboundScheduleRow[];
}

/** Số ngày của khoảng mặc định: 4 tuần (AC-RPT-01.8). */
const DEFAULT_SPAN_DAYS = 28;

@Injectable()
export class ListInboundScheduleService {
  constructor(
    @Inject(INBOUND_SCHEDULE_REPOSITORY) private readonly repository: InboundScheduleRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListInboundScheduleInput): Promise<{ report: InboundScheduleReport; meta: PageMeta }> {
    const { user, query, page } = input;
    const scope = resolveReportScope(user, query.factoryId);
    // Khoảng mặc định (AC-RPT-01.8): Thứ 2 của tuần chứa ngày chốt C, 4 tuần, kỳ tuần. Chưa có dữ liệu → tuần chứa hôm nay.
    const base = (await this.repository.latestSnapshotDate()) ?? this.clock.today();
    const start = weekStartOf(base);
    const range = resolveReportRange(query, { from: start, to: addDays(start, DEFAULT_SPAN_DAYS - 1), granularity: 'week' });

    const [data, leadDays] = await Promise.all([
      this.repository.load({
        ...scope,
        from: range.from,
        to: range.to,
        materialId: query.materialId ?? null,
        supplierId: query.supplierId ?? null,
        sourceType: query.sourceType ?? null,
        search: page.search ?? null,
      }),
      this.repository.transferLeadDays(),
    ]);

    const built = buildInboundSchedule({
      range,
      snapshotDate: data.snapshotDate,
      leadDays,
      plans: data.plans,
      receipts: data.receipts,
      transfers: data.transfers,
      requests: data.requests,
      visibleFactoryIds: factoryScope(user),
      factoryId: scope.factoryId,
    });
    const sorted = sortInboundRows(built.rows, (page.sort as InboundSortColumn | undefined) ?? 'period', page.order);
    const { items } = paginateArray(sorted, page);
    return {
      report: { snapshotDate: data.snapshotDate, range, poRemainingKg: data.poRemainingKg, chart: built.chart, rows: items },
      meta: buildPageMeta(page, sorted.length),
    };
  }
}
