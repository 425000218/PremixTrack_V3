// Use case: xem trước file Master Data (POST /imports/master-data/preview, đặc tả 5.3). Đọc, kiểm, KHÔNG ghi CSDL.
// Trả số dòng từng sheet, lỗi theo dòng và lần nạp cũ có cùng nội dung (chỉ để báo, vẫn ghi được — plan TASK-B04 F10).
import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '../../auth/ports.js';
import type { RowIssue } from '../domain/rowIssue.js';
import {
  IMPORT_BATCH_LOOKUP,
  MASTER_DATA_FILE_READER,
  type ImportBatchLookup,
  type MasterDataFileReader,
  type PreviousImport,
} from '../ports.js';
import { analyzeMasterData, countErrorRows, requireAllFactoriesScope } from './master-data-analysis.js';

export interface MasterDataPreview {
  fileName: string;
  totalRows: number;
  /** Số dòng sẽ ghi: cả file hoặc không dòng nào (có lỗi thì từ chối cả file). */
  validRows: number;
  errorRows: number;
  sheetRows: { plants: number; items: number; plantItems: number; vendors: number };
  errors: RowIssue[];
  canCommit: boolean;
  alreadyImported: PreviousImport | null;
}

@Injectable()
export class PreviewMasterDataService {
  constructor(
    @Inject(MASTER_DATA_FILE_READER) private readonly reader: MasterDataFileReader,
    @Inject(IMPORT_BATCH_LOOKUP) private readonly batches: ImportBatchLookup,
  ) {}

  async execute(input: { user: SessionUser; fileName: string; content: Uint8Array }): Promise<MasterDataPreview> {
    requireAllFactoriesScope(input.user);
    const { file, errors } = analyzeMasterData(this.reader, input.fileName, input.content);
    const { plants, items, plantItems, vendors } = file.data;
    return {
      fileName: input.fileName,
      totalRows: file.totalRows,
      validRows: errors.length === 0 ? file.totalRows : 0,
      errorRows: countErrorRows(errors),
      sheetRows: { plants: plants.length, items: items.length, plantItems: plantItems.length, vendors: vendors.length },
      errors,
      canCommit: errors.length === 0,
      alreadyImported: await this.batches.findByChecksum('MASTER', file.checksum),
    };
  }
}
