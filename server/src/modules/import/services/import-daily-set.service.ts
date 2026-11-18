// Use case: ghi bộ 5 file của một ngày chốt (POST /imports/daily-set; US-SUP-04, AC-SUP-04.1 → .4; đặc tả 5.3, 6.3).
// Thứ tự: phạm vi ALL (403) → đọc + kiểm lại cả bộ (thiếu file, lệch ngày, lỗi dòng → 400 + nhật ký FAILURE, không ghi gì)
// → nạp bù chưa xác nhận (409, BR-38) → lưu 5 file gốc → MỘT transaction: ONHAND → MOVEMENT → PO_PENDING → POR → TRANSFER
// (mỗi file một lần nạp, ghi theo 8.3), kiểm chéo BR-15d ghi cảnh báo, nhật ký SUCCESS → commit. Lỗi giữa chừng → hoàn tác toàn bộ.
// Chép luồng từ PremixTrack-FE CommitDailySetService, bỏ các quyết định thêm NL / cặp (BR-21).
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { ConflictError, ValidationError, type ErrorDetail } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { DAILY_SET_TYPES, type DailySetType } from '../domain/dailySet.js';
import { joinNotes } from '../domain/importChanges.js';
import { PAIR_NOT_IN_MASTER } from '../domain/onHand.js';
import type { RowIssue } from '../domain/rowIssue.js';
import {
  IMPORT_LOOKUP_REPOSITORY,
  IMPORT_UNIT_OF_WORK,
  RAW_FILE_STORAGE,
  type ImportLookupRepository,
  type ImportTransaction,
  type ImportUnitOfWork,
  type QualityIssueWrite,
  type RawFileStorage,
} from '../ports.js';
import { backfillMessage, backfillNote, detectBackfill } from './backfill.js';
import { DailySetAnalyzer, type DailySetAnalysis, type UploadedXlsx } from './daily-set-analyzer.js';
import { QUALITY_SEVERITY, runDailySetQualityChecks, type QualityCheckResult } from './daily-set-quality.js';
import { fileIssueToDetail } from './import-analysis.js';
import { finalizeRawFiles } from './import-file.services.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';

export interface ImportDailySetInput {
  user: SessionUser;
  ipAddress: string | null;
  files: UploadedXlsx[];
  /** BR-38: bắt buộc true khi ngày chốt của bộ cũ hơn ngày mới nhất đã có. */
  confirmBackfill: boolean;
  /** Nguồn file: bỏ trống = người dùng tải lên; 'ERP_API' = lấy từ ERP giả lập (B3, AC-SUP-04.14), 'FOLDER' = thư mục ngày ở máy chủ (B2, AC-SUP-04.17); ghi vào chi tiết nhật ký. */
  source?: 'ERP_API' | 'FOLDER';
  /** Mã nguồn ERP (B3b, AC-SUP-04.30): ghi vào chi tiết nhật ký, không ghi URL hay khóa. */
  sourceId?: string;
}

export interface ImportedFileResult {
  batchType: DailySetType;
  batchId: number;
  fileName: string;
  /** Số dòng đã ghi; PO receipt, On Hand: số dòng của bản mới. */
  insertedRows: number;
  /** Số dòng cũ bị thay (cùng ngày chốt / cùng khoảng ngày); TO: số dòng cập nhật. */
  replacedRows: number;
}

export interface ImportDailySetResult {
  snapshotDate: string;
  backfill: boolean;
  batches: ImportedFileResult[];
  /** Chỉ TO: số dòng giữ nguyên vì đã có bản của ngày chốt mới hơn (BR-19a). */
  transferKeptNewerRows: number;
  newSuppliers: number;
  /** Cảnh báo cặp ngoài Plant Items (BR-21a) đã ghi, theo từng file. */
  pairWarnings: number;
  quality: QualityCheckResult;
}

const AUDIT_ACTION = 'import.daily-set';

