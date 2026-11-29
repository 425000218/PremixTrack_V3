// Cổng của module Kế hoạch giao (F07, M07): Service chỉ biết giao diện này; repository gọi usp_DeliveryPlan_* (GV-03).
// Dữ liệu là THÔ như SP trả về (kg, ngày 'YYYY-MM-DD'). Tấn ↔ kg, gom dòng lưới, đối chiếu phiếu nhận, cảnh báo vượt PO tính ở domain/ (G3).
import type { AuditActor } from '../auth/ports.js';
import type { PlanDayRow, PoPlanTotal } from './domain/planRules.js';
import type { PlanReceipt } from './domain/reconcile.js';

/** Một dòng fact_Delivery_Plan (một ngày) kèm mã, tên để hiển thị. */
export interface PlanRowRecord extends PlanDayRow {
  planId: number;
  factoryCode: string;
  materialCode: string;
  materialName: string;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
}

export interface PlanWeekFilter {
  /** Thứ 2 của tuần (Service đã kiểm). */
  weekStart: string;
  factoryId?: number;
  materialId?: number;
  /** Lọc hiển thị; KHÔNG nằm trong phạm vi lưu (xem PlanSaveScope). */
  supplierId?: number;
  search?: string;
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
}

export interface PlanWeekData {
  /**
   * MAX(UpdatedAt) của phạm vi LƯU (tuần, nhà máy, NL, phạm vi người dùng), ISO 8601 UTC; null = chưa có dòng nào.
   * Người dùng gửi lại đúng giá trị này khi PUT để SP phát hiện lưới đã bị người khác lưu (Q-003 b).
   */
  lastUpdatedAt: string | null;
  rows: PlanRowRecord[];
  receipts: PlanReceipt[];
}

/** Một thay đổi của dòng ngày: Service tính bằng domain planChanges, SP chỉ áp dụng. */
export type PlanChangeOp =
  | { op: 'I'; row: PlanDayRow }
  | { op: 'U'; planId: number; plannedKg: number; note: string | null }
  | { op: 'D'; planId: number };

export interface PlanSaveCommand {
  weekStart: string;
  factoryId?: number;
  materialId?: number;
  onlyUserId: number | null;
  /** Mốc người dùng đã tải (đúng giá trị GET trả); null = tuần chưa có dòng nào lúc tải. */
  lastUpdatedAt: string | null;
  changes: PlanChangeOp[];
  actor: AuditActor;
}

export interface PlanSaveResult {
  lastUpdatedAt: string | null;
  changedCells: number;
  /** Tổng theo PO để domain overRemaining cảnh báo BR-26d. */
  poTotals: Array<PoPlanTotal & { factoryCode: string; materialCode: string; snapshotDate: string }>;
}

export interface PoOptionRecord {
  poNumber: string;
  docType: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  remainingKg: number;
  /** Ngày tạo PO (FIFO), null = không có. */
  createdDate: string | null;
}

export interface DeliveryPlanRepository {
  /** usp_DeliveryPlan_GetWeek: mốc ghi đè, các dòng kế hoạch của tuần (đã lọc), phiếu nhận trong tuần của các cặp có dòng. */
  getWeek(filter: PlanWeekFilter): Promise<PlanWeekData>;
  /** usp_DeliveryPlan_PoOptions: PO còn lại > 0 của cặp ở bản PO Pending mới nhất, FIFO theo ngày tạo. */
  poOptions(factoryId: number, materialId: number): Promise<PoOptionRecord[]>;
  /**
   * usp_DeliveryPlan_SaveWeek: ghi các thay đổi và nhật ký trong MỘT transaction. 50409 lưới đã bị người khác lưu (mốc lệch) hoặc dòng không còn,
   * 50400 một thay đổi sai (không ghi gì), 50403 nhà máy không được gán.
   */
  saveWeek(command: PlanSaveCommand): Promise<PlanSaveResult>;
}

export const DELIVERY_PLAN_REPOSITORY = Symbol('DeliveryPlanRepository');

/**
 * Cổng ghi ảnh "Chụp lịch" ra thư mục máy chủ (AC-DEL-02.11; infrastructure/local-snapshot-image-store.ts). Không ghi CSDL.
 * `dayFolder`, `baseName` do Service dựng từ dữ liệu đã làm sạch; bộ lưu vẫn kiểm lại đường dẫn nằm trong thư mục gốc.
 * Trả tên file thật (trùng tên thì -2, -3…, không ghi đè).
 */
export interface SnapshotImageStore {
  save(dayFolder: string, baseName: string, png: Uint8Array): Promise<string>;
}

/** null = SNAPSHOT_EXPORT_DIR trống (tính năng tắt). */
export const SNAPSHOT_IMAGE_STORE = Symbol('SnapshotImageStore');
