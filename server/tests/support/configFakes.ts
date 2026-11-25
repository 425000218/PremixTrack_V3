// Repository giả cho test service và e2e của F02b (sửa thuộc tính, theo dõi cặp, cấu hình chung, ngưỡng theo cặp). Không cần CSDL;
// dữ liệu ảo (BR-30). Mô phỏng đúng ý nghĩa của SP: 50404 không có đối tượng, 50409 thiếu xác nhận BR-52 (không ghi gì), nhật ký
// {"old":…,"new":…} (BR-53) vào `audit`. Quy tắc thứ tự ngưỡng KHÔNG nằm ở đây: do `guard` của Service (domain) quyết, giống bản thật.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type { MaterialAttributes } from '../../src/modules/master-data/domain/catalogRules.js';
import type { SystemConfigUpdate } from '../../src/modules/master-data/domain/fullSystemConfig.js';
import type {
  CatalogWriteRepository,
  ConfigRepository,
  SystemConfigRecord,
  ThresholdListFilter,
  ThresholdRecord,
  ThresholdValues,
} from '../../src/modules/master-data/ports.js';
import { sqlThrow } from './userAdminFakes.js';

const auditOf = (actor: AuditActor, action: string, entityType: string, entityKey: string, detail: unknown): AuditEntry => ({
  userId: actor.userId,
  username: actor.username,
  action,
  entityType,
  entityKey,
  result: 'SUCCESS',
  detail: JSON.stringify(detail),
  ipAddress: actor.ipAddress,
});

export interface FakeTrackedPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  isTracked: boolean;
  /** Tổng RemainingQtyKg PO Pending của cặp ở bản mới nhất. */
  poPendingKg: number;
}

export class FakeCatalogWriteRepository implements CatalogWriteRepository {
  readonly audit: AuditEntry[] = [];
  readonly calls: { fn: string; args: unknown[] }[] = [];
  readonly materials = new Map<number, { code: string; pic: string | null; displayDecimals: number }>();
  readonly suppliers = new Map<number, { code: string; leadTimeDays: number | null; shortName?: string | null }>();

  constructor(readonly pairs: FakeTrackedPair[]) {}

  async updateMaterialAttributes(materialId: number, attributes: MaterialAttributes, actor: AuditActor): Promise<void> {
    this.calls.push({ fn: 'updateMaterialAttributes', args: [materialId, attributes] });
    const m = this.materials.get(materialId);
    if (!m) throw sqlThrow(50404, 'Không có nguyên liệu này');
    this.audit.push(
      auditOf(actor, 'material.update', 'dim_Material', m.code, {
        old: { pic: m.pic, displayDecimals: m.displayDecimals },
        new: { pic: attributes.pic, displayDecimals: attributes.displayDecimals },
      }),
    );
    m.pic = attributes.pic;
    m.displayDecimals = attributes.displayDecimals;
  }

  async updateSupplierLeadTime(supplierId: number, leadTimeDays: number | null, actor: AuditActor): Promise<void> {
    this.calls.push({ fn: 'updateSupplierLeadTime', args: [supplierId, leadTimeDays] });
    const s = this.suppliers.get(supplierId);
    if (!s) throw sqlThrow(50404, 'Không có nhà cung cấp này');
    this.audit.push(auditOf(actor, 'supplier.update', 'dim_Supplier', s.code, { old: { leadTimeDays: s.leadTimeDays }, new: { leadTimeDays } }));
    s.leadTimeDays = leadTimeDays;
  }

  async updateSupplierShortName(supplierId: number, shortName: string | null, actor: AuditActor): Promise<void> {
    this.calls.push({ fn: 'updateSupplierShortName', args: [supplierId, shortName] });
    const s = this.suppliers.get(supplierId);
    if (!s) throw sqlThrow(50404, 'Không có nhà cung cấp này');
    if (shortName !== null && [...this.suppliers.entries()].some(([id, x]) => id !== supplierId && x.shortName?.toLowerCase() === shortName.toLowerCase())) {
      throw sqlThrow(50409, 'Tên viết tắt đã dùng cho nhà cung cấp khác');
    }
    this.audit.push(auditOf(actor, 'supplier.update', 'dim_Supplier', s.code, { old: { shortName: s.shortName ?? null }, new: { shortName } }));
    s.shortName = shortName;
  }

