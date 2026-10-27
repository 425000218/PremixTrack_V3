// Lớp gọi API dùng chung: mọi API nằm dưới /api/v1 và trả { success, message, data, meta } hoặc
// { success: false, error: { code, message, details } } (GV-07).
// Token JWT Bearer chỉ giữ trong BỘ NHỚ của trang (biến dưới đây; chủ dự án chốt 16/10/2026, đặc tả mục 11):
// không localStorage, không sessionStorage, không cookie. F5 hoặc tab mới → chưa có token → về trang đăng nhập.
// 401 ở API cần đăng nhập → bỏ token, báo cho AuthProvider để về trang đăng nhập. 403 → chỉ ném lỗi để màn hình báo.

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
  /** Mã HTTP thành công (200, 201): chỉ để phân biệt thêm mới và cập nhật (POST /purchase-needs). */
  httpStatus?: number;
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

let accessToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

/** AuthProvider đăng ký hàm chạy khi phiên hết hiệu lực (401). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal;
  /** false: 401 là kết quả bình thường của chính request này (đăng nhập sai), không đá về trang đăng nhập. */
  sessionRequired?: boolean;
}

export async function apiRequest<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, options: RequestOptions = {}): Promise<ApiSuccess<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  // FormData (tải file lên): để trình duyệt tự đặt Content-Type multipart kèm boundary; còn lại gửi JSON.
  const isForm = options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (err) {
    if (options.signal?.aborted) throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'Không gọi được server');
  }
  // 204 (đặt lại mật khẩu, xóa tài khoản): thành công, không có thân.
  if (res.status === 204) return { success: true, message: 'Thành công', data: null as T };
  const body = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;
  if (!res.ok || !body || body.success !== true) {
    const err = body && body.success === false ? body.error : undefined;
    if (res.status === 401 && options.sessionRequired !== false) {
      accessToken = null;
      onUnauthorized?.();
    }
    throw new ApiError(res.status, err?.code ?? 'NETWORK_ERROR', err?.message ?? `Không gọi được API (HTTP ${res.status})`, err?.details);
  }
  return { ...body, httpStatus: res.status };
}

export function apiGet<T>(path: string, signal?: AbortSignal): Promise<ApiSuccess<T>> {
  return apiRequest<T>('GET', path, { signal });
}

/** Tên file trong Content-Disposition (`filename="x.xlsx"`); không có thì dùng tên dự phòng. */
function fileNameOf(res: Response, fallback: string): string {
  const m = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') ?? '');
  return m ? m[1] : fallback;
}

/** POST rồi nhận một FILE (xuất Excel): thành công trả nội dung file, lỗi vẫn là gói lỗi JSON như mọi API. */
export async function apiDownload(path: string, body: unknown, fallbackName: string): Promise<{ blob: Blob; fileName: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Không gọi được server');
  }
  if (!res.ok) {
    const failure = (await res.json().catch(() => null)) as ApiErrorBody | null;
    if (res.status === 401) {
      accessToken = null;
      onUnauthorized?.();
    }
    throw new ApiError(res.status, failure?.error?.code ?? 'NETWORK_ERROR', failure?.error?.message ?? `Không gọi được API (HTTP ${res.status})`, failure?.error?.details);
  }
  return { blob: await res.blob(), fileName: fileNameOf(res, fallbackName) };
}
