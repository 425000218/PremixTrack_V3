// Lớp 3 (infrastructure): gọi ERP giả lập MOCK_SV bằng `fetch` có sẵn của Node (B3, AC-SUP-04.8 → .12).
// Chống SSRF (AC-SUP-04.10): host, cổng, gốc đường dẫn chỉ lấy từ ERP_BASE_URL; mọi tham số được mã hóa qua URLSearchParams; KHÔNG theo redirect.
// Khóa API (AC-SUP-04.11): chỉ ở header X-API-Key của lời gọi đi; mọi lỗi dùng thông báo chung, không kèm thân phản hồi, URL, hay khóa.
import { createHash, randomUUID } from 'node:crypto';
import { FailedDependencyError, PayloadTooLargeError, ValidationError } from '../../../common/errors.js';
import { hasZipSignature } from '../../../common/http/xlsx-upload.js';
import type { ErpClientConfig, ErpConfig } from '../../../config/configuration.js';
import { ERP_MAX_FILE_BYTES, ERP_TYPES, type ErpCallRecord, type ErpExportEntry, type ErpType } from '../domain/erpExports.js';
import type { ErpExportPort, ErpSourcesPort } from '../ports.js';

const API_PREFIX = '/api/erp/v1';
const MAX_JSON_BYTES = 1024 * 1024;
/** /health chỉ để báo "có trả lời không": ngắn hơn timeout nạp để danh sách nguồn không treo khi một nguồn không phản hồi. */
const HEALTH_TIMEOUT_MS = 3000;

/** Sổ đăng ký các nguồn ERP (B3b): mỗi nguồn một client, khóa chỉ nằm trong client của nguồn đó (AC-SUP-04.24). */
export class ErpSourceRegistry implements ErpSourcesPort {
  private readonly clients: ErpExportClient[];

  constructor(config: ErpConfig, fetchImpl?: FetchLike) {
    this.clients = config.sources.map((s) => new ErpExportClient({ ...s, timeoutMs: config.timeoutMs }, fetchImpl));
  }

  all(): ErpExportPort[] {
    return this.clients;
  }

  defaultId(): string | null {
    return this.clients[0]?.describe().id ?? null;
  }

  find(id: string): ErpExportPort | null {
    return this.clients.find((c) => c.describe().id === id) ?? null;
  }
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class ErpExportClient implements ErpExportPort {
  constructor(
    private readonly config: ErpClientConfig,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly maxFileBytes: number = ERP_MAX_FILE_BYTES,
  ) {}

  describe(): { id: string; label: string; baseUrl: string | null; host: string | null; zeroTrust: boolean } {
    return { id: this.config.id, label: this.config.label, baseUrl: this.config.baseUrl, host: this.hostLabel(), zeroTrust: this.config.cfAccess !== undefined };
  }

  isConfigured(): boolean {
    return this.config.baseUrl !== null && this.config.apiKey !== null;
  }

  /** Chỉ host:cổng để hiện cho người dùng; không lộ đường dẫn, không lộ khóa. */
  hostLabel(): string | null {
    return this.config.baseUrl === null ? null : new URL(this.config.baseUrl).host;
  }

  async health(): Promise<boolean> {
    try {
      const res = await this.send('/health', {}, false, {}, Math.min(this.config.timeoutMs, HEALTH_TIMEOUT_MS));
      await res.body?.cancel();
      return res.ok;
    } catch {
      return false;
    }
  }

  async list(date: string, trace?: ErpCallRecord[]): Promise<ErpExportEntry[]> {
    const t0 = performance.now();
    const rec: Partial<ErpCallRecord> = {};
    const res = await this.send('/exports', { date }, true, rec);
    const body = await this.readBody(res, MAX_JSON_BYTES);
    trace?.push(finishRecord(rec, t0, body.byteLength));
    const text = new TextDecoder().decode(body);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new FailedDependencyError('ERP trả dữ liệu không đọc được', 'ERP_BAD_RESPONSE');
    }
    if (!Array.isArray(json)) throw new FailedDependencyError('ERP trả dữ liệu không đúng dạng', 'ERP_BAD_RESPONSE');
    return json.map((x): ErpExportEntry => {
      const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
      return { type: String(o.type), fileName: String(o.fileName), size: Number(o.size), sha256: String(o.sha256).toLowerCase() };
    });
  }

  async download(date: string, type: ErpType, expected: { size: number; sha256: string }, trace?: ErpCallRecord[]): Promise<Uint8Array> {
    // type đi vào URL phải thuộc danh sách cố định, dù tầng trên đã kiểm (phòng thủ nhiều lớp).
    if (!ERP_TYPES.includes(type)) throw new ValidationError('Loại file ERP không hợp lệ', [{ field: 'type', message: 'Loại file ERP không hợp lệ' }]);
    if (expected.size > this.maxFileBytes) throw new PayloadTooLargeError('File từ ERP lớn hơn 20 MB');
    const t0 = performance.now();
    const rec: Partial<ErpCallRecord> = {};
    const res = await this.send('/exports/file', { date, type }, true, rec);
    const content = await this.readBody(res, this.maxFileBytes);
    if (!hasZipSignature(content)) throw new FailedDependencyError('File từ ERP không phải file Excel .xlsx', 'ERP_BAD_RESPONSE');
    const sha256 = createHash('sha256').update(content).digest('hex');
    if (sha256 !== expected.sha256) throw new FailedDependencyError('File từ ERP bị hỏng (mã SHA-256 không khớp)', 'ERP_BAD_RESPONSE');
    trace?.push({ ...finishRecord(rec, t0, content.byteLength), sha256 });
    return content;
  }

