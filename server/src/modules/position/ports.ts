// Cổng của module Vị thế (F04a, M04): Service chỉ biết giao diện này; repository gọi usp_Position_* (GV-03).
// Dữ liệu là THÔ như SP trả về: chưa cộng dồn, chưa tính DOI hay mức (G3, DEC-04).
import type { DeliveryOverride, SystemConfig, ThresholdOverride } from '../master-data/domain/thresholds.js';
import type { DemandOverrideLine } from './domain/demandOverride.js';
import type { DeliveryPlanLine, PurchaseOrderLine } from './domain/calculatePosition.js';
import type { WipIssueMtd } from './domain/actualUsage.js';
import type { StockFlagConfig } from './domain/stockFlags.js';
import type { ForecastSource } from './domain/forecastSelection.js';
import type { PositionSheet } from './domain/positionExport.js';
import type { PlannedTransferLine } from './domain/projectStock.js';

/** Một dòng nhu cầu sửa tay kèm người sửa (BR-05a). */
export interface DemandOverrideRecord extends DemandOverrideLine {
  reason: string;
  createdBy: string;
  /** UTC, ISO 8601. */
  createdAt: string;
}

/** Dòng PO Pending còn lại > 0 của bản ngày chốt (BR-19, BR-19b); kèm NCC cho chi tiết cặp. */
export interface PoLine extends PurchaseOrderLine {
  supplierName: string;
  lineStatus: string | null;
}

export interface BlockLine {
  blockId: number;
  blockedKg: number;
  reason: string | null;
  startDate: string;
  endDate: string | null;
}

export interface TransitLine {
  transferNumber: string;
  fromFactoryCode: string;
  status: string;
  shippedDate: string | null;
  shippedKg: number;
}

export interface ReceiptAfterLine {
  receiptNumber: string;
  poNumber: string;
  inventoryDate: string;
  receivedKg: number;
}

/** NCC của dòng PO gần nhất (BR-34a); lead time NULL giữ nguyên NULL. Dùng ở bước 13. */
export interface LastSupplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  leadTimeDays: number | null;
}

/** Dòng TO chờ kèm mã nhà máy bên kia cho danh sách ở chi tiết cặp (BR-81); nhà máy đó có thể ngoài phạm vi người xem, chỉ lộ mã. */
export interface PlannedTransferRecord extends PlannedTransferLine {
  otherFactoryCode: string;
}

/** Một cặp (nhà máy, NL) đang theo dõi kèm mọi dữ liệu thô của cặp tại ngày chốt C. */
export interface PositionPairData {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  bagKg: number | null;
  /** null: không có dòng On Hand của cặp tại C (BR-15c). */
  sohKg: number | null;
  /** Dự báo tháng của cặp theo BR-55 (domain/forecastSelection.ts chọn); null khi không có dự báo. */
  forecastMonthKg: number | null;
  forecastVersionDate: string | null;
  /** Nguồn của dự báo: file chốt người dùng chọn hay mặc định (BR-55); null khi không có dự báo. */
  forecastSource: ForecastSource | null;
  demandOverrides: DemandOverrideRecord[];
  override: ThresholdOverride | null;
  /** Số ngày an toàn riêng của cặp (BR-35); dùng ở bước 13. */
  safetyDays: number | null;
  /** Lượng một chuyến riêng của cặp (BR-36a: định mức hoặc N riêng); null khi cặp không có dòng ngưỡng. */
  delivery: DeliveryOverride | null;
  wipIssueHistory: WipIssueMtd[];
  blocks: BlockLine[];
  transit: TransitLine[];
  purchaseOrders: PoLine[];
  receiptsAfter: ReceiptAfterLine[];
  deliveryPlans: DeliveryPlanLine[];
  lastSupplier: LastSupplier | null;
  /** Tổng đề nghị điều chuyển đang SENT đến cặp (BR-62, tập 16 của usp_Position_LoadSnapshot); 0 khi không có. */
  transferInboundKg: number;
  /** TO Created có ngày xuất dự kiến của cặp, cả chiều đi và chiều đến (BR-69, tập 17 của usp_Position_LoadSnapshot). */
  plannedTransfers: PlannedTransferRecord[];
}

/** Dữ liệu thô cho ba cờ BR-49 → BR-51 (domain/stockFlags.ts tính). */
export interface StockFlagContext {
  config: StockFlagConfig;
  /** Ngày chốt sớm nhất đã nạp file Movement; null = chưa nạp (BR-49: chưa đủ dữ liệu thì không gắn cờ). */
  movementFirstDate: string | null;
}

export interface PositionSnapshot {
  config: SystemConfig;
  stockFlags: StockFlagContext;
  /** false: chưa nạp PO Pending của ngày chốt C (cờ MISSING_PO_PENDING). */
  poPendingLoaded: boolean;
  pairs: PositionPairData[];
}

export interface PositionSnapshotFilter {
  factoryId?: number;
  materialId?: number;
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
}

export interface PositionRepository {
  /** usp_Position_ListSnapshotDates: ngày chốt đã nạp On Hand, mới nhất trước (YYYY-MM-DD). */
  listSnapshotDates(): Promise<string[]>;
  /** usp_Position_LoadSnapshot. */
  loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot>;
}

export const POSITION_REPOSITORY = Symbol('PositionRepository');

/** Ghi bảng xuất vị thế thành file .xlsx (US-POS-03); bản thật ở infrastructure/excel. */
export interface PositionWorkbookBuilder {
  build(sheet: PositionSheet): Buffer;
}
export const POSITION_WORKBOOK_BUILDER = Symbol('PositionWorkbookBuilder');
