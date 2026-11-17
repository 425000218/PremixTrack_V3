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

/** Hệ thống bên ngoài (ERP) trả lỗi hoặc dữ liệu hỏng → 502. Thông báo luôn chung, không kèm thân phản hồi của bên kia. */
export class BadGatewayError extends AppError {
  readonly code = 'BAD_GATEWAY';
}

/** Chưa cấu hình kết nối bên ngoài → 503. */
export class ServiceUnavailableError extends AppError {
  readonly code = 'SERVICE_UNAVAILABLE';
}

/** Hệ thống bên ngoài không trả lời kịp → 504. */
export class GatewayTimeoutError extends AppError {
  readonly code = 'GATEWAY_TIMEOUT';
}
