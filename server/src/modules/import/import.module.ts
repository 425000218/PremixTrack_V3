// Module F03 Nạp dữ liệu. Bước 4: nạp Master Data (plan TASK-B04). Bước 5 thêm bộ 5 file ngày chốt, Forecast, lịch sử.
import { Module, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, type AppConfig } from '../../config/configuration.js';
import { MasterDataImportController } from './controllers/master-data-import.controller.js';
import { LocalRawFileStorage } from './infrastructure/local-raw-file-storage.js';
import { XlsxMasterDataFileReader } from './infrastructure/xlsx-master-data-file-reader.js';
import { IMPORT_BATCH_LOOKUP, MASTER_DATA_FILE_READER, MASTER_DATA_IMPORT_REPOSITORY, RAW_FILE_STORAGE } from './ports.js';
import { SqlImportBatchRepository } from './repositories/sql-import-batch.repository.js';
import { SqlMasterDataImportRepository } from './repositories/sql-master-data-import.repository.js';
import { ImportMasterDataService } from './services/import-master-data.service.js';
import { PreviewMasterDataService } from './services/preview-master-data.service.js';

export const IMPORT_SERVICES: Provider[] = [PreviewMasterDataService, ImportMasterDataService];
export const IMPORT_CONTROLLERS = [MasterDataImportController];

@Module({
  controllers: IMPORT_CONTROLLERS,
  providers: [
    { provide: MASTER_DATA_FILE_READER, useClass: XlsxMasterDataFileReader },
    { provide: IMPORT_BATCH_LOOKUP, useClass: SqlImportBatchRepository },
    { provide: MASTER_DATA_IMPORT_REPOSITORY, useClass: SqlMasterDataImportRepository },
    {
      provide: RAW_FILE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new LocalRawFileStorage(config.getOrThrow<AppConfig>(APP_CONFIG).importRawDir),
    },
    ...IMPORT_SERVICES,
  ],
})
export class ImportModule {}
