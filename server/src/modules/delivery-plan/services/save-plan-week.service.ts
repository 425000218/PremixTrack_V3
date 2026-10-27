// Use case: lưu cả lưới kế hoạch giao một tuần (US-SUP-06, US-LOC-01; BR-26, BR-26a, BR-26c, BR-26d, BR-33, BR-53). Quyền delivery-plan.edit kiểm ở Guard.
// Thứ tự: domain parseSaveBody (kg > 0, tối đa 3 số lẻ, tuần Thứ 2...) → 400; gridToRows trùng PO cùng ngày → 409; phạm vi nhà máy (G5, mặc định từ chối)
// → 403; đọc dòng đang có trong phạm vi lưu, domain planChanges tính thay đổi tối thiểu; usp_DeliveryPlan_SaveWeek áp dụng MỘT transaction cùng nhật ký.
// Chống ghi đè lưới (Q-003 b): lastUpdatedAt người dùng đã tải được SP so lại dưới khóa; lệch → 50409 → 409, không dòng nào được ghi. Bất kỳ lỗi nào
// của SP (50400, 50403, 50409) là rollback cả lưới. Vượt PO còn lại (BR-26d) chỉ là cảnh báo, vẫn lưu.
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { gridToRows, kgToTons, overRemaining, parseSaveBody, planChanges } from '../domain/planRules.js';
import { DELIVERY_PLAN_REPOSITORY, type DeliveryPlanRepository, type PlanChangeOp } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './get-plan-week.service.js';

export interface PlanWarning {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  poNumber: string;
  /** Ngày chốt của bản PO Pending mới nhất. */
  snapshotDate: string;
  /** Tổng kế hoạch (tấn) của PO từ sau ngày chốt đó. */
  plannedAfter: number;
  /** PO còn lại (tấn) ở bản đó. */
  remaining: number;
}

export interface SavePlanWeekResult {
  weekStart: string;
  /** Mốc mới cho lần lưu kế tiếp; null khi tuần không còn dòng nào. */
  lastUpdatedAt: string | null;
  changedCells: number;
  warnings: PlanWarning[];
}

export interface SavePlanWeekInput {
  user: SessionUser;
  ipAddress: string | null;
  /** weekStart, factoryId?, materialId?, lines (domain parseSaveBody kiểm đủ). */
  body: Record<string, unknown>;
  /** Mốc GET trả về lúc tải lưới; null = tuần chưa có dòng nào lúc tải. */
  lastUpdatedAt: string | null;
}

@Injectable()
export class SavePlanWeekService {
  constructor(@Inject(DELIVERY_PLAN_REPOSITORY) private readonly plans: DeliveryPlanRepository) {}

  async execute(input: SavePlanWeekInput): Promise<SavePlanWeekResult> {
    const parsed = parseSaveBody(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu kế hoạch giao không hợp lệ', parsed.errors);
    const { weekStart, factoryId, materialId, lines } = parsed;
    const { rows, duplicates } = gridToRows(weekStart, lines);
    if (duplicates.length > 0) throw new ConflictError('Trùng PO cùng ngày trong lưới', duplicates);

    const user = toAuthUser(input.user);
    if (factoryId !== undefined && !canAccessFactory(user, factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    if (lines.some((l) => !canAccessFactory(user, l.factoryId))) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const scope = factoryScope(user);
    const onlyUserId = scope === null ? null : user.userId;
    // Dòng đang có trong đúng phạm vi lưu (không lọc NCC, tìm) để planChanges xóa dòng không còn trong lưới.
    const current = await this.plans.getWeek({ weekStart, factoryId, materialId, onlyUserId });
    const diff = planChanges(current.rows, rows);
    const changes: PlanChangeOp[] = [
      ...diff.deletes.map((planId): PlanChangeOp => ({ op: 'D', planId })),
      ...diff.updates.map((u): PlanChangeOp => ({ op: 'U', planId: u.planId, plannedKg: u.plannedKg, note: u.note })),
      ...diff.inserts.map((row): PlanChangeOp => ({ op: 'I', row })),
    ];

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const saved = await this.plans.saveWeek({ weekStart, factoryId, materialId, onlyUserId, lastUpdatedAt: input.lastUpdatedAt, changes, actor });
    return {
      weekStart,
      lastUpdatedAt: saved.lastUpdatedAt,
      changedCells: saved.changedCells,
      warnings: overRemaining(saved.poTotals).map((w) => ({
        factoryId: w.factoryId,
        factoryCode: w.factoryCode,
        materialId: w.materialId,
        materialCode: w.materialCode,
        poNumber: w.poNumber,
        snapshotDate: w.snapshotDate,
        plannedAfter: kgToTons(w.plannedAfterKg),
        remaining: kgToTons(w.remainingKg),
      })),
    };
  }
}
