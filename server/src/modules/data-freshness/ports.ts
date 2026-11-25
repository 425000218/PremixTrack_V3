// Cổng của module Dữ liệu cũ (BR-48). Service chỉ biết interface này; repository gọi SP ở lớp 3.

/** Loại lần nạp có ngày chốt hoặc ngày lập version (không gồm MASTER); thứ tự này là thứ tự hiển thị. */
export const FRESHNESS_IMPORT_TYPES = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] as const;
export type FreshnessImportType = (typeof FRESHNESS_IMPORT_TYPES)[number];

/** Một dòng thô của usp_Import_GetLatest; loại chưa nạp lần nào không có dòng. */
export interface ImportFact {
  batchType: FreshnessImportType;
  /** YYYY-MM-DD; FORECAST: ngày lập version mới nhất. */
  latestSnapshotDate: string | null;
  /** ISO 8601 UTC. */
  lastImportedAt: string | null;
}

/** Dữ liệu thô SP trả về; chưa so với "hôm nay". */
export interface FreshnessFacts {
  /** Lần nạp gần nhất theo loại file (B6, thẻ Ngày chốt); loại chưa nạp có thể thiếu. */
  imports: ImportFact[];
  /** Ngày chốt mới nhất của bộ 5 file, dạng YYYY-MM-DD; null khi chưa nạp lần nào. */
  latestSnapshotDate: string | null;
  staleDataDays: number;
}

export interface DataFreshnessRepository {
  load(): Promise<FreshnessFacts>;
}

export const DATA_FRESHNESS_REPOSITORY = Symbol('DATA_FRESHNESS_REPOSITORY');
