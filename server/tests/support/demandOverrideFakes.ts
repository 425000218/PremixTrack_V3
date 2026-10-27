// Repository giả cho test service và e2e của F04b Nhu cầu sửa tay (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_DemandOverride_*: bảng CHỈ THÊM DÒNG (không có hàm sửa hay xóa), 50404 cặp không có, 50400 NM/NL/cặp ngừng dùng,
// ghi nhật ký như SP (demand-override.create, JSON old/new theo BR-53) vào `audit`. OverlayDemandPositionRepository làm "nguồn
// dòng sửa tay" cho FakePositionRepository (như tập 4 của usp_Position_LoadSnapshot) để thấy DOI, mức đổi sau khi lưu.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type {
  DemandOverrideHistoryData,
  DemandOverrideListFilter,
  DemandOverrideListRow,
  DemandOverrideRepository,
  DemandOverrideRow,
  NewOverrideRecord,
} from '../../src/modules/demand-override/ports.js';
import { latestOverride } from '../../src/modules/position/domain/demandOverride.js';
import type { PositionPairData, PositionRepository, PositionSnapshot, PositionSnapshotFilter } from '../../src/modules/position/ports.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakeOverridePair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** false: cặp (hoặc nhà máy, NL) đã ngừng dùng → 50400. */
  active?: boolean;
}

const SORT_KEY: Record<string, (r: DemandOverrideListRow) => string | number> = {
  factoryCode: (r) => r.factoryCode,
  materialCode: (r) => r.materialCode,
  materialName: (r) => r.materialName,
  periodMonth: (r) => r.periodMonth,
  effectiveDate: (r) => r.effectiveDate,
  demandKg: (r) => r.demandKg ?? -1,
  createdAt: (r) => r.createdAt,
};

export class FakeDemandOverrideRepository implements DemandOverrideRepository {
  /** Chỉ thêm: không có hàm nào xóa hay sửa phần tử của mảng này. */
  readonly rows: DemandOverrideListRow[] = [];
  readonly audit: AuditEntry[] = [];
  /** Số lần gọi usp_DemandOverride_Create (chứng minh service không gọi khi 400, 403, 409). */
  createCalls = 0;
  private nextId = 1;

