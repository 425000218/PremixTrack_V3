// Cổng của báo cáo R2 "Nhập theo NCC" (M15 bước B3): Service chỉ biết giao diện này; repository gọi `usp_Report_SupplierReceipts`.
import type { SupplierReceipt } from './domain/supplierReceipts.js';

export const SUPPLIER_RECEIPTS_REPOSITORY = Symbol('SUPPLIER_RECEIPTS_REPOSITORY');

/** Bộ lọc đã kiểm phạm vi (BR-75): `onlyUserId` null = phạm vi ALL. Ngày YYYY-MM-DD. */
export interface SupplierReceiptsFilter {
  from: string;
  to: string;
  factoryId: number | null;
  materialId?: number;
  supplierId?: number;
  search?: string;
  onlyUserId: number | null;
}

export interface SupplierReceiptsRepository {
  /** usp_Report_SupplierReceipts: từng dòng phiếu nhận trong khoảng, dữ liệu thô. */
  list(filter: SupplierReceiptsFilter): Promise<SupplierReceipt[]>;
  /** Ngày chốt mới nhất C (usp_DataFreshness_Get, cột LatestSnapshotDate, cùng nguồn với R1); null = chưa nạp ngày nào. */
  latestSnapshotDate(): Promise<string | null>;
}
