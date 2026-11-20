// Repository giả cho e2e R5 "Theo dõi PO" (M15 bước B4): lọc trong bộ nhớ theo đúng ý nghĩa tham số của usp_Report_PoTracking
// (ngày S phải có bản, kế hoạch sau S theo (PO, nhà máy, NL), xu hướng theo (ngày chốt, NCC), tìm, phạm vi @OnlyUserID). Dữ liệu ảo (BR-30).
// Nhà máy: 4 = BD (người FACTORY thử được gán), 1 = LA.
import { NotFoundError } from '../../src/common/errors.js';
import type { PoLine, PoPlannedAfter, PoTrendPoint } from '../../src/modules/reports/domain/poTracking.js';
import type { PoAgeConfig, PoTrackingData, PoTrackingFilter, PoTrackingRepository } from '../../src/modules/reports/po-tracking.ports.js';

export const PO_C = '2026-11-18';

const BD = { factoryId: 4, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 1, factoryCode: 'LA', factoryName: 'Long An' };
const A = { supplierId: 1, supplierCode: 'A', supplierName: 'NCC A' };
const B = { supplierId: 2, supplierCode: 'B', supplierName: 'NCC B' };
const C = { supplierId: 3, supplierCode: 'C', supplierName: 'NCC C' };
const X = { materialId: 1, materialCode: 'X', materialName: 'Vitamin X' };
const Y = { materialId: 2, materialCode: 'Y', materialName: 'Khoáng Y' };

const line = (over: Partial<PoLine>): PoLine => ({
  docType: 'PO', poNumber: 'P', ...BD, ...A, ...X, orderedQtyKg: 0, receivedQtyKg: 0, remainingQtyKg: 0, createdDate: null, ...over,
});

export interface FakePlanRow { planDate: string; poNumber: string; factoryId: number; materialId: number; plannedQtyKg: number }
export interface FakePoDataset { pending: Record<string, PoLine[]>; plans: FakePlanRow[] }

/**
 * US-RPT-05: bản 18/11: P1 A·BD·X còn 5.000 (tạo 10/08), P2 A·BD·Y 1.000 (18/08), P3 B·LA·X 4.000 (19/08), P4 B còn 0; bản 16/11: P1 7.000, P2 1.000, P3 4.000.
 * Kế hoạch: P1 18/11 3.000 (không sau S) và 20/11 2.000; P3 25/11 6.000. Kèm 25 PO của NCC C ở LA (mỗi PO còn 10 kg) để thử phân trang.
 */
export function fakePoDataset(): FakePoDataset {
  const p1 = (remaining: number) => line({ poNumber: 'P1', ...BD, ...A, ...X, orderedQtyKg: 8000, receivedQtyKg: 8000 - remaining, remainingQtyKg: remaining, createdDate: '2026-08-10' });
  const p2 = line({ poNumber: 'P2', ...BD, ...A, ...Y, orderedQtyKg: 2000, receivedQtyKg: 1000, remainingQtyKg: 1000, createdDate: '2026-08-18' });
  const p3 = line({ poNumber: 'P3', ...LA, ...B, ...X, orderedQtyKg: 6000, receivedQtyKg: 2000, remainingQtyKg: 4000, createdDate: '2026-08-19' });
  const p4 = line({ poNumber: 'P4', ...LA, ...B, ...Y, orderedQtyKg: 1000, receivedQtyKg: 1000, remainingQtyKg: 0, createdDate: '2026-09-01' });
  const extra = Array.from({ length: 25 }, (_, i) =>
    line({ poNumber: `Z${String(i + 1).padStart(2, '0')}`, ...LA, ...C, ...Y, orderedQtyKg: 10, remainingQtyKg: 10, createdDate: '2026-11-01' }),
  );
  return {
    pending: { '2026-11-16': [p1(7000), p2, p3], '2026-11-18': [p1(5000), p2, p3, p4, ...extra] },
    plans: [
      { planDate: '2026-11-18', poNumber: 'P1', factoryId: 4, materialId: 1, plannedQtyKg: 3000 },
      { planDate: '2026-11-20', poNumber: 'P1', factoryId: 4, materialId: 1, plannedQtyKg: 2000 },
      { planDate: '2026-11-25', poNumber: 'P3', factoryId: 1, materialId: 1, plannedQtyKg: 6000 },
    ],
  };
}

export class FakePoTrackingRepository implements PoTrackingRepository {
  readonly calls: PoTrackingFilter[] = [];
  config: PoAgeConfig = { poLateMonths: 3, poAgeReference: 'SNAPSHOT' };

  constructor(
    public dataset: FakePoDataset = fakePoDataset(),
    /** Nhà máy gán cho tài khoản (như sys_User_Factory). */
    private readonly assigned: (userId: number) => number[] = () => [],
    public snapshot: string | null = PO_C,
  ) {}

  private match(l: PoLine, f: PoTrackingFilter): boolean {
    const q = f.search?.toLowerCase();
    const factories = f.onlyUserId === null ? null : this.assigned(f.onlyUserId);
    return (
      (f.factoryId === null || l.factoryId === f.factoryId) &&
      (f.supplierId === null || l.supplierId === f.supplierId) &&
      (f.materialId === null || l.materialId === f.materialId) &&
      (factories === null || factories.includes(l.factoryId)) &&
      (q === undefined || [l.poNumber, l.supplierCode, l.supplierName, l.materialCode, l.materialName].some((v) => v.toLowerCase().includes(q)))
    );
  }

  async load(filter: PoTrackingFilter): Promise<PoTrackingData> {
    this.calls.push(filter);
    const dates = Object.keys(this.dataset.pending).sort();
    if (filter.snapshotDate !== null && !dates.includes(filter.snapshotDate)) throw new NotFoundError('Ngày chốt này không có bản PO Pending');
    const s = filter.snapshotDate ?? dates.at(-1) ?? null;
    if (s === null) return { snapshotDate: null, lines: [], planned: [], trend: [] };
    const lines = this.dataset.pending[s].filter((l) => this.match(l, filter));
    const planned = new Map<string, PoPlannedAfter>();
    for (const p of this.dataset.plans) {
      if (p.planDate <= s || !lines.some((l) => l.poNumber === p.poNumber && l.factoryId === p.factoryId && l.materialId === p.materialId)) continue;
      const key = `${p.poNumber}|${p.factoryId}|${p.materialId}`;
      const cur = planned.get(key);
      if (cur) cur.plannedQtyKg += p.plannedQtyKg;
      else planned.set(key, { poNumber: p.poNumber, factoryId: p.factoryId, materialId: p.materialId, plannedQtyKg: p.plannedQtyKg });
    }
    const trend = new Map<string, PoTrendPoint>();
    if (filter.trendFrom !== null && filter.trendTo !== null) {
      for (const d of dates.filter((x) => x >= filter.trendFrom! && x <= filter.trendTo!)) {
        for (const l of this.dataset.pending[d].filter((x) => this.match(x, filter))) {
          const key = `${d}|${l.supplierId}`;
          const cur = trend.get(key);
          if (cur) cur.remainingQtyKg += l.remainingQtyKg;
          else trend.set(key, { snapshotDate: d, supplierId: l.supplierId, supplierCode: l.supplierCode, supplierName: l.supplierName, remainingQtyKg: l.remainingQtyKg });
        }
      }
    }
    return { snapshotDate: s, lines, planned: [...planned.values()], trend: [...trend.values()] };
  }

  async latestSnapshotDate(): Promise<string | null> {
    return this.snapshot;
  }

  async poAgeConfig(): Promise<PoAgeConfig> {
    return this.config;
  }
}
