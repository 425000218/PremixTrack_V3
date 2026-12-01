// Gọi GET /api/v1/data-freshness (BR-48). Quyền dashboard.view hoặc position.view; thiếu quyền thì server trả 403.
import { apiGet } from '../api/client';

export type FreshnessImportType = 'ONHAND' | 'MOVEMENT' | 'PO_PENDING' | 'POR' | 'TRANSFER' | 'FORECAST';

/** Lần nạp gần nhất của một loại file; chưa nạp lần nào: hai trường null. FORECAST: ngày chốt = ngày lập version mới nhất. */
export interface ImportFreshness {
  batchType: FreshnessImportType;
  latestSnapshotDate: string | null;
  lastImportedAt: string | null;
}

export interface DataFreshness {
  /** Đủ 6 loại theo thứ tự cố định (thẻ Ngày chốt ở thanh trên). */
  imports: ImportFreshness[];
  today: string;
  latestSnapshotDate: string | null;
  staleDataDays: number;
  hasData: boolean;
  ageDays: number | null;
  isStale: boolean;
}

export async function getDataFreshness(signal?: AbortSignal, background = false): Promise<DataFreshness> {
  return (await apiGet<DataFreshness>('/data-freshness', signal, { background })).data;
}
