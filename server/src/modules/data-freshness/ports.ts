// Cổng của module Dữ liệu cũ (BR-48). Service chỉ biết interface này; repository gọi SP ở lớp 3.

/** Dữ liệu thô SP trả về; chưa so với "hôm nay". */
export interface FreshnessFacts {
  /** Ngày chốt mới nhất của bộ 5 file, dạng YYYY-MM-DD; null khi chưa nạp lần nào. */
  latestSnapshotDate: string | null;
  staleDataDays: number;
}

export interface DataFreshnessRepository {
  load(): Promise<FreshnessFacts>;
}

export const DATA_FRESHNESS_REPOSITORY = Symbol('DATA_FRESHNESS_REPOSITORY');
