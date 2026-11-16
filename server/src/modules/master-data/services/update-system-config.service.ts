// Use case: sửa cấu hình chung (US-ADM-05; BR-12, BR-12b, BR-53; AC-ADM-05.1 → .4). Quyền system-config.edit (ADMIN) kiểm ở Guard.
// Thứ tự: đủ 17 tham số bắt buộc (+ transferLeadDays tùy chọn, 0–30) và trong dải (domain checkFullSystemConfig, gồm Critical < Warning < Overstock ≤ OverstockLowUsage) → 400;
// rồi, TRONG transaction đang khóa cfg_System, mọi ngưỡng ghi đè của cặp phải còn đúng thứ tự với cấu hình mới
// (domain findThresholdConflicts, BR-12b) → 409 kèm danh sách cặp, không ghi gì. Hợp lệ thì usp_Config_Update ghi người sửa,
// thời điểm và nhật ký cũ/mới cùng transaction. Mức của cặp đổi theo vì vị thế đọc cfg_System mỗi lần tính (không lưu mức).
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { rejectUnknownFields, requireFields } from '../domain/catalogRules.js';
import { checkFullSystemConfig, FULL_CONFIG_FIELDS, OPTIONAL_CONFIG_FIELDS, type SystemConfigUpdate } from '../domain/fullSystemConfig.js';
import { findThresholdConflicts, type PairOverride } from '../domain/thresholdRules.js';
import { CONFIG_REPOSITORY, type ConfigRepository, type SystemConfigRecord } from '../ports.js';
import { actorOf } from './write-support.js';

export interface UpdateSystemConfigInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

@Injectable()
export class UpdateSystemConfigService {
  constructor(@Inject(CONFIG_REPOSITORY) private readonly config: ConfigRepository) {}

  async execute(input: UpdateSystemConfigInput): Promise<SystemConfigRecord> {
    const fieldErrors = [...rejectUnknownFields(input.body, FULL_CONFIG_FIELDS), ...requireFields(input.body, FULL_CONFIG_FIELDS.filter((f) => !OPTIONAL_CONFIG_FIELDS.includes(f)))];
    if (fieldErrors.length > 0) throw new ValidationError('Thiếu hoặc thừa tham số cấu hình', fieldErrors);
    const details = checkFullSystemConfig(input.body);
    if (details.length > 0) throw new ValidationError('Cấu hình không hợp lệ', details);
    const next = Object.fromEntries(FULL_CONFIG_FIELDS.filter((f) => input.body[f] !== undefined).map((f) => [f, input.body[f]])) as unknown as SystemConfigUpdate;

    await this.config.updateSystemConfig(next, actorOf(input.user, input.ipAddress), (_current, overrides) => {
      const conflicts = findThresholdConflicts(next, overrides as PairOverride[]);
      if (conflicts.length > 0) {
        throw new ConflictError(
          `${conflicts.length} cặp có ngưỡng ghi đè sai thứ tự với cấu hình mới; sửa hoặc xóa ghi đè của các cặp này trước (BR-12b)`,
          conflicts.map((c) => ({
            field: `${c.factoryCode}/${c.materialCode}`,
            message: `Warning ${c.warningDays ?? '—'} · Overstock ${c.overstockDays ?? '—'}`,
          })),
        );
      }
    });
    return this.config.getSystemConfig();
  }
}
