// Cổng của module Nhu cầu sửa tay (F04b, M04): Service chỉ biết giao diện này; repository gọi usp_DemandOverride_* (GV-03).
// Dữ liệu là THÔ như SP trả về: dòng đang áp dụng (BR-05b) chọn ở domain/demandOverride.ts, không ở SQL (G3).
import type { PageRequest } from '../../common/pagination/pagination.js';
import type { AuditActor } from '../auth/ports.js';
import type { DemandOverrideLine } from '../position/domain/demandOverride.js';
import type { NewOverrideInput } from './domain/overrideRules.js';

/** Một dòng fact_Demand_Override (một lần sửa hoặc bỏ); `demandKg` null = "bỏ sửa tay" từ ngày áp dụng. */
export interface DemandOverrideRow extends DemandOverrideLine {
  factoryId: number;
  materialId: number;
  reason: string;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
}

/** Dòng của danh sách (kèm mã, tên nhà máy và NL). */
export interface DemandOverrideListRow extends DemandOverrideRow {
  factoryCode: string;
  factoryName: string | null;
  materialCode: string;
  materialName: string;
}

/** Cột sắp xếp của GET /demand-overrides (SP chỉ nhận đúng các tên này). */
export const DEMAND_OVERRIDE_SORT_COLUMNS = ['factoryCode', 'materialCode', 'materialName', 'periodMonth', 'effectiveDate', 'demandKg', 'createdAt'] as const;
export type DemandOverrideSortColumn = (typeof DEMAND_OVERRIDE_SORT_COLUMNS)[number];

export interface DemandOverrideListFilter {
  search?: string;
  factoryId?: number;
  materialId?: number;
  /** Ngày 1 của tháng. */
  periodMonth?: string;
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
  sort: DemandOverrideSortColumn;
  order: PageRequest['order'];
  offset: number;
  limit: number | null;
}

export interface DemandOverrideHistoryData {
  /** Ngày chốt mới nhất có On Hand; null = chưa nạp ngày nào. */
  latestSnapshotDate: string | null;
  /** Mọi dòng của cặp (hoặc một tháng), tháng mới nhất trước. */
  rows: DemandOverrideRow[];
}

/** Dòng thêm mới đã qua domain/overrideRules.ts: ngày áp dụng đã điền. */
export type NewOverrideRecord = Omit<NewOverrideInput, 'effectiveDate'> & { effectiveDate: string };

export interface DemandOverrideRepository {
  /** usp_DemandOverride_List. */
  list(filter: DemandOverrideListFilter): Promise<{ items: DemandOverrideListRow[]; totalItems: number }>;
  /** usp_DemandOverride_History; SP ném 50404 khi cặp không có. */
  history(factoryId: number, materialId: number, onlyUserId: number | null, periodMonth?: string): Promise<DemandOverrideHistoryData>;
  /** usp_DemandOverride_Create: thêm một dòng và nhật ký cùng transaction; trả OverrideID. SP ném 50400 / 50404. */
  create(record: NewOverrideRecord, actor: AuditActor): Promise<number>;
}

export const DEMAND_OVERRIDE_REPOSITORY = Symbol('DemandOverrideRepository');
