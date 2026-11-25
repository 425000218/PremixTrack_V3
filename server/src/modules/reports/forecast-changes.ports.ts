// Cổng của báo cáo R4 "Biến động dự báo" (M15 bước B6, làm lại 25/11/2026, Q-131): Service chỉ biết giao diện này; repository gọi
// `usp_Report_ForecastVersions`, `usp_Report_ForecastChanges`.
import type { ForecastLine, ForecastVersion } from './domain/forecastChanges.js';

export const FORECAST_CHANGES_REPOSITORY = Symbol('FORECAST_CHANGES_REPOSITORY');

/** Bộ lọc đã kiểm phạm vi (BR-75): `onlyUserId` null = phạm vi ALL. `versionDates` là các lần nạp đã chọn (YYYY-MM-DD). */
export interface ForecastChangesFilter {
  versionDates: string[];
  factoryId: number | null;
  materialGroup?: string;
  category?: string;
  materialId?: number;
  search?: string;
  onlyUserId: number | null;
}

export interface ForecastChangesRepository {
  /** usp_Report_ForecastVersions: mọi lần nạp trong phạm vi kèm tháng dự báo sớm nhất, mới nhất trước. */
  versions(onlyUserId: number | null): Promise<ForecastVersion[]>;
  /** usp_Report_ForecastChanges: dòng thô của các lần nạp được chọn. */
  load(filter: ForecastChangesFilter): Promise<ForecastLine[]>;
}
