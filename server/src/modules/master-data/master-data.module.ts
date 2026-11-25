// Module F02 Danh mục và cấu hình. Bước 2: danh sách nhà máy (plan TASK-B02 D2). Bước 3: NL, NCC, cặp chỉ xem (plan TASK-B03).
// Bước 9 (F02b): sửa thuộc tính NL / NCC, bật-tắt theo dõi cặp, cấu hình chung, ngưỡng theo cặp. Cảnh báo mềm BR-12c đọc nhu cầu
// tháng từ PositionModule (cùng đường tính với bảng vị thế), không tính lại.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { ConfigController } from './controllers/config.controller.js';
import { FactoriesController } from './controllers/factories.controller.js';
import { FactoryMaterialsController } from './controllers/factory-materials.controller.js';
import { MaterialsController } from './controllers/materials.controller.js';
import { SuppliersController } from './controllers/suppliers.controller.js';
import { CATALOG_REPOSITORY, CATALOG_WRITE_REPOSITORY, CONFIG_REPOSITORY, FACTORY_REPOSITORY } from './ports.js';
import { SqlCatalogRepository } from './repositories/sql-catalog.repository.js';
import { SqlCatalogWriteRepository } from './repositories/sql-catalog-write.repository.js';
import { SqlConfigRepository } from './repositories/sql-config.repository.js';
import { SqlFactoryRepository } from './repositories/sql-factory.repository.js';
import { DeleteThresholdService } from './services/delete-threshold.service.js';
import { GetSystemConfigService } from './services/get-system-config.service.js';
import { ListFactoriesService } from './services/list-factories.service.js';
import { ListFactoryMaterialsService } from './services/list-factory-materials.service.js';
import { ListMaterialCategoriesService } from './services/list-material-categories.service.js';
import { ListMaterialsService } from './services/list-materials.service.js';
import { ListSuppliersService } from './services/list-suppliers.service.js';
import { ListThresholdsService } from './services/list-thresholds.service.js';
import { SetFactoryMaterialTrackingService } from './services/set-factory-material-tracking.service.js';
import { UpdateMaterialAttributesService } from './services/update-material-attributes.service.js';
import { UpdateSupplierShortNameService } from './services/update-supplier-short-name.service.js';
import { UpdateSupplierLeadTimeService } from './services/update-supplier-lead-time.service.js';
import { UpdateSystemConfigService } from './services/update-system-config.service.js';
import { UpsertThresholdService } from './services/upsert-threshold.service.js';

export const MASTER_DATA_SERVICES: Provider[] = [
  ListFactoriesService,
  ListMaterialsService,
  ListMaterialCategoriesService,
  ListSuppliersService,
  ListFactoryMaterialsService,
  UpdateMaterialAttributesService,
  UpdateSupplierLeadTimeService,
  UpdateSupplierShortNameService,
  SetFactoryMaterialTrackingService,
  GetSystemConfigService,
  UpdateSystemConfigService,
  ListThresholdsService,
  UpsertThresholdService,
  DeleteThresholdService,
];

export const MASTER_DATA_CONTROLLERS = [FactoriesController, MaterialsController, SuppliersController, FactoryMaterialsController, ConfigController];

@Module({
  imports: [PositionModule],
  controllers: MASTER_DATA_CONTROLLERS,
  providers: [
    { provide: FACTORY_REPOSITORY, useClass: SqlFactoryRepository },
    { provide: CATALOG_REPOSITORY, useClass: SqlCatalogRepository },
    { provide: CATALOG_WRITE_REPOSITORY, useClass: SqlCatalogWriteRepository },
    { provide: CONFIG_REPOSITORY, useClass: SqlConfigRepository },
    ...MASTER_DATA_SERVICES,
  ],
  // Đề nghị điều chuyển (F09) đọc TransferLeadDays (BR-64) qua service này.
  exports: [GetSystemConfigService],
})
export class MasterDataModule {}
