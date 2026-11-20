// Cổng của báo cáo R3 "Tiêu hao" (M15 bước B5): Service chỉ biết giao diện này; repository gọi `usp_Report_MaterialConsumption`.
import type { ConsumptionForecastLine, ConsumptionForecastSelection, ConsumptionMovement } from './domain/materialConsumption.js';

export const MATERIAL_CONSUMPTION_REPOSITORY = Symbol('MATERIAL_CONSUMPTION_REPOSITORY');

/** Bộ lọc đã kiểm phạm vi (BR-75): `onlyUserId` null = phạm vi ALL. Ngày YYYY-MM-DD. */
export interface MaterialConsumptionFilter {
  from: string;
  to: string;
  factoryId: number | null;
  materialId?: number;
  category?: string;
  materialGroup?: string;
  search?: string;
  onlyUserId: number | null;
}

/** Dữ liệu thô của SP: ngày chốt C và ba tập dòng (Movement kèm ngày chốt liền trước, dự báo, lựa chọn file chốt). */
export interface MaterialConsumptionData {
  snapshotDate: string | null;
  movements: ConsumptionMovement[];
  forecasts: ConsumptionForecastLine[];
  selections: ConsumptionForecastSelection[];
}

export interface MaterialConsumptionRepository {
  /** usp_Report_MaterialConsumption: 4 tập thô. */
  load(filter: MaterialConsumptionFilter): Promise<MaterialConsumptionData>;
  /** Ngày chốt mới nhất C (cùng nguồn R1, R2) để đặt khoảng mặc định khi người dùng bỏ trống. */
  latestSnapshotDate(): Promise<string | null>;
}
