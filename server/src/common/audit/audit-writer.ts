// Nhật ký thao tác dùng chung cho mọi module (GV-09, skill.md mục 5): ai, khi nào, hành động, đối tượng, kết quả.
// Service chỉ biết interface này; cài đặt gọi usp_Audit_Write (sql-audit-writer.ts). Không ghi mật khẩu, hash, token.

export type AuditResult = 'SUCCESS' | 'FAILURE';

export interface AuditEntry {
  /** null khi không xác định được tài khoản (đăng nhập bằng tên không tồn tại). */
  userId: number | null;
  /** Tên đăng nhập đã nhập hoặc của người thao tác (cắt còn 50 ký tự). */
  username: string | null;
  /** Mã hành động, vd auth.login, auth.change-password. */
  action: string;
  entityType?: string | null;
  entityKey?: string | null;
  result: AuditResult;
  /** Mô tả ngắn cho người xem nhật ký; không chứa bí mật. */
  detail?: string | null;
  ipAddress?: string | null;
}

export interface AuditWriter {
  write(entry: AuditEntry): Promise<void>;
}

export const AUDIT_WRITER = Symbol('AuditWriter');
