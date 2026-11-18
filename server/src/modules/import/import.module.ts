// Module F03 Nạp dữ liệu. Bước 4: nạp Master Data (F03a). Bước 5 (F03b): bộ 5 file ngày chốt, Forecast, lịch sử nạp.
import { Logger, Module, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, type AppConfig } from '../../config/configuration.js';
import { DailySetImportController } from './controllers/daily-set-import.controller.js';
import { ErpImportController } from './controllers/erp-import.controller.js';
import { FolderImportController } from './controllers/folder-import.controller.js';
import { ForecastImportController } from './controllers/forecast-import.controller.js';
import { ForecastVersionController } from './controllers/forecast-version.controller.js';
import { ImportHistoryController } from './controllers/import-history.controller.js';
import { MasterDataImportController } from './controllers/master-data-import.controller.js';
import { ErpSourceRegistry } from './infrastructure/erp-export-client.js';
import { LocalDailyFolder } from './infrastructure/local-daily-folder.js';
import { LocalRawFileStorage } from './infrastructure/local-raw-file-storage.js';
import { XlsxImportFileReader } from './infrastructure/xlsx-import-file-reader.js';
import { XlsxMasterDataFileReader } from './infrastructure/xlsx-master-data-file-reader.js';
import { XlsxWorkbookContentReader } from './infrastructure/xlsx-workbook-content-reader.js';
import {
  DAILY_FOLDER,
  ERP_EXPORT_CLIENT,
  FORECAST_VERSION_REPOSITORY,
  IMPORT_BATCH_LOOKUP,
  IMPORT_FILE_READER,
  IMPORT_HISTORY_REPOSITORY,
  IMPORT_LOOKUP_REPOSITORY,
  IMPORT_UNIT_OF_WORK,
  MASTER_DATA_FILE_READER,
  MASTER_DATA_IMPORT_REPOSITORY,
  RAW_FILE_STORAGE,
  WORKBOOK_CONTENT_READER,
} from './ports.js';
import { SqlForecastVersionRepository } from './repositories/sql-forecast-version.repository.js';
import { SqlImportBatchRepository } from './repositories/sql-import-batch.repository.js';
import { SqlImportHistoryRepository } from './repositories/sql-import-history.repository.js';
import { SqlImportLookupRepository } from './repositories/sql-import-lookup.repository.js';
import { SqlImportUnitOfWork } from './repositories/sql-import-unit-of-work.js';
import { SqlMasterDataImportRepository } from './repositories/sql-master-data-import.repository.js';
import { DailySetAnalyzer } from './services/daily-set-analyzer.js';
import { ErpDailySetService } from './services/erp-daily-set.service.js';
import { FolderDailySetService } from './services/folder-daily-set.service.js';
import { ForecastAnalyzer } from './services/forecast-analyzer.js';
import { ImportDailySetService } from './services/import-daily-set.service.js';
import { ListForecastSelectionsService, ListForecastVersionsService, SelectForecastFinalService } from './services/forecast-version.services.js';
import { ImportForecastService, PreviewForecastService } from './services/import-forecast.service.js';
import { DownloadImportFileService, GetImportFileContentService } from './services/import-file.services.js';
import { GetImportBatchService, ListImportBatchesService } from './services/import-history.services.js';
import { ImportMasterDataService } from './services/import-master-data.service.js';
import { PreviewDailySetService } from './services/preview-daily-set.service.js';
import { PreviewMasterDataService } from './services/preview-master-data.service.js';

export const IMPORT_SERVICES: Provider[] = [
  PreviewMasterDataService,
  ImportMasterDataService,
  DailySetAnalyzer,
  ForecastAnalyzer,
  PreviewDailySetService,
  ImportDailySetService,
  ErpDailySetService,
  FolderDailySetService,
  PreviewForecastService,
  ImportForecastService,
  ListImportBatchesService,
  GetImportBatchService,
  DownloadImportFileService,
  GetImportFileContentService,
  ListForecastVersionsService,
  ListForecastSelectionsService,
  SelectForecastFinalService,
];
export const IMPORT_CONTROLLERS = [MasterDataImportController, DailySetImportController, ErpImportController, FolderImportController, ForecastImportController, ForecastVersionController, ImportHistoryController];

@Module({
  controllers: IMPORT_CONTROLLERS,
  providers: [
    { provide: MASTER_DATA_FILE_READER, useClass: XlsxMasterDataFileReader },
    { provide: IMPORT_FILE_READER, useClass: XlsxImportFileReader },
    { provide: WORKBOOK_CONTENT_READER, useClass: XlsxWorkbookContentReader },
    { provide: IMPORT_BATCH_LOOKUP, useClass: SqlImportBatchRepository },
    { provide: IMPORT_LOOKUP_REPOSITORY, useClass: SqlImportLookupRepository },
    { provide: IMPORT_UNIT_OF_WORK, useClass: SqlImportUnitOfWork },
    { provide: IMPORT_HISTORY_REPOSITORY, useClass: SqlImportHistoryRepository },
    { provide: FORECAST_VERSION_REPOSITORY, useClass: SqlForecastVersionRepository },
    { provide: MASTER_DATA_IMPORT_REPOSITORY, useClass: SqlMasterDataImportRepository },
    {
      provide: DAILY_FOLDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new LocalDailyFolder(config.getOrThrow<AppConfig>(APP_CONFIG).importRawDir),
    },
    {
      provide: ERP_EXPORT_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const app = config.getOrThrow<AppConfig>(APP_CONFIG);
        // Nguồn bị bỏ khi đọc cấu hình: chỉ mã nguồn và lý do, KHÔNG BAO GIỜ giá trị biến (AC-SUP-04.32).
        for (const issue of app.erpIssues) new Logger('ErpSources').warn(`Bỏ nguồn ERP "${issue.id}": ${issue.reason}`);
        return new ErpSourceRegistry(app.erp);
      },
    },
    {
      provide: RAW_FILE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new LocalRawFileStorage(config.getOrThrow<AppConfig>(APP_CONFIG).importRawDir),
    },
    ...IMPORT_SERVICES,
  ],
})
export class ImportModule {}
