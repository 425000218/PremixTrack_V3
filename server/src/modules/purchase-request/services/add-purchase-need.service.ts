// Use case: đưa một cặp thiếu nguồn vào danh sách cần mua (US-SUP-10, AC-SUP-10.1, .2; đặc tả 5.9; Q-027 a, Q-028; BR-34, BR-35, BR-36).
// Body chỉ có cặp (factoryId, materialId): lượng thiếu do SERVER tính, không tin số từ client. Tính bằng domain suggestDeliveries (một nơi tính, G3)
// với E = C+1, H = C+28 (cùng tham số tầng 2 của BR-34), C = ngày chốt mới nhất, nguồn là PO còn lại bản C: lượng thiếu để tồn cuối ngày không dưới
// L tới hết C+28. Không có thiếu → 400. Phạm vi nhà máy (G5) quyết ở LoadSuggestionBasesService (nhà máy ngoài phạm vi → 403).
// Ghi và nhật ký (purchase-need.add / .update, BR-53) do SP làm trong một transaction; thêm lại cặp đang WAITING → cập nhật lượng, không thêm dòng.
// Không tự tạo đề nghị mua (đặc tả 5.9, AC-SUP-05.2).
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../common/errors.js';
import { addDays } from '../../import/domain/dates.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { PROJECTION_DAYS } from '../../position/domain/projectStock.js';
import { suggestDeliveries } from '../../position/domain/suggestDeliveries.js';
import { LoadSuggestionBasesService } from '../../position/services/load-suggestion-bases.service.js';
import { parseAddBody, shortageKgToWhole } from '../domain/needRules.js';
import { PURCHASE_NEED_REPOSITORY, type PurchaseNeedRecord, type PurchaseNeedRepository } from '../ports.js';

export const NO_SNAPSHOT_FOR_NEED = 'Chưa có ngày chốt nào, không tính được lượng thiếu';
export const NEED_PAIR_NOT_FOUND = 'Cặp nhà máy – nguyên liệu không có hoặc chưa được theo dõi';
export const NEED_NO_SHORTAGE = `Cặp không còn thiếu nguồn tới hết ${PROJECTION_DAYS} ngày dự phóng, không cần đưa vào danh sách`;

export interface AddPurchaseNeedInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

export interface AddPurchaseNeedResult {
  need: PurchaseNeedRecord;
  /** true = dòng WAITING mới (201); false = cập nhật dòng WAITING có sẵn (200). */
  created: boolean;
}

@Injectable()
export class AddPurchaseNeedService {
  constructor(
    @Inject(LoadSuggestionBasesService) private readonly bases: LoadSuggestionBasesService,
    @Inject(PURCHASE_NEED_REPOSITORY) private readonly needs: PurchaseNeedRepository,
  ) {}

  async execute(input: AddPurchaseNeedInput): Promise<AddPurchaseNeedResult> {
    const parsed = parseAddBody(input.body);
    if ('errors' in parsed) throw new ValidationError('Dữ liệu không hợp lệ', parsed.errors);

    const loaded = await this.bases.execute({ user: toAuthUser(input.user), factoryId: parsed.factoryId, materialId: parsed.materialId });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_FOR_NEED);
    const pair = loaded.pairs.find((p) => p.factoryId === parsed.factoryId && p.materialId === parsed.materialId);
    if (!pair) throw new NotFoundError(NEED_PAIR_NOT_FOUND);

    const c = loaded.snapshotDate;
    const result = suggestDeliveries({ ...pair.base, earliestDate: addDays(c, 1), horizonDate: addDays(c, PROJECTION_DAYS) });
    const kg = result.shortage === null ? null : shortageKgToWhole(result.shortage.kg);
    if (kg === null) throw new ValidationError(NEED_NO_SHORTAGE, [{ field: 'materialId', message: NEED_NO_SHORTAGE }]);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const saved = await this.needs.upsert(parsed.factoryId, parsed.materialId, c, kg, actor);
    const need = await this.needs.findById(saved.needId);
    if (!need) throw new Error(`Không đọc lại được dòng cần mua ${saved.needId} vừa ghi`);
    return { need, created: saved.created };
  }
}
