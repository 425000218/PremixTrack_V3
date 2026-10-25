// Kết quả phân tích MỘT file giao dịch hoặc Forecast trước khi ghi; dùng chung cho xem trước và ghi (F03b).
// Chép từ PremixTrack-FE application/ImportAnalysis.ts; bỏ khối "thay đổi so với dữ liệu hiện có" (bản 3 không có
// quyết định thêm NL / cặp khi nạp, BR-21) và giữ khối nạp bù ở mức bộ file (BR-38).
import { ValidationError, type ErrorDetail } from '../../../common/errors.js';
import { issueToDetail } from './master-data-analysis.js';
import type { RowIssue } from '../domain/rowIssue.js';
import type { BatchType, PreviousImport } from '../ports.js';

export interface ImportAnalysis {
  batchType: Exclude<BatchType, 'MASTER'>;
  fileName: string;
  checksum: string;
  snapshotDate: string | null;
  cutoffDate: string | null;
  /** Số dòng dữ liệu đọc được. */
  totalRows: number;
  /** Số dòng sẽ được ghi (0 khi file còn lỗi: cả file bị từ chối). */
  validRows: number;
  /** Số dòng bỏ qua có chủ đích (TRANSIT của On Hand). */
  skippedRows: number;
  errors: RowIssue[];
  warnings: RowIssue[];
}

/** Bản xem trước của một file (một phần tử của /imports/daily-set/preview, phản hồi /imports/forecast/preview). */
export interface ImportPreview {
  batchType: Exclude<BatchType, 'MASTER'>;
  fileName: string;
  snapshotDate: string | null;
  cutoffDate: string | null;
  /** Ngày 1 của tháng nhu cầu (chỉ FORECAST). */
  periodMonth?: string | null;
  totalRows: number;
  validRows: number;
  skippedRows: number;
  errorRows: number;
  errors: RowIssue[];
  warnings: RowIssue[];
  canCommit: boolean;
  /** File có cùng nội dung đã nạp trước đó (chỉ để báo, vẫn nạp lại được). */
  alreadyImported: PreviousImport | null;
}

/** Số dòng lỗi khác nhau (một dòng có thể có nhiều lỗi; lỗi cấp file không tính dòng). */
const countErrorRows = (errors: RowIssue[]) => new Set(errors.filter((e) => e.row !== undefined).map((e) => `${e.sheet}|${e.row}`)).size;

/** Chỉ trả các trường của bản xem trước; không trả dữ liệu nội bộ (records) hay checksum. */
export function toPreview(analysis: ImportAnalysis, alreadyImported: PreviousImport | null, periodMonth?: string | null): ImportPreview {
  return {
    batchType: analysis.batchType,
    fileName: analysis.fileName,
    snapshotDate: analysis.snapshotDate,
    cutoffDate: analysis.cutoffDate,
    ...(periodMonth !== undefined ? { periodMonth } : {}),
    totalRows: analysis.totalRows,
    validRows: analysis.validRows,
    skippedRows: analysis.skippedRows,
    errorRows: countErrorRows(analysis.errors),
    errors: analysis.errors,
    warnings: analysis.warnings,
    canCommit: analysis.errors.length === 0,
    alreadyImported,
  };
}

/** "Tên file · Sheet · dòng 4 · cột" — vị trí lỗi đọc được trong thông báo 400. */
export function fileIssueToDetail(fileName: string, issue: RowIssue): ErrorDetail {
  const d = issueToDetail(issue);
  return { field: `${fileName} · ${d.field}`, message: d.message };
}

/** Có lỗi → 400 liệt kê từng lỗi, không ghi gì (cả file bị từ chối, như FE). */
export function assertFileHasNoErrors(analysis: ImportAnalysis): void {
  if (analysis.errors.length > 0) {
    throw new ValidationError(
      `File ${analysis.fileName} có ${analysis.errors.length} lỗi, chưa ghi gì`,
      analysis.errors.map((e) => issueToDetail(e)),
    );
  }
}
