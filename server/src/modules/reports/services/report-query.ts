// Chuẩn hóa tham số chung của báo cáo (Gói M15 mục 3, 6): khoảng ngày và kiểu kỳ (kiểm ở domain, BR-74, Q-128), phân trang mặc định 50.
// Mỗi báo cáo truyền khoảng mặc định của mình (Q-128) khi người dùng bỏ trống `from`, `to`, `granularity`.
import { toPageRequest, type PageRequest, type PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { validateReportRange, type ReportRange } from '../domain/reportPeriod.js';
import type { ReportRangeQueryDto } from '../dto/report-query.dto.js';

/** Mặc định của bảng báo cáo (AC-RPT-00.5): 50 dòng mỗi trang. */
export const REPORT_DEFAULT_PAGE_SIZE = '50';

/** Khoảng ngày đã kiểm; thiếu trường nào lấy từ `defaults` của báo cáo. Sai → ValidationError (400, AC-RPT-00.7). */
export function resolveReportRange(query: Pick<ReportRangeQueryDto, 'from' | 'to' | 'granularity'>, defaults: ReportRange): ReportRange {
  return validateReportRange({
    from: query.from ?? defaults.from,
    to: query.to ?? defaults.to,
    granularity: query.granularity ?? defaults.granularity,
  });
}

/** Phân trang của bảng báo cáo: như danh sách chung nhưng mặc định 50 dòng. */
export function toReportPageRequest(query: PaginationQueryDto): PageRequest {
  return toPageRequest({ ...query, pageSize: query.pageSize ?? REPORT_DEFAULT_PAGE_SIZE });
}
