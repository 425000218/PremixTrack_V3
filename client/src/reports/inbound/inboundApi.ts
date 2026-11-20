// Gọi API báo cáo R1 "Lịch nhập" (M15 mục 3): GET /reports/inbound-schedule. Chỉ đọc. Kiểu khớp
// server/src/modules/reports/domain/inboundSchedule.ts; mọi số (tổng, chênh, khối chart) đã tính ở server (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../../api/client';
import type { ReportChartData, ReportGranularity } from '../charts/chartData';

export type InboundSourceType = 'SUPPLIER' | 'INTERNAL';

export interface InboundScheduleRow {
  periodKey: string;
  periodLabel: string;
  periodPartial: boolean;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  sourceType: InboundSourceType;
  sourceId: number;
  sourceCode: string;
  sourceName: string | null;
  plannedToSnapshotKg: number;
  receivedKg: number;
  /** null với dòng nội bộ. */
  diffKg: number | null;
  expectedAfterSnapshotKg: number;
  totalInboundKg: number;
  internalShippedKg: number;
}

export interface InboundScheduleReport {
  snapshotDate: string | null;
  range: { from: string; to: string; granularity: ReportGranularity };
  poRemainingKg: number;
  chart: ReportChartData;
  rows: InboundScheduleRow[];
}

export function getInboundSchedule(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<InboundScheduleReport>> {
  return apiGet<InboundScheduleReport>(`/reports/inbound-schedule?${queryString}`, signal);
}
