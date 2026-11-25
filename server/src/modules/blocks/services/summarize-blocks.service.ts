// Use case: số tóm tắt cho 3 thẻ của màn Tồn bị khóa (US-LOC-02, US-VIE-03; BR-28). Cùng phạm vi nhà máy (G5) với danh sách.
// Quyền block.view kiểm ở Guard. Số do SP đếm và cộng; service không tính lại (G3).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { BLOCK_REPOSITORY, type BlockRepository, type BlockSummary } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-blocks.service.js';

export interface SummarizeBlocksInput {
  user: AuthUser;
  search?: string;
  factoryId?: number;
  materialId?: number;
}

@Injectable()
export class SummarizeBlocksService {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  async execute(input: SummarizeBlocksInput): Promise<BlockSummary> {
    const { user } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
    const scope = factoryScope(user);
    return this.blocks.summary({
      search: input.search || undefined,
      factoryId: input.factoryId,
      materialId: input.materialId,
      onlyUserId: scope === null ? null : user.userId,
    });
  }
}
