// Nhà cung cấp (provider) giả của module `import` cho test e2e: mọi cổng Repository / kho file thay bằng bản giả trong bộ nhớ,
// bộ đọc Excel và Service là bản THẬT. Dùng chung cho master-data-import.e2e (F03a) và daily-set-import.e2e (F03b).
import type { Provider } from '@nestjs/common';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { XlsxMasterDataFileReader } from '../../src/modules/import/infrastructure/xlsx-master-data-file-reader.js';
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
} from '../../src/modules/import/ports.js';
import { XlsxWorkbookContentReader } from '../../src/modules/import/infrastructure/xlsx-workbook-content-reader.js';
import { FakeErp, FakeErpSources, FakeFolder } from './erpFakes.js';
import { FakeForecastVersionRepository } from './forecastVersionFakes.js';
import { FakeImportHistory, FakeImportLookup, FakeImportUnitOfWork } from './importDailySetFakes.js';
import { FakeImportBatchLookup, FakeMasterDataImportRepository, MemoryRawFileStorage } from './importFakes.js';

export function createImportFakes() {
  const erp = new FakeErp();
  return {
    master: new FakeMasterDataImportRepository(),
    batches: new FakeImportBatchLookup(),
    storage: new MemoryRawFileStorage(),
    lookup: new FakeImportLookup(),
    uow: new FakeImportUnitOfWork(),
    history: new FakeImportHistory(),
    forecastVersions: new FakeForecastVersionRepository(),
    erp,
    erpSources: new FakeErpSources([erp]),
    folder: new FakeFolder(),
  };
}
export type ImportFakes = ReturnType<typeof createImportFakes>;

/** Toàn bộ cổng của module import: bộ đọc Excel thật + các fake ở `fakes`. */
export function importProviders(fakes: ImportFakes): Provider[] {
  return [
    { provide: MASTER_DATA_FILE_READER, useClass: XlsxMasterDataFileReader },
    { provide: IMPORT_FILE_READER, useClass: XlsxImportFileReader },
    { provide: IMPORT_BATCH_LOOKUP, useValue: fakes.batches },
    { provide: MASTER_DATA_IMPORT_REPOSITORY, useValue: fakes.master },
    { provide: RAW_FILE_STORAGE, useValue: fakes.storage },
    { provide: WORKBOOK_CONTENT_READER, useClass: XlsxWorkbookContentReader },
    { provide: IMPORT_LOOKUP_REPOSITORY, useValue: fakes.lookup },
    { provide: IMPORT_UNIT_OF_WORK, useValue: fakes.uow },
    { provide: IMPORT_HISTORY_REPOSITORY, useValue: fakes.history },
    { provide: FORECAST_VERSION_REPOSITORY, useValue: fakes.forecastVersions },
    { provide: ERP_EXPORT_CLIENT, useValue: fakes.erpSources },
    { provide: DAILY_FOLDER, useValue: fakes.folder },
  ];
}
