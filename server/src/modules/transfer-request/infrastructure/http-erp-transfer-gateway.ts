// Lớp 3 (infrastructure): cổng GHI sang ERP giả lập MOCK_SV (F09, US-SUP-14; Q-116, AC-SUP-14.8 → .10, .14).
// Chỉ ghi vào đúng nguồn ERP_WRITE_SOURCE; trống hoặc không khớp nguồn nào thì từ chối, không tự chọn nguồn khác (mặc định an toàn).
// Chống SSRF như client đọc (AC-SUP-04.10): host lấy từ cấu hình, mã đề nghị phải đúng dạng rồi mới vào đường dẫn, KHÔNG theo redirect.
// Khóa chỉ ở header; lớp này không ghi log, mọi lỗi dùng thông báo chung theo mã: không kèm URL, khóa hay thân phản hồi của ERP.
import { randomUUID } from 'node:crypto';
import type { ErpConfig, ErpSourceConfig } from '../../../config/configuration.js';
import { isAccessBlock, isTimeout, type FetchLike } from '../../import/infrastructure/erp-export-client.js';
import { erpFailure, ErpRejectedError, parseErpTransactionDate, parseErpTransferOrder, type ErpTransferOrder } from '../domain/erpTransfer.js';
import type { ErpTransferCommand, ErpTransferGateway, ErpTransferReceipt } from '../ports.js';

const API_PREFIX = '/api/erp/v1';
const REQUEST_CODE_RE = /^TR\d{6}-\d{3,}$/;
/** Phản hồi một TO rất nhỏ; vượt mức này coi là phản hồi sai. */
const MAX_RESPONSE_BYTES = 256 * 1024;
/** Tra cứu cho dòng thời gian không được làm màn hình treo khi ERP chậm. */
const LOOKUP_HINT_TIMEOUT_MS = 3000;

export class HttpErpTransferGateway implements ErpTransferGateway {
  private readonly source: ErpSourceConfig | null;
  private readonly timeoutMs: number;

  constructor(
    config: ErpConfig,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {
    this.source = config.writeSourceId === null ? null : (config.sources.find((s) => s.id === config.writeSourceId) ?? null);
    this.timeoutMs = config.timeoutMs;
  }

  isConfigured(): boolean {
    return this.source !== null;
  }

  async createTransferOrder(command: ErpTransferCommand): Promise<ErpTransferReceipt> {
    const res = await this.send('POST', '/transfer-orders', this.timeoutMs, {
      requestCode: command.requestCode,
      from: command.fromFactoryCode,
      to: command.toFactoryCode,
      lines: [{ itemCode: command.materialCode, qty: command.qtyKg }],
      plannedShipDate: command.plannedShipDate,
      plannedReceiveDate: command.plannedReceiveDate,
    });
    if (!res.ok) throw await this.failureOf(res);
    const body = await this.readJson(res);
    const order = parseErpTransferOrder(body.to);
    const transactionDate = parseErpTransactionDate(body.transactionDate);
    if (order === null || transactionDate === null) throw erpFailure('ERP_BAD_RESPONSE');
    return { order, transactionDate, idempotentReplay: body.idempotentReplay === true };
  }

  findByRequestCode(requestCode: string): Promise<ErpTransferReceipt | null> {
    return this.lookup(requestCode, this.timeoutMs);
  }

  /** Dòng thời gian chỉ cần gợi ý: lỗi hay quá giờ đều coi như không có, không làm hỏng màn hình. */
  async findOrderHint(requestCode: string): Promise<ErpTransferOrder | null> {
    if (this.source === null) return null;
    try {
      return (await this.lookup(requestCode, Math.min(this.timeoutMs, LOOKUP_HINT_TIMEOUT_MS)))?.order ?? null;
    } catch {
      return null;
    }
  }

  /** GET /requests/{mã}: 404 = ERP chưa có chứng từ (Q-108). Phản hồi tra cứu không có transactionDate nên dùng ngày tạo TO. */
  private async lookup(requestCode: string, timeoutMs: number): Promise<ErpTransferReceipt | null> {
    if (!REQUEST_CODE_RE.test(requestCode)) throw erpFailure('ERP_BAD_RESPONSE');
    const res = await this.send('GET', `/requests/${encodeURIComponent(requestCode)}`, timeoutMs);
    if (res.status === 404) {
      await res.body?.cancel();
      return null;
    }
    if (!res.ok) throw await this.failureOf(res);
    const body = await this.readJson(res);
    const order = parseErpTransferOrder(body.to);
    if (order === null || order.createdDate === null) throw erpFailure('ERP_BAD_RESPONSE');
    return { order, transactionDate: order.createdDate, idempotentReplay: true };
  }

  private async send(method: 'GET' | 'POST', path: string, timeoutMs: number, payload?: unknown): Promise<Response> {
    if (this.source === null) throw erpFailure('ERP_NOT_CONFIGURED');
    const { baseUrl, apiKey, cfAccess } = this.source;
    let res: Response;
    try {
      res = await this.fetchImpl(baseUrl + API_PREFIX + path, {
        method,
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
          // Mã tương quan mỗi lần gọi (AC-SUP-04.40): khớp với nhật ký của ERP khi demo.
          'X-Request-Id': randomUUID(),
          ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(cfAccess ? { 'CF-Access-Client-Id': cfAccess.clientId, 'CF-Access-Client-Secret': cfAccess.clientSecret } : {}),
        },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw erpFailure(isTimeout(err) ? 'ERP_TIMEOUT' : 'ERP_UNREACHABLE');
    }
    if (isAccessBlock(res)) {
      await res.body?.cancel();
      throw erpFailure('ERP_GATEWAY_AUTH_REJECTED');
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      throw erpFailure('ERP_BAD_RESPONSE');
    }
    return res;
  }

  /** Phản hồi không 2xx → lỗi theo AC-SUP-14.8, .9. Chỉ đọc mã lỗi của ERP, phần còn lại của thân phản hồi bị bỏ. */
  private async failureOf(res: Response): Promise<Error> {
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel();
      return erpFailure('ERP_AUTH_REJECTED');
    }
    if (res.status >= 400 && res.status < 500) {
      const body = await this.readJson(res).catch(() => ({}) as Record<string, unknown>);
      return new ErpRejectedError(body.code);
    }
    await res.body?.cancel();
    return erpFailure('ERP_BAD_RESPONSE');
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
          throw erpFailure('ERP_BAD_RESPONSE');
        }
        chunks.push(part.value);
      }
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw erpFailure('ERP_BAD_RESPONSE');
      return parsed as Record<string, unknown>;
    } catch (err) {
      throw erpFailure(isTimeout(err) ? 'ERP_TIMEOUT' : 'ERP_BAD_RESPONSE');
    }
  }
}
