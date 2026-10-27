// Use case: sửa hoặc bỏ nhu cầu tháng (US-LOC-03; BR-05a, BR-05b). Thứ tự: dữ liệu vào (domain parseNewOverride) → phạm vi nhà máy
// (G5, AC-LOC-03.5) → tháng được sửa, ngày áp dụng, "bỏ khi chưa có số sửa tay" (domain checkNewOverride, theo ngày chốt mới nhất và
// dòng mới nhất của tháng) → usp_DemandOverride_Create thêm MỘT dòng + nhật ký trong cùng transaction. Ngày áp dụng không gửi thì
// mặc định = max(ngày chốt mới nhất, ngày 1 của tháng), tính ở domain (không lấy giờ máy khách). Bảng chỉ thêm dòng (G2a).
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { latestOverride } from '../../position/domain/demandOverride.js';
import { checkNewOverride, parseNewOverride } from '../domain/overrideRules.js';
import { DEMAND_OVERRIDE_REPOSITORY, type DemandOverrideRepository } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-demand-overrides.service.js';
import { markLatest, type DemandOverrideView } from './override-view.js';

export interface CreateDemandOverrideInput {
  user: SessionUser;
  ipAddress: string | null;
  /** Body chưa chuẩn hóa của POST /demand-overrides. */
  body: Record<string, unknown>;
}

@Injectable()
export class CreateDemandOverrideService {
  constructor(@Inject(DEMAND_OVERRIDE_REPOSITORY) private readonly overrides: DemandOverrideRepository) {}

  async execute(input: CreateDemandOverrideInput): Promise<DemandOverrideView> {
    const parsed = parseNewOverride(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu nhu cầu sửa tay không hợp lệ', parsed.errors);
    const { input: override } = parsed;

    const user = toAuthUser(input.user);
    if (!canAccessFactory(user, override.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const scope = factoryScope(user);
    // SP ném 50404 khi cặp không có → 404, trước khi đến quy tắc ngày.
    const { latestSnapshotDate, rows } = await this.overrides.history(override.factoryId, override.materialId, scope === null ? null : user.userId, override.periodMonth);
    const check = checkNewOverride(override, latestSnapshotDate, latestOverride(rows));
    if ('errors' in check) throw new ValidationError('Dữ liệu nhu cầu sửa tay không hợp lệ', check.errors);
    if ('conflict' in check) throw new ConflictError(check.conflict);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const overrideId = await this.overrides.create({ ...override, effectiveDate: check.ok.effectiveDate }, actor);

    const after = await this.overrides.history(override.factoryId, override.materialId, null, override.periodMonth);
    const created = markLatest(after.rows).find((o) => o.overrideId === overrideId);
    if (!created) throw new Error(`Không đọc lại được dòng nhu cầu ${overrideId} vừa thêm`);
    return created;
  }
}
