// Repository giả cho test service và e2e của F09 Đề nghị điều chuyển (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_TransferRequest_*: Create kiểm như SP (kg > 0, ngày cần, hai nhà máy khác nhau, cả hai cặp đang theo dõi; KHÔNG tính dư — Service làm),
// sinh mã bằng domain làm đáp án, ghi nhật ký BR-53; ChangeStatus 50404 không có, 50409 trạng thái cuối hoặc số TO đã gắn, 50400 sai dữ liệu;
// ListMatchCandidates chọn dòng TO theo khóa như SP. `SentInKg` mô phỏng tập 16 của usp_Position_LoadSnapshot (tổng SENT đến từng cặp, BR-62).
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import { codePrefix, generateRequestCode, nextSequence, type NewTransferRequest, type TransferRequestStatus } from '../../src/modules/transfer-request/domain/requestRules.js';
import type {
  CreatedTransferRequest,
  CreateTransferRequestOptions,
  MatchCandidateLine,
  SuggestionData,
  TransferRequestListFilter,
  TransferRequestRecord,
  TransferRequestRepository,
} from '../../src/modules/transfer-request/ports.js';
import type { PositionPairData, PositionRepository, PositionSnapshot, PositionSnapshotFilter } from '../../src/modules/position/ports.js';
import type { PlannedTransferRecord } from '../../src/modules/position/ports.js';
import { FailedDependencyError } from '../../src/common/errors.js';
import type { ErpFailureLog, ErpTransferGateway, ErpTransferReceipt, TransferRequestTimelineData } from '../../src/modules/transfer-request/ports.js';
import type { TimelineAuditRow, TimelineTransferFacts } from '../../src/modules/transfer-request/domain/timeline.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakeTrackedPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Số tồn ngày chốt (null = không có dòng On Hand). */
  sohKg: number | null;
}

const SORT_KEY: Record<string, (r: TransferRequestRecord) => string | number> = {
  requestCode: (r) => r.requestCode,
  requestDate: (r) => r.requestDate,
  fromFactoryCode: (r) => r.fromFactoryCode,
  toFactoryCode: (r) => r.toFactoryCode,
  materialCode: (r) => r.materialCode,
  materialName: (r) => r.materialName,
  requestedQtyKg: (r) => r.requestedQtyKg,
  needByDate: (r) => r.needByDate,
  status: (r) => r.requestStatus,
  matchedTransferNumber: (r) => r.matchedTransferNumber ?? '',
  createdAt: (r) => r.createdAt,
  plannedShipDate: (r) => r.plannedShipDate ?? '',
};

export class FakeTransferRequestRepository implements TransferRequestRepository {
  readonly requests: TransferRequestRecord[] = [];
  /** Nhật ký như SP ghi cùng transaction. */
  readonly audit: AuditEntry[] = [];
  /** Dòng TO thô có thể được gợi ý (như bảng fact_Internal_Transfer đã nạp). */
  readonly transferLines: MatchCandidateLine[] = [];
  /** Dòng nhật ký như usp_TransferRequest_GetTimeline trả (tập 2), gồm cả địa chỉ IP để test khẳng định API không lộ. */
  readonly timelineAudit: (TimelineAuditRow & { transferRequestId: number; ipAddress: string | null })[] = [];
  /** Dòng TO do _ConfirmErpTransfer ghi, theo id đề nghị (như fact_Internal_Transfer). */
  readonly erpTransfers = new Map<number, TimelineTransferFacts & { transferNumber: string }>();
  /** TransferLeadDays dùng cho tập 17 giả. */
  transferLeadDays = 2;
  createCalls = 0;
  /** Đặt true để lần Create kế tiếp ném lỗi trùng khóa (2627), như hai request cùng sinh một mã. */
  duplicateOnNextCreate = false;
  /** Tham số tùy chọn của từng lần Create (Q-120). */
  readonly createOptions: CreateTransferRequestOptions[] = [];
  private createGate: (() => Promise<void>) | null = null;
  private nextId = 1;

