// Repository giả cho test service và e2e của F08 Đề nghị mua (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_PurchaseRequest_*: Create kiểm HẾT các dòng rồi mới ghi (một dòng lỗi → không ghi dòng nào), sinh mã bằng domain
// generateRequestCode / nextSequence làm đáp án, ghi nhật ký BR-53 như SP; ChangeStatus 50404 không có, 50409 trạng thái cuối, 50400 sai dữ liệu.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import { generateRequestCode, nextSequence, codePrefix, type NewRequestLine, type RequestStatus } from '../../src/modules/purchase-request/domain/requestRules.js';
import type { ErpPurchaseRequest, ErpPurchaseRequestBody } from '../../src/modules/purchase-request/domain/erpPurchaseRequest.js';
import type { CreatedRequest, ErpPurchaseCall, ErpPurchaseGateway, PurchaseRequestRecord, PurchaseRequestRepository, RequestListFilter } from '../../src/modules/purchase-request/ports.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakeRequestPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

export interface FakeSupplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName?: string | null;
}

const SORT_KEY: Record<string, (r: PurchaseRequestRecord) => string | number> = {
  requestCode: (r) => r.requestCode,
  requestDate: (r) => r.requestDate,
  factoryCode: (r) => r.factoryCode,
  materialCode: (r) => r.materialCode,
  materialName: (r) => r.materialName,
  supplierName: (r) => r.supplierName ?? '',
  requestedQtyKg: (r) => r.requestedQtyKg,
  needByDate: (r) => r.needByDate ?? '',
  status: (r) => r.requestStatus,
  createdAt: (r) => r.createdAt,
};

export class FakePurchaseRequestRepository implements PurchaseRequestRepository {
  readonly requests: PurchaseRequestRecord[] = [];
  /** Nhật ký như SP ghi cùng transaction. */
  readonly audit: AuditEntry[] = [];
  createCalls = 0;
  private nextId = 1;

