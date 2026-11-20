// Repository giả cho e2e R4 "Biến động dự báo" (M15 bước B6): lọc trong bộ nhớ theo đúng ý nghĩa tham số của usp_Report_ForecastChanges /
// usp_Report_ForecastMonths (đúng một tháng, nhà máy, nguyên liệu, tìm mã/tên, phạm vi @OnlyUserID; tập "phiên bản có file" KHÔNG lọc nguyên liệu).
// Dữ liệu ảo (BR-30), số liệu của US-RPT-04: tháng 11/2026 có ba phiên bản 01/10 (BD, LA), 15/10 (chỉ BD, BR-56), 01/11 (BD, LA);
// BD·X 1.000, 1.200, 900; LA·X 500, 600; BD·Y 400, 400, (01/11 không có dòng). Thêm tháng 10/2026 một phiên bản của BD. Nhà máy: 4 BD, 5 LA.
import type { ForecastSelectionRaw, ForecastVersionRef } from '../../src/modules/position/domain/forecastSelection.js';
import type { ForecastLine } from '../../src/modules/reports/domain/forecastChanges.js';
import type { ForecastChangesData, ForecastChangesFilter, ForecastChangesRepository, ForecastMonthRow } from '../../src/modules/reports/forecast-changes.ports.js';

export const FAKE_FORECAST_C = '2026-11-18';

const BD = { factoryId: 4, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 5, factoryCode: 'LA', factoryName: 'Long An' };
const X = { materialId: 10, materialCode: 'X', materialName: 'Vitamin X' };
const Y = { materialId: 11, materialCode: 'Y', materialName: 'Khoáng Y' };

export interface FakeForecastLine extends ForecastLine {
  periodMonth: string;
}
const fl = (periodMonth: string, versionDate: string, f: typeof BD, m: typeof X, forecastQtyKg: number): FakeForecastLine => ({ periodMonth, versionDate, ...f, ...m, forecastQtyKg });

export function fakeForecastLines(): FakeForecastLine[] {
  const M = '2026-11-01';
  return [
    fl(M, '2026-10-01', BD, X, 1000), fl(M, '2026-10-15', BD, X, 1200), fl(M, '2026-11-01', BD, X, 900),
    fl(M, '2026-10-01', LA, X, 500), fl(M, '2026-11-01', LA, X, 600),
    fl(M, '2026-10-01', BD, Y, 400), fl(M, '2026-10-15', BD, Y, 400),
    fl('2026-10-01', '2026-10-05', BD, X, 800),
  ];
}

export class FakeForecastChangesRepository implements ForecastChangesRepository {
  readonly calls: ForecastChangesFilter[] = [];
  readonly monthCalls: (number | null)[] = [];

  constructor(
    private readonly lines: FakeForecastLine[] = fakeForecastLines(),
    private readonly selections: (ForecastSelectionRaw & { periodMonth: string })[] = [],
    /** Nhà máy gán cho tài khoản (như sys_User_Factory). */
    private readonly assigned: (userId: number) => number[] = () => [],
    private readonly snapshot: string | null = FAKE_FORECAST_C,
  ) {}

  private visible(onlyUserId: number | null, factoryId: number | null): (id: number) => boolean {
    const allowed = onlyUserId === null ? null : this.assigned(onlyUserId);
    return (id) => (factoryId === null || id === factoryId) && (allowed === null || allowed.includes(id));
  }

  async load(filter: ForecastChangesFilter): Promise<ForecastChangesData> {
    this.calls.push(filter);
    const q = filter.search?.toLowerCase();
    const okFactory = this.visible(filter.onlyUserId, filter.factoryId);
    const month = this.lines.filter((l) => l.periodMonth === filter.periodMonth && okFactory(l.factoryId));
    const versions = new Map<string, ForecastVersionRef>();
    for (const l of month) versions.set(`${l.factoryId}|${l.versionDate}`, { factoryId: l.factoryId, versionDate: l.versionDate });
    return {
      snapshotDate: this.snapshot,
      lines: month
        .filter((l) => (filter.materialId === undefined || l.materialId === filter.materialId) && (q === undefined || [l.materialCode, l.materialName].some((v) => v.toLowerCase().includes(q))))
        .map(({ periodMonth: _periodMonth, ...line }) => line),
      selections: this.selections.filter((s) => s.periodMonth === filter.periodMonth && okFactory(s.factoryId)),
      versions: [...versions.values()],
    };
  }

  async months(onlyUserId: number | null): Promise<ForecastMonthRow[]> {
    this.monthCalls.push(onlyUserId);
    const ok = this.visible(onlyUserId, null);
    const byMonth = new Map<string, Set<string>>();
    for (const l of this.lines) if (ok(l.factoryId)) byMonth.set(l.periodMonth, (byMonth.get(l.periodMonth) ?? new Set()).add(l.versionDate));
    return [...byMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([periodMonth, v]) => ({ periodMonth, versionCount: v.size }));
  }

  async latestSnapshotDate(): Promise<string | null> {
    return this.snapshot;
  }
}
