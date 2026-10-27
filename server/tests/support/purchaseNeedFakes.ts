// Repository giả cho test service và e2e của F08b Danh sách cần mua (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_PurchaseNeed_*: Upsert thêm dòng WAITING hoặc cập nhật dòng WAITING của cặp (không thêm dòng), ghi nhật ký BR-53 như SP;
// ChangeStatus 50404 không có, 50409 trạng thái cuối, 50400 trạng thái đích sai. Hành vi thật kiểm ở tests/db/purchaseNeed.db.test.ts.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type { NeedStatus } from '../../src/modules/purchase-request/domain/needRules.js';
import type { NeedListFilter, PurchaseNeedRecord, PurchaseNeedRepository, UpsertedNeed } from '../../src/modules/purchase-request/ports.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakeNeedPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

const SORT_KEY: Record<string, (r: PurchaseNeedRecord) => string | number> = {
  factoryCode: (r) => r.factoryCode,
  materialCode: (r) => r.materialCode,
  materialName: (r) => r.materialName,
  snapshotDate: (r) => r.snapshotDate,
  shortageKg: (r) => r.shortageKg,
  status: (r) => r.needStatus,
  createdAt: (r) => r.createdAt,
};

export class FakePurchaseNeedRepository implements PurchaseNeedRepository {
  readonly needs: PurchaseNeedRecord[] = [];
  /** Nhật ký như SP ghi cùng transaction. */
  readonly audit: AuditEntry[] = [];
  upsertCalls = 0;
  private nextId = 1;

  constructor(
    private readonly pairs: FakeNeedPair[],
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  /** Thêm sẵn một dòng (dữ liệu có từ trước). */
  seed(pair: FakeNeedPair, over: Partial<Pick<PurchaseNeedRecord, 'snapshotDate' | 'shortageKg' | 'needStatus'>> = {}): PurchaseNeedRecord {
    const id = this.nextId++;
    const record: PurchaseNeedRecord = {
      needId: id,
      factoryId: pair.factoryId,
      factoryCode: pair.factoryCode,
      factoryName: `Nhà máy ${pair.factoryCode}`,
      materialId: pair.materialId,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      snapshotDate: over.snapshotDate ?? '2026-10-01',
      shortageKg: over.shortageKg ?? 500,
      needStatus: over.needStatus ?? 'WAITING',
      createdByName: 'seed',
      createdAt: `2026-10-01T00:00:${String(id).padStart(2, '0')}.000Z`,
    };
    this.needs.push(record);
    return record;
  }

  async list(filter: NeedListFilter): Promise<{ items: PurchaseNeedRecord[]; totalItems: number }> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    let rows = this.needs.filter(
      (r) =>
        (filter.needId === undefined || r.needId === filter.needId) &&
        (filter.status === undefined || r.needStatus === filter.status) &&
        (filter.factoryId === undefined || r.factoryId === filter.factoryId) &&
        (only === null || only.includes(r.factoryId)) &&
        (search === undefined ||
          r.materialCode.toLowerCase().includes(search) ||
          r.materialName.toLowerCase().includes(search) ||
          r.factoryCode.toLowerCase().includes(search)),
    );
    const key = SORT_KEY[filter.sort];
    const dir = filter.order === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : b.needId - a.needId));
    const items = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: items.map((r) => ({ ...r })), totalItems: rows.length };
  }

  async findById(needId: number): Promise<PurchaseNeedRecord | null> {
    const found = this.needs.find((r) => r.needId === needId);
    return found ? { ...found } : null;
  }

  async upsert(factoryId: number, materialId: number, snapshotDate: string, shortageKg: number, actor: AuditActor): Promise<UpsertedNeed> {
    this.upsertCalls += 1;
    if (shortageKg <= 0) throw sqlThrow(50400, 'Lượng thiếu phải lớn hơn 0');
    const pair = this.pairs.find((p) => p.factoryId === factoryId && p.materialId === materialId);
    if (!pair) throw sqlThrow(50400, 'Nguyên liệu chưa được gán cho nhà máy này');
    const waiting = this.needs.find((r) => r.factoryId === factoryId && r.materialId === materialId && r.needStatus === 'WAITING');
    const entry = (action: string, needId: number, detail: unknown): AuditEntry => ({
      userId: actor.userId,
      username: actor.username,
      action,
      entityType: 'fact_Purchase_Need',
      entityKey: String(needId),
      result: 'SUCCESS',
      detail: JSON.stringify(detail),
      ipAddress: actor.ipAddress,
    });
    if (waiting) {
      const old = { snapshotDate: waiting.snapshotDate, shortageKg: waiting.shortageKg };
      waiting.snapshotDate = snapshotDate;
      waiting.shortageKg = shortageKg;
      this.audit.push(entry('purchase-need.update', waiting.needId, { old, new: { snapshotDate, shortageKg } }));
      return { needId: waiting.needId, created: false };
    }
    const record = this.seed(pair, { snapshotDate, shortageKg });
    record.createdByName = actor.username;
    this.audit.push(entry('purchase-need.add', record.needId, { old: null, new: { factoryId, materialId, snapshotDate, shortageKg } }));
    return { needId: record.needId, created: true };
  }

  async changeStatus(needId: number, status: string, actor: AuditActor): Promise<void> {
    const found = this.needs.find((r) => r.needId === needId);
    if (!found) throw sqlThrow(50404, 'Không có dòng cần mua này');
    if (found.needStatus !== 'WAITING') throw sqlThrow(50409, 'Dòng cần mua đã ở trạng thái cuối, không đổi được nữa');
    if (status !== 'CONVERTED' && status !== 'DROPPED') throw sqlThrow(50400, 'Trạng thái đích chỉ là CONVERTED hoặc DROPPED');
    const old: NeedStatus = found.needStatus;
    found.needStatus = status;
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'purchase-need.status',
      entityType: 'fact_Purchase_Need',
      entityKey: String(needId),
      result: 'SUCCESS',
      detail: JSON.stringify({ old: { needStatus: old }, new: { needStatus: status } }),
      ipAddress: actor.ipAddress,
    });
  }
}
