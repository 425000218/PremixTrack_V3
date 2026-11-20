// Use case R2 "Nhập theo NCC" (M15, US-RPT-02): kiểm khoảng (BR-74) và phạm vi nhà máy (BR-75), lấy phiếu nhận từ repository,
// domain gom kỳ và dựng biểu đồ, rồi sắp xếp và cắt trang các dòng đã gom (Q-124). Khối `chart` tính trên TOÀN BỘ dòng, không theo trang.
// Quyền report.view kiểm ở Guard (route).
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import type { ReportChart } from '../domain/reportChart.js';
import type { ReportRange } from '../domain/reportPeriod.js';
import {
  buildSupplierReceiptsReport,
  defaultSupplierReceiptsRange,
  sortSupplierReceiptRows,
  type SupplierReceiptRow,
  type SupplierReceiptSortColumn,
} from '../domain/supplierReceipts.js';
import type { SupplierReceiptsQueryDto } from '../dto/supplier-receipts.dto.js';
import { SUPPLIER_RECEIPTS_REPOSITORY, type SupplierReceiptsRepository } from '../supplier-receipts.ports.js';
import { resolveReportRange, toReportPageRequest } from './report-query.js';
import { resolveReportScope } from './report-scope.js';

export interface SupplierReceiptsResult {
  data: { range: ReportRange; chart: ReportChart; rows: SupplierReceiptRow[] };
  meta: PageMeta;
}

@Injectable()
export class GetSupplierReceiptsService {
  constructor(
    @Inject(SUPPLIER_RECEIPTS_REPOSITORY) private readonly receipts: SupplierReceiptsRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(user: AuthUser, query: SupplierReceiptsQueryDto): Promise<SupplierReceiptsResult> {
    const scope = resolveReportScope(user, query.factoryId);
    const { from, to, granularity } = query;
    // Mặc định 8 tuần kết thúc ở C (Q-128); chỉ đọc ngày chốt khi người dùng bỏ trống một trong from, to, granularity.
    const defaults = from !== undefined && to !== undefined && granularity !== undefined ? { from, to, granularity } : await this.defaultRange();
    const range = resolveReportRange(query, defaults);
    const page = toReportPageRequest(query);

    const receipts = await this.receipts.list({
      from: range.from,
      to: range.to,
      factoryId: scope.factoryId,
      materialId: query.materialId,
      supplierId: query.supplierId,
      search: page.search,
      onlyUserId: scope.onlyUserId,
    });
    const report = buildSupplierReceiptsReport(receipts, range);
    const sorted = sortSupplierReceiptRows(report.rows, query.sort as SupplierReceiptSortColumn | undefined, page.order);
    const paged = paginateArray(sorted, page);
    return { data: { range, chart: report.chart, rows: paged.items }, meta: paged.meta };
  }

  private async defaultRange(): Promise<ReportRange> {
    const snapshot = await this.receipts.latestSnapshotDate();
    return defaultSupplierReceiptsRange(snapshot ?? this.clock.today());
  }
}