@Injectable()
export class ImportDailySetService {
  constructor(
    @Inject(DailySetAnalyzer) private readonly analyzer: DailySetAnalyzer,
    @Inject(IMPORT_LOOKUP_REPOSITORY) private readonly lookup: ImportLookupRepository,
    @Inject(IMPORT_UNIT_OF_WORK) private readonly uow: ImportUnitOfWork,
    @Inject(RAW_FILE_STORAGE) private readonly storage: RawFileStorage,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
  ) {}

  async execute(input: ImportDailySetInput): Promise<ImportDailySetResult> {
    const { user } = input;
    requireAllFactoriesScope(user, 'bộ file ngày chốt');

    // Server đọc và kiểm lại, không tin kết quả xem trước (đặc tả 5.3).
    const set = await this.analyzer.analyze(input.files);
    const details = collectErrors(set);
    if (details.length > 0) {
      await this.fail(input, `Bộ file có ${details.length} lỗi, không ghi gì`);
      throw new ValidationError(`Bộ file có ${details.length} lỗi, chưa ghi gì`, details);
    }

    const backfill = await detectBackfill(this.lookup, set.snapshotDate);
    if (backfill && !input.confirmBackfill) {
      await this.fail(input, 'Nạp bù chưa xác nhận (confirmBackfill), không ghi gì');
      throw new ConflictError(backfillMessage(backfill));
    }

    const a = set.analyses;
    const onHand = a.ONHAND!;
    const movement = a.MOVEMENT!;
    const poPending = a.PO_PENDING!;
    const poReceipt = a.POR!;
    const transfer = a.TRANSFER!;
    const snapshotDate = set.snapshotDate!;
    const note = backfill ? backfillNote(backfill) : null;

    // File gốc lưu tạm theo SHA-256 trước transaction (lỗi → dừng, chưa đụng CSDL); SP lỗi thì còn file tạm thừa, vô hại.
    // Commit xong mới đổi tên mỗi file theo BatchID của nó (US-SUP-12).
    for (const type of DAILY_SET_TYPES) {
      const file = set.files[type]!;
      await this.storage.saveTemp(type, a[type]!.checksum, file.content);
    }

    const toWrite = (rows: RowIssue[]): QualityIssueWrite[] =>
      rows.map((w) => ({
        ruleCode: PAIR_NOT_IN_MASTER,
        severity: QUALITY_SEVERITY,
        factoryId: null,
        materialId: null,
        detail: `${[w.sheet, w.row !== undefined ? `dòng ${w.row}` : null].filter(Boolean).join(' ')}: ${w.message}`.slice(0, 1000),
      }));

    const result = await this.uow.run(async (tx: ImportTransaction): Promise<ImportDailySetResult> => {
      const meta = (type: DailySetType, extra: string | null) => {
        const x = a[type]!;
        return {
          batchType: type,
          snapshotDate: x.snapshotDate!,
          cutoffDate: x.cutoffDate,
          periodMonth: null,
          fileName: x.fileName,
          fileChecksum: x.checksum,
          totalRows: x.totalRows,
          validRows: x.validRows,
          importedBy: user.userId,
          notes: joinNotes(extra, note),
        } as const;
      };

      const onHandBatch = await tx.createBatch(meta('ONHAND', onHand.skippedRows > 0 ? `Bỏ qua ${onHand.skippedRows} dòng không phải RAW` : null));
      const onHandCounts = await tx.writeOnHand(onHandBatch, onHand.records);
      const onHandWarn = toWrite(onHand.warnings);
      await tx.writeQualityIssues(onHandBatch, onHandWarn);

      const movementBatch = await tx.createBatch(meta('MOVEMENT', null));
      const movementCounts = await tx.writeMovement(movementBatch, movement.records);
      const movementWarn = toWrite(movement.warnings);
      await tx.writeQualityIssues(movementBatch, movementWarn);

      const poPendingBatch = await tx.createBatch(meta('PO_PENDING', null));
      const poPendingCounts = await tx.writePoPending(poPendingBatch, poPending.records, poPending.newSuppliers);

      const { fromDate, toDate } = poReceipt.range!;
      const poReceiptBatch = await tx.createBatch(meta('POR', fromDate === toDate ? null : `Khoảng ngày ${fromDate} – ${toDate}`));
      const poReceiptCounts = await tx.writePoReceipt(poReceiptBatch, poReceipt.range!, poReceipt.records);

      const transferBatch = await tx.createBatch(meta('TRANSFER', null));
      const transferCounts = await tx.writeTransfer(transferBatch, transfer.records);

      const quality = await runDailySetQualityChecks(tx, {
        snapshotDate,
        onHand,
        movement,
        poPending,
        poReceipt,
        transfer,
        batchIds: { MOVEMENT: movementBatch, PO_PENDING: poPendingBatch, POR: poReceiptBatch, TRANSFER: transferBatch },
        bagKgByMaterial: set.reference.bagKgByMaterial,
      });

      const pairWarnings = onHandWarn.length + movementWarn.length;
      await tx.writeAudit({
        userId: user.userId,
        username: user.username,
        action: AUDIT_ACTION,
        entityType: 'sys_Import_Batch',
        entityKey: snapshotDate,
        result: 'SUCCESS',
        detail: `Bộ 5 file ngày chốt ${snapshotDate}${input.source ? ` [nguồn ${input.source}${input.sourceId ? `:${input.sourceId}` : ''}]` : ''}${backfill ? ' (nạp bù)' : ''}: cảnh báo kiểm chéo ${quality.warnings}, cặp ngoài Plant Items ${pairWarnings}`,
        ipAddress: input.ipAddress,
      });

      const results: ImportedFileResult[] = [
        { batchType: 'ONHAND', batchId: onHandBatch, fileName: onHand.fileName, insertedRows: onHandCounts.insertedRows, replacedRows: onHandCounts.replacedRows },
        { batchType: 'MOVEMENT', batchId: movementBatch, fileName: movement.fileName, insertedRows: movementCounts.insertedRows, replacedRows: movementCounts.replacedRows },
        { batchType: 'PO_PENDING', batchId: poPendingBatch, fileName: poPending.fileName, insertedRows: poPendingCounts.insertedRows, replacedRows: poPendingCounts.replacedRows },
        { batchType: 'POR', batchId: poReceiptBatch, fileName: poReceipt.fileName, insertedRows: poReceiptCounts.insertedRows, replacedRows: poReceiptCounts.replacedRows },
        { batchType: 'TRANSFER', batchId: transferBatch, fileName: transfer.fileName, insertedRows: transferCounts.insertedRows, replacedRows: transferCounts.updatedRows },
      ];
      return {
        snapshotDate,
        backfill: backfill !== null,
        batches: results,
        transferKeptNewerRows: transferCounts.keptNewerRows,
        newSuppliers: poPendingCounts.newSuppliers,
        pairWarnings,
        quality,
      };
    });
    await finalizeRawFiles(
      this.storage,
      result.batches.map((b) => ({ batchType: b.batchType, checksum: a[b.batchType]!.checksum, batchId: b.batchId, fileName: b.fileName, content: set.files[b.batchType]!.content })),
    );
    return result;
  }

  private async fail(input: ImportDailySetInput, detail: string): Promise<void> {
    await this.audit.write({
      userId: input.user.userId,
      username: input.user.username,
      action: AUDIT_ACTION,
      entityType: 'sys_Import_Batch',
      result: 'FAILURE',
      detail: input.source ? `[nguồn ${input.source}${input.sourceId ? `:${input.sourceId}` : ''}] ${detail}` : detail,
      ipAddress: input.ipAddress,
    });
  }
}

/** Lỗi cấp bộ + lỗi từng file, mỗi lỗi kèm tên file (400 liệt kê hết, không ghi gì). */
export function collectErrors(set: DailySetAnalysis): ErrorDetail[] {
  const details: ErrorDetail[] = set.setErrors.map((message) => ({ field: '(bộ file)', message }));
  for (const type of DAILY_SET_TYPES) {
    const x = set.analyses[type];
    if (x) for (const issue of x.errors) details.push(fileIssueToDetail(x.fileName, issue));
  }
  return details;
}

