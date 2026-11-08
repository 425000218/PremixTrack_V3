// Bản giả của ForecastVersionRepository cho test (không cần CSDL): mô phỏng usp_Forecast_ListVersions (lọc, tìm, sắp xếp, phân trang),
// usp_Forecast_ListSelections (mới nhất trước) và usp_Forecast_SelectFinal (404 khi không có nhà máy / version; chỉ thêm dòng + nhật ký).
// Hành vi thật của SP kiểm ở tests/db/forecastSelection.db.test.ts.
import { NotFoundError } from '../../src/common/errors.js';
import type { AuditActor } from '../../src/modules/auth/ports.js';
import type {
  ForecastSelectionRow,
  ForecastVersionFilter,
  ForecastVersionRepository,
  ForecastVersionRow,
  NewForecastSelection,
} from '../../src/modules/import/ports.js';

export const FAKE_FORECAST_C = '2026-10-25';

const factories = [
  { id: 1, code: 'DN', name: 'Đồng Nai' },
  { id: 2, code: 'BD', name: 'Bình Dương' },
  { id: 3, code: 'VL2', name: 'Vĩnh Long 2' },
];

const version = (periodMonth: string, factoryId: number, versionDate: string, fileName: string, batchId: number, pairCount: number, totalKg: number): ForecastVersionRow => {
  const f = factories.find((x) => x.id === factoryId)!;
  return {
    periodMonth,
    factoryId,
    factoryCode: f.code,
    factoryName: f.name,
    versionDate,
    forecastWeek: 40,
    batchId,
    fileName,
    importedAt: `${versionDate}T03:00:00.000Z`,
    importedByUsername: 'fc.planner',
    importedByName: 'Người nạp thử',
    pairCount,
    totalKg,
  };
};

/** Tháng 10/2026: DN, BD, VL2 có bản 02/10 và 16/10 (toàn hệ thống); BD có thêm file riêng 20/10. Tháng 11/2026: bản 06/11. Tháng 9: bản 09/09. */
export function defaultFakeVersions(): ForecastVersionRow[] {
  return [
    ...[1, 2, 3].flatMap((f) => [
      version('2026-10-01', f, '2026-10-02', 'Week 40 2026 RM usages 02102026.xlsx', 10, 12, 40000 + f),
      version('2026-10-01', f, '2026-10-16', 'Week 42 2026 RM usages 16102026.xlsx', 11, 12, 42000 + f),
    ]),
    version('2026-10-01', 2, '2026-10-20', 'Week 43 2026 RM usages BD 20102026.xlsx', 12, 5, 21000),
    ...[1, 2, 3].map((f) => version('2026-11-01', f, '2026-11-06', 'Week 45 2026 RM usages 06112026.xlsx', 13, 12, 45000 + f)),
    version('2026-09-01', 1, '2026-09-09', 'Week 37 2026 RM usages 09092026.xlsx', 9, 12, 39000),
  ];
}

export class FakeForecastVersionRepository implements ForecastVersionRepository {
  versions: ForecastVersionRow[] = defaultFakeVersions();
  selections: ForecastSelectionRow[] = [];
  latest: string | null = FAKE_FORECAST_C;
  /** Nhật ký mà SP ghi cùng transaction (action, detail JSON cũ/mới). */
  audit: { action: string; entityKey: string; detail: string; actor: AuditActor }[] = [];
  nextId = 1;

  async listVersions(filter: ForecastVersionFilter) {
    const needle = filter.search?.toLowerCase();
    let rows = this.versions.filter(
      (v) =>
        (!filter.periodMonth || v.periodMonth === filter.periodMonth) &&
        (!filter.factoryId || v.factoryId === filter.factoryId) &&
        (!needle || [v.fileName, v.factoryCode, v.factoryName ?? ''].some((s) => s.toLowerCase().includes(needle))),
    );
    const key: Record<string, (v: ForecastVersionRow) => string | number> = {
      periodMonth: (v) => v.periodMonth,
      factoryCode: (v) => v.factoryCode,
      versionDate: (v) => v.versionDate,
      importedAt: (v) => v.importedAt,
      fileName: (v) => v.fileName,
      pairCount: (v) => v.pairCount,
      totalKg: (v) => v.totalKg,
    };
    const k = key[filter.sort];
    rows = [...rows].sort((a, b) => {
      const cmp = k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0;
      return (filter.order === 'desc' ? -cmp : cmp) || (b.periodMonth < a.periodMonth ? -1 : 1) || a.factoryCode.localeCompare(b.factoryCode) || (b.versionDate < a.versionDate ? -1 : 1);
    });
    const page = filter.limit === null ? rows.slice(filter.offset) : rows.slice(filter.offset, filter.offset + filter.limit);
    return { items: page, totalItems: rows.length };
  }

  async listSelections(filter: { periodMonth?: string; factoryId?: number }) {
    return this.selections
      .filter((s) => (!filter.periodMonth || s.periodMonth === filter.periodMonth) && (!filter.factoryId || s.factoryId === filter.factoryId))
      .sort((a, b) => (b.periodMonth < a.periodMonth ? -1 : b.periodMonth > a.periodMonth ? 1 : 0) || a.factoryCode.localeCompare(b.factoryCode) || (b.effectiveDate < a.effectiveDate ? -1 : b.effectiveDate > a.effectiveDate ? 1 : 0) || b.selectionId - a.selectionId);
  }

  /** Dòng hiện có theo nhà máy cho (tháng, ngày lập): đặt tay để giả lập SP; mặc định dùng pairCount của `versions`. */
  async previewReplace(periodMonth: string, versionDate: string) {
    return this.versions
      .filter((v) => v.periodMonth === periodMonth && v.versionDate === versionDate)
      .map((v) => ({ factoryId: v.factoryId, factoryCode: v.factoryCode, existingRows: v.pairCount }));
  }

  async latestSnapshotDate() {
    return this.latest;
  }

  async selectFinal(selection: NewForecastSelection, actor: AuditActor) {
    const factory = factories.find((f) => f.id === selection.factoryId);
    if (!factory) throw new NotFoundError('Không tìm thấy nhà máy');
    if (selection.versionDate !== null && !this.versions.some((v) => v.periodMonth === selection.periodMonth && v.factoryId === selection.factoryId && v.versionDate === selection.versionDate)) {
      throw new NotFoundError('Nhà máy không có file dự báo ngày này trong tháng');
    }
    const previous = (await this.listSelections({ periodMonth: selection.periodMonth, factoryId: selection.factoryId }))[0] ?? null;
    const row: ForecastSelectionRow = {
      selectionId: this.nextId++,
      periodMonth: selection.periodMonth,
      factoryId: selection.factoryId,
      factoryCode: factory.code,
      factoryName: factory.name,
      versionDate: selection.versionDate,
      effectiveDate: selection.effectiveDate,
      reason: selection.reason,
      selectedByUsername: actor.username,
      selectedByName: actor.username,
      selectedAt: '2026-10-25T04:00:00.000Z',
    };
    this.selections.push(row);
    this.audit.push({
      action: selection.versionDate === null ? 'forecast.reset' : 'forecast.select',
      entityKey: String(row.selectionId),
      detail: JSON.stringify({
        old: previous ? { versionDate: previous.versionDate, effectiveDate: previous.effectiveDate } : null,
        new: { periodMonth: selection.periodMonth, factoryId: selection.factoryId, versionDate: selection.versionDate, effectiveDate: selection.effectiveDate },
      }),
      actor,
    });
    return row.selectionId;
  }
}
