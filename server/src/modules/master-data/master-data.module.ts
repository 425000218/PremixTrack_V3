// Module F02 Danh mục và cấu hình. Bước 2: danh sách nhà máy (plan TASK-B02 D2); bước 3, 9 thêm phần còn lại.
import { Module, type Provider } from '@nestjs/common';
import { FactoriesController } from './controllers/factories.controller.js';
import { FACTORY_REPOSITORY } from './ports.js';
import { SqlFactoryRepository } from './repositories/sql-factory.repository.js';
import { ListFactoriesService } from './services/list-factories.service.js';

export const MASTER_DATA_SERVICES: Provider[] = [ListFactoriesService];

@Module({
  controllers: [FactoriesController],
  providers: [{ provide: FACTORY_REPOSITORY, useClass: SqlFactoryRepository }, ...MASTER_DATA_SERVICES],
})
export class MasterDataModule {}
