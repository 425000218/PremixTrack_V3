// Lớp 3 (infrastructure): cổng gửi đề nghị mua sang ERP giả lập MOCK_SV (US-SUP-07, AC-SUP-07.21 → .30). Theo mẫu HttpErpTransferGateway:
// chỉ ghi vào đúng nguồn ERP_WRITE_SOURCE (trống hoặc không khớp → không gửi, không tự chọn nguồn khác); host lấy từ cấu hình, mã đề nghị
// phải đúng dạng mới vào đường dẫn, KHÔNG theo redirect, giới hạn cỡ phản hồi (chống SSRF như AC-SUP-04.10). Mỗi lời gọi có X-Request-Id riêng.
// Khóa chỉ ở header; lớp này không ghi log và KHÔNG ném lỗi: mọi lỗi thành mã chung, không kèm URL, khóa hay thân phản hồi của ERP.
import { randomUUID } from 'node:crypto';
import type { ErpConfig, ErpSourceConfig } from '../../../config/configuration.js';
import { isAccessBlock, isTimeout, type FetchLike } from '../../import/infrastructure/erp-export-client.js';
import {
  erpErrorCodeOf,
  parseErpPurchaseRequest,
  PURCHASE_REQUEST_CODE_RE,
  REQUEST_CODE_REUSED,
  type ErpPurchaseRequest,
  type ErpPurchaseRequestBody,
} from '../domain/erpPurchaseRequest.js';
import type { ErpPurchaseCall, ErpPurchaseGateway } from '../ports.js';

const API_PREFIX = '/api/erp/v1';
/** Phản hồi một đề nghị rất nhỏ; vượt mức này coi là phản hồi sai. */
const MAX_RESPONSE_BYTES = 256 * 1024;
/** Tra cứu cho khung chi tiết không được làm màn hình treo khi ERP chậm (như findOrderHint của TO). */
export const ERP_LOOKUP_TIMEOUT_MS = 3000;

type Fail = Extract<ErpPurchaseCall<never>, { ok: false }>;

/** Lỗi nội bộ để thoát sớm khỏi các bước; không bao giờ ra khỏi lớp này. */
class CallFailure extends Error {
  constructor(
    readonly code: string,
    readonly erpErrorCode: string | null = null,
  ) {
    super(code);
  }
}

export class HttpErpPurchaseGateway implements ErpPurchaseGateway {
  private readonly source: ErpSourceConfig | null;
  private readonly timeoutMs: number;

