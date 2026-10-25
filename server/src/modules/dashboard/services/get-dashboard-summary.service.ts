// Use case: Bảng điều khiển (US-VIE-01). Chỉ ĐỌC kết quả vị thế đã tính ở domain (LoadPositionRowsService) rồi đếm, dựng ma trận:
// không tính lại DOI hay mức (G3, BR-10). Cùng bộ lọc với bảng Vị thế nên tổng các ô mức = số dòng bảng vị thế (AC-VIE-01.3).
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { LoadPositionRowsService } from '../../position/services/load-position-rows.service.js';
import { filterRows } from '../../position/services/position-query.js';
import { buildMatrix, summarizeByLevel, type DashboardMatrix, type LevelSummary } from '../domain/summarizeByLevel.js';
import { DASHBOARD_REPOSITORY, LATEST_IMPORT_TYPES, type DashboardRepository, type LatestImportType } from '../ports.js';

export interface DashboardSummaryInput {
  user: AuthUser;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
  factoryId?: number;
  category?: string;
  materialGroup?: string;
}

/** Lần nạp gần nhất của một loại file; loại chưa nạp lần nào: hai trường null. */
export interface LatestImportView {
  batchType: LatestImportType;
  latestSnapshotDate: string | null;
  lastImportedAt: string | null;
}

export interface DashboardSummary {
  /** false: chưa nạp ngày chốt nào (trạng thái trống). */
  hasData: boolean;
  snapshotDate: string | null;
  summary: LevelSummary;
  matrix: DashboardMatrix;
  latestImports: LatestImportView[];
}

@Injectable()
export class GetDashboardSummaryService {
  constructor(
    @Inject(LoadPositionRowsService) private readonly loader: LoadPositionRowsService,
    @Inject(DASHBOARD_REPOSITORY) private readonly dashboard: DashboardRepository,
  ) {}

  async execute(input: DashboardSummaryInput): Promise<DashboardSummary> {
    const loaded = await this.loader.execute({ user: input.user, snapshotDate: input.snapshotDate, factoryId: input.factoryId });
    const facts = await this.dashboard.latestImports();
    const latestImports = LATEST_IMPORT_TYPES.map((batchType): LatestImportView => {
      const fact = facts.find((f) => f.batchType === batchType);
      return { batchType, latestSnapshotDate: fact?.latestSnapshotDate ?? null, lastImportedAt: fact?.lastImportedAt ?? null };
    });

    const rows = loaded === null ? [] : filterRows(loaded.rows, { category: input.category, materialGroup: input.materialGroup });
    return {
      hasData: loaded !== null,
      snapshotDate: loaded?.snapshotDate ?? null,
      summary: summarizeByLevel(rows),
      matrix: buildMatrix(rows),
      latestImports,
    };
  }
}
