// Module F02 Danh mục và cấu hình. Bước 2: danh sách nhà máy (plan TASK-B02 D2). Bước 3: NL, NCC, cặp chỉ xem
// (plan TASK-B03). Bước 9 thêm phần sửa thuộc tính, ngưỡng, cấu hình chung.
import { Module, type Provider } from '@nestjs/common';
import { FactoriesController } from './controllers/factories.controller.js';
import { FactoryMaterialsController } from './controllers/factory-materials.controller.js';
import { MaterialsController } from './controllers/materials.controller.js';
import { SuppliersController } from './controllers/suppliers.controller.js';
import { CATALOG_REPOSITORY, FACTORY_REPOSITORY } from './ports.js';
import { SqlCatalogRepository } from './repositories/sql-catalog.repository.js';
import { SqlFactoryRepository } from './repositories/sql-factory.repository.js';
import { ListFactoriesService } from './services/list-factories.service.js';
import { ListFactoryMaterialsService } from './services/list-factory-materials.service.js';
import { ListMaterialCategoriesService } from './services/list-material-categories.service.js';
import { ListMaterialsService } from './services/list-materials.service.js';
import { ListSuppliersService } from './services/list-suppliers.service.js';

export const MASTER_DATA_SERVICES: Provider[] = [
  ListFactoriesService,
  ListMaterialsService,
  ListMaterialCategoriesService,
  ListSuppliersService,
  ListFactoryMaterialsService,
];

export const MASTER_DATA_CONTROLLERS = [FactoriesController, MaterialsController, SuppliersController, FactoryMaterialsController];

@Module({
  controllers: MASTER_DATA_CONTROLLERS,
  providers: [
    { provide: FACTORY_REPOSITORY, useClass: SqlFactoryRepository },
    { provide: CATALOG_REPOSITORY, useClass: SqlCatalogRepository },
    ...MASTER_DATA_SERVICES,
  ],
})
export class MasterDataModule {}
