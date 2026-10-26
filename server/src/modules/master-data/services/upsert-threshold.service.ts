// Use case: ghi đè ngưỡng của một cặp (US-SUP-09; BR-12, BR-12a, BR-35, BR-36a, BR-12c; AC-SUP-09.1 → .3). Quyền threshold.edit
// (ADMIN, PLANNER) kiểm ở Guard; phạm vi nhà máy kiểm ở đây (G5). Thứ tự: phạm vi (403) → kiểm bằng domain checkThresholdOverride với
// cấu hình HIỆN TẠI, trong transaction đang khóa cfg_System (400, không ghi) → usp_Threshold_Upsert (404 khi cặp không có, ghi + nhật ký).
// BR-12c: sau khi lưu, nếu có định mức một chuyến lớn hơn nhu cầu tháng hiệu lực của cặp ở ngày chốt mới nhất thì trả kèm cảnh báo
// mềm (vẫn lưu). Nhu cầu tháng lấy từ cùng đường tính với bảng vị thế (LoadPositionRowsService), không tính lại (G3).
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { LoadPositionRowsService } from '../../position/services/load-position-rows.service.js';
import { rejectUnknownFields } from '../domain/catalogRules.js';
import { checkThresholdOverride } from '../domain/thresholdRules.js';
import { warnDeliveryQtyOverDemand, type DeliveryQtyWarning } from '../domain/thresholdWarnings.js';
import { CONFIG_REPOSITORY, type ConfigRepository, type ThresholdValues } from '../ports.js';
import { actorOf, assertFactoryInScope } from './write-support.js';

const FIELDS = ['warningDays', 'overstockDays', 'safetyDays', 'deliveryDays', 'deliveryQtyKg', 'note'] as const;
const NOTE_MAX = 250;

export interface UpsertThresholdInput {
  user: SessionUser;
  ipAddress: string | null;
  factoryId: number;
  materialId: number;
  body: Record<string, unknown>;
}

export interface UpsertThresholdResult {
  factoryId: number;
  materialId: number;
  values: ThresholdValues;
  warnings: DeliveryQtyWarning[];
}

@Injectable()
export class UpsertThresholdService {
  private readonly logger = new Logger(UpsertThresholdService.name);

  constructor(
    @Inject(CONFIG_REPOSITORY) private readonly config: ConfigRepository,
    @Inject(LoadPositionRowsService) private readonly positions: LoadPositionRowsService,
  ) {}

  async execute(input: UpsertThresholdInput): Promise<UpsertThresholdResult> {
    assertFactoryInScope(input.user, input.factoryId);
    const values = this.parse(input.body);

    await this.config.upsertThreshold(input.factoryId, input.materialId, values, actorOf(input.user, input.ipAddress), (current) => {
      const details = checkThresholdOverride(current, values, values);
      if (details.length > 0) throw new ValidationError('Ngưỡng ghi đè không hợp lệ', details);
    });

    return { factoryId: input.factoryId, materialId: input.materialId, values, warnings: await this.warningsFor(input, values) };
  }

  /** Số hoặc null (trống); sai kiểu → 400. Khoảng giá trị và thứ tự kiểm ở domain sau khi có cấu hình. */
  private parse(body: Record<string, unknown>): ThresholdValues {
    const details = rejectUnknownFields(body, FIELDS);
    const num = (f: Exclude<(typeof FIELDS)[number], 'note'>): number | null => {
      const v = body[f];
      if (v === undefined || v === null || v === '') return null;
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        details.push({ field: f, message: 'Số hoặc để trống' });
        return null;
      }
      return v;
    };
    const values: ThresholdValues = {
      warningDays: num('warningDays'),
      overstockDays: num('overstockDays'),
      safetyDays: num('safetyDays'),
      deliveryDays: num('deliveryDays'),
      deliveryQtyKg: num('deliveryQtyKg'),
      note: null,
    };
    const note = body.note;
    if (note !== undefined && note !== null) {
      if (typeof note !== 'string' || note.trim().length > NOTE_MAX) details.push({ field: 'note', message: `Chuỗi tối đa ${NOTE_MAX} ký tự` });
      else values.note = note.trim() || null;
    }
    if (details.length > 0) throw new ValidationError('Dữ liệu ngưỡng không hợp lệ', details);
    return values;
  }

  /** BR-12c. Đã lưu xong nên mọi lỗi khi tính cảnh báo chỉ ghi log, không làm hỏng kết quả lưu. */
  private async warningsFor(input: UpsertThresholdInput, values: ThresholdValues): Promise<DeliveryQtyWarning[]> {
    if (values.deliveryQtyKg === null) return [];
    try {
      const loaded = await this.positions.execute({ user: toAuthUser(input.user), factoryId: input.factoryId });
      const row = loaded?.rows.find((r) => r.materialId === input.materialId);
      if (!row) return [];
      const warning = warnDeliveryQtyOverDemand(values.deliveryQtyKg, row.demandMonthKg, row.demandOverrideKg !== null ? 'DEMAND_OVERRIDE' : 'FORECAST');
      return warning ? [warning] : [];
    } catch (err) {
      this.logger.warn(`Không tính được cảnh báo BR-12c: ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  }
}
