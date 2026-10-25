// Use case: khóa hàng (US-LOC-02; BR-28, BR-28a, đặc tả 5.6, 6.8). Kiểm dữ liệu bằng domain parseNewBlock, phạm vi nhà máy
// (G5, AC-LOC-02.5) rồi gọi usp_Block_Create: SP kiểm tổng khóa ≤ SOH và ghi lệnh + nhật ký trong CÙNG transaction, nên hai lệnh
// khóa cạnh tranh không vượt SOH. Vượt SOH hoặc chưa có SOH → 400 (từ SP, kèm số kg tối đa).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { parseNewBlock } from '../domain/blockRules.js';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports.js';
import { toBlockView, type BlockView } from './block-view.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface CreateBlockInput {
  user: SessionUser;
  ipAddress: string | null;
  factoryId: number;
  materialId: number;
  blockedKg: number;
  reason?: string | null;
  startDate: string;
}

@Injectable()
export class CreateBlockService {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  async execute(input: CreateBlockInput): Promise<BlockView> {
    const parsed = parseNewBlock({
      factoryId: input.factoryId,
      materialId: input.materialId,
      blockedKg: input.blockedKg,
      reason: input.reason,
      startDate: input.startDate,
    });
    if ('errors' in parsed) throw new ValidationError('Dữ liệu khóa hàng không hợp lệ', parsed.errors);
    const { block } = parsed;

    if (!canAccessFactory(toAuthUser(input.user), block.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const blockId = await this.blocks.create(block, actor);
    const created = await this.blocks.findById(blockId);
    if (!created) throw new Error(`Không đọc lại được lệnh khóa ${blockId} vừa tạo`);
    return toBlockView(created);
  }
}
