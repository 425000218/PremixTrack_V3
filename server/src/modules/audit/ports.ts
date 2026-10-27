// Interface lớp Repository của màn hình Nhật ký thao tác (M09, F01c). Service chỉ biết interface này; cài đặt gọi
// usp_Audit_List (chỉ đọc). Việc GHI nhật ký không ở đây: mọi module dùng common/audit (AuditWriter, usp_Audit_Write).
import type { AuditResult } from '../../common/audit/audit-writer.js';

/** Một dòng nhật ký trả ra API. `detail` đã che giá trị bí mật (domain/maskSecrets). */
export interface AuditLogEntry {
  auditId: number;
  /** ISO 8601 (UTC). */
  occurredAt: string;
  userId: number | null;
  username: string | null;
  action: string;
  entityType: string | null;
  entityKey: string | null;
  result: AuditResult;
  detail: string | null;
  ipAddress: string | null;
}

/** Cột sắp xếp cho phép của danh sách nhật ký. */
export const AUDIT_SORT_COLUMNS = ['occurredAt', 'username', 'action', 'entityType', 'result'] as const;
export type AuditSortColumn = (typeof AUDIT_SORT_COLUMNS)[number];

export interface AuditLogFilter {
  search?: string;
  userId?: number;
  /** Khớp phần đầu: "user" khớp user.create, user.delete. */
  action?: string;
  entityType?: string;
  result?: AuditResult;
  /** Khoảng thời điểm UTC [từ, đến). */
  fromUtc?: Date;
  toUtc?: Date;
  sort: AuditSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = tất cả. */
  limit: number | null;
}

export interface AuditLogRepository {
  /** usp_Audit_List. */
  list(filter: AuditLogFilter): Promise<{ items: AuditLogEntry[]; totalItems: number }>;
}

export const AUDIT_LOG_REPOSITORY = Symbol('AuditLogRepository');