  constructor(
    private readonly pairs: FakeRequestPair[],
    private readonly suppliers: FakeSupplier[] = [],
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  /** Thêm sẵn một đề nghị (dữ liệu có từ trước). */
  seed(
    pair: FakeRequestPair,
    over: Partial<Pick<PurchaseRequestRecord, 'requestCode' | 'requestDate' | 'requestedQtyKg' | 'needByDate' | 'requestStatus' | 'matchedPoNumber' | 'supplierId'>> = {},
  ): PurchaseRequestRecord {
    const id = this.nextId++;
    const supplier = this.suppliers.find((s) => s.supplierId === over.supplierId);
    const record: PurchaseRequestRecord = {
      requestId: id,
      requestCode: over.requestCode ?? `PR261001-${String(id).padStart(3, '0')}`,
      requestDate: over.requestDate ?? '2026-10-01',
      factoryId: pair.factoryId,
      factoryCode: pair.factoryCode,
      factoryName: `Nhà máy ${pair.factoryCode}`,
      materialId: pair.materialId,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      supplierId: supplier?.supplierId ?? null,
      supplierCode: supplier?.supplierCode ?? null,
      supplierName: supplier?.supplierName ?? null,
      supplierShortName: supplier?.supplierShortName ?? null,
      requestedQtyKg: over.requestedQtyKg ?? 500,
      needByDate: over.needByDate ?? null,
      requestStatus: over.requestStatus ?? 'SENT',
      matchedPoNumber: over.matchedPoNumber ?? null,
      createdByName: 'seed',
      createdAt: `2026-10-01T00:00:${String(id).padStart(2, '0')}.000Z`,
    };
    this.requests.push(record);
    return record;
  }

  async list(filter: RequestListFilter): Promise<{ items: PurchaseRequestRecord[]; totalItems: number }> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    let rows = this.requests.filter(
      (r) =>
        (filter.requestId === undefined || r.requestId === filter.requestId) &&
        (filter.status === undefined || r.requestStatus === filter.status) &&
        (filter.factoryId === undefined || r.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || r.materialId === filter.materialId) &&
        (filter.dateFrom === undefined || r.requestDate >= filter.dateFrom) &&
        (filter.dateTo === undefined || r.requestDate <= filter.dateTo) &&
        (only === null || only.includes(r.factoryId)) &&
        (search === undefined ||
          r.requestCode.toLowerCase().includes(search) ||
          (r.matchedPoNumber ?? '').toLowerCase().includes(search) ||
          r.materialCode.toLowerCase().includes(search) ||
          r.materialName.toLowerCase().includes(search)),
    );
    const key = SORT_KEY[filter.sort];
    const dir = filter.order === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : b.requestId - a.requestId));
    const items = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: items.map((r) => ({ ...r })), totalItems: rows.length };
  }

  async findById(requestId: number): Promise<PurchaseRequestRecord | null> {
    const found = this.requests.find((r) => r.requestId === requestId);
    return found ? { ...found } : null;
  }

  async getByIds(ids: readonly number[], onlyUserId: number | null): Promise<PurchaseRequestRecord[]> {
    const only = onlyUserId === null ? null : this.assigned(onlyUserId);
    return this.requests
      .filter((r) => ids.includes(r.requestId) && (only === null || only.includes(r.factoryId)))
      .sort((a, b) => (a.requestCode < b.requestCode ? -1 : 1))
      .map((r) => ({ ...r }));
  }

  async create(lines: readonly NewRequestLine[], requestDate: string, actor: AuditActor): Promise<CreatedRequest[]> {
    this.createCalls += 1;
    // Kiểm hết trước khi ghi (một dòng lỗi → không ghi dòng nào).
    lines.forEach((l, i) => {
      const row = `Dòng ${i + 1}`;
      if (l.requestedQtyKg <= 0) throw sqlThrow(50400, `${row}: số kg phải lớn hơn 0`);
      if (l.needByDate !== null && l.needByDate < requestDate) throw sqlThrow(50400, `${row}: ngày cần không được trước ngày tạo`);
      if (!this.pairs.some((p) => p.factoryId === l.factoryId && p.materialId === l.materialId)) throw sqlThrow(50400, `${row}: nguyên liệu chưa được gán cho nhà máy này`);
      if (l.supplierId !== null && !this.suppliers.some((s) => s.supplierId === l.supplierId)) throw sqlThrow(50400, `${row}: nhà cung cấp không tồn tại hoặc đã ngừng dùng`);
    });
    const prefix = codePrefix(requestDate);
    const sameDay = this.requests.map((r) => r.requestCode).filter((c) => c.startsWith(prefix));
    let seq = nextSequence(sameDay.length === 0 ? null : sameDay.sort().at(-1)!) - 1;
    const created: CreatedRequest[] = [];
    for (const l of lines) {
      const pair = this.pairs.find((p) => p.factoryId === l.factoryId && p.materialId === l.materialId)!;
      seq += 1;
      const record = this.seed(pair, {
        requestCode: generateRequestCode(requestDate, seq),
        requestDate,
        requestedQtyKg: l.requestedQtyKg,
        needByDate: l.needByDate,
        supplierId: l.supplierId ?? undefined,
      });
      record.createdByName = actor.username;
      record.createdAt = new Date().toISOString();
      this.audit.push({
        userId: actor.userId,
        username: actor.username,
        action: 'purchase-request.create',
        entityType: 'fact_Purchase_Request',
        entityKey: String(record.requestId),
        result: 'SUCCESS',
        detail: JSON.stringify({
          old: null,
          new: {
            requestCode: record.requestCode,
            requestDate,
            factoryId: l.factoryId,
            materialId: l.materialId,
            supplierId: l.supplierId,
            requestedQtyKg: l.requestedQtyKg,
            needByDate: l.needByDate,
            requestStatus: 'SENT',
          },
        }),
        ipAddress: actor.ipAddress,
      });
      created.push({ requestId: record.requestId, requestCode: record.requestCode });
    }
    return created;
  }

  async changeStatus(requestId: number, status: string, poNumber: string | null, actor: AuditActor): Promise<void> {
    const found = this.requests.find((r) => r.requestId === requestId);
    if (!found) throw sqlThrow(50404, 'Không có đề nghị mua này');
    if (found.requestStatus !== 'SENT') throw sqlThrow(50409, 'Đề nghị đã ở trạng thái cuối, không đổi được nữa');
    if (!['MATCHED', 'EXPIRED', 'CANCELLED'].includes(status)) throw sqlThrow(50400, 'Trạng thái đích chỉ là MATCHED, EXPIRED hoặc CANCELLED');
    if (status === 'MATCHED' && !poNumber) throw sqlThrow(50400, 'Bắt buộc số PO khi chuyển sang MATCHED');
    if (status !== 'MATCHED' && poNumber) throw sqlThrow(50400, 'Số PO chỉ dùng khi chuyển sang MATCHED');
    const old = { requestStatus: found.requestStatus, matchedPONumber: found.matchedPoNumber };
    found.requestStatus = status as RequestStatus;
    found.matchedPoNumber = poNumber;
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'purchase-request.status',
      entityType: 'fact_Purchase_Request',
      entityKey: String(requestId),
      result: 'SUCCESS',
      detail: JSON.stringify({ old, new: { requestStatus: status, matchedPONumber: poNumber } }),
      ipAddress: actor.ipAddress,
    });
  }
}

