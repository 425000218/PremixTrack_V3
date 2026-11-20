// Gọi API báo cáo R5 "Theo dõi PO" (M15 bước B4): GET /reports/po-tracking (chi tiết + xu hướng) và /reports/po-tracking/suppliers (tóm tắt NCC).
// Chỉ đọc. Kiểu khớp server/src/modules/reports/dto/po-tracking.dto.ts; giao diện chỉ hiển thị, không tính tuổi, trễ, chưa có lịch (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../../api/client';
import type { ReportChartData } from '../charts/chartData';

export interface PoTrackingRow {
  poNumber: string;
  docType: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Ngày tạo PO (YYYY-MM-DD); null = file không ghi. */
  createdDate: string | null;
  ageMonths: number | null;
  ageDays: number | null;
  late: boolean;
  orderedQtyKg: number;
  receivedQtyKg: number;
  remainingQtyKg: number;
  plannedAfterKg: number;
  unscheduledKg: number;
  planExceedsPo: boolean;
}

export interface PoTrackingData {
  snapshotDate: string | null;
  refDate: string;
  trendRange: { from: string; to: string };
  chart: ReportChartData;
  rows: PoTrackingRow[];
}

export interface PoSupplierSummaryRow {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  poCount: number;
  remainingQtyKg: number;
  unscheduledKg: number;
  latePoCount: number;
  oldestLateMonths: number | null;
  oldestLateDays: number | null;
}

export interface PoSupplierSummaryData {
  snapshotDate: string | null;
  refDate: string;
  rows: PoSupplierSummaryRow[];
}

export function getPoTracking(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PoTrackingData>> {
  return apiGet<PoTrackingData>(`/reports/po-tracking?${queryString}`, signal);
}

export function getPoSuppliers(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<PoSupplierSummaryData>> {
  return apiGet<PoSupplierSummaryData>(`/reports/po-tracking/suppliers?${queryString}`, signal);
}
