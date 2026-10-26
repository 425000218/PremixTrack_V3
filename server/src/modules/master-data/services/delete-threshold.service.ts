// Use case: xóa ngưỡng ghi đè của cặp → về mặc định cfg_System (US-SUP-09, AC-SUP-09.1). Quyền threshold.edit (ADMIN, PLANNER) kiểm ở
// Guard; phạm vi nhà máy kiểm ở đây (G5). Cặp chưa có ghi đè → 404 (SP). Ghi nhật ký cũ/mới cùng transaction (BR-53).
import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '../../auth/ports.js';
import { CONFIG_REPOSITORY, type ConfigRepository } from '../ports.js';
import { actorOf, assertFactoryInScope } from './write-support.js';

export interface DeleteThresholdInput {
  user: SessionUser;
  ipAddress: string | null;
  factoryId: number;
  materialId: number;
}

@Injectable()
export class DeleteThresholdService {
  constructor(@Inject(CONFIG_REPOSITORY) private readonly config: ConfigRepository) {}

  async execute(input: DeleteThresholdInput): Promise<void> {
    assertFactoryInScope(input.user, input.factoryId);
    await this.config.deleteThreshold(input.factoryId, input.materialId, actorOf(input.user, input.ipAddress));
  }
}
