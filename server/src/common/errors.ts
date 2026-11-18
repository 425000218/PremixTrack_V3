// Lỗi nghiệp vụ dùng chung cho mọi lớp (chép nguyên từ PremixTrack-FE server/src/core/errors.ts). File này không import gì, để domain/ dùng được
// mà không phụ thuộc lớp khác. Exception Filter (common/http/http-exception.filter.ts) đổi các lỗi này thành mã HTTP.

export interface ErrorDetail {
  field?: string;
  message: string;
}

export abstract class AppError extends Error {
  abstract readonly code: string;
  readonly details: ErrorDetail[];

  constructor(message: string, details: ErrorDetail[] = []) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

/** Dữ liệu vào sai → 400 */
export class ValidationError extends AppError {
  readonly code = 'VALIDATION_ERROR';
}

/** Chưa đăng nhập hoặc phiên không hợp lệ → 401 */
export class UnauthorizedError extends AppError {
  readonly code = 'UNAUTHORIZED';
}

/** Không đủ quyền hoặc ngoài phạm vi nhà máy → 403 */
export class ForbiddenError extends AppError {
  readonly code = 'FORBIDDEN';
}

/** Không tìm thấy → 404 */
export class NotFoundError extends AppError {
  readonly code = 'NOT_FOUND';
}

/** Trùng hoặc xung đột trạng thái → 409 */
export class ConflictError extends AppError {
  readonly code = 'CONFLICT';
}

/** Bị chặn tạm vì thử quá nhiều lần (đăng nhập sai 5 lần / 15 phút / IP) → 429. Bản 3 thêm (bước 1). */
export class TooManyRequestsError extends AppError {
  readonly code = 'TOO_MANY_REQUESTS';

  constructor(
    message: string,
    /** Số giây nên chờ trước khi thử lại (header Retry-After). */
    readonly retryAfterSeconds: number,
  ) {
    super(message);
  }
}

/** Dữ liệu vào lớn hơn giới hạn → 413 (bản 3 thêm: file lấy từ ERP, AC-SUP-04.12). */
export class PayloadTooLargeError extends AppError {
  readonly code = 'PAYLOAD_TOO_LARGE';
}

/** Mã chi tiết ổn định của lỗi do nguồn ngoài (ERP, thư mục nạp ở máy chủ); giao diện dịch theo mã. */
export type UpstreamErrorCode =
  | 'ERP_NOT_CONFIGURED'
  | 'ERP_UNREACHABLE'
  | 'ERP_TIMEOUT'
  | 'ERP_BAD_RESPONSE'
  | 'ERP_AUTH_REJECTED'
  | 'ERP_GATEWAY_AUTH_REJECTED'
  | 'ERP_REJECTED'
  | 'FOLDER_UNAVAILABLE';

/**
 * Nguồn ngoài (ERP, thư mục nạp) không dùng được → 424 Failed Dependency, KHÔNG dùng 502/503/504 (sửa 18/11/2026, AC-SUP-04.12, .20):
 * Cloudflare Tunnel thay phản hồi 5xx của máy gốc bằng trang HTML của nó nên client không đọc được JSON. Thông báo luôn chung,
 * không kèm thân phản hồi của bên kia, địa chỉ nội bộ hay đường dẫn; `code` là mã chi tiết ổn định.
 */
export class FailedDependencyError extends AppError {
  constructor(
    message: string,
    readonly code: UpstreamErrorCode,
  ) {
    super(message);
  }
}
