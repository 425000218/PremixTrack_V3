// Module Tồn bị khóa (F06, M06): danh sách, khóa hàng, mở khóa. Quy tắc dữ liệu ở domain/blockRules.ts (chép từ FE).
// Vị thế (F04a) và Bảng điều khiển (F05) đọc lệnh khóa qua usp_Position_LoadSnapshot nên tự phản ánh khóa, mở khóa; không phụ thuộc module này.
import { Module, type Provider } from '@nestjs/common';
import { BlocksController } from './controllers/blocks.controller.js';
import { BLOCK_REPOSITORY } from './ports.js';
import { SqlBlockRepository } from './repositories/sql-block.repository.js';
import { CreateBlockService } from './services/create-block.service.js';
import { ListBlocksService } from './services/list-blocks.service.js';
import { ReleaseBlockService } from './services/release-block.service.js';
import { SummarizeBlocksService } from './services/summarize-blocks.service.js';

export const BLOCK_SERVICES: Provider[] = [ListBlocksService, SummarizeBlocksService, CreateBlockService, ReleaseBlockService];
export const BLOCK_CONTROLLERS = [BlocksController];

@Module({
  controllers: BLOCK_CONTROLLERS,
  providers: [{ provide: BLOCK_REPOSITORY, useClass: SqlBlockRepository }, ...BLOCK_SERVICES],
})
export class BlocksModule {}
