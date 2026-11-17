// Gói mọi lỗi thành { success: false, error: { code, message, details } } (GV-07) và chọn mã HTTP (GV-06):
//   - AppError (common/errors.ts) do service/domain ném;
//   - lỗi SQL Server từ stored procedure: chỉ THROW 50400/50401/50403/50404/50409 (G7); trùng khóa 2601/2627 → 409;
//   - HttpException của NestJS (route không có, ...);
//   - còn lại → 500, không lộ chi tiết SQL hay stack ra client (đặc tả mục 11), chỉ ghi log server.
import { Catch, HttpException, HttpStatus, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import {
  AppError,
  BadGatewayError,
  ConflictError,
  ForbiddenError,
  GatewayTimeoutError,
  NotFoundError,
  PayloadTooLargeError,
  ServiceUnavailableError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
  type ErrorDetail,
} from '../errors.js';
import type { ApiFailure } from './api-response.js';

export interface MappedError {
  status: number;
  body: ApiFailure;
  /** true = lỗi ngoài dự kiến, ghi log kèm stack. */
  unexpected: boolean;
  /** Header thêm vào phản hồi (Retry-After của 429). */
  headers?: Record<string, string>;
}

/** Số lỗi THROW trong stored procedure → mã HTTP và mã lỗi (G7). */
export const SQL_THROW_TO_HTTP: Readonly<Record<number, { status: number; code: string }>> = {
  50400: { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  50401: { status: HttpStatus.UNAUTHORIZED, code: 'UNAUTHORIZED' },
  50403: { status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
  50404: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
  50409: { status: HttpStatus.CONFLICT, code: 'CONFLICT' },
};

/** Vi phạm UNIQUE / chỉ mục duy nhất (Phụ lục B: không để lỗi SQL lộ ra 500). */
const SQL_DUPLICATE_KEY = new Set([2601, 2627]);

const STATUS_CODES: Readonly<Record<number, string>> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
};

function appErrorStatus(err: AppError): number {
  if (err instanceof ValidationError) return HttpStatus.BAD_REQUEST;
  if (err instanceof UnauthorizedError) return HttpStatus.UNAUTHORIZED;
  if (err instanceof ForbiddenError) return HttpStatus.FORBIDDEN;
  if (err instanceof NotFoundError) return HttpStatus.NOT_FOUND;
  if (err instanceof ConflictError) return HttpStatus.CONFLICT;
  if (err instanceof TooManyRequestsError) return HttpStatus.TOO_MANY_REQUESTS;
  if (err instanceof PayloadTooLargeError) return HttpStatus.PAYLOAD_TOO_LARGE;
  if (err instanceof BadGatewayError) return HttpStatus.BAD_GATEWAY;
  if (err instanceof ServiceUnavailableError) return HttpStatus.SERVICE_UNAVAILABLE;
  if (err instanceof GatewayTimeoutError) return HttpStatus.GATEWAY_TIMEOUT;
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

/** Số lỗi SQL Server nếu `exception` là lỗi của driver mssql (hoặc QueryFailedError của TypeORM bọc nó). */
export function sqlErrorNumber(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const e = exception as { number?: unknown; driverError?: { number?: unknown }; originalError?: { info?: { number?: unknown } } };
  const n = e.number ?? e.driverError?.number ?? e.originalError?.info?.number;
  return typeof n === 'number' ? n : undefined;
}

function failure(status: number, code: string, message: string, details: ErrorDetail[] = [], unexpected = false): MappedError {
  return { status, body: { success: false, error: { code, message, details } }, unexpected };
}

/** Hàm thuần để test: lỗi bất kỳ → mã HTTP + gói lỗi. */
export function mapException(exception: unknown): MappedError {
  if (exception instanceof AppError) {
    const status = appErrorStatus(exception);
    const mapped = failure(status, exception.code, exception.message, exception.details, status >= 500);
    if (exception instanceof TooManyRequestsError) mapped.headers = { 'Retry-After': String(exception.retryAfterSeconds) };
    return mapped;
  }

  const sqlNumber = sqlErrorNumber(exception);
  if (sqlNumber !== undefined) {
    const mapped = SQL_THROW_TO_HTTP[sqlNumber];
    // Thông báo của THROW 504xx do SP viết cho người dùng (tiếng Việt), được phép trả ra.
    if (mapped) return failure(mapped.status, mapped.code, (exception as Error).message);
    if (SQL_DUPLICATE_KEY.has(sqlNumber)) return failure(HttpStatus.CONFLICT, 'CONFLICT', 'Dữ liệu bị trùng với bản ghi đã có');
    return failure(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR', 'Lỗi xử lý dữ liệu', [], true);
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    const message =
      typeof res === 'string'
        ? res
        : typeof (res as { message?: unknown }).message === 'string'
          ? ((res as { message: string }).message)
          : exception.message;
    return failure(status, STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR'), message, [], status >= 500);
  }

  return failure(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR', 'Lỗi hệ thống, vui lòng thử lại sau', [], true);
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const mapped = mapException(exception);
    if (mapped.unexpected) {
      this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception));
    }
    for (const [name, value] of Object.entries(mapped.headers ?? {})) res.setHeader(name, value);
    res.status(mapped.status).json(mapped.body);
  }
}