  async setTracking(factoryId: number, materialId: number, isTracked: boolean, confirmDeactivate: boolean, actor: AuditActor): Promise<void> {
    this.calls.push({ fn: 'setTracking', args: [factoryId, materialId, isTracked, confirmDeactivate] });
    const p = this.pairs.find((x) => x.factoryId === factoryId && x.materialId === materialId);
    if (!p) throw sqlThrow(50404, 'Cặp nhà máy – nguyên liệu không có trong danh mục');
    const confirmed = !isTracked && p.isTracked && p.poPendingKg > 0;
    if (confirmed && !confirmDeactivate) {
      throw sqlThrow(50409, `Cặp này vẫn còn đơn mua hàng đang chờ nhận (còn ${p.poPendingKg} kg); gửi confirmDeactivate = true để xác nhận tắt theo dõi`);
    }
    this.audit.push(
      auditOf(actor, 'factory-material.track', 'dim_Factory_Material', `${p.factoryCode}/${p.materialCode}`, {
        old: { isTracked: p.isTracked },
        new: confirmed ? { isTracked, confirmDeactivate: true, poPendingKg: p.poPendingKg } : { isTracked },
      }),
    );
    p.isTracked = isTracked;
  }
}

/** Cấu hình mặc định của schema (A.11): 12 tham số tính vị thế + 5 tham số bản 3, BR-49 → BR-51 là 60 ngày, 20 ngày, 30 %. */
export function fakeSystemConfig(): SystemConfigRecord {
  return {
    standardMonthDays: 28,
    criticalDays: 7,
    warningDays: 15,
    overstockDays: 75,
    overstockDaysLowUsage: 90,
    lowUsageKgPerMonth: 1000,
    minActiveDays: 3,
    actualWindowDays: 14,
    poLateMonths: 3,
    poAgeReference: 'SNAPSHOT',
    deliveryDays: 7,
    bulkDeliveryKg: 30000,
    unusedStockDays: 60,
    reorderCoverDays: 20,
    usageDeviationPct: 30,
    staleDataDays: 2,
    transitAlertDays: 7,
    transferLeadDays: 2,
    updatedByName: null,
    updatedAt: null,
  };
}

export function fakeThreshold(partial: Partial<ThresholdRecord> & Pick<ThresholdRecord, 'thresholdId' | 'factoryId' | 'factoryCode' | 'materialId' | 'materialCode'>): ThresholdRecord {
  return {
    factoryName: `Nhà máy ${partial.factoryCode}`,
    materialName: `Nguyên liệu ảo ${partial.materialCode}`,
    warningDays: null,
    overstockDays: null,
    safetyDays: null,
    deliveryDays: null,
    deliveryQtyKg: null,
    note: null,
    updatedByName: null,
    updatedAt: null,
    ...partial,
  };
}

export class FakeConfigRepository implements ConfigRepository {
  config: SystemConfigRecord = fakeSystemConfig();
  readonly audit: AuditEntry[] = [];
  /** Số lần chạy `guard` (chứng minh service kiểm TRONG khối giữ khóa). */
  guardCalls = 0;
  private nextId = 1000;