  constructor(
    private readonly pairs: FakeTrackedPair[],
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  /** Thêm sẵn một đề nghị (dữ liệu có từ trước). */
  seed(
    from: FakeTrackedPair,
    to: FakeTrackedPair,
    over: Partial<Pick<TransferRequestRecord, 'requestCode' | 'requestDate' | 'requestedQtyKg' | 'needByDate' | 'requestStatus' | 'matchedTransferNumber' | 'plannedShipDate'>> = {},
  ): TransferRequestRecord {
    const id = this.nextId++;
    const record: TransferRequestRecord = {
      transferRequestId: id,
      requestCode: over.requestCode ?? `TR261001-${String(id).padStart(3, '0')}`,
      requestDate: over.requestDate ?? '2026-10-01',
      fromFactoryId: from.factoryId,
      fromFactoryCode: from.factoryCode,
      fromFactoryName: `Nhà máy ${from.factoryCode}`,
      toFactoryId: to.factoryId,
      toFactoryCode: to.factoryCode,
      toFactoryName: `Nhà máy ${to.factoryCode}`,
      materialId: from.materialId,
      materialCode: from.materialCode,
      materialName: from.materialName,
      requestedQtyKg: over.requestedQtyKg ?? 500,
      needByDate: over.needByDate ?? '2026-10-03',
      requestStatus: over.requestStatus ?? 'SENT',
      matchedTransferNumber: over.matchedTransferNumber ?? null,
      createdByName: 'seed',
      createdAt: `2026-10-01T00:00:${String(id).padStart(2, '0')}.000Z`,
      plannedShipDate: over.plannedShipDate ?? null,
    };
    this.requests.push(record);
    return record;
  }

  /** Tổng đề nghị SENT đến cặp (tập 16 của usp_Position_LoadSnapshot, BR-62). */
  sentInKg(factoryId: number, materialId: number): number {
    return this.requests.filter((r) => r.requestStatus === 'SENT' && r.toFactoryId === factoryId && r.materialId === materialId).reduce((t, r) => t + r.requestedQtyKg, 0);
  }

  /** Tập 17: TO Created của đề nghị MATCHED có ngày xuất dự kiến, theo cặp. */
  plannedLines(factoryId: number, materialId: number): PlannedTransferRecord[] {
    const lines: PlannedTransferRecord[] = [];
    for (const r of this.requests) {
      const to = this.erpTransfers.get(r.transferRequestId);
      if (r.requestStatus !== 'MATCHED' || r.plannedShipDate === null || !to || to.shippedDate !== null || r.materialId !== materialId) continue;
      const line = { transferNumber: to.transferNumber, plannedShipDate: r.plannedShipDate, qtyKg: r.requestedQtyKg, leadDays: this.transferLeadDays };
      if (r.fromFactoryId === factoryId) lines.push({ ...line, direction: 'OUT', otherFactoryCode: `F${r.toFactoryId}` });
      if (r.toFactoryId === factoryId) lines.push({ ...line, direction: 'IN', otherFactoryCode: `F${r.fromFactoryId}` });
    }
    return lines;
  }

  private logTimeline(transferRequestId: number, action: string, result: string, detail: unknown, actor: AuditActor): void {
    const text = JSON.stringify(detail);
    this.audit.push({ userId: actor.userId, username: actor.username, action, entityType: 'fact_Transfer_Request', entityKey: String(transferRequestId), result: result as AuditEntry['result'], detail: text, ipAddress: actor.ipAddress });
    const auditId = this.timelineAudit.length + 1;
    this.timelineAudit.push({ transferRequestId, auditId, occurredAt: `2026-10-05T03:00:${String(auditId % 60).padStart(2, '0')}.000Z`, username: actor.username, action, result, detail: text, ipAddress: actor.ipAddress });
  }

  /** Như usp_TransferRequest_BeginApprove. */
  async beginApprove(transferRequestId: number, plannedShipDate: string, actor: AuditActor): Promise<TransferRequestRecord> {
    const found = this.requests.find((r) => r.transferRequestId === transferRequestId);
    if (!found) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    if (found.requestStatus !== 'SENT') throw sqlThrow(50409, 'Chỉ đề nghị đang gửi mới được Đồng ý');
    found.plannedShipDate = plannedShipDate;
    this.logTimeline(transferRequestId, 'transfer-request.approve', 'SUCCESS', { new: { plannedShipDate } }, actor);
    this.logTimeline(transferRequestId, 'transfer-request.erp-send', 'SUCCESS', { requestCode: found.requestCode, plannedShipDate }, actor);
    return { ...found };
  }

  /** Như usp_TransferRequest_ConfirmErpTransfer: kiểm lại dưới khóa, một dòng TO, đề nghị MATCHED, nhật ký SUCCESS. */
  async confirmErpTransfer(transferRequestId: number, receipt: ErpTransferReceipt, actor: AuditActor): Promise<void> {
    const found = this.requests.find((r) => r.transferRequestId === transferRequestId);
    if (!found) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    if (found.requestStatus !== 'SENT') throw sqlThrow(50409, 'Đề nghị không còn ở trạng thái đang gửi');
    const transferNumber = receipt.order.transferNumber;
    if (this.requests.some((r) => r.requestStatus === 'MATCHED' && r.matchedTransferNumber === transferNumber && r.transferRequestId !== transferRequestId)) {
      throw sqlThrow(50409, 'Số TO này đã gắn với một đề nghị điều chuyển khác');
    }
    found.requestStatus = 'MATCHED';
    found.matchedTransferNumber = transferNumber;
    found.plannedShipDate = receipt.order.plannedShipDate ?? found.plannedShipDate;
    this.erpTransfers.set(transferRequestId, { transferNumber, shippedDate: null, receivedDate: null });
    this.logTimeline(transferRequestId, 'transfer-request.erp-result', 'SUCCESS', { new: { requestStatus: 'MATCHED', matchedTransferNumber: transferNumber }, idempotentReplay: receipt.idempotentReplay }, actor);
  }

  /** Như usp_TransferRequest_LogErpFailure. */
  async logErpFailure(transferRequestId: number, failure: ErpFailureLog, actor: AuditActor): Promise<void> {
    if (!this.requests.some((r) => r.transferRequestId === transferRequestId)) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    this.logTimeline(transferRequestId, 'transfer-request.erp-result', 'FAILURE', failure, actor);
  }

  /** Như usp_TransferRequest_GetTimeline. */
  async getTimeline(transferRequestId: number): Promise<TransferRequestTimelineData> {
    const found = this.requests.find((r) => r.transferRequestId === transferRequestId);
    if (!found) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    const transfer = this.erpTransfers.get(transferRequestId);
    return {
      request: { ...found },
      audit: this.timelineAudit.filter((a) => a.transferRequestId === transferRequestId),
      transfer: transfer ? { shippedDate: transfer.shippedDate, receivedDate: transfer.receivedDate } : null,
    };
  }

  async loadSuggestionData(_snapshotDate: string, materialId: number): Promise<SuggestionData> {
    if (!this.pairs.some((p) => p.materialId === materialId)) throw sqlThrow(50404, 'Không có nguyên liệu này');
    const sum = (key: 'fromFactoryId' | 'toFactoryId') => {
      const totals = new Map<number, number>();
      for (const r of this.requests) {
        if (r.requestStatus === 'SENT' && r.materialId === materialId) totals.set(r[key], (totals.get(r[key]) ?? 0) + r.requestedQtyKg);
      }
      return [...totals].map(([factoryId, sentKg]) => ({ factoryId, sentKg }));
    };
    return {
      pairs: this.pairs.filter((p) => p.materialId === materialId).map((p) => ({ factoryId: p.factoryId, factoryCode: p.factoryCode, factoryName: `Nhà máy ${p.factoryCode}`, sohKg: p.sohKg })),
      sentOut: sum('fromFactoryId'),
      sentIn: sum('toFactoryId'),
    };
  }

  async list(filter: TransferRequestListFilter): Promise<{ items: TransferRequestRecord[]; totalItems: number }> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    let rows = this.requests.filter(
      (r) =>
        (filter.transferRequestId === undefined || r.transferRequestId === filter.transferRequestId) &&
        (filter.status === undefined || r.requestStatus === filter.status) &&
        (filter.fromFactoryId === undefined || r.fromFactoryId === filter.fromFactoryId) &&
        (filter.toFactoryId === undefined || r.toFactoryId === filter.toFactoryId) &&
        (filter.factoryId === undefined || r.fromFactoryId === filter.factoryId || r.toFactoryId === filter.factoryId) &&
        (filter.materialId === undefined || r.materialId === filter.materialId) &&
        (filter.dateFrom === undefined || r.requestDate >= filter.dateFrom) &&
        (filter.dateTo === undefined || r.requestDate <= filter.dateTo) &&
        (only === null || only.includes(r.fromFactoryId) || only.includes(r.toFactoryId)) &&
        (search === undefined ||
          r.requestCode.toLowerCase().includes(search) ||
          (r.matchedTransferNumber ?? '').toLowerCase().includes(search) ||
          r.materialCode.toLowerCase().includes(search) ||
          r.materialName.toLowerCase().includes(search)),
    );
    const key = SORT_KEY[filter.sort];
    const dir = filter.order === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : b.transferRequestId - a.transferRequestId));
    const items = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: items.map((r) => ({ ...r })), totalItems: rows.length };
  }

  async findById(transferRequestId: number): Promise<TransferRequestRecord | null> {
    const found = this.requests.find((r) => r.transferRequestId === transferRequestId);
    return found ? { ...found } : null;
  }

  async getByIds(ids: readonly number[], onlyUserId: number | null): Promise<TransferRequestRecord[]> {
    const only = onlyUserId === null ? null : this.assigned(onlyUserId);
    return this.requests
      .filter((r) => ids.includes(r.transferRequestId) && (only === null || only.includes(r.fromFactoryId) || only.includes(r.toFactoryId)))
      .sort((a, b) => (a.requestCode < b.requestCode ? -1 : 1))
      .map((r) => ({ ...r }));
  }

  /** Giữ các lần Create lại cho tới khi đủ `count` lần gọi: mọi yêu cầu đều đã đọc số liệu cũ trước khi lần đầu được ghi (hai người tạo cùng lúc, AC-SUP-15.12). */
  holdCreatesUntil(count: number): void {
    let arrived = 0;
    let open!: () => void;
    const opened = new Promise<void>((resolve) => {
      open = resolve;
    });
    this.createGate = async () => {
      arrived += 1;
      if (arrived >= count) {
        this.createGate = null;
        open();
      }
      await opened;
    };
  }

  async create(input: NewTransferRequest, requestDate: string, actor: AuditActor, options: CreateTransferRequestOptions = {}): Promise<CreatedTransferRequest> {
    this.createCalls += 1;
    this.createOptions.push(options);
    if (this.createGate) await this.createGate();
    // Như SP (Q-120): đọc lại tổng SENT đi từ cặp, lệch thì 50409, không ghi.
    if (options.expectedSentOutKg !== undefined) {
      const current = this.requests
        .filter((r) => r.requestStatus === 'SENT' && r.fromFactoryId === input.fromFactoryId && r.materialId === input.materialId)
        .reduce((t, r) => t + r.requestedQtyKg, 0);
      if (current !== options.expectedSentOutKg) throw sqlThrow(50409, 'Số liệu đề nghị đang gửi của nhà máy cho vừa thay đổi, hãy tải lại rồi thử lại');
    }
    if (this.duplicateOnNextCreate) {
      this.duplicateOnNextCreate = false;
      throw sqlThrow(2627, 'Violation of UNIQUE KEY constraint UQ_TrReq_Code');
    }
    if (input.requestedQtyKg <= 0) throw sqlThrow(50400, 'Số kg phải lớn hơn 0');
    if (input.needByDate < requestDate) throw sqlThrow(50400, 'Ngày cần không được trước ngày tạo');
    if (input.fromFactoryId === input.toFactoryId) throw sqlThrow(50400, 'Nhà máy cho phải khác nhà máy nhận');
    const from = this.pairs.find((p) => p.factoryId === input.fromFactoryId && p.materialId === input.materialId);
    const to = this.pairs.find((p) => p.factoryId === input.toFactoryId && p.materialId === input.materialId);
    if (!from) throw sqlThrow(50400, 'Nguyên liệu không được theo dõi ở nhà máy cho');
    if (!to) throw sqlThrow(50400, 'Nguyên liệu không được theo dõi ở nhà máy nhận');

    const prefix = codePrefix(requestDate);
    const sameDay = this.requests.map((r) => r.requestCode).filter((c) => c.startsWith(prefix));
    const seq = nextSequence(sameDay.length === 0 ? null : sameDay.sort().at(-1)!);
    const record = this.seed(from, to, { requestCode: generateRequestCode(requestDate, seq), requestDate, requestedQtyKg: input.requestedQtyKg, needByDate: input.needByDate });
    record.createdByName = actor.username;
    record.createdAt = new Date().toISOString();
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'transfer-request.create',
      entityType: 'fact_Transfer_Request',
      entityKey: String(record.transferRequestId),
      result: 'SUCCESS',
      detail: JSON.stringify({
        old: null,
        new: {
          requestCode: record.requestCode,
          requestDate,
          fromFactoryId: input.fromFactoryId,
          toFactoryId: input.toFactoryId,
          materialId: input.materialId,
          requestedQtyKg: input.requestedQtyKg,
          needByDate: input.needByDate,
          requestStatus: 'SENT',
        },
        ...(options.auditContext === undefined ? {} : { context: JSON.parse(options.auditContext) as unknown }),
      }),
      ipAddress: actor.ipAddress,
    });
    return { transferRequestId: record.transferRequestId, requestCode: record.requestCode };
  }

  async changeStatus(transferRequestId: number, status: string, transferNumber: string | null, actor: AuditActor): Promise<void> {
    const found = this.requests.find((r) => r.transferRequestId === transferRequestId);
    if (!found) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    if (found.requestStatus !== 'SENT') throw sqlThrow(50409, 'Đề nghị đã ở trạng thái cuối, không đổi được nữa');
    if (!['MATCHED', 'EXPIRED', 'CANCELLED'].includes(status)) throw sqlThrow(50400, 'Trạng thái đích chỉ là MATCHED, EXPIRED hoặc CANCELLED');
    if (status === 'MATCHED' && !transferNumber) throw sqlThrow(50400, 'Bắt buộc số TO khi chuyển sang MATCHED');
    if (status !== 'MATCHED' && transferNumber) throw sqlThrow(50400, 'Số TO chỉ dùng khi chuyển sang MATCHED');
    if (status === 'MATCHED' && this.requests.some((r) => r.requestStatus === 'MATCHED' && r.matchedTransferNumber === transferNumber && r.transferRequestId !== transferRequestId)) {
      throw sqlThrow(50409, 'Số TO này đã gắn với một đề nghị điều chuyển khác');
    }
    const old = { requestStatus: found.requestStatus, matchedTransferNumber: found.matchedTransferNumber };
    found.requestStatus = status as TransferRequestStatus;
    found.matchedTransferNumber = transferNumber;
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'transfer-request.status',
      entityType: 'fact_Transfer_Request',
      entityKey: String(transferRequestId),
      result: 'SUCCESS',
      detail: JSON.stringify({ old, new: { requestStatus: status, matchedTransferNumber: transferNumber } }),
      ipAddress: actor.ipAddress,
    });
  }

  async listMatchCandidates(transferRequestId: number): Promise<MatchCandidateLine[]> {
    const request = this.requests.find((r) => r.transferRequestId === transferRequestId);
    if (!request) throw sqlThrow(50404, 'Không có đề nghị điều chuyển này');
    // Như SP: chọn theo khóa (NL, kho đi, kho đến, ngày chốt ≥ ngày tạo, số TO chưa gắn đề nghị MATCHED khác).
    return this.transferLines
      .filter(
        (t) =>
          t.materialId === request.materialId &&
          t.fromFactoryId === request.fromFactoryId &&
          t.toFactoryId === request.toFactoryId &&
          t.batchSnapshotDate >= request.requestDate &&
          !this.requests.some((x) => x.requestStatus === 'MATCHED' && x.matchedTransferNumber === t.transferNumber && x.transferRequestId !== transferRequestId),
      )
      .map((t) => ({ ...t }));
  }
}

