// Cổng của báo cáo R4 "Biến động dự báo" (M15 bước B6): Service chỉ biết giao diện này; repository gọi `usp_Report_ForecastMonths`,
// `usp_Report_ForecastChanges`.
import type { ForecastSelectionRaw, ForecastVersionRef } from '../position/domain/forecastSelection.js';
import type { ForecastLine } from './domain/forecastChanges.js';

export const FORECAST_CHANGES_REPOSITORY = Symbol('FORECAST_CHANGES_REPOSITORY');

/** Bộ lọc đã kiểm phạm vi (BR-75): `onlyUserId` null = phạm vi ALL. `periodMonth` là ngày 1 của tháng (YYYY-MM-01). */
export interface ForecastChangesFilter {
  periodMonth: string;
  factoryId: number | null;
  materialId?: number;
  search?: string;
  onlyUserId: number | null;
}

/** Dữ liệu thô của SP: ngày chốt C và ba tập dòng (dự báo, lựa chọn file chốt, phiên bản có file theo nhà máy). */
export interface ForecastChangesData {
  snapshotDate: string | null;
  lines: ForecastLine[];
  selections: ForecastSelectionRaw[];
  versions: ForecastVersionRef[];
}

/** Một tháng có dự báo (ngày 1, YYYY-MM-01) và số phiên bản trong phạm vi. */
export interface ForecastMonthRow {
  periodMonth: string;
  versionCount: number;
}

export interface ForecastChangesRepository {
  /** usp_Report_ForecastChanges: 4 tập thô. */
  load(filter: ForecastChangesFilter): Promise<ForecastChangesData>;
  /** usp_Report_ForecastMonths: tháng có dự báo trong phạm vi, mới nhất trước. */
  months(onlyUserId: number | null): Promise<ForecastMonthRow[]>;
  /** Ngày chốt mới nhất C (cùng nguồn các báo cáo khác) để đặt tháng mặc định khi người dùng bỏ trống. */
  latestSnapshotDate(): Promise<string | null>;
}
