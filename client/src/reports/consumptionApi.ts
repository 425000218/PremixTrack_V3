// Gọi API báo cáo R3 "Tiêu hao" (M15 bước B5): GET /reports/material-consumption. Chỉ đọc. Kiểu khớp
// server/src/modules/reports/dto/material-consumption.dto.ts; giao diện chỉ hiển thị, không tách ngày, cộng hay chia % (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../api/client';
import type { ReportChartData, ReportGranularity } from './charts/chartData';

export interface ConsumptionRow {
  periodKey: string;
  periodLabel: string;
  partial: boolean;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  consumedQtyKg: number;
  runDays: number;
  mtdQtyKg: number;
  forecastQtyKg: number | null;
  forecastPercent: number | null;
  merged: boolean;
  /** Ngày 1 của tháng bị gộp (YYYY-MM-DD). */
  mergedFrom: string | null;
}

export interface MaterialConsumptionData {
  snapshotDate: string | null;
  range: { from: string; to: string; granularity: ReportGranularity };
  chart: ReportChartData;
  rows: ConsumptionRow[];
}

export function getMaterialConsumption(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<MaterialConsumptionData>> {
  return apiGet<MaterialConsumptionData>(`/reports/material-consumption?${queryString}`, signal);
}
