// Lớp gọi API dùng chung: mọi API nằm dưới /api/v1 và trả { success, message, data, meta } hoặc
// { success: false, error: { code, message, details } } (GV-07).
// Access token JWT Bearer (15 phút) chỉ giữ trong BỘ NHỚ của trang (biến dưới đây; chủ dự án chốt 16/10/2026, đặc tả mục 11):
// không localStorage, không sessionStorage, không document.cookie. Refresh token (7 ngày) ở cookie HttpOnly do server đặt: JavaScript
// không đọc được, trình duyệt tự gửi kèm /api/v1/auth/* cùng origin (Q-012), nên file này không bao giờ thấy nó.
// 401 ở API cần đăng nhập → thử làm mới phiên MỘT lần (dùng chung một lần refresh đang chạy, xem sessionRefresh.ts) rồi gửi lại request;
// vẫn 401 hoặc không refresh được → bỏ token, báo cho AuthProvider để về trang đăng nhập. 403 → chỉ ném lỗi để màn hình báo.
import { currentMessages, MESSAGES } from '../i18n/dictionary';
import { catalogCache, notifyDataWritten, setCacheOwner } from './dataSync';
import { abortable } from './queryCache';
import { actionOnUnauthorized } from './sessionRefresh';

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

/**
 * Lỗi KHÔNG có thân JSON của API (sửa 18/11/2026): API thật luôn trả gói lỗi JSON, nên 5xx hoặc trang HTML là của máy chủ trung gian
 * (proxy, Cloudflare thay phản hồi 502/504 của máy gốc). Báo câu riêng thay vì "Không gọi được API (HTTP 502)".
 */
function plainFailureMessage(res: Response): string {
  const api = currentMessages().common.api;
  const html = (res.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
  return res.status >= 500 || html ? api.proxy : api.http(res.status);
}

let accessToken: string | null = null;
let onUnauthorized: (() => void) | null = null;
let refresher: (() => Promise<boolean>) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

/** AuthProvider đăng ký hàm chạy khi phiên hết hiệu lực (401 mà không làm mới được). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/** AuthProvider đăng ký hàm làm mới phiên: trả true khi đã có access token mới trong bộ nhớ. */
export function setSessionRefresher(fn: (() => Promise<boolean>) | null): void {
  refresher = fn;
}

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal;
  /** false: 401 là kết quả bình thường của chính request này (đăng nhập sai, chính /auth/refresh), không refresh, không đá về trang đăng nhập. */
  sessionRequired?: boolean;
}

/**
 * Xử lý 401 chung cho apiRequest và apiDownload: trả true nếu nên gửi lại request (đã có access token mới), false nếu bỏ cuộc
 * (đã bỏ token và báo AuthProvider). Chỉ gọi khi sessionRequired và chưa gửi lại lần nào.
 */
async function recoverFrom401(sessionRequired: boolean, alreadyRetried: boolean, tokenSent: string | null): Promise<boolean> {
  const action = actionOnUnauthorized({ sessionRequired, alreadyRetried, hasRefresher: refresher !== null, tokenSent, tokenNow: accessToken });
  if (action === 'retry-now') return true;
  if (action === 'refresh-then-retry') {
    // Lỗi mạng khi refresh không phải lý do để đăng xuất: coi như chưa làm mới được và để request báo lỗi 401 của nó.
    const refreshed = await refresher!().catch(() => false);
    if (refreshed) return true;
  }
  if (sessionRequired) {
    accessToken = null;
    setCacheOwner(null); // phiên hết hiệu lực: bỏ dữ liệu giữ trong trang (AC-ALL-09.3)
    onUnauthorized?.();
  }
  return false;
}

