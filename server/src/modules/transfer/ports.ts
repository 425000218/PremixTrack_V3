// Cổng của module TO (plan TASK-TO, §7): Service chỉ biết giao diện này; repository gọi SP (GV-03).
import type { TransferStatus } from './domain/transferStatus.js';

/** Cột sắp xếp danh sách TO (khớp CASE trong usp_Transfer_List). */
export const TRANSFER_SORT_COLUMNS = [
  'transferNumber',
  'materialCode',
  'materialName',
  'fromFactoryCode',
  'toFactoryCode',
  'transferStatus',
  'shippedDate',
  'receivedDate',
  'shippedQtyKg',
  'postedQtyKg',
] as const;
export type TransferSortColumn = (typeof TRANSFER_SORT_COLUMNS)[number];

/** Một dòng TO (số TO, nguyên liệu) như SP trả về, chưa có trạng thái hiển thị. Ngày dạng YYYY-MM-DD. */
export interface TransferLine {
  transferId: number;
  transferNumber: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  toFactoryId: number;
  toFactoryCode: string;
  transferStatus: TransferStatus;
  shippedDate: string | null;
  receivedDate: string | null;
  transferQtyKg: number;
  shippedQtyKg: number;
  receivedQtyKg: number;
  postedQtyKg: number;
  batchId: number;
  batchSnapshotDate: string;
  batchImportedAt: string;
}

/** Ngày chốt mới nhất và ngưỡng đi đường lâu, đọc cùng lúc với dữ liệu (một lần gọi SP). */
export interface TransferContext {
  /** Ngày chốt mới nhất đã nạp bộ 5 file; null khi chưa nạp ngày nào. */
  snapshotDate: string | null;
  /** cfg_System.TransitAlertDays (BR-44, mặc định 7). */
  transitAlertDays: number;
}

export interface TransferListFilter {
  search?: string;
  status?: TransferStatus;
  fromFactoryId?: number;
  toFactoryId?: number;
  materialId?: number;
  category?: string;
  materialGroup?: string;
  shippedFrom?: string;
  shippedTo?: string;
  inTransitOnly?: boolean;
  /** Tài khoản có phạm vi ASSIGNED: chỉ TO chạm nhà máy được gán (BR-45); null = không giới hạn. */
  onlyUserId: number | null;
  sort: TransferSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  limit: number | null;
}

export interface TransferRepository {
  /** usp_Transfer_List. */
  list(filter: TransferListFilter): Promise<{ items: TransferLine[]; totalItems: number; context: TransferContext }>;
  /** usp_Transfer_GetByNumber: các dòng của một số TO (rỗng khi không có). */
  findLines(transferNumber: string): Promise<{ lines: TransferLine[]; context: TransferContext }>;
}

export const TRANSFER_REPOSITORY = Symbol('TransferRepository');
