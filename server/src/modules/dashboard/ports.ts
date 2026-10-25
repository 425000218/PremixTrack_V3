// Cổng của module Bảng điều khiển (F05, M05): chỉ đọc. Vị thế lấy qua LoadPositionRowsService của module position (không tính lại);
// riêng "lần nạp gần nhất" của từng loại file lấy qua usp_Import_GetLatest (dữ liệu thô).

/** Loại lần nạp có ngày chốt hoặc ngày lập version (không gồm MASTER). */
export const LATEST_IMPORT_TYPES = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] as const;
export type LatestImportType = (typeof LATEST_IMPORT_TYPES)[number];

/** Một dòng thô của usp_Import_GetLatest; loại chưa nạp lần nào không có dòng. */
export interface LatestImportFact {
  batchType: LatestImportType;
  /** YYYY-MM-DD; FORECAST: ngày lập version mới nhất. */
  latestSnapshotDate: string | null;
  /** ISO 8601 UTC. */
  lastImportedAt: string | null;
}

export interface DashboardRepository {
  /** usp_Import_GetLatest. */
  latestImports(): Promise<LatestImportFact[]>;
}

export const DASHBOARD_REPOSITORY = Symbol('DashboardRepository');
