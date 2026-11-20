// Use case R5 tóm tắt theo NCC (M15, US-RPT-05, BR-80): cùng SP và domain với chi tiết, không lấy xu hướng. Tóm tắt tính trên MỌI PO còn lại
// của ngày chốt (không bị "chỉ PO trễ" của bảng chi tiết); ô tìm lọc theo mã, tên NCC ở đây (SP không nhận từ khóa này vì SP tìm cả số PO, nguyên liệu).
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { buildPoSupplierSummary, sortPoSupplierSummary, type PoSummarySortColumn, type PoSupplierSummaryRow } from '../domain/poTracking.js';
import type { PoSupplierSummaryQueryDto } from '../dto/po-tracking.dto.js';
import { PO_TRACKING_REPOSITORY, type PoTrackingRepository } from '../po-tracking.ports.js';
import { loadPoTracking } from './po-tracking-load.js';
import { toReportPageRequest } from './report-query.js';

export interface PoSupplierSummaryResult {
  data: { snapshotDate: string | null; refDate: string; rows: PoSupplierSummaryRow[] };
  meta: PageMeta;
}

@Injectable()
export class ListPoSuppliersService {
  constructor(
    @Inject(PO_TRACKING_REPOSITORY) private readonly repo: PoTrackingRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(user: AuthUser, query: PoSupplierSummaryQueryDto): Promise<PoSupplierSummaryResult> {
    const page = toReportPageRequest(query);
    const loaded = await loadPoTracking(this.repo, this.clock, user, { snapshotDate: query.snapshotDate, withTrend: false, factoryId: query.factoryId });
    const needle = page.search?.toLowerCase();
    const summary = buildPoSupplierSummary(loaded.rows, loaded.ctx).filter(
      (s) => needle === undefined || s.supplierCode.toLowerCase().includes(needle) || s.supplierName.toLowerCase().includes(needle),
    );
    const sorted = sortPoSupplierSummary(summary, query.sort as PoSummarySortColumn | undefined, page.order);
    const paged = paginateArray(sorted, page);
    return { data: { snapshotDate: loaded.snapshotDate, refDate: loaded.refDate, rows: paged.items }, meta: paged.meta };
  }
}
