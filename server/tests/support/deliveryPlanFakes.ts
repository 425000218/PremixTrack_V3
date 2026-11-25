// Repository giả cho test e2e của F07 Kế hoạch giao (không cần CSDL; dữ liệu ảo, BR-30).
// Mô phỏng usp_DeliveryPlan_*: SaveWeek khóa phạm vi lưu, so mốc LastUpdatedAt (lệch → 50409), kiểm HẾT thay đổi rồi mới ghi (một thay đổi sai →
// không ghi gì), ghi nhật ký BR-53 dạng tóm tắt như SP. UpdatedAt tăng 1 giây mỗi lần lưu (DATETIME2(0)).
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type { PlanDayRow } from '../../src/modules/delivery-plan/domain/planRules.js';
import type { PlanReceipt } from '../../src/modules/delivery-plan/domain/reconcile.js';
import type {
  DeliveryPlanRepository,
  PlanRowRecord,
  PlanSaveCommand,
  PlanSaveResult,
  PlanWeekData,
  PlanWeekFilter,
  PoOptionRecord,
} from '../../src/modules/delivery-plan/ports.js';
import { sqlThrow } from './userAdminFakes.js';

export interface FakePlanPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

export interface FakePlanSupplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName?: string | null;
}

/** PO Pending của bản mới nhất (ngày chốt = `cutoff` của repository). */
export interface FakePoPending {
  factoryId: number;
  materialId: number;
  supplierId: number;
  poNumber: string;
  remainingKg: number;
  createdDate: string | null;
}

interface StoredRow extends PlanRowRecord {
  createdBy: number;
  updatedAtMs: number;
}

