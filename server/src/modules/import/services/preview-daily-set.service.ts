// Use case: xem trước bộ 5 file của một ngày chốt (POST /imports/daily-set/preview; US-SUP-04, AC-SUP-04.2, AC-SUP-04.3).
// Đọc, kiểm, KHÔNG ghi gì. Quyền import.run ở Guard; phạm vi ALL kiểm ở đây (cùng Master, F7).
import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '../../auth/ports.js';
import { DAILY_SET_TYPES } from '../domain/dailySet.js';
import { IMPORT_BATCH_LOOKUP, IMPORT_LOOKUP_REPOSITORY, type ImportBatchLookup, type ImportLookupRepository } from '../ports.js';
import { detectBackfill, type BackfillInfo } from './backfill.js';
import { DailySetAnalyzer, type UploadedXlsx } from './daily-set-analyzer.js';
import { toPreview, type ImportPreview } from './import-analysis.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';

export interface DailySetPreview {
  snapshotDate: string | null;
  /** Lỗi cấp bộ: thiếu file (BR-17), trùng loại, file lạ, lệch ngày chốt. */
  setErrors: { message: string }[];
  /** Bản xem trước từng file có mặt, theo thứ tự ghi. */
  files: ImportPreview[];
  canCommit: boolean;
  /** BR-38: ngày chốt của bộ cũ hơn ngày mới nhất đã có; ghi phải gửi confirmBackfill = true. */
  backfill: BackfillInfo | null;
}

@Injectable()
export class PreviewDailySetService {
  constructor(
    @Inject(DailySetAnalyzer) private readonly analyzer: DailySetAnalyzer,
    @Inject(IMPORT_BATCH_LOOKUP) private readonly batches: ImportBatchLookup,
    @Inject(IMPORT_LOOKUP_REPOSITORY) private readonly lookup: ImportLookupRepository,
  ) {}

  async execute(input: { user: SessionUser; files: UploadedXlsx[] }): Promise<DailySetPreview> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt');
    const set = await this.analyzer.analyze(input.files);
    const files: ImportPreview[] = [];
    for (const type of DAILY_SET_TYPES) {
      const a = set.analyses[type];
      if (a) files.push(toPreview(a, await this.batches.findByChecksum(a.batchType, a.checksum)));
    }
    return {
      snapshotDate: set.snapshotDate,
      setErrors: set.setErrors.map((message) => ({ message })),
      files,
      canCommit: set.canCommit,
      backfill: await detectBackfill(this.lookup, set.snapshotDate),
    };
  }
}
