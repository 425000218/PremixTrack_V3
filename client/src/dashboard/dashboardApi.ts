// Gọi API Bảng điều khiển (F05): GET /dashboard/summary. Chỉ đọc. Mức và DOI do server lấy từ kết quả vị thế đã tính;
// giao diện không tính lại (G3, BR-10).
import { apiGet } from '../api/client';
import type { AlertLevel, PositionFlag } from '../position/positionApi';

export const IMPORT_TYPES = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

export interface MatrixFactory {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
}

export interface MatrixMaterial {
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  worstLevel: AlertLevel;
}

export interface MatrixCell {
  factoryId: number;
  materialId: number;
  level: AlertLevel;
  doi: number | null;
  dataWarnings: PositionFlag[];
}

export interface DashboardSummary {
  hasData: boolean;
  snapshotDate: string | null;
  summary: {
    total: number;
    byLevel: Record<AlertLevel, number>;
    pairsWithWarnings: number;
    byWarning: Partial<Record<PositionFlag, number>>;
    blocked: { pairs: number; kg: number };
  };
  matrix: { factories: MatrixFactory[]; materials: MatrixMaterial[]; cells: MatrixCell[] };
  latestImports: { batchType: ImportType; latestSnapshotDate: string | null; lastImportedAt: string | null }[];
}

export async function getDashboardSummary(queryString: string, signal?: AbortSignal): Promise<DashboardSummary> {
  return (await apiGet<DashboardSummary>(`/dashboard/summary?${queryString}`, signal)).data;
}
