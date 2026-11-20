// Gọi API báo cáo R2 "Nhập theo NCC" (M15 bước B3): GET /reports/supplier-receipts. Chỉ đọc. Kiểu khớp
// server/src/modules/reports/dto/supplier-receipts.dto.ts; giao diện chỉ hiển thị, không cộng, đếm hay gom (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../api/client';
import type { ReportChartData, ReportGranularity } from './charts/chartData';

export interface SupplierReceiptRow {
  periodKey: string;
  periodLabel: string;
  partial: boolean;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  receivedQtyKg: number;
  receiptCount: number;
}

export interface SupplierReceiptsData {
  range: { from: string; to: string; granularity: ReportGranularity };
  chart: ReportChartData;
  rows: SupplierReceiptRow[];
}

export function getSupplierReceipts(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<SupplierReceiptsData>> {
  return apiGet<SupplierReceiptsData>(`/reports/supplier-receipts?${queryString}`, signal);
}
