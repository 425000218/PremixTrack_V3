// Gọi GET /api/v1/data-freshness (BR-48). Quyền dashboard.view hoặc position.view; thiếu quyền thì server trả 403.
import { apiGet } from '../api/client';

export interface DataFreshness {
  today: string;
  latestSnapshotDate: string | null;
  staleDataDays: number;
  hasData: boolean;
  ageDays: number | null;
  isStale: boolean;
}

export async function getDataFreshness(signal?: AbortSignal): Promise<DataFreshness> {
  return (await apiGet<DataFreshness>('/data-freshness', signal)).data;
}
