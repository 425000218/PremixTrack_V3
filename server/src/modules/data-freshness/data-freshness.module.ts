// Module Dữ liệu cũ (BR-48): chỉ đọc. Ngày chốt lấy từ lần nạp (sys_Import_Batch), ngưỡng từ cfg_System.
import { Module, type Provider } from '@nestjs/common';
import { DataFreshnessController } from './controllers/data-freshness.controller.js';
import { DATA_FRESHNESS_REPOSITORY } from './ports.js';
import { SqlDataFreshnessRepository } from './repositories/sql-data-freshness.repository.js';
import { GetDataFreshnessService } from './services/get-data-freshness.service.js';

export const DATA_FRESHNESS_SERVICES: Provider[] = [GetDataFreshnessService];
export const DATA_FRESHNESS_CONTROLLERS = [DataFreshnessController];

@Module({
  controllers: DATA_FRESHNESS_CONTROLLERS,
  providers: [{ provide: DATA_FRESHNESS_REPOSITORY, useClass: SqlDataFreshnessRepository }, ...DATA_FRESHNESS_SERVICES],
})
export class DataFreshnessModule {}
