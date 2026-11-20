// Gọi API báo cáo R4 "Biến động dự báo" (M15 bước B6): GET /reports/forecast-changes và /reports/forecast-changes/months. Chỉ đọc. Kiểu khớp
// server/src/modules/reports/dto/forecast-changes.dto.ts; giao diện chỉ hiển thị, không tính chênh, % hay chọn bản đang dùng (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../api/client';
import type { ReportChartData } from './charts/chartData';

export interface ForecastChangeRow {
  versionDate: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** null = nhà máy có file ở phiên bản này nhưng nguyên liệu không có dòng ("không có dự báo", BR-79). */
  forecastQtyKg: number | null;
  prevVersionDate: string | null;
  diffPrevKg: number | null;
  diffPrevPct: number | null;
  firstVersionDate: string | null;
  diffFirstKg: number | null;
  diffFirstPct: number | null;
  /** Nhãn "đang dùng" (BR-55); null = không phải bản đang dùng hoặc tháng khác tháng của ngày chốt. */
  inUse: 'DEFAULT' | 'SELECTED' | null;
  changed: boolean;
}

export interface ForecastChangesData {
  /** YYYY-MM. */
  periodMonth: string;
  snapshotDate: string | null;
  chart: ReportChartData;
  rows: ForecastChangeRow[];
}

export interface ForecastMonth {
  /** YYYY-MM. */
  periodMonth: string;
  versionCount: number;
}

export function getForecastChanges(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ForecastChangesData>> {
  return apiGet<ForecastChangesData>(`/reports/forecast-changes?${queryString}`, signal);
}

export function getForecastMonths(signal?: AbortSignal): Promise<ApiSuccess<ForecastMonth[]>> {
  return apiGet<ForecastMonth[]>('/reports/forecast-changes/months', signal);
}
