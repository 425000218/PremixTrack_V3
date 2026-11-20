// Repository giả cho e2e R3 "Tiêu hao" (M15 bước B5): lọc trong bộ nhớ theo đúng ý nghĩa tham số của usp_Report_MaterialConsumption
// (khoảng ngày hai đầu cộng dòng ngày chốt liền trước @From cùng tháng của từng cặp, nhà máy, nguyên liệu, Category, Nhóm, tìm, phạm vi @OnlyUserID).
// Dữ liệu ảo (BR-30), số liệu của US-RPT-03: BD · X (MTD 82.274 → 9.000), dự báo tháng 10 = 300.000, tháng 11 = 280.000. Nhà máy: 1 DN, 4 BD.
import type { ConsumptionForecastLine, ConsumptionForecastSelection, ConsumptionMovement } from '../../src/modules/reports/domain/materialConsumption.js';
import type { MaterialConsumptionData, MaterialConsumptionFilter, MaterialConsumptionRepository } from '../../src/modules/reports/material-consumption.ports.js';

export const FAKE_CONSUMPTION_C = '2026-11-02';

const BD = { factoryId: 4, factoryCode: 'BD', factoryName: 'Bình Dương' };
const DN = { factoryId: 1, factoryCode: 'DN', factoryName: 'Đà Nẵng' };
const X = { materialId: 10, materialCode: 'X', materialName: 'Vitamin X', category: 'Vitamin', materialGroup: 'Premix' };
const Y = { materialId: 11, materialCode: 'Y', materialName: 'Khoáng Y', category: 'Khoáng', materialGroup: 'Ngoài premix' };

const mv = (f: typeof BD, m: typeof X, snapshotDate: string, wipIssueQtyKg: number): ConsumptionMovement => ({ ...f, ...m, snapshotDate, wipIssueQtyKg });

export function fakeConsumptionMovements(): ConsumptionMovement[] {
  // 25 nguyên liệu Z01 → Z25 của DN, mỗi nguyên liệu một dòng ngày 02/11, để thử phân trang (nhóm "Ngoài premix", Category "Enzyme").
  const many = Array.from({ length: 25 }, (_, i) => {
    const code = `Z${String(i + 1).padStart(2, '0')}`;
    return mv(DN, { materialId: 100 + i, materialCode: code, materialName: `Nguyên liệu ${code}`, category: 'Enzyme', materialGroup: 'Ngoài premix' }, '2026-11-02', 10 * (i + 1));
  });
  return [
    ...many,
    mv(BD, X, '2026-10-19', 82274),
    mv(BD, X, '2026-10-20', 91656),
    mv(BD, X, '2026-10-21', 102079),
    mv(BD, X, '2026-10-31', 300500),
    mv(BD, X, '2026-11-01', 3000),
    mv(BD, X, '2026-11-02', 9000),
    mv(BD, Y, '2026-10-19', 1000),
    mv(BD, Y, '2026-10-20', 1500),
    mv(DN, X, '2026-10-19', 500),
    mv(DN, X, '2026-10-20', 800),
  ];
}

export function fakeConsumptionForecasts(): ConsumptionForecastLine[] {
  const f = (factoryId: number, materialId: number, periodMonth: string, forecastQtyKg: number): ConsumptionForecastLine => ({ periodMonth, versionDate: periodMonth, factoryId, materialId, forecastQtyKg });
  return [f(4, 10, '2026-10-01', 300000), f(4, 10, '2026-11-01', 280000), f(4, 11, '2026-10-01', 5000), f(1, 10, '2026-10-01', 4000)];
}

export class FakeMaterialConsumptionRepository implements MaterialConsumptionRepository {
  readonly calls: MaterialConsumptionFilter[] = [];

  constructor(
    private readonly movements: ConsumptionMovement[] = fakeConsumptionMovements(),
    private readonly forecasts: ConsumptionForecastLine[] = fakeConsumptionForecasts(),
    private readonly selections: ConsumptionForecastSelection[] = [],
    /** Nhà máy gán cho tài khoản (như sys_User_Factory). */
    private readonly assigned: (userId: number) => number[] = () => [],
    private readonly snapshot: string | null = FAKE_CONSUMPTION_C,
  ) {}

  async load(filter: MaterialConsumptionFilter): Promise<MaterialConsumptionData> {
    this.calls.push(filter);
    const q = filter.search?.toLowerCase();
    const factories = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const okFactory = (id: number) => (filter.factoryId === null || id === filter.factoryId) && (factories === null || factories.includes(id));
    const okMaterial = (m: { materialId: number; materialCode?: string; materialName?: string; category?: string; materialGroup?: string }) =>
      (filter.materialId === undefined || m.materialId === filter.materialId) &&
      (filter.category === undefined || m.category === filter.category) &&
      (filter.materialGroup === undefined || m.materialGroup === filter.materialGroup) &&
      (q === undefined || [m.materialCode, m.materialName].some((v) => v?.toLowerCase().includes(q)));
    const month = (d: string) => d.slice(0, 7);

    const pool = this.movements.filter((r) => okFactory(r.factoryId) && okMaterial(r) && r.snapshotDate <= filter.to);
    const movements = pool.filter((r) => {
      if (r.snapshotDate >= filter.from) return true;
      // Ngày chốt liền trước @From cùng tháng của chính cặp (nhà máy, nguyên liệu).
      const prior = pool.filter((p) => p.factoryId === r.factoryId && p.materialId === r.materialId && p.snapshotDate < filter.from && month(p.snapshotDate) === month(filter.from));
      return prior.length > 0 && prior.reduce((a, b) => (a.snapshotDate > b.snapshotDate ? a : b)).snapshotDate === r.snapshotDate;
    });
    const first = `${month(filter.from)}-01`;
    const materialsOk = new Map(this.movements.map((m) => [m.materialId, m]));
    return {
      snapshotDate: this.snapshot,
      movements,
      forecasts: this.forecasts.filter((f) => okFactory(f.factoryId) && okMaterial(materialsOk.get(f.materialId) ?? { materialId: f.materialId }) && f.periodMonth >= first && f.periodMonth <= filter.to),
      selections: this.selections.filter((s) => okFactory(s.factoryId) && s.periodMonth >= first && s.periodMonth <= filter.to),
    };
  }

  async latestSnapshotDate(): Promise<string | null> {
    return this.snapshot;
  }
}
