// Phần chung của hai use case R5 (chi tiết PO, tóm tắt NCC): kiểm phạm vi (BR-75) và khoảng xu hướng, chọn ngày chốt S, đọc dữ liệu thô,
// đọc cấu hình tuổi PO, chọn mốc tuổi (BR-19c) và dựng dòng chi tiết bằng domain. Không SQL, không công thức: tính ở domain/poTracking.ts.
import { ValidationError } from '../../../common/errors.js';
import type { AppClock } from '../../../common/time/app-clock.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { poAgeRefDate } from '../../position/domain/poAge.js';
import { buildPoTrackingRows, defaultTrendRange, type PoAgeContext, type PoPlannedAfter, type PoTrackingRow, type PoTrendPoint } from '../domain/poTracking.js';
import { validateReportRange } from '../domain/reportPeriod.js';
import type { PoTrackingRepository } from '../po-tracking.ports.js';
import { resolveReportScope } from './report-scope.js';

export interface PoTrackingLoadInput {
  snapshotDate?: string;
  /** true = lấy xu hướng (chi tiết); false = không (tóm tắt NCC). */
  withTrend: boolean;
  trendFrom?: string;
  trendTo?: string;
  factoryId?: number;
  supplierId?: number;
  materialId?: number;
  search?: string;
}

export interface PoTrackingLoaded {
  /** Ngày chốt S đã dùng; null = chưa nạp PO Pending lần nào. */
  snapshotDate: string | null;
  refDate: string;
  ctx: PoAgeContext;
  trendRange: { from: string; to: string } | null;
  rows: PoTrackingRow[];
  planned: PoPlannedAfter[];
  trend: PoTrendPoint[];
}

/** Khoảng xu hướng đã kiểm (tối đa 92 ngày như kỳ ngày, BR-74); lỗi báo theo tên trường của R5. */
function resolveTrendRange(snapshot: string, from?: string, to?: string): { from: string; to: string } {
  const defaults = defaultTrendRange(snapshot);
  try {
    const { from: f, to: t } = validateReportRange({ from: from ?? defaults.from, to: to ?? defaults.to, granularity: 'day' });
    return { from: f, to: t };
  } catch (e) {
    if (!(e instanceof ValidationError)) throw e;
    const rename = (field?: string) => (field === 'from' ? 'trendFrom' : field === 'to' ? 'trendTo' : field);
    throw new ValidationError('Khoảng xu hướng không hợp lệ', e.details.map((d) => ({ ...d, field: rename(d.field) })));
  }
}

export async function loadPoTracking(repo: PoTrackingRepository, clock: AppClock, user: AuthUser, input: PoTrackingLoadInput): Promise<PoTrackingLoaded> {
  const scope = resolveReportScope(user, input.factoryId);
  // Không chọn ngày: dùng ngày chốt C (cùng nguồn với R1, R2); ngày chọn không có bản PO Pending → SP ném 50404 → 404.
  const requested = input.snapshotDate ?? (await repo.latestSnapshotDate());
  const trendRange = input.withTrend ? resolveTrendRange(requested ?? clock.today(), input.trendFrom, input.trendTo) : null;
  const config = await repo.poAgeConfig();
  const data = await repo.load({
    snapshotDate: requested,
    trendFrom: trendRange?.from ?? null,
    trendTo: trendRange?.to ?? null,
    factoryId: scope.factoryId,
    supplierId: input.supplierId ?? null,
    materialId: input.materialId ?? null,
    search: input.search ?? null,
    onlyUserId: scope.onlyUserId,
  });
  const snapshotDate = data.snapshotDate ?? requested;
  const today = clock.today();
  const refDate = poAgeRefDate({ poAgeReference: config.poAgeReference }, snapshotDate ?? today, today);
  const ctx: PoAgeContext = { refDate, lateMonths: config.poLateMonths };
  return {
    snapshotDate,
    refDate,
    ctx,
    trendRange,
    rows: buildPoTrackingRows(data.lines, data.planned, ctx),
    planned: data.planned,
    trend: data.trend,
  };
}
