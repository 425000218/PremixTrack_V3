// Cổng của module Tồn bị khóa (F06, M06): Service chỉ biết giao diện này; repository gọi usp_Block_* (GV-03).
// Dữ liệu là THÔ như SP trả về: trạng thái (ACTIVE / RELEASED) suy ra ở service bằng domain blockStatus (G3).
import type { PageRequest } from '../../common/pagination/pagination.js';
import type { AuditActor } from '../auth/ports.js';

export interface BlockRecord {
  blockId: number;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  blockedKg: number;
  reason: string | null;
  startDate: string;
  endDate: string | null;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
  releasedByName: string | null;
  releasedAt: string | null;
}

/** Cột sắp xếp của GET /blocks (SP chỉ nhận đúng các tên này). */
export const BLOCK_SORT_COLUMNS = ['factoryCode', 'materialCode', 'materialName', 'blockedKg', 'startDate', 'endDate', 'status', 'createdAt'] as const;
export type BlockSortColumn = (typeof BLOCK_SORT_COLUMNS)[number];

export interface BlockListFilter {
  blockId?: number;
  search?: string;
  factoryId?: number;
  materialId?: number;
  status?: 'ACTIVE' | 'RELEASED';
  /** Tài khoản có phạm vi ASSIGNED: chỉ nhà máy được gán cho tài khoản đó (G5); null = không giới hạn. */
  onlyUserId: number | null;
  sort: BlockSortColumn;
  order: PageRequest['order'];
  offset: number;
  limit: number | null;
}

/** Tóm tắt cho 3 thẻ (usp_Block_Summary): số thô, cùng bộ lọc với danh sách nhưng không có trạng thái. */
export interface BlockSummary {
  activeCount: number;
  activeKg: number;
  releasedCount: number;
}

export type BlockSummaryFilter = Pick<BlockListFilter, 'search' | 'factoryId' | 'materialId' | 'onlyUserId'>;

export interface NewBlockRecord {
  factoryId: number;
  materialId: number;
  blockedKg: number;
  reason: string | null;
  startDate: string;
}

export interface BlockRepository {
  /** usp_Block_List. */
  list(filter: BlockListFilter): Promise<{ items: BlockRecord[]; totalItems: number }>;
  /** usp_Block_Summary. */
  summary(filter: BlockSummaryFilter): Promise<BlockSummary>;
  /** usp_Block_List với một BlockID; null khi không có. */
  findById(blockId: number): Promise<BlockRecord | null>;
  /** usp_Block_Create: kiểm BR-28a, ghi lệnh và nhật ký cùng transaction; trả BlockID. SP ném 50400 khi vượt SOH. */
  create(block: NewBlockRecord, actor: AuditActor): Promise<number>;
  /** usp_Block_Release: ghi EndDate, người mở, thời điểm và nhật ký cùng transaction. */
  release(blockId: number, endDate: string, note: string | null, actor: AuditActor): Promise<void>;
}

export const BLOCK_REPOSITORY = Symbol('BlockRepository');
