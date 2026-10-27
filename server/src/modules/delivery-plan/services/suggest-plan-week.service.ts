// Use case: đề xuất lịch giao cho lưới tuần (US-SUP-05, AC-SUP-05.1 → .3; BR-36, BR-36a, BR-36b, BR-36c). CHỈ ĐỌC: không ghi CSDL, không audit.
// Quyền delivery-plan.edit kiểm ở Guard (route); phạm vi nhà máy (G5) quyết ở LoadSuggestionBasesService (nhà máy ngoài phạm vi → 403).
// C = ngày chốt mới nhất; E = max(C+1, hôm nay theo AppClock, G9); H = Chủ nhật của tuần. Mỗi cặp gọi suggestDeliveries (một nơi tính, G3),
// service chỉ lọc lần giao trong tuần, đếm lần giao trước tuần và đổi kg → tấn (làm tròn 3 số lẻ để Lưu không bị 400, đặc tả 5.7).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { addDays } from '../../import/domain/dates.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { round } from '../../position/domain/calculatePosition.js';
import { suggestDeliveries, type SuggestedDelivery } from '../../position/domain/suggestDeliveries.js';
import { LoadSuggestionBasesService } from '../../position/services/load-suggestion-bases.service.js';
import { isMonday } from '../domain/planRules.js';

export const PAST_WEEK_MESSAGE = 'Tuần đã qua, không đề xuất';
export const NO_SNAPSHOT_MESSAGE = 'Chưa có ngày chốt, không đề xuất';

/** OK: có kết quả (có thể rỗng); PAST_WEEK, NO_SNAPSHOT: không điền gì (AC-SUP-05.3). */
export type SuggestStatus = 'OK' | 'PAST_WEEK' | 'NO_SNAPSHOT';

export interface SuggestedPoLine {
  poNumber: string;
  supplierId: number | null;
  supplierCode: string | null;
  tons: number;
}

export interface SuggestedDeliveryView {
  date: string;
  tons: number;
  lines: SuggestedPoLine[];
  milestoneDate: string;
  late: boolean;
  stockBeforeTons: number;
  needTons: number;
  dailyTons: number;
  unitTons: number;
  unitSource: SuggestedDelivery['unitSource'];
  k: number;
  poRemainingAfterTons: number;
  stockAfterTons: number;
  doiAfter: number;
}

export interface PairSuggestionView {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  /** Lần giao đề xuất có ngày trong tuần đang xem. */
  deliveries: SuggestedDeliveryView[];
  /** Số lần giao đề xuất trước tuần đang xem (đã tính trong mô phỏng, không trả dòng). */
  beforeWeekCount: number;
  /** Thiếu nguồn (PO còn lại không đủ, BR-36): từ ngày nào, thiếu bao nhiêu tấn. */
  shortage: { fromDate: string; tons: number } | null;
}

export interface SuggestPlanWeekResult {
  weekStart: string;
  status: SuggestStatus;
  message: string | null;
  snapshotDate: string | null;
  earliestDate: string | null;
  horizonDate: string;
  /** Chỉ cặp có lần giao trong tuần, lần giao trước tuần hoặc thiếu nguồn. */
  pairs: PairSuggestionView[];
}

export interface SuggestPlanWeekInput {
  user: AuthUser;
  weekStart: string;
  factoryId?: number;
  materialId?: number;
}

const tons = (kg: number) => round(kg / 1000, 3);

@Injectable()
export class SuggestPlanWeekService {
  constructor(
    @Inject(LoadSuggestionBasesService) private readonly bases: LoadSuggestionBasesService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: SuggestPlanWeekInput): Promise<SuggestPlanWeekResult> {
    if (!isMonday(input.weekStart)) {
      throw new ValidationError('Tham số không hợp lệ', [{ field: 'weekStart', message: 'Phải là Thứ 2 (BR-26c)' }]);
    }
    const { weekStart } = input;
    const horizonDate = addDays(weekStart, 6);
    const empty = (status: SuggestStatus, message: string, snapshotDate: string | null, earliestDate: string | null): SuggestPlanWeekResult => ({
      weekStart,
      status,
      message,
      snapshotDate,
      earliestDate,
      horizonDate,
      pairs: [],
    });

    // Vẫn gọi nạp dữ liệu trước khi báo "đã qua" để nhà máy ngoài phạm vi luôn bị 403 (G5), không lộ trạng thái
    const loaded = await this.bases.execute({ user: input.user, factoryId: input.factoryId, materialId: input.materialId });
    if (loaded === null) return empty('NO_SNAPSHOT', NO_SNAPSHOT_MESSAGE, null, null);

    const c = loaded.snapshotDate;
    const today = this.clock.today();
    const next = addDays(c, 1);
    const earliestDate = today > next ? today : next;
    if (horizonDate < earliestDate) return empty('PAST_WEEK', PAST_WEEK_MESSAGE, c, earliestDate);

    const pairs: PairSuggestionView[] = [];
    for (const p of loaded.pairs) {
      const result = suggestDeliveries({ ...p.base, earliestDate, horizonDate });
      const inWeek = result.deliveries.filter((d) => d.date >= weekStart);
      const beforeWeekCount = result.deliveries.length - inWeek.length;
      if (inWeek.length === 0 && beforeWeekCount === 0 && result.shortage === null) continue;
      pairs.push({
        factoryId: p.factoryId,
        factoryCode: p.factoryCode,
        materialId: p.materialId,
        materialCode: p.materialCode,
        materialName: p.materialName,
        deliveries: inWeek.map(toView),
        beforeWeekCount,
        shortage: result.shortage && { fromDate: result.shortage.fromDate, tons: tons(result.shortage.kg) },
      });
    }
    return { weekStart, status: 'OK', message: null, snapshotDate: c, earliestDate, horizonDate, pairs };
  }
}

function toView(d: SuggestedDelivery): SuggestedDeliveryView {
  return {
    date: d.date,
    tons: tons(d.kg),
    lines: d.lines.map((l) => ({ poNumber: l.poNumber, supplierId: l.supplierId, supplierCode: l.supplierCode, tons: tons(l.kg) })),
    milestoneDate: d.milestoneDate,
    late: d.late,
    stockBeforeTons: tons(d.stockBeforeKg),
    needTons: tons(d.needKg),
    dailyTons: tons(d.dailyKg),
    unitTons: tons(d.unitKg),
    unitSource: d.unitSource,
    k: d.k,
    poRemainingAfterTons: tons(d.poRemainingAfterKg),
    stockAfterTons: tons(d.stockAfterKg),
    doiAfter: d.doiAfter,
  };
}
