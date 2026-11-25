// Repository giả cho test service và e2e của F06 Tồn bị khóa (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_Block_*: BR-28a (tổng đang khóa + lệnh mới ≤ SOH, dùng exceedsStock của domain làm đáp án), phạm vi nhà máy,
// 50404 không có lệnh, 50409 đã mở, 50400 ngày sai; ghi nhật ký như SP (block.create, block.release) vào RecordingAuditWriter.
// Cũng làm "nguồn lệnh khóa" cho FakePositionRepository (xem OverlayPositionRepository) để kiểm khả dụng, DOI, mức đổi sau khi khóa.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import { exceedsStock } from '../../src/modules/blocks/domain/blockRules.js';
import type { BlockListFilter, BlockRecord, BlockRepository, BlockSummary, BlockSummaryFilter, NewBlockRecord } from '../../src/modules/blocks/ports.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type { PositionPairData, PositionRepository, PositionSnapshot, PositionSnapshotFilter } from '../../src/modules/position/ports.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakeBlockPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** SOH ở ngày chốt mới nhất; null = chưa có dòng On Hand. */
  sohKg: number | null;
}

const SORT_KEY: Record<string, (b: BlockRecord) => string | number> = {
  factoryCode: (b) => b.factoryCode,
  materialCode: (b) => b.materialCode,
  materialName: (b) => b.materialName,
  blockedKg: (b) => b.blockedKg,
  startDate: (b) => b.startDate,
  endDate: (b) => b.endDate ?? '',
  status: (b) => (b.endDate === null ? 0 : 1),
  createdAt: (b) => b.createdAt,
};

export class FakeBlockRepository implements BlockRepository {
  readonly blocks: BlockRecord[] = [];
  /** Nhật ký như SP ghi cùng transaction. */
  readonly audit: AuditEntry[] = [];
  /** Số lần gọi usp_Block_Create (để chứng minh service không gọi khi 403 hoặc dữ liệu sai). */
  createCalls = 0;
  private nextId = 1;

