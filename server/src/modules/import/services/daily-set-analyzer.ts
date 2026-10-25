// Phân tích bộ 5 file của một ngày chốt (F03b), dùng chung cho xem trước và ghi: nhận loại theo tên, kiểm đủ 5 loại,
// đọc + tra mã từng file, kiểm cùng ngày chốt. KHÔNG ghi gì. Chép logic từ PremixTrack-FE DailySetAnalyzer và
// OnHandAnalyzer, MovementAnalyzer, PoPendingAnalyzer, PoReceiptAnalyzer, TransferAnalyzer (domain/ giữ nguyên).
import { Inject, Injectable } from '@nestjs/common';
import { cutoffFromFileName, movementReportDates, parseIsoDate, receiptRangeFromFileName, type DateRange } from '../domain/dates.js';
import { checkDailySetFiles, checkSameSnapshot, DAILY_SET_TYPES, type DailySetType } from '../domain/dailySet.js';
import { resolveMovementRows, type MovementRecord } from '../domain/movement.js';
import { resolveOnHandRows, resolveTransitRows, type SohRecord, type TransitRecord } from '../domain/onHand.js';
import { resolvePoPendingRows, type NewSupplier, type PoPendingRecord } from '../domain/poPending.js';
import { resolvePoReceiptRows, type PoReceiptRecord } from '../domain/poReceipt.js';
import type { RowIssue } from '../domain/rowIssue.js';
import { resolveTransferRows, type TransferRecord } from '../domain/transfer.js';
import {
  IMPORT_FILE_READER,
  IMPORT_LOOKUP_REPOSITORY,
  type ImportFileReader,
  type ImportLookupRepository,
  type ImportReference,
  type PoReceiptFile,
} from '../ports.js';
import type { ImportAnalysis } from './import-analysis.js';

export interface UploadedXlsx {
  fileName: string;
  content: Uint8Array;
}

export interface OnHandAnalysis extends ImportAnalysis {
  records: SohRecord[];
  /** Hàng đi đường theo kho xuất (dòng TRANSIT, không lưu), dùng kiểm chéo TRANSIT_EQ_TO. */
  transit: TransitRecord[];
}
export interface MovementAnalysis extends ImportAnalysis {
  records: MovementRecord[];
}
export interface PoPendingAnalysis extends ImportAnalysis {
  records: PoPendingRecord[];
  newSuppliers: NewSupplier[];
}
export interface PoReceiptAnalysis extends ImportAnalysis {
  range: DateRange | null;
  records: PoReceiptRecord[];
}
export interface TransferAnalysis extends ImportAnalysis {
  records: TransferRecord[];
}

/** Phân tích theo loại; chỉ có khi loại đó có đúng một file. */
export interface DailySetAnalyses {
  ONHAND?: OnHandAnalysis;
  MOVEMENT?: MovementAnalysis;
  PO_PENDING?: PoPendingAnalysis;
  POR?: PoReceiptAnalysis;
  TRANSFER?: TransferAnalysis;
}

export interface DailySetAnalysis {
  snapshotDate: string | null;
  /** Lỗi cấp bộ: thiếu loại, trùng loại, file lạ, lệch ngày chốt. */
  setErrors: string[];
  analyses: DailySetAnalyses;
  /** Loại → file gốc (để lưu file gốc khi ghi). */
  files: Partial<Record<DailySetType, UploadedXlsx>>;
  reference: ImportReference;
  canCommit: boolean;
}

const fileNameError = (message: string): RowIssue => ({ sheet: '(tên file)', message });

function analyzeOnHand(reader: ImportFileReader, file: UploadedXlsx, ref: ImportReference): OnHandAnalysis {
  const errors: RowIssue[] = [];
  const dates = cutoffFromFileName(file.fileName);
  if (!dates) errors.push(fileNameError('Tên file phải có dạng "On Hand (Cut off 06h DDMMYY)" để biết ngày chốt'));
  const parsed = reader.readOnHand(file.content);
  errors.push(...parsed.issues);
  const resolved = resolveOnHandRows(parsed.rows, ref.data);
  errors.push(...resolved.errors);
  return {
    batchType: 'ONHAND',
    fileName: file.fileName,
    checksum: parsed.checksum,
    snapshotDate: dates?.snapshotDate ?? null,
    cutoffDate: dates?.cutoffDate ?? null,
    totalRows: parsed.totalRows,
    validRows: errors.length === 0 ? resolved.records.length : 0,
    skippedRows: parsed.skippedRows,
    errors,
    warnings: resolved.warnings,
    records: resolved.records,
    transit: resolveTransitRows(parsed.transitRows, ref.data),
  };
}

function analyzeMovement(reader: ImportFileReader, file: UploadedXlsx, ref: ImportReference): MovementAnalysis {
  const errors: RowIssue[] = [];
  const dates = movementReportDates(file.fileName);
  if (!dates) errors.push(fileNameError('Tên file phải có dạng "Inventory Movement Report DDMMYY" để biết ngày chốt'));
  const parsed = reader.readMovement(file.content);
  errors.push(...parsed.issues);
  const resolved = resolveMovementRows(parsed.rows, ref.data);
  errors.push(...resolved.errors);
  return {
    batchType: 'MOVEMENT',
    fileName: file.fileName,
    checksum: parsed.checksum,
    snapshotDate: dates?.snapshotDate ?? null,
    cutoffDate: dates?.cutoffDate ?? null,
    totalRows: parsed.totalRows,
    validRows: errors.length === 0 ? resolved.records.length : 0,
    skippedRows: 0,
    errors,
    warnings: resolved.warnings,
    records: resolved.records,
  };
}

