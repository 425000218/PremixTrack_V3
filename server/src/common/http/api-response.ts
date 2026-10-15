// Gói phản hồi chung theo Swagger mẫu của giảng viên (GV-07):
//   thành công { success: true, message, data, meta? }; lỗi { success: false, error: { code, message, details } }.
// Controller trả dữ liệu thường (message mặc định) hoặc ok(...) / paginated(...) khi cần message, meta riêng.
import type { ErrorDetail } from '../errors.js';
import type { PageMeta } from '../pagination/pagination.js';

export const DEFAULT_SUCCESS_MESSAGE = 'Thành công';

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta?: PageMeta;
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string; details: ErrorDetail[] };
}

/** Kết quả controller muốn tự đặt message hoặc meta. Interceptor nhận ra bằng instanceof, không đoán theo tên trường. */
export class ApiResult<T> {
  constructor(
    readonly data: T,
    readonly message: string = DEFAULT_SUCCESS_MESSAGE,
    readonly meta?: PageMeta,
  ) {}
}

export function ok<T>(data: T, message?: string): ApiResult<T> {
  return new ApiResult(data, message);
}

export function paginated<T>(items: T[], meta: PageMeta, message?: string): ApiResult<T[]> {
  return new ApiResult(items, message, meta);
}

export function toSuccess<T>(result: unknown): ApiSuccess<T> {
  if (result instanceof ApiResult) {
    const body: ApiSuccess<T> = { success: true, message: result.message, data: result.data as T };
    if (result.meta) body.meta = result.meta;
    return body;
  }
  return { success: true, message: DEFAULT_SUCCESS_MESSAGE, data: (result ?? null) as T };
}