const BASE_MS = Date.parse('2026-10-20T00:00:00Z');
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export class FakeDeliveryPlanRepository implements DeliveryPlanRepository {
  readonly rows: StoredRow[] = [];
  readonly receipts: PlanReceipt[] = [];
  /** Nhật ký như SP ghi cùng transaction. */
  readonly audit: AuditEntry[] = [];
  saveCalls = 0;
  getWeekCalls: PlanWeekFilter[] = [];
  private nextId = 1;
  private tick = 0;

  constructor(
    private readonly pairs: FakePlanPair[],
    private readonly suppliers: FakePlanSupplier[],
    private readonly pending: FakePoPending[],
    private readonly cutoff: string,
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  /** Thêm sẵn một dòng ngày (dữ liệu có từ trước, hoặc "người khác vừa lưu"). Mỗi lần gọi tăng UpdatedAt 1 giây. */
  seed(row: PlanDayRow, createdBy = 3): StoredRow {
    const pair = this.pairs.find((p) => p.factoryId === row.factoryId && p.materialId === row.materialId)!;
    const supplier = this.suppliers.find((s) => s.supplierId === row.supplierId)!;
    const stored: StoredRow = {
      ...row,
      planId: this.nextId++,
      factoryCode: pair.factoryCode,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      supplierCode: supplier.supplierCode,
      supplierName: supplier.supplierName,
      supplierShortName: supplier.supplierShortName ?? null,
      createdBy,
      updatedAtMs: BASE_MS + ++this.tick * 1000,
    };
    this.rows.push(stored);
    return stored;
  }

  /** Số dòng ngày của một tuần (đếm "có ghi gì không"). */
  count = () => this.rows.length;

  private inSaveScope(r: StoredRow, weekStart: string, f: PlanWeekFilter | PlanSaveCommand): boolean {
    const only = f.onlyUserId === null ? null : this.assigned(f.onlyUserId);
    return (
      r.planDate >= weekStart &&
      r.planDate <= addDays(weekStart, 6) &&
      (f.factoryId === undefined || r.factoryId === f.factoryId) &&
      (f.materialId === undefined || r.materialId === f.materialId) &&
      (only === null || only.includes(r.factoryId))
    );
  }

  private token(scope: StoredRow[]): string | null {
    return scope.length === 0 ? null : new Date(Math.max(...scope.map((r) => r.updatedAtMs))).toISOString();
  }

  async getWeek(filter: PlanWeekFilter): Promise<PlanWeekData> {
    this.getWeekCalls.push(filter);
    const scope = this.rows.filter((r) => this.inSaveScope(r, filter.weekStart, filter));
    const text = filter.search?.toLowerCase();
    const shown = scope
      .filter(
        (r) =>
          (filter.supplierId === undefined || r.supplierId === filter.supplierId) &&
          (text === undefined ||
            [r.factoryCode, r.materialCode, r.materialName, r.supplierCode, r.supplierName, r.poNumber ?? '', r.note ?? ''].some((v) => v.toLowerCase().includes(text))),
      )
      .sort(
        (a, b) =>
          a.factoryCode.localeCompare(b.factoryCode) ||
          a.materialCode.localeCompare(b.materialCode) ||
          a.supplierCode.localeCompare(b.supplierCode) ||
          Number(a.poNumber === null) - Number(b.poNumber === null) ||
          (a.poNumber ?? '').localeCompare(b.poNumber ?? '') ||
          (a.note ?? '').localeCompare(b.note ?? '') ||
          a.planId - b.planId,
      );
    const pairs = new Set(shown.map((r) => `${r.factoryId}|${r.materialId}`));
    return {
      lastUpdatedAt: this.token(scope),
      rows: shown.map((r) => ({ ...r })),
      receipts: this.receipts.filter((x) => pairs.has(`${x.factoryId}|${x.materialId}`) && x.inventoryDate >= filter.weekStart && x.inventoryDate <= addDays(filter.weekStart, 6)),
    };
  }

  async poOptions(factoryId: number, materialId: number): Promise<PoOptionRecord[]> {
    return this.pending
      .filter((p) => p.factoryId === factoryId && p.materialId === materialId && p.remainingKg > 0)
      .map((p) => {
        const s = this.suppliers.find((x) => x.supplierId === p.supplierId)!;
        return { poNumber: p.poNumber, docType: 'PO', supplierId: s.supplierId, supplierCode: s.supplierCode, supplierName: s.supplierName, supplierShortName: s.supplierShortName ?? null, remainingKg: p.remainingKg, createdDate: p.createdDate };
      })
      .sort((a, b) => (a.createdDate ?? '9999').localeCompare(b.createdDate ?? '9999') || a.poNumber.localeCompare(b.poNumber));
  }

  async saveWeek(c: PlanSaveCommand): Promise<PlanSaveResult> {
    this.saveCalls += 1;
    const scope = this.rows.filter((r) => this.inSaveScope(r, c.weekStart, c));
    // Khóa phạm vi rồi so mốc TRƯỚC khi kiểm hay ghi bất cứ thứ gì (như SP).
    if (this.token(scope) !== c.lastUpdatedAt) throw sqlThrow(50409, 'Lưới đã được người khác lưu, tải lại');

    const only = c.onlyUserId === null ? null : this.assigned(c.onlyUserId);
    const weekEnd = addDays(c.weekStart, 6);
    c.changes.forEach((ch, i) => {
      const at = `Thay đổi ${i + 1}`;
      if (ch.op === 'I') {
        const r = ch.row;
        if (r.plannedKg <= 0) throw sqlThrow(50400, `${at}: số kg phải lớn hơn 0`);
        if (r.planDate < c.weekStart || r.planDate > weekEnd) throw sqlThrow(50400, `${at}: ngày ngoài tuần`);
        if ((c.factoryId !== undefined && r.factoryId !== c.factoryId) || (c.materialId !== undefined && r.materialId !== c.materialId))
          throw sqlThrow(50400, `${at}: ngoài phạm vi lưu`);
        if (!this.pairs.some((p) => p.factoryId === r.factoryId && p.materialId === r.materialId)) throw sqlThrow(50400, `${at}: nguyên liệu chưa được gán cho nhà máy này`);
        if (!this.suppliers.some((s) => s.supplierId === r.supplierId)) throw sqlThrow(50400, `${at}: nhà cung cấp không tồn tại`);
        if (r.poNumber !== null && !this.pending.some((p) => p.factoryId === r.factoryId && p.materialId === r.materialId && p.supplierId === r.supplierId && p.poNumber === r.poNumber))
          throw sqlThrow(50400, `${at}: PO không thuộc nhà máy, nguyên liệu, nhà cung cấp này`);
        if (only !== null && !only.includes(r.factoryId)) throw sqlThrow(50403, `${at}: nhà máy ngoài phạm vi được giao`);
      } else {
        if (!scope.some((r) => r.planId === ch.planId)) throw sqlThrow(50409, `${at}: dòng không còn, tải lại lưới`);
        if (ch.op === 'U' && ch.plannedKg <= 0) throw sqlThrow(50400, `${at}: số kg phải lớn hơn 0`);
      }
    });

    const oldTotal = scope.reduce((s, r) => s + r.plannedKg, 0);
    const stamp = BASE_MS + ++this.tick * 1000;
    for (const ch of c.changes) {
      if (ch.op === 'D') this.rows.splice(this.rows.findIndex((r) => r.planId === ch.planId), 1);
      else if (ch.op === 'U') Object.assign(this.rows.find((r) => r.planId === ch.planId)!, { plannedKg: ch.plannedKg, note: ch.note, updatedAtMs: stamp });
      else {
        const stored = this.seed(ch.row, c.actor.userId);
        stored.updatedAtMs = stamp;
      }
    }
    const after = this.rows.filter((r) => this.inSaveScope(r, c.weekStart, c));
    if (c.changes.length > 0) this.writeAudit(c, oldTotal, after.reduce((s, r) => s + r.plannedKg, 0));

    const keys = new Map<string, StoredRow>();
    for (const r of after) if (r.poNumber !== null) keys.set(`${r.factoryId}|${r.materialId}|${r.poNumber}`, r);
    const poTotals = [...keys.values()].map((r) => ({
      factoryId: r.factoryId,
      factoryCode: r.factoryCode,
      materialId: r.materialId,
      materialCode: r.materialCode,
      poNumber: r.poNumber!,
      snapshotDate: this.cutoff,
      plannedAfterKg: this.rows.filter((x) => x.factoryId === r.factoryId && x.materialId === r.materialId && x.poNumber === r.poNumber && x.planDate > this.cutoff).reduce((s, x) => s + x.plannedKg, 0),
      remainingKg: this.pending.filter((p) => p.factoryId === r.factoryId && p.materialId === r.materialId && p.poNumber === r.poNumber).reduce((s, p) => s + p.remainingKg, 0),
    }));
    return { lastUpdatedAt: this.token(after), changedCells: c.changes.length, poTotals };
  }

  private writeAudit(c: PlanSaveCommand, oldTotalKg: number, newTotalKg: number) {
    const actor: AuditActor = c.actor;
    this.audit.push({
      userId: actor.userId,
      username: actor.username,
      action: 'delivery-plan.save',
      entityType: 'fact_Delivery_Plan',
      entityKey: `${c.weekStart}|${c.factoryId ?? '*'}|${c.materialId ?? '*'}`,
      result: 'SUCCESS',
      detail: JSON.stringify({ changedCells: c.changes.length, oldTotalKg, newTotalKg }),
      ipAddress: actor.ipAddress,
    });
  }
}