function analyzePoPending(reader: ImportFileReader, file: UploadedXlsx, ref: ImportReference): PoPendingAnalysis {
  const errors: RowIssue[] = [];
  const dates = cutoffFromFileName(file.fileName);
  if (!dates) errors.push(fileNameError('Tên file phải có dạng "PO Pending (Cut off 06h DDMMYY)" để biết ngày chốt'));
  const parsed = reader.readPoPending(file.content);
  errors.push(...parsed.issues);
  const resolved = resolvePoPendingRows(parsed.rows, ref.data, ref.supplierCodes);
  errors.push(...resolved.errors);
  return {
    batchType: 'PO_PENDING',
    fileName: file.fileName,
    checksum: parsed.checksum,
    snapshotDate: dates?.snapshotDate ?? null,
    cutoffDate: dates?.cutoffDate ?? null,
    totalRows: parsed.totalRows,
    validRows: errors.length === 0 ? resolved.records.length : 0,
    skippedRows: 0,
    errors,
    warnings: [], // PO Pending không có cảnh báo dòng (bản FE bỏ PO_DOCTYPE_MISMATCH ở TASK-024)
    records: resolved.records,
    newSuppliers: resolved.newSuppliers,
  };
}

function analyzePoReceipt(
  file: UploadedXlsx,
  parsed: PoReceiptFile,
  ref: ImportReference,
  storedDates: ReadonlyMap<string, string>,
): PoReceiptAnalysis {
  const errors: RowIssue[] = [];
  const range = receiptRangeFromFileName(file.fileName);
  if (!range) errors.push(fileNameError('Tên file phải có dạng "PO receipt DDMMYY-DDMMYY" (từ ngày không sau đến ngày) để biết khoảng ngày'));
  errors.push(...parsed.issues);
  const resolved = resolvePoReceiptRows(parsed.rows, ref.data, ref.supplierCodes, range, storedDates);
  errors.push(...resolved.errors);
  return {
    batchType: 'POR',
    fileName: file.fileName,
    checksum: parsed.checksum,
    // Ngày chốt của lần nạp = đến ngày; POR không có ngày cut-off
    snapshotDate: range?.toDate ?? null,
    cutoffDate: null,
    totalRows: parsed.totalRows,
    validRows: errors.length === 0 ? resolved.records.length : 0,
    skippedRows: 0,
    errors,
    warnings: [],
    range,
    records: resolved.records,
  };
}

function analyzeTransfer(reader: ImportFileReader, file: UploadedXlsx, ref: ImportReference, snapshotDateInput: string | null): TransferAnalysis {
  const errors: RowIssue[] = [];
  const snapshotDate = snapshotDateInput === null ? null : parseIsoDate(snapshotDateInput);
  if (snapshotDate === null) {
    errors.push({ sheet: '(ngày chốt)', message: 'Không xác định được ngày chốt của bộ file để gán cho file TO (tên file TO không có ngày)' });
  }
  const parsed = reader.readTransfer(file.content);
  errors.push(...parsed.issues);
  const resolved = resolveTransferRows(parsed.rows, ref.data);
  errors.push(...resolved.errors);
  return {
    batchType: 'TRANSFER',
    fileName: file.fileName,
    checksum: parsed.checksum,
    snapshotDate,
    cutoffDate: null,
    totalRows: parsed.totalRows,
    validRows: errors.length === 0 ? resolved.records.length : 0,
    skippedRows: 0,
    errors,
    warnings: [],
    records: resolved.records,
  };
}

@Injectable()
export class DailySetAnalyzer {
  constructor(
    @Inject(IMPORT_FILE_READER) private readonly reader: ImportFileReader,
    @Inject(IMPORT_LOOKUP_REPOSITORY) private readonly lookup: ImportLookupRepository,
  ) {}

  async analyze(input: UploadedXlsx[]): Promise<DailySetAnalysis> {
    const { byType: files, errors: setErrors } = checkDailySetFiles(input);
    const reference = await this.lookup.loadReference();
    const analyses: DailySetAnalyses = {};

    if (files.ONHAND) analyses.ONHAND = analyzeOnHand(this.reader, files.ONHAND, reference);
    if (files.MOVEMENT) analyses.MOVEMENT = analyzeMovement(this.reader, files.MOVEMENT, reference);
    if (files.PO_PENDING) analyses.PO_PENDING = analyzePoPending(this.reader, files.PO_PENDING, reference);
    if (files.POR) {
      // Phiếu đã lưu ở ngày ngoài khoảng của file → lỗi dòng (Q-024): cần số POR của file để tra.
      const parsed = this.reader.readPoReceipt(files.POR.content);
      const numbers = [...new Set(parsed.rows.map((r) => r.receiptNumber))];
      const stored = numbers.length > 0 ? await this.lookup.storedReceiptDates(numbers) : new Map<string, string>();
      analyses.POR = analyzePoReceipt(files.POR, parsed, reference, stored);
    }

    // Ngày chốt của bộ: ONHAND, MOVEMENT, PO_PENDING (C = D − 1) và POR (ngày cuối khoảng) phải trùng nhau.
    const dates: Partial<Record<DailySetType, string>> = {};
    for (const type of ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR'] as const) {
      const d = analyses[type]?.snapshotDate;
      if (d) dates[type] = d;
    }
    const same = checkSameSnapshot(dates);
    setErrors.push(...same.errors);

    // TO không có ngày trong tên: nhận ngày chốt của bộ
    if (files.TRANSFER) analyses.TRANSFER = analyzeTransfer(this.reader, files.TRANSFER, reference, same.snapshotDate);

    const fileErrors = DAILY_SET_TYPES.some((t) => (analyses[t]?.errors.length ?? 0) > 0);
    return {
      snapshotDate: same.snapshotDate,
      setErrors,
      analyses,
      files,
      reference,
      canCommit: setErrors.length === 0 && !fileErrors,
    };
  }
}