  private async send(path: string, params: Record<string, string>, withKey: boolean, rec: Partial<ErpCallRecord> = {}, timeoutOverride?: number): Promise<Response> {
    const { baseUrl, apiKey } = this.config;
    const timeoutMs = timeoutOverride ?? this.config.timeoutMs;
    if (baseUrl === null || apiKey === null) throw new FailedDependencyError('Chưa cấu hình kết nối ERP', 'ERP_NOT_CONFIGURED');
    const url = new URL(baseUrl + API_PREFIX + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    // Mã tương quan mỗi lần gọi (AC-SUP-04.40): ERP ghi cùng mã vào nhật ký của nó, "Chi tiết kết nối" hiện mã này để đặt cạnh nhau.
    const requestId = randomUUID();
    rec.requestId = requestId;
    let res: Response;
    try {
      res = await this.fetchImpl(url.toString(), {
        method: 'GET',
        redirect: 'manual', // không theo redirect sang bất kỳ đâu (Q-092)
        headers: {
          Accept: '*/*',
          'X-Request-Id': requestId,
          ...(withKey ? { 'X-API-Key': apiKey } : {}),
          // Cloudflare Access Service Token: CHỈ nguồn có cấu hình, mọi lời gọi (kể cả /health); không bao giờ sang nguồn khác (AC-SUP-04.33).
          ...(this.config.cfAccess ? { 'CF-Access-Client-Id': this.config.cfAccess.clientId, 'CF-Access-Client-Secret': this.config.cfAccess.clientSecret } : {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw isTimeout(err) ? new FailedDependencyError('ERP không trả lời kịp', 'ERP_TIMEOUT') : new FailedDependencyError('Không kết nối được ERP', 'ERP_UNREACHABLE');
    }
    rec.method = 'GET';
    rec.path = url.pathname + url.search;
    rec.status = res.status;
    // Cổng Zero Trust (Cloudflare Access) chặn: chuyển hướng tới *.cloudflareaccess.com, hoặc 401/403 với trang HTML (MOCK_SV từ chối khóa bằng JSON).
    // Không theo redirect, hủy thân (HTML của Access không bao giờ được đọc hay chuyển đi), mã riêng để phân biệt với ERP_AUTH_REJECTED (AC-SUP-04.34).
    if (isAccessBlock(res)) {
      await res.body?.cancel();
      throw new FailedDependencyError('Cổng bảo mật Cloudflare Access từ chối truy cập tới ERP', 'ERP_GATEWAY_AUTH_REJECTED');
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      throw new FailedDependencyError('ERP chuyển hướng sang địa chỉ khác, bị từ chối', 'ERP_BAD_RESPONSE');
    }
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel();
      throw new FailedDependencyError('ERP từ chối khóa truy cập', 'ERP_AUTH_REJECTED');
    }
    if (res.status === 404 && path === '/exports') {
      await res.body?.cancel();
      throw new ValidationError('ERP không có dữ liệu cho ngày này', [{ field: 'date', message: 'ERP không có dữ liệu cho ngày này' }]);
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new FailedDependencyError('ERP trả lỗi', 'ERP_BAD_RESPONSE');
    }
    return res;
  }

  /** Đọc thân theo từng khúc, ngắt ngay khi vượt `limit` byte (không tin Content-Length). */
  private async readBody(res: Response, limit: number): Promise<Uint8Array> {
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > limit) {
      await res.body?.cancel();
      throw new PayloadTooLargeError('File từ ERP lớn hơn 20 MB');
    }
    if (!res.body) return new Uint8Array();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) {
          await reader.cancel();
          throw new PayloadTooLargeError('File từ ERP lớn hơn 20 MB');
        }
        chunks.push(value);
      }
    } catch (err) {
      if (err instanceof PayloadTooLargeError) throw err;
      throw isTimeout(err) ? new FailedDependencyError('ERP không trả lời kịp', 'ERP_TIMEOUT') : new FailedDependencyError('Đọc dữ liệu từ ERP bị gián đoạn', 'ERP_BAD_RESPONSE');
    }
    return Buffer.concat(chunks);
  }
}

/** Hoàn tất bản ghi lời gọi: chỉ method, đường dẫn, mã HTTP, thời gian, kích thước, mã tương quan (không khóa, không thân). */
function finishRecord(rec: Partial<ErpCallRecord>, t0: number, size: number): ErpCallRecord {
  return { method: 'GET', path: rec.path ?? '', status: rec.status ?? 0, ms: Math.round(performance.now() - t0), size, requestId: rec.requestId ?? '' };
}

/** Phản hồi do Cloudflare Access chặn (Q-104): 3xx tới host *.cloudflareaccess.com, hoặc 401/403 có content-type HTML. */
export function isAccessBlock(res: Response): boolean {
  if (res.status >= 300 && res.status < 400) {
    try {
      const host = new URL(res.headers.get('location') ?? '', 'http://invalid.local').host.toLowerCase();
      return host === 'cloudflareaccess.com' || host.endsWith('.cloudflareaccess.com');
    } catch {
      return false;
    }
  }
  if (res.status === 401 || res.status === 403) return (res.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
  return false;
}

export function isTimeout(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}
