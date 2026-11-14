// Use case: xem trước và ghi file Forecast RM Usage (POST /imports/forecast/preview, POST /imports/forecast; US-SUP-03,
// AC-SUP-03.1, AC-SUP-03.2; BR-14, BR-15b). Một file = một version (tháng nhu cầu, ngày lập); nạp lại cùng version thì
// THAY. Mã nhà máy, NL lạ → lỗi dòng, từ chối cả file (BR-21). Không áp nạp bù (BR-38). Phạm vi ALL như các route nạp khác.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { FORECAST_PAIR_NOT_IN_MASTER } from '../domain/forecast.js';
import { joinNotes } from '../domain/importChanges.js';
import {
  FORECAST_VERSION_REPOSITORY,
  IMPORT_BATCH_LOOKUP,
  IMPORT_UNIT_OF_WORK,
  RAW_FILE_STORAGE,
  type ForecastVersionRepository,
  type ImportBatchLookup,
  type ImportUnitOfWork,
  type RawFileStorage,
} from '../ports.js';
import { ForecastAnalyzer, type ForecastAnalysis } from './forecast-analyzer.js';
import { finalizeRawFiles } from './import-file.services.js';
import { toPreview, type ImportPreview } from './import-analysis.js';
import { issueToDetail, requireAllFactoriesScope } from './master-data-analysis.js';
import type { UploadedXlsx } from './daily-set-analyzer.js';

export interface ForecastInput {
  user: SessionUser;
  ipAddress?: string | null;
  file: UploadedXlsx;
  /** Tháng nhu cầu `YYYY-MM`; bỏ trống = tháng chứa ngày lập (BR-15b). */
  periodMonth?: string | null;
}

/** Nhà máy có trong file và số dòng hiện có của chính nhà máy đó ở version (tháng, ngày lập) sẽ bị thay khi ghi (BR-56, Q-077). */
export interface ForecastPreviewFactory {
  factoryId: number;
  factoryCode: string;
  replacedRows: number;
}

export interface ForecastPreview extends ImportPreview {
  week: number | null;
  /** Rỗng khi file còn lỗi hoặc không đọc được ngày lập / tháng. */
  factories: ForecastPreviewFactory[];
}

export interface ImportForecastResult {
  batchId: number;
  periodMonth: string;
  versionDate: string;
  week: number;
  /** Số dòng cũ của cùng version đã bị thay. */
  replacedRows: number;
  insertedRows: number;
  /** Cảnh báo cặp ngoài Plant Items (BR-21a). */
  warnings: number;
}

@Injectable()
export class PreviewForecastService {
  constructor(
    @Inject(ForecastAnalyzer) private readonly analyzer: ForecastAnalyzer,
    @Inject(IMPORT_BATCH_LOOKUP) private readonly batches: ImportBatchLookup,
    @Inject(FORECAST_VERSION_REPOSITORY) private readonly versions: ForecastVersionRepository,
  ) {}

  async execute(input: ForecastInput): Promise<ForecastPreview> {
    requireAllFactoriesScope(input.user, 'Forecast');
    const a = await this.analyzer.analyze(input.file.fileName, input.file.content, input.periodMonth ?? null);
    return {
      ...toPreview(a, await this.batches.findByChecksum('FORECAST', a.checksum), a.periodMonth),
      week: a.week,
      factories: await this.factoriesToReplace(a),
    };
  }

  /** Chỉ khi file hợp lệ và biết (tháng, ngày lập): ghép nhà máy trong file với số dòng đang có (SP đọc) — không bịa số. */
  private async factoriesToReplace(a: ForecastAnalysis): Promise<ForecastPreviewFactory[]> {
    if (a.errors.length > 0 || !a.periodMonth || !a.snapshotDate || a.factories.length === 0) return [];
    const existing = new Map((await this.versions.previewReplace(a.periodMonth, a.snapshotDate)).map((r) => [r.factoryId, r.existingRows]));
    return a.factories.map((f) => ({ ...f, replacedRows: existing.get(f.factoryId) ?? 0 }));
  }
}

@Injectable()
export class ImportForecastService {
  constructor(
    @Inject(ForecastAnalyzer) private readonly analyzer: ForecastAnalyzer,
    @Inject(IMPORT_UNIT_OF_WORK) private readonly uow: ImportUnitOfWork,
    @Inject(RAW_FILE_STORAGE) private readonly storage: RawFileStorage,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: ForecastInput): Promise<ImportForecastResult> {
    const { user, file } = input;
    requireAllFactoriesScope(user, 'Forecast');
    const a = await this.analyzer.analyze(file.fileName, file.content, input.periodMonth ?? null);
    if (a.errors.length > 0) {
      await this.audit.write({
        userId: user.userId,
        username: user.username,
        action: 'import.forecast',
        entityType: 'sys_Import_Batch',
        result: 'FAILURE',
        detail: `File ${file.fileName.slice(0, 200)}: ${a.errors.length} lỗi, không ghi gì`,
        ipAddress: input.ipAddress ?? null,
      });
      throw new ValidationError(`File ${a.fileName} có ${a.errors.length} lỗi, chưa ghi gì`, a.errors.map((e) => issueToDetail(e)));
    }

    const { periodMonth, snapshotDate: versionDate, week } = a as ForecastAnalysis & { periodMonth: string; snapshotDate: string; week: number };
    // File gốc lưu tạm trước transaction (lỗi → dừng, chưa đụng CSDL); commit xong mới đổi tên theo BatchID (US-SUP-12).
    await this.storage.saveTemp('FORECAST', a.checksum, file.content);
    const result = await this.uow.run(async (tx) => {
      const batchId = await tx.createBatch({
        batchType: 'FORECAST',
        snapshotDate: versionDate,
        cutoffDate: null,
        periodMonth,
        fileName: a.fileName,
        fileChecksum: a.checksum,
        totalRows: a.totalRows,
        validRows: a.validRows,
        importedBy: user.userId,
        notes: joinNotes(`Tuần ${week}`, null),
      });
      const counts = await tx.writeForecast(batchId, week, a.records);
      await tx.writeQualityIssues(
        batchId,
        a.warnings.map((w) => ({
          ruleCode: FORECAST_PAIR_NOT_IN_MASTER,
          severity: 'WARNING' as const,
          factoryId: null,
          materialId: null,
          detail: `${[w.sheet, w.row !== undefined ? `dòng ${w.row}` : null].filter(Boolean).join(' ')}: ${w.message}`.slice(0, 1000),
        })),
      );
      await tx.writeAudit({
        userId: user.userId,
        username: user.username,
        action: 'import.forecast',
        entityType: 'sys_Import_Batch',
        entityKey: String(batchId),
        result: 'SUCCESS',
        detail: `Forecast tháng ${periodMonth.slice(0, 7)}, version ${versionDate}, tuần ${week}: thay ${counts.replacedRows}, ghi ${counts.insertedRows}`,
        ipAddress: input.ipAddress ?? null,
      });
      return {
        batchId,
        periodMonth,
        versionDate,
        week,
        replacedRows: counts.replacedRows,
        insertedRows: counts.insertedRows,
        warnings: a.warnings.length,
      };
    });
    await finalizeRawFiles(this.storage, [{ batchType: 'FORECAST', checksum: a.checksum, batchId: result.batchId, fileName: a.fileName, content: file.content }]);
    return result;
  }
}
