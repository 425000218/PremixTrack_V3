// Repository giả cho e2e R4 "Biến động dự báo" (M15 bước B6, làm lại 25/11/2026, Q-131): lọc trong bộ nhớ theo đúng ý nghĩa tham số của
// usp_Report_ForecastVersions / usp_Report_ForecastChanges (các lần nạp được chọn, nhà máy, nhóm, loại, nguyên liệu, tìm mã/tên, phạm vi @OnlyUserID;
// tháng của mỗi (nhà máy, lần nạp) là tháng SỚM NHẤT, xác định trước khi lọc nguyên liệu).
// Dữ liệu ảo (BR-30), cùng số liệu với tests/unit/reportsForecastChanges.test.ts: bốn lần nạp 01/10, 15/10 (chỉ BD, BR-56), 01/11, 08/11.
//   BD·X 1.000, 1.200, 900, 945   BD·Y 400, 400, —, 150   BD·W —, —, 0, 50   BD·V —, —, 300, 300   LA·X 500, —, 600, 480   LA·Z 200, —, 80, —
// Nhà máy: 4 BD, 5 LA. Bản 01/11 của BD có thêm một dòng tháng 12 (file nhiều tháng) để kiểm "lấy tháng sớm nhất".
import type { ForecastLine, ForecastVersion } from '../../src/modules/reports/domain/forecastChanges.js';
import type { ForecastChangesFilter, ForecastChangesRepository } from '../../src/modules/reports/forecast-changes.ports.js';

const BD = { factoryId: 4, factoryCode: 'BD', factoryName: 'Bình Dương' };
const LA = { factoryId: 5, factoryCode: 'LA', factoryName: 'Long An' };
const X = { materialId: 10, materialCode: 'X', materialName: 'Vitamin X', materialGroup: 'Premix', category: 'Vitamin' };
const Y = { materialId: 11, materialCode: 'Y', materialName: 'Khoáng Y', materialGroup: 'Premix', category: 'Khoáng vi lượng' };
const Z = { materialId: 12, materialCode: 'Z', materialName: 'Enzyme Z', materialGroup: 'Premix', category: 'Enzyme' };
const W = { materialId: 13, materialCode: 'W', materialName: 'Muối W', materialGroup: 'Ngoài premix', category: 'Khoáng đa lượng' };
const V = { materialId: 14, materialCode: 'V', materialName: 'Vitamin V', materialGroup: 'Premix', category: 'Vitamin' };

const monthOf = (versionDate: string) => (versionDate < '2026-11-01' ? '2026-10-01' : '2026-11-01');
const fl = (versionDate: string, f: typeof BD, m: typeof X, forecastQtyKg: number, periodMonth = monthOf(versionDate)): ForecastLine => ({ versionDate, periodMonth, ...f, ...m, forecastQtyKg });

export function fakeForecastLines(): ForecastLine[] {
  return [
    fl('2026-10-01', BD, X, 1000), fl('2026-10-15', BD, X, 1200), fl('2026-11-01', BD, X, 900), fl('2026-11-08', BD, X, 945),
    fl('2026-10-01', BD, Y, 400), fl('2026-10-15', BD, Y, 400), fl('2026-11-08', BD, Y, 150),
    fl('2026-11-01', BD, W, 0), fl('2026-11-08', BD, W, 50),
    fl('2026-11-01', BD, V, 300), fl('2026-11-08', BD, V, 300),
    fl('2026-10-01', LA, X, 500), fl('2026-11-01', LA, X, 600), fl('2026-11-08', LA, X, 480),
    fl('2026-10-01', LA, Z, 200), fl('2026-11-01', LA, Z, 80),
    // Bản 01/11 của BD còn có dự báo tháng 12: bị bỏ vì tháng sớm nhất của bản này là tháng 11.
    fl('2026-11-01', BD, X, 7777, '2026-12-01'),
  ];
}

export class FakeForecastChangesRepository implements ForecastChangesRepository {
  readonly calls: ForecastChangesFilter[] = [];
  readonly versionCalls: (number | null)[] = [];

  constructor(
    private readonly lines: ForecastLine[] = fakeForecastLines(),
    /** Nhà máy gán cho tài khoản (như sys_User_Factory). */
    private readonly assigned: (userId: number) => number[] = () => [],
  ) {}

  private visible(onlyUserId: number | null, factoryId: number | null): (id: number) => boolean {
    const allowed = onlyUserId === null ? null : this.assigned(onlyUserId);
    return (id) => (factoryId === null || id === factoryId) && (allowed === null || allowed.includes(id));
  }

  async versions(onlyUserId: number | null): Promise<ForecastVersion[]> {
    this.versionCalls.push(onlyUserId);
    const ok = this.visible(onlyUserId, null);
    const byVersion = new Map<string, string>();
    for (const l of this.lines) {
      if (!ok(l.factoryId)) continue;
      const cur = byVersion.get(l.versionDate);
      if (cur === undefined || l.periodMonth < cur) byVersion.set(l.versionDate, l.periodMonth);
    }
    return [...byVersion.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([versionDate, periodMonth]) => ({ versionDate, periodMonth: periodMonth.slice(0, 7) }));
  }

  async load(filter: ForecastChangesFilter): Promise<ForecastLine[]> {
    this.calls.push(filter);
    const q = filter.search?.toLowerCase();
    const okFactory = this.visible(filter.onlyUserId, filter.factoryId);
    const chosen = this.lines.filter((l) => filter.versionDates.includes(l.versionDate) && okFactory(l.factoryId));
    // Tháng sớm nhất của từng (nhà máy, lần nạp), tính trước khi lọc nguyên liệu.
    const earliest = new Map<string, string>();
    for (const l of chosen) {
      const k = `${l.factoryId}|${l.versionDate}`;
      if (!earliest.has(k) || l.periodMonth < earliest.get(k)!) earliest.set(k, l.periodMonth);
    }
    return chosen.filter(
      (l) =>
        l.periodMonth === earliest.get(`${l.factoryId}|${l.versionDate}`) &&
        (filter.materialId === undefined || l.materialId === filter.materialId) &&
        (filter.materialGroup === undefined || l.materialGroup === filter.materialGroup) &&
        (filter.category === undefined || l.category === filter.category) &&
        (q === undefined || [l.materialCode, l.materialName].some((v) => v.toLowerCase().includes(q))),
    );
  }
}