/**
 * Cổng ERP đề nghị mua giả (AC-SUP-07.21 → .27): `configured = false` mô phỏng ERP_WRITE_SOURCE trống; `next` đặt trước kết quả lời gọi.
 * Ghi lại mọi thân gửi để test kiểm map trường; mặc định trả 201 RECEIVED như hợp đồng MOCK_SV.
 */
export class FakeErpPurchaseGateway implements ErpPurchaseGateway {
  readonly sent: ErpPurchaseRequestBody[] = [];
  readonly lookups: string[] = [];
  configured = true;
  /** Kết quả ép cho lần gửi tới; null = nhận bình thường (lần đầu 201, các lần sau cùng mã 200 replay). */
  nextSend: ErpPurchaseCall<{ request: ErpPurchaseRequest; replay: boolean }> | null = null;
  /** Gửi ném lỗi bất thường (kiểm service không để lọt). */
  throwOnSend = false;
  /** Kết quả tra cứu; mặc định đọc từ các đề nghị đã nhận. */
  nextFind: ErpPurchaseCall<ErpPurchaseRequest | null> | null = null;
  readonly received = new Map<string, ErpPurchaseRequest>();
  private seq = 0;

  isConfigured(): boolean {
    return this.configured;
  }

  async send(body: ErpPurchaseRequestBody): Promise<ErpPurchaseCall<{ request: ErpPurchaseRequest; replay: boolean }>> {
    if (!this.configured) return { ok: false, code: 'ERP_NOT_CONFIGURED', erpErrorCode: null, correlationId: null };
    if (this.throwOnSend) throw new Error('lỗi bất thường của cổng');
    this.sent.push(body);
    const correlationId = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`;
    if (this.nextSend) {
      const forced = this.nextSend;
      this.nextSend = null;
      return { ...forced, correlationId };
    }
    const existing = this.received.get(body.requestCode);
    if (existing) return { ok: true, value: { request: existing, replay: true }, correlationId };
    const request: ErpPurchaseRequest = { requestCode: body.requestCode, status: 'RECEIVED', poNo: null, receivedAt: '2026-10-23T03:00:00Z' };
    this.received.set(body.requestCode, request);
    return { ok: true, value: { request, replay: false }, correlationId };
  }

  async find(requestCode: string): Promise<ErpPurchaseCall<ErpPurchaseRequest | null>> {
    if (!this.configured) return { ok: false, code: 'ERP_NOT_CONFIGURED', erpErrorCode: null, correlationId: null };
    this.lookups.push(requestCode);
    const correlationId = `00000000-0000-4000-9000-${String(++this.seq).padStart(12, '0')}`;
    if (this.nextFind) return { ...this.nextFind, correlationId };
    return { ok: true, value: this.received.get(requestCode) ?? null, correlationId };
  }
}
