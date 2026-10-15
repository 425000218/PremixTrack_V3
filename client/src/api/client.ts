// Lớp gọi API dùng chung: mọi API nằm dưới /api/v1 và trả { success, message, data, meta } hoặc
// { success: false, error: { code, message, details } } (GV-07). Bước F01 sẽ thêm token và xử lý 401 ở đây.

export interface PageMeta {
  page: number;
  pageSize: number | 'all';
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta?: PageMeta;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details: { field?: string; message: string }[] };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ApiErrorBody['error']['details'] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const API_BASE = '/api/v1';

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<ApiSuccess<T>> {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' }, signal });
  const body = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;
  if (!res.ok || !body || body.success !== true) {
    const err = body && body.success === false ? body.error : undefined;
    throw new ApiError(res.status, err?.code ?? 'NETWORK_ERROR', err?.message ?? `Không gọi được API (HTTP ${res.status})`, err?.details);
  }
  return body;
}