  constructor(
    private readonly pairs: FakeBlockPair[],
    /** Ngày chốt mới nhất có On Hand. */
    readonly latestSnapshotDate: string,
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  /** Thêm sẵn một lệnh (dữ liệu có từ trước). */
  seed(pair: FakeBlockPair, blockedKg: number, startDate: string, endDate: string | null = null, reason: string | null = 'Chờ kiểm nghiệm'): BlockRecord {
    const record: BlockRecord = {
      blockId: this.nextId++,
      factoryId: pair.factoryId,
      factoryCode: pair.factoryCode,
      factoryName: `Nhà máy ${pair.factoryCode}`,
      materialId: pair.materialId,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      blockedKg,
      reason,
      startDate,
      endDate,
      createdByName: 'seed',
      createdAt: '2026-10-01T00:00:00.000Z',
      releasedByName: endDate ? 'seed' : null,
      releasedAt: endDate ? '2026-10-02T00:00:00.000Z' : null,
    };
    this.blocks.push(record);
    return record;
  }

  /** Lệnh hiệu lực tại C theo BR-04: StartDate ≤ C và (EndDate rỗng hoặc EndDate > C). */
  effectiveAt(snapshotDate: string, factoryId: number, materialId: number): BlockRecord[] {
    return this.blocks.filter(
      (b) => b.factoryId === factoryId && b.materialId === materialId && b.startDate <= snapshotDate && (b.endDate === null || b.endDate > snapshotDate),
    );
  }

  async list(filter: BlockListFilter): Promise<{ items: BlockRecord[]; totalItems: number }> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    let rows = this.blocks.filter(
      (b) =>
        (filter.blockId === undefined || b.blockId === filter.blockId) &&
        (filter.factoryId === undefined || b.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || b.materialId === filter.materialId) &&
        (filter.status === undefined || (filter.status === 'ACTIVE' ? b.endDate === null : b.endDate !== null)) &&
        (only === null || only.includes(b.factoryId)) &&
        (search === undefined ||
          b.materialCode.toLowerCase().includes(search) ||
          b.materialName.toLowerCase().includes(search) ||
          (b.reason ?? '').toLowerCase().includes(search)),
    );
    const key = SORT_KEY[filter.sort];
    const dir = filter.order === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : b.blockId - a.blockId));
    const items = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: items.map((b) => ({ ...b })), totalItems: rows.length };
  }

  /** Như usp_Block_Summary: cùng bộ lọc với list, không có trạng thái; đang khóa = chưa có EndDate. */
  async summary(filter: BlockSummaryFilter): Promise<BlockSummary> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    const rows = this.blocks.filter(
      (b) =>
        (filter.factoryId === undefined || b.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || b.materialId === filter.materialId) &&
        (only === null || only.includes(b.factoryId)) &&
        (search === undefined ||
          b.materialCode.toLowerCase().includes(search) ||
          b.materialName.toLowerCase().includes(search) ||
          (b.reason ?? '').toLowerCase().includes(search)),
    );
    const active = rows.filter((b) => b.endDate === null);
    return { activeCount: active.length, activeKg: active.reduce((t, b) => t + b.blockedKg, 0), releasedCount: rows.length - active.length };
  }

  async findById(blockId: number): Promise<BlockRecord | null> {
    const found = this.blocks.find((b) => b.blockId === blockId);
    return found ? { ...found } : null;
  }

  async create(block: NewBlockRecord, actor: AuditActor): Promise<number> {
    this.createCalls += 1;
    const pair = this.pairs.find((p) => p.factoryId === block.factoryId && p.materialId === block.materialId);
    if (!pair) throw sqlThrow(50400, 'Nguyên liệu chưa được gán cho nhà máy này');
    if (pair.sohKg === null) throw sqlThrow(50400, 'Chưa có số tồn (SOH) của nguyên liệu này tại nhà máy ở ngày chốt mới nhất: không khóa được');
    const active = this.blocks
      .filter((b) => b.factoryId === block.factoryId && b.materialId === block.materialId && (b.endDate === null || b.endDate > this.latestSnapshotDate))
      .reduce((total, b) => total + b.blockedKg, 0);
    const over = exceedsStock({ snapshotDate: this.latestSnapshotDate, sohKg: pair.sohKg, activeBlockedKg: active }, block.blockedKg);
    if (over) throw sqlThrow(50400, `Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: ${over.maxKg} kg`);
    const record = this.seed(pair, block.blockedKg, block.startDate, null, block.reason);
    record.createdByName = actor.username;
    record.createdAt = new Date().toISOString();
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'block.create',
      entityType: 'fact_Inventory_Block',
      entityKey: String(record.blockId),
      result: 'SUCCESS',
      detail: JSON.stringify({
        old: null,
        new: { factoryId: block.factoryId, materialId: block.materialId, blockedQtyKg: block.blockedKg, reason: block.reason, startDate: block.startDate, endDate: null },
      }),
      ipAddress: actor.ipAddress,
    });
    return record.blockId;
  }

  async release(blockId: number, endDate: string, note: string | null, actor: AuditActor): Promise<void> {
    const found = this.blocks.find((b) => b.blockId === blockId);
    if (!found) throw sqlThrow(50404, 'Không có lệnh khóa này');
    if (found.endDate !== null) throw sqlThrow(50409, 'Lệnh khóa này đã được mở khóa');
    if (endDate < found.startDate) throw sqlThrow(50400, 'Ngày kết thúc phải từ ngày bắt đầu trở đi');
    const old = { factoryId: found.factoryId, materialId: found.materialId, blockedQtyKg: found.blockedKg, reason: found.reason, startDate: found.startDate, endDate: null };
    found.endDate = endDate;
    found.releasedByName = actor.username;
    found.releasedAt = new Date().toISOString();
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'block.release',
      entityType: 'fact_Inventory_Block',
      entityKey: String(blockId),
      result: 'SUCCESS',
      detail: JSON.stringify({ old, new: { ...old, endDate, releaseNote: note } }),
      ipAddress: actor.ipAddress,
    });
  }
}

/**
 * Bọc FakePositionRepository: lệnh khóa của cặp lấy từ FakeBlockRepository theo BR-04 (như usp_Position_LoadSnapshot tập 5), để
 * test thấy khả dụng, DOI, mức đổi ngay sau khi khóa hoặc mở khóa, qua calculatePosition thật. Cặp chưa có lệnh nào giữ nguyên.
 */
export class OverlayPositionRepository implements PositionRepository {
  constructor(
    private readonly base: PositionRepository,
    private readonly blocks: FakeBlockRepository,
  ) {}

  listSnapshotDates(): Promise<string[]> {
    return this.base.listSnapshotDates();
  }

  async loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot> {
    const snapshot = await this.base.loadSnapshot(snapshotDate, filter);
    const pairs: PositionPairData[] = snapshot.pairs.map((p) => {
      const known = this.blocks.blocks.some((b) => b.factoryId === p.factoryId && b.materialId === p.materialId);
      if (!known) return p;
      return {
        ...p,
        blocks: this.blocks.effectiveAt(snapshotDate, p.factoryId, p.materialId).map((b) => ({
          blockId: b.blockId,
          blockedKg: b.blockedKg,
          reason: b.reason,
          startDate: b.startDate,
          endDate: b.endDate,
        })),
      };
    });
    return { ...snapshot, pairs };
  }
}
