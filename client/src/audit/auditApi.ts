// Gọi API /audit-logs (M09). Chỉ đọc: không có hàm sửa hoặc xóa nhật ký (bảng chỉ thêm dòng, AC-ADM-03.3).
import { apiGet, type ApiSuccess } from '../api/client';

export interface AuditLogEntry {
  auditId: number;
  /** ISO 8601 (UTC). */
  occurredAt: string;
  userId: number | null;
  username: string | null;
  action: string;
  entityType: string | null;
  entityKey: string | null;
  result: 'SUCCESS' | 'FAILURE';
  /** Có thể là JSON theo BR-53; giá trị bí mật đã được server che. */
  detail: string | null;
  ipAddress: string | null;
}

export function listAuditLogs(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<AuditLogEntry[]>> {
  return apiGet<AuditLogEntry[]>(`/audit-logs?${queryString}`, signal);
}
