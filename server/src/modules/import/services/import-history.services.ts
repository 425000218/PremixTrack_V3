// Use case: lịch sử nạp (GET /imports) và chi tiết một lần nạp kèm cảnh báo chất lượng (GET /imports/:batch);
// US-SUP-08, AC-SUP-08.1, AC-SUP-08.2. Quyền import.view ở Guard. Danh sách phân trang / sắp xếp / lọc / tìm ở SP (GV-08).
// Lần nạp thuộc mọi nhà máy (không gắn nhà máy), nên không lọc theo phạm vi: ai có import.view thì xem được.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import {
  IMPORT_HISTORY_REPOSITORY,
  type BatchType,
  type ImportBatchListRow,
  type ImportBatchRow,
  type ImportBatchSortColumn,
  type ImportHistoryRepository,
  type ImportIssueRow,
  type ImportIssueSortColumn,
} from '../ports.js';

export interface ListImportBatchesInput {
  page: PageRequest;
  batchType?: BatchType;
  snapshotFrom?: string;
  snapshotTo?: string;
  importedBy?: string;
}

@Injectable()
export class ListImportBatchesService {
  constructor(@Inject(IMPORT_HISTORY_REPOSITORY) private readonly history: ImportHistoryRepository) {}

  async execute(input: ListImportBatchesInput): Promise<{ items: ImportBatchListRow[]; meta: PageMeta }> {
    const { page } = input;
    const { items, totalItems } = await this.history.listBatches({
      search: page.search,
      batchType: input.batchType,
      snapshotFrom: input.snapshotFrom,
      snapshotTo: input.snapshotTo,
      importedBy: input.importedBy,
      // Controller đã giới hạn sort theo IMPORT_BATCH_SORT_COLUMNS; mặc định lần nạp mới nhất trước.
      sort: (page.sort as ImportBatchSortColumn | undefined) ?? 'importedAt',
      order: page.sort ? page.order : 'desc',
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}

export interface ImportBatchDetail {
  batch: ImportBatchRow;
  issues: ImportIssueRow[];
}

export interface GetImportBatchInput {
  batchId: number;
  page: PageRequest;
  ruleCode?: string;
}

@Injectable()
export class GetImportBatchService {
  constructor(@Inject(IMPORT_HISTORY_REPOSITORY) private readonly history: ImportHistoryRepository) {}

  async execute(input: GetImportBatchInput): Promise<{ detail: ImportBatchDetail; meta: PageMeta }> {
    const { page } = input;
    const { batch, items, totalItems } = await this.history.listIssues(input.batchId, {
      search: page.search,
      ruleCode: input.ruleCode,
      sort: (page.sort as ImportIssueSortColumn | undefined) ?? 'issueId',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    if (!batch) throw new NotFoundError(`Không có lần nạp số ${input.batchId}`);
    return { detail: { batch, issues: items }, meta: buildPageMeta(page, totalItems) };
  }
}
