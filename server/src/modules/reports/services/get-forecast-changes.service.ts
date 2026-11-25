// Use case R4 "Biến động dự báo" (M15, US-RPT-04; làm lại 25/11/2026, Q-131): kiểm phạm vi nhà máy (BR-75), lấy danh sách lần nạp, chọn lần nạp hiển thị
// và cặp bản mới / bản trước bằng domain, lấy dòng thô của các lần nạp đó, domain gom (nhà máy, nguyên liệu) × lần nạp, so sánh, lọc, tính hàng tổng,
// sắp xếp; service cắt trang (Q-124). Hàng tổng tính trên TOÀN BỘ dòng sau lọc, không theo trang. Quyền report.view kiểm ở Guard (route).
import { Inject, Injectable } from '@nestjs/common';
import { paginateArray, type PageMeta } from '../../../common/pagination/pagination.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { buildForecastCompareReport, resolveForecastVersions, type ForecastCompareRow, type ForecastCompareTotal, type ForecastVersion } from '../domain/forecastChanges.js';
import type { ForecastChangesQueryDto } from '../dto/forecast-changes.dto.js';
import { FORECAST_CHANGES_REPOSITORY, type ForecastChangesRepository } from '../forecast-changes.ports.js';
import { toReportPageRequest } from './report-query.js';
import { resolveReportScope } from './report-scope.js';

export interface ForecastChangesResult {
  data: {
    /** Mọi lần nạp trong phạm vi, mới nhất trước (cho ô chọn ngày nạp và ô so sánh). */
    versions: ForecastVersion[];
    /** Các lần nạp đang hiển thị, mới nhất trước = thứ tự `cells` của dòng. */
    selected: string[];
    /** Cặp đang so; null khi chưa đủ 2 lần nạp. */
    compare: { newVersion: string; oldVersion: string } | null;
    total: ForecastCompareTotal;
    rows: ForecastCompareRow[];
  };
  meta: PageMeta;
}

/** "2026-11-06,2026-10-30" → ["2026-11-06", "2026-10-30"]; bỏ trống → undefined (mặc định 6 lần gần nhất). */
function parseVersions(csv: string | undefined): string[] | undefined {
  const list = (csv ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  return list.length > 0 ? list : undefined;
}

@Injectable()
export class GetForecastChangesService {
  constructor(@Inject(FORECAST_CHANGES_REPOSITORY) private readonly repo: ForecastChangesRepository) {}

  async execute(user: AuthUser, query: ForecastChangesQueryDto): Promise<ForecastChangesResult> {
    const scope = resolveReportScope(user, query.factoryId);
    const page = toReportPageRequest(query);

    const versions = await this.repo.versions(scope.onlyUserId);
    const selection = resolveForecastVersions(versions, { versions: parseVersions(query.versions), newVersion: query.newVersion, oldVersion: query.oldVersion });
    const lines =
      selection.selected.length === 0
        ? []
        : await this.repo.load({
            versionDates: selection.selected,
            factoryId: scope.factoryId,
            materialGroup: query.materialGroup,
            category: query.category,
            materialId: query.materialId,
            search: page.search,
            onlyUserId: scope.onlyUserId,
          });

    const report = buildForecastCompareReport(lines, selection, { changedOnly: query.changedOnly, decreasedOnly: query.decreasedOnly, sort: query.sort, order: page.order });
    const paged = paginateArray(report.rows, page);
    return { data: { versions, selected: selection.selected, compare: selection.compare, total: report.total, rows: paged.items }, meta: paged.meta };
  }
}