  constructor(
    config: ErpConfig,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {
    this.source =
      config.writeSourceId === null ? null : (config.sources.find((s) => s.id === config.writeSourceId) ?? null);
    this.timeoutMs = config.timeoutMs;
  }

  isConfigured(): boolean {
    return this.source !== null;
  }

  async send(
    body: ErpPurchaseRequestBody,
    timeoutMs = this.timeoutMs,
  ): Promise<ErpPurchaseCall<{ request: ErpPurchaseRequest; replay: boolean }>> {
    if (!PURCHASE_REQUEST_CODE_RE.test(body.requestCode)) return fail('ERP_BAD_RESPONSE', null);
    return this.call('POST', '/purchase-requests', Math.min(timeoutMs, this.timeoutMs), body, async (res) => {
      if (res.status === 409) {
        const json = await this.readJson(res).catch(() => ({}) as Record<string, unknown>);
        const erpCode = erpErrorCodeOf(json.code);
        throw new CallFailure(erpCode === REQUEST_CODE_REUSED ? REQUEST_CODE_REUSED : 'ERP_REJECTED', erpCode);
      }
      if (res.status !== 200 && res.status !== 201) throw await this.failureOf(res);
      const json = await this.readJson(res);
      const request = parseErpPurchaseRequest(json.request, body.requestCode);
      if (request === null) throw new CallFailure('ERP_BAD_RESPONSE');
      // 200 chỉ hợp lệ khi ERP nói rõ là trả lại bản cũ (idempotentReplay); 201 là vừa nhận.
      const replay = res.status === 200;
      if (replay && json.idempotentReplay !== true) throw new CallFailure('ERP_BAD_RESPONSE');
      return { request, replay };
    });
  }

  async find(requestCode: string): Promise<ErpPurchaseCall<ErpPurchaseRequest | null>> {
    if (!PURCHASE_REQUEST_CODE_RE.test(requestCode)) return fail('ERP_BAD_RESPONSE', null);
    return this.call(
      'GET',
      `/requests/${encodeURIComponent(requestCode)}`,
      Math.min(this.timeoutMs, ERP_LOOKUP_TIMEOUT_MS),
      undefined,
      async (res) => {
        if (res.status === 404) {
          await res.body?.cancel();
          return null;
        }
        if (!res.ok) throw await this.failureOf(res);
        const json = await this.readJson(res);
        const request = parseErpPurchaseRequest(json.request, requestCode);
        if (request === null) throw new CallFailure('ERP_BAD_RESPONSE');
        return request;
      },
    );
  }

  /** Gửi một lời gọi và đọc phản hồi bằng `read`; mọi lỗi (mạng, quá giờ, cổng chặn, redirect, phản hồi sai) → `ok: false`. */
  private async call<T>(
    method: 'GET' | 'POST',
    path: string,
    timeoutMs: number,
    payload: unknown,
    read: (res: Response) => Promise<T>,
  ): Promise<ErpPurchaseCall<T>> {
    if (this.source === null) return fail('ERP_NOT_CONFIGURED', null);
    const { baseUrl, apiKey, cfAccess } = this.source;
    const correlationId = randomUUID();
    const signal = AbortSignal.timeout(timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(baseUrl + API_PREFIX + path, {
        method,
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
          'X-Request-Id': correlationId,
          ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(cfAccess
            ? { 'CF-Access-Client-Id': cfAccess.clientId, 'CF-Access-Client-Secret': cfAccess.clientSecret }
            : {}),
        },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
        signal,
      });
    } catch (err) {
      return fail(isTimeout(err) ? 'ERP_TIMEOUT' : 'ERP_UNREACHABLE', correlationId);
    }
    try {
      if (isAccessBlock(res)) {
        await res.body?.cancel();
        throw new CallFailure('ERP_GATEWAY_AUTH_REJECTED');
      }
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel();
        throw new CallFailure('ERP_BAD_RESPONSE');
      }
      return { ok: true, value: await read(res), correlationId };
    } catch (err) {
      if (err instanceof CallFailure)
        return { ok: false, code: err.code, erpErrorCode: err.erpErrorCode, correlationId };
      return fail(isTimeout(err) ? 'ERP_TIMEOUT' : 'ERP_BAD_RESPONSE', correlationId);
    }
  }

  /** Phản hồi lỗi khác 409: 401/403 JSON → khóa bị từ chối; 4xx khác → ERP từ chối (giữ mã của ERP cho nhật ký); 5xx → phản hồi sai. */
  private async failureOf(res: Response): Promise<CallFailure> {
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel();
      return new CallFailure('ERP_AUTH_REJECTED');
    }
    if (res.status >= 400 && res.status < 500) {
      const json = await this.readJson(res).catch(() => ({}) as Record<string, unknown>);
      return new CallFailure('ERP_REJECTED', erpErrorCodeOf(json.code));
    }
    await res.body?.cancel();
    return new CallFailure('ERP_BAD_RESPONSE');
  }

  /** Đọc JSON có giới hạn kích thước; hỏng, quá lớn hoặc bị ngắt giữa chừng → ERP_BAD_RESPONSE, quá giờ → ERP_TIMEOUT. */
  private async readJson(res: Response): Promise<Record<string, unknown>> {
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      const reader = res.body?.getReader();
      for (;;) {
        const part = await reader?.read();
        if (!part || part.done) break;
        total += part.value.byteLength;
        if (total > MAX_RESPONSE_BYTES) {
          await reader?.cancel();
          throw new CallFailure('ERP_BAD_RESPONSE');
        }
        chunks.push(part.value);
      }
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
        throw new CallFailure('ERP_BAD_RESPONSE');
      return parsed as Record<string, unknown>;
    } catch (err) {
      if (err instanceof CallFailure) throw err;
      throw new CallFailure(isTimeout(err) ? 'ERP_TIMEOUT' : 'ERP_BAD_RESPONSE');
    }
  }
}

const fail = (code: string, correlationId: string | null): Fail => ({
  ok: false,
  code,
  erpErrorCode: null,
  correlationId,
});