  constructor(
    private readonly pairs: FakeOverridePair[],
    /** Ngày chốt mới nhất có On Hand; null = chưa nạp. */
    readonly latestSnapshotDate: string | null,
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  private pair(factoryId: number, materialId: number) {
    return this.pairs.find((p) => p.factoryId === factoryId && p.materialId === materialId);
  }

  /** Dòng có sẵn từ trước (dữ liệu seed của test). */
  seed(pair: FakeOverridePair, periodMonth: string, effectiveDate: string, demandKg: number | null, reason = 'Dữ liệu có sẵn'): DemandOverrideListRow {
    const row: DemandOverrideListRow = {
      overrideId: this.nextId++,
      factoryId: pair.factoryId,
      factoryCode: pair.factoryCode,
      factoryName: `Nhà máy ${pair.factoryCode}`,
      materialId: pair.materialId,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      periodMonth,
      effectiveDate,
      demandKg,
      reason,
      createdByName: 'seed',
      createdAt: '2026-10-01T00:00:00.000Z',
    };
    this.rows.push(row);
    return row;
  }

  async list(filter: DemandOverrideListFilter): Promise<{ items: DemandOverrideListRow[]; totalItems: number }> {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const search = filter.search?.toLowerCase();
    let rows = this.rows.filter(
      (r) =>
        (filter.factoryId === undefined || r.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || r.materialId === filter.materialId) &&
        (filter.periodMonth === undefined || r.periodMonth === filter.periodMonth) &&
        (only === null || only.includes(r.factoryId)) &&
        (search === undefined ||
          r.materialCode.toLowerCase().includes(search) ||
          r.materialName.toLowerCase().includes(search) ||
          r.reason.toLowerCase().includes(search) ||
          r.createdByName.toLowerCase().includes(search)),
    );
    const key = SORT_KEY[filter.sort];
    const dir = filter.order === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : b.overrideId - a.overrideId));
    const items = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: items.map((r) => ({ ...r })), totalItems: rows.length };
  }

  async history(factoryId: number, materialId: number, onlyUserId: number | null, periodMonth?: string): Promise<DemandOverrideHistoryData> {
    if (!this.pair(factoryId, materialId)) throw sqlThrow(50404, 'Cặp nhà máy – nguyên liệu không có');
    const only = onlyUserId === null ? null : this.assigned(onlyUserId);
    const rows = this.rows
      .filter((r) => r.factoryId === factoryId && r.materialId === materialId && (periodMonth === undefined || r.periodMonth === periodMonth) && (only === null || only.includes(r.factoryId)))
      // Như ORDER BY của SP: tháng mới nhất, rồi ngày áp dụng, rồi OverrideID lớn nhất trước.
      .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth) || b.effectiveDate.localeCompare(a.effectiveDate) || b.overrideId - a.overrideId)
      .map<DemandOverrideRow>((r) => ({
        overrideId: r.overrideId,
        factoryId: r.factoryId,
        materialId: r.materialId,
        periodMonth: r.periodMonth,
        effectiveDate: r.effectiveDate,
        demandKg: r.demandKg,
        reason: r.reason,
        createdByName: r.createdByName,
        createdAt: r.createdAt,
      }));
    return { latestSnapshotDate: this.latestSnapshotDate, rows };
  }

  async create(record: NewOverrideRecord, actor: AuditActor): Promise<number> {
    this.createCalls += 1;
    const pair = this.pair(record.factoryId, record.materialId);
    if (!pair) throw sqlThrow(50404, 'Cặp nhà máy – nguyên liệu không có');
    if (pair.active === false) throw sqlThrow(50400, 'Nguyên liệu đã ngừng dùng ở nhà máy này');
    if (record.demandKg !== null && record.demandKg < 0) throw sqlThrow(50400, 'Nhu cầu phải là số không âm');
    if (record.reason.trim() === '') throw sqlThrow(50400, 'Lý do là bắt buộc');
    const old = latestOverride(this.rows.filter((r) => r.factoryId === record.factoryId && r.materialId === record.materialId && r.periodMonth === record.periodMonth));
    const created = this.seed(pair, record.periodMonth, record.effectiveDate, record.demandKg, record.reason.trim());
    created.createdByName = actor.username;
    created.createdAt = new Date().toISOString();
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'demand-override.create',
      entityType: 'fact_Demand_Override',
      entityKey: String(created.overrideId),
      result: 'SUCCESS',
      detail: JSON.stringify({
        old: old && { periodMonth: old.periodMonth, effectiveDate: old.effectiveDate, demandQtyKg: old.demandKg, reason: (old as DemandOverrideRow).reason },
        new: { periodMonth: created.periodMonth, effectiveDate: created.effectiveDate, demandQtyKg: created.demandKg, reason: created.reason },
      }),
      ipAddress: actor.ipAddress,
    });
    return created.overrideId;
  }
}

/**
 * Bọc FakePositionRepository: dòng nhu cầu sửa tay của cặp lấy từ FakeDemandOverrideRepository như tập 4 của
 * usp_Position_LoadSnapshot (tháng của C, ngày áp dụng ≤ C), để test thấy nhu cầu, DOI, mức đổi ngay sau khi lưu qua calculatePosition thật.
 */
export class OverlayDemandPositionRepository implements PositionRepository {
  constructor(
    private readonly base: PositionRepository,
    private readonly overrides: FakeDemandOverrideRepository,
  ) {}

  listSnapshotDates(): Promise<string[]> {
    return this.base.listSnapshotDates();
  }

  async loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot> {
    const snapshot = await this.base.loadSnapshot(snapshotDate, filter);
    const month = `${snapshotDate.slice(0, 7)}-01`;
    const pairs: PositionPairData[] = snapshot.pairs.map((p) => ({
      ...p,
      demandOverrides: this.overrides.rows
        .filter((r) => r.factoryId === p.factoryId && r.materialId === p.materialId && r.periodMonth === month && r.effectiveDate <= snapshotDate)
        .map((r) => ({
          overrideId: r.overrideId,
          periodMonth: r.periodMonth,
          effectiveDate: r.effectiveDate,
          demandKg: r.demandKg,
          reason: r.reason,
          createdBy: r.createdByName,
          createdAt: r.createdAt,
        })),
    }));
    return { ...snapshot, pairs };
  }
}