export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: RequestOptions = {},
  alreadyRetried = false,
): Promise<ApiSuccess<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  // FormData (tải file lên): để trình duyệt tự đặt Content-Type multipart kèm boundary; còn lại gửi JSON.
  const isForm = options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const tokenSent = accessToken;
  if (tokenSent) headers.Authorization = `Bearer ${tokenSent}`;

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
    throw new ApiError(0, 'NETWORK_ERROR', currentMessages().common.api.network);
  }
  // Ghi thành công → bỏ kho danh mục, tải lại số đếm TRƯỚC khi trả về, để màn đang mở tải lại là thấy dữ liệu mới (AC-ALL-09.2).
  // /auth/* không đổi dữ liệu nghiệp vụ (đăng nhập, đăng xuất do setCacheOwner lo; refresh tự chạy mỗi 15 phút).
  const wrote = () => {
    if (method !== 'GET' && !path.startsWith('/auth/')) notifyDataWritten();
  };
  // 204 (đặt lại mật khẩu, xóa tài khoản): thành công, không có thân.
  if (res.status === 204) {
    wrote();
    return { success: true, message: currentMessages().common.api.ok, data: null as T };
  }
  const body = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;
  if (!res.ok || !body || body.success !== true) {
    const err = body && body.success === false ? body.error : undefined;
    if (res.status === 401 && (await recoverFrom401(options.sessionRequired !== false, alreadyRetried, tokenSent))) {
      return apiRequest<T>(method, path, options, true);
    }
    throw new ApiError(res.status, err?.code ?? (body ? 'NETWORK_ERROR' : 'PROXY_ERROR'), err?.message ?? plainFailureMessage(res), err?.details);
  }
  wrote();
  return { ...body, httpStatus: res.status };
}

/** `background`: lượt tải tự động theo chu kỳ, 401 thì bỏ qua chứ không làm mới phiên hay đăng xuất (xem liveResource.ts). */
export function apiGet<T>(path: string, signal?: AbortSignal, options: { background?: boolean } = {}): Promise<ApiSuccess<T>> {
  return apiRequest<T>('GET', path, { signal, sessionRequired: !options.background });
}

/**
 * GET danh mục ít đổi, giữ trong bộ nhớ theo đường dẫn kèm tham số (AC-ALL-09.1). CHỈ dùng cho ô lọc, ô chọn; bảng nghiệp vụ và
 * bảng màn Danh mục dùng apiGet. Kết quả dùng chung cho mọi nơi gọi: không sửa tại chỗ (không sort/push lên mảng nhận được).
 */
export function apiGetCached<T>(path: string, signal?: AbortSignal): Promise<ApiSuccess<T>> {
  return abortable(catalogCache.get(path, () => apiGet<T>(path)), signal);
}

/** Tên file trong Content-Disposition (`filename="x.xlsx"`); không có thì dùng tên dự phòng. */
function fileNameOf(res: Response, fallback: string): string {
  const m = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') ?? '');
  return m ? m[1] : fallback;
}

/** Nhận một FILE (xuất Excel) bằng POST (có thân JSON) hoặc GET (body undefined): thành công trả nội dung file, lỗi vẫn là gói lỗi JSON như mọi API. */
export async function apiDownload(path: string, body: unknown, fallbackName: string, alreadyRetried = false, method: 'GET' | 'POST' = 'POST'): Promise<{ blob: Blob; fileName: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const tokenSent = accessToken;
  if (tokenSent) headers.Authorization = `Bearer ${tokenSent}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', currentMessages().common.api.network);
  }
  if (!res.ok) {
    const failure = (await res.json().catch(() => null)) as ApiErrorBody | null;
    if (res.status === 401 && (await recoverFrom401(true, alreadyRetried, tokenSent))) {
      return apiDownload(path, body, fallbackName, true, method);
    }
    throw new ApiError(res.status, failure?.error?.code ?? (failure ? 'NETWORK_ERROR' : 'PROXY_ERROR'), failure?.error?.message ?? plainFailureMessage(res), failure?.error?.details);
  }
  return { blob: await res.blob(), fileName: fileNameOf(res, fallbackName) };
}

/**
 * Chữ lỗi do CHÍNH client sinh (mất kết nối, HTTP không có thân lỗi) được lưu thành chuỗi ở state của màn hình; hàm này dịch lại theo ngôn ngữ
 * hiện hành khi HIỂN THỊ để đổi VI/EN sau khi lỗi đã hiện vẫn đúng. Thông báo do server trả không khớp mẫu nào nên giữ nguyên (AC-ALL-04.4).
 */
export function localizeApiMessage(text: string | null): string {
  if (text === null) return '';
  const now = currentMessages().common.api;
  for (const lang of [MESSAGES.vi, MESSAGES.en]) {
    if (text === lang.common.api.network) return now.network;
    if (text === lang.common.api.proxy) return now.proxy;
    const status = /HTTP (\d{3})\)$/.exec(text)?.[1];
    if (status && text === lang.common.api.http(Number(status))) return now.http(Number(status));
  }
  return text;
}
