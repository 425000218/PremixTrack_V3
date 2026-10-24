// Module Điều chuyển nội bộ (TO), plan TASK-TO: tra cứu chỉ đọc. Dữ liệu nạp từ module import (BR-19a).
import { Module, type Provider } from '@nestjs/common';
import { TransfersController } from './controllers/transfers.controller.js';
import { TRANSFER_REPOSITORY } from './ports.js';
import { SqlTransferRepository } from './repositories/sql-transfer.repository.js';
import { GetTransferDetailService } from './services/get-transfer-detail.service.js';
import { ListTransfersService } from './services/list-transfers.service.js';

export const TRANSFER_SERVICES: Provider[] = [ListTransfersService, GetTransferDetailService];
export const TRANSFER_CONTROLLERS = [TransfersController];

@Module({
  controllers: TRANSFER_CONTROLLERS,
  providers: [{ provide: TRANSFER_REPOSITORY, useClass: SqlTransferRepository }, ...TRANSFER_SERVICES],
})
export class TransferModule {}
