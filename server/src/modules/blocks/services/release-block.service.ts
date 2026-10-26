// Use case: mở khóa (US-LOC-02; BR-28, đặc tả 5.6, 6.8). Thứ tự kiểm: ngày hợp lệ (400) → lệnh có (404) → phạm vi nhà máy (403, G5)
// → lệnh đã mở (409, báo trước lỗi ngày) → ngày kết thúc ≥ ngày bắt đầu (400), bằng domain checkRelease. SP kiểm lại dưới khóa
// (UPDLOCK, HOLDLOCK) nên hai người mở cùng lúc thì người sau nhận 409.
import { Inject, Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { checkRelease, parseReleaseBody } from '../domain/blockRules.js';
import { BLOCK_REPOSITORY, type BlockRepository } from '../ports.js';
import { toBlockView, type BlockView } from './block-view.js';

export const BLOCK_NOT_FOUND = 'Không có lệnh khóa này';
export const BLOCK_ALREADY_RELEASED = 'Lệnh khóa này đã được mở khóa';
export const END_BEFORE_START = 'Ngày kết thúc phải từ ngày bắt đầu trở đi';
export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface ReleaseBlockInput {
  user: SessionUser;
  ipAddress: string | null;
  blockId: number;
  endDate: string | undefined;
  note?: string | null;
}

@Injectable()
export class ReleaseBlockService {
  constructor(@Inject(BLOCK_REPOSITORY) private readonly blocks: BlockRepository) {}

  async execute(input: ReleaseBlockInput): Promise<BlockView> {
    const parsed = parseReleaseBody({ endDate: input.endDate });
    if ('errors' in parsed) throw new ValidationError('Dữ liệu mở khóa không hợp lệ', parsed.errors);

    const block = await this.blocks.findById(input.blockId);
    if (!block) throw new NotFoundError(BLOCK_NOT_FOUND);
    if (!canAccessFactory(toAuthUser(input.user), block.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const problem = checkRelease(block, parsed.endDate);
    if (problem === 'ALREADY_RELEASED') throw new ConflictError(BLOCK_ALREADY_RELEASED);
    if (problem === 'END_BEFORE_START') throw new ValidationError(END_BEFORE_START, [{ field: 'endDate', message: END_BEFORE_START }]);

    const note = input.note?.trim() || null;
    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    await this.blocks.release(block.blockId, parsed.endDate, note, actor);
    const released = await this.blocks.findById(block.blockId);
    if (!released) throw new Error(`Không đọc lại được lệnh khóa ${block.blockId} vừa mở`);
    return toBlockView(released);
  }
}