/** Cổng ERP khi chưa đặt ERP_WRITE_SOURCE (Q-116): mọi lời ghi đều bị từ chối. */
export class NotConfiguredErpGateway implements ErpTransferGateway {
  isConfigured() {
    return false;
  }
  async createTransferOrder(): Promise<ErpTransferReceipt> {
    throw new FailedDependencyError('Chưa cấu hình nguồn ghi ERP', 'ERP_NOT_CONFIGURED');
  }
  async findByRequestCode(): Promise<ErpTransferReceipt | null> {
    throw new FailedDependencyError('Chưa cấu hình nguồn ghi ERP', 'ERP_NOT_CONFIGURED');
  }
  async findOrderHint() {
    return null;
  }
}

/**
 * Vị thế giả có tập 16, 17 của usp_Position_LoadSnapshot: mỗi cặp nhận `transferInboundKg` = tổng đề nghị SENT đến cặp lấy từ kho đề nghị giả,
 * nên tạo hay hủy đề nghị làm gợi ý mua đổi ngay như bản thật (BR-62).
 */
export class TransferAwarePositionRepository implements PositionRepository {
  constructor(
    private readonly inner: PositionRepository,
    private readonly requests: FakeTransferRequestRepository,
  ) {}

  listSnapshotDates(): Promise<string[]> {
    return this.inner.listSnapshotDates();
  }

  async loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot> {
    const snapshot = await this.inner.loadSnapshot(snapshotDate, filter);
    const pairs: PositionPairData[] = snapshot.pairs.map((p) => ({
      ...p,
      transferInboundKg: this.requests.sentInKg(p.factoryId, p.materialId),
      plannedTransfers: this.requests.plannedLines(p.factoryId, p.materialId),
    }));
    return { ...snapshot, pairs };
  }
}