  constructor(
    readonly thresholds: ThresholdRecord[] = [],
    /** Cặp có trong dim_Factory_Material: `factoryId:materialId` → mã. */
    readonly pairs: Map<string, { factoryCode: string; materialCode: string }> = new Map(),
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  async getSystemConfig(): Promise<SystemConfigRecord> {
    return { ...this.config };
  }

  async listThresholds(filter: ThresholdListFilter) {
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const term = filter.search?.toLowerCase();
    const rows = this.thresholds.filter(
      (t) =>
        (only === null || only.includes(t.factoryId)) &&
        (filter.factoryId === undefined || t.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || t.materialId === filter.materialId) &&
        (!term || [t.factoryCode, t.materialCode, t.materialName, t.note ?? ''].some((v) => v.toLowerCase().includes(term))),
    );
    const key = (t: ThresholdRecord): string | number => (filter.sort === 'updatedAt' ? t.updatedAt ?? '' : (t[filter.sort] as string | number | null) ?? '');
    const sorted = [...rows].sort((a, b) => {
      const c = key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
      return (filter.order === 'desc' ? -c : c) || `${a.factoryCode}/${a.materialCode}`.localeCompare(`${b.factoryCode}/${b.materialCode}`);
    });
    const items = filter.limit === null ? sorted.slice(filter.offset) : sorted.slice(filter.offset, filter.offset + filter.limit);
    return { items, totalItems: rows.length };
  }

  async updateSystemConfig(
    next: SystemConfigUpdate,
    actor: AuditActor,
    guard: (current: SystemConfigRecord, overrides: ThresholdRecord[]) => void,
  ): Promise<void> {
    this.guardCalls++;
    guard({ ...this.config }, this.thresholds.map((t) => ({ ...t })));
    const changedOld: Record<string, unknown> = {};
    const changedNew: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(next)) {
      const before = (this.config as unknown as Record<string, unknown>)[k];
      if (before !== v) {
        changedOld[k] = before;
        changedNew[k] = v;
      }
    }
    this.audit.push(auditOf(actor, 'config.update', 'cfg_System', '1', { old: changedOld, new: changedNew }));
    this.config = { ...this.config, ...next, updatedByName: actor.username, updatedAt: '2026-10-26T04:00:00.000Z' };
  }

  async upsertThreshold(
    factoryId: number,
    materialId: number,
    values: ThresholdValues,
    actor: AuditActor,
    guard: (current: SystemConfigRecord) => void,
  ): Promise<number> {
    this.guardCalls++;
    guard({ ...this.config });
    const pair = this.pairs.get(`${factoryId}:${materialId}`);
    if (!pair) throw sqlThrow(50404, 'Cặp nhà máy – nguyên liệu không có trong danh mục');
    const existing = this.thresholds.find((t) => t.factoryId === factoryId && t.materialId === materialId);
    const pick = (t: ThresholdValues | ThresholdRecord) => ({
      warningDays: t.warningDays,
      overstockDays: t.overstockDays,
      safetyDays: t.safetyDays,
      deliveryDays: t.deliveryDays,
      deliveryQtyKg: t.deliveryQtyKg,
      note: t.note,
    });
    this.audit.push(auditOf(actor, 'threshold.upsert', 'cfg_Stock_Threshold', `${pair.factoryCode}/${pair.materialCode}`, { old: existing ? pick(existing) : null, new: pick(values) }));
    if (existing) {
      Object.assign(existing, values, { updatedByName: actor.username, updatedAt: '2026-10-26T04:00:00.000Z' });
      return existing.thresholdId;
    }
    const row = fakeThreshold({
      thresholdId: this.nextId++,
      factoryId,
      factoryCode: pair.factoryCode,
      materialId,
      materialCode: pair.materialCode,
      ...values,
      updatedByName: actor.username,
      updatedAt: '2026-10-26T04:00:00.000Z',
    });
    this.thresholds.push(row);
    return row.thresholdId;
  }

  async deleteThreshold(factoryId: number, materialId: number, actor: AuditActor): Promise<void> {
    const i = this.thresholds.findIndex((t) => t.factoryId === factoryId && t.materialId === materialId);
    if (i < 0) throw sqlThrow(50404, 'Cặp này chưa có ngưỡng ghi đè');
    const [gone] = this.thresholds.splice(i, 1);
    this.audit.push(auditOf(actor, 'threshold.delete', 'cfg_Stock_Threshold', `${gone.factoryCode}/${gone.materialCode}`, { old: gone, new: null }));
  }
}
