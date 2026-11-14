// Lớp 3: lịch sử nạp qua usp_Import_ListBatches và usp_Import_ListIssues (GV-03), tham số khai kiểu. Không quy tắc nghiệp vụ;
// chỉ đổi cột SQL sang tên trường của API, ngày DATE sang YYYY-MM-DD, thời điểm sang ISO UTC.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type {
  BatchType,
  ImportBatchListFilter,
  ImportBatchFile,
  ImportBatchListRow,
  ImportBatchRow,
  ImportHistoryRepository,
  ImportIssueListFilter,
  ImportIssueRow,
} from '../ports.js';
import { dateOnly, instant } from './tvp.js';

interface BatchRow {
  BatchID: number;
  BatchType: BatchType;
  SnapshotDate: Date | string;
  CutoffDate: Date | string | null;
  PeriodMonth: Date | string | null;
  FileName: string;
  TotalRows: number;
  ValidRows: number;
  ErrorRows: number;
  ImportedByUsername: string;
  ImportedByName: string;
  ImportedAt: Date | string;
  Notes: string | null;
  IssueCount?: number;
  /** Chỉ có ở usp_Import_ListIssues từ 14/11/2026 (US-SUP-12); CSDL chưa chạy bản SP mới → undefined. */
  FileChecksum?: string | null;
}

interface IssueRow {
  IssueID: number | string;
  RuleCode: string;
  Severity: string;
  FactoryID: number | null;
  FactoryCode: string | null;
  MaterialID: number | null;
  MaterialCode: string | null;
  MaterialName: string | null;
  Detail: string | null;
}

export function toBatchRow(r: BatchRow): ImportBatchRow {
  return {
    batchId: Number(r.BatchID),
    batchType: r.BatchType,
    snapshotDate: dateOnly(r.SnapshotDate) ?? '',
    cutoffDate: dateOnly(r.CutoffDate),
    periodMonth: dateOnly(r.PeriodMonth),
    fileName: r.FileName,
    totalRows: Number(r.TotalRows),
    validRows: Number(r.ValidRows),
    errorRows: Number(r.ErrorRows),
    importedByUsername: r.ImportedByUsername,
    importedByName: r.ImportedByName,
    importedAt: instant(r.ImportedAt),
    notes: r.Notes,
  };
}

export function toIssueRow(r: IssueRow): ImportIssueRow {
  return {
    issueId: Number(r.IssueID),
    ruleCode: r.RuleCode,
    severity: r.Severity,
    factoryId: r.FactoryID === null ? null : Number(r.FactoryID),
    factoryCode: r.FactoryCode,
    materialId: r.MaterialID === null ? null : Number(r.MaterialID),
    materialCode: r.MaterialCode,
    materialName: r.MaterialName,
    detail: r.Detail,
  };
}

@Injectable()
export class SqlImportHistoryRepository implements ImportHistoryRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async listBatches(filter: ImportBatchListFilter) {
    const params: ProcParams = {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      BatchType: { type: sql.NVarChar(12), value: filter.batchType ?? null },
      SnapshotFrom: { type: sql.Date, value: filter.snapshotFrom ?? null },
      SnapshotTo: { type: sql.Date, value: filter.snapshotTo ?? null },
      ImportedBy: { type: sql.NVarChar(50), value: filter.importedBy ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    };
    const [head, rows] = await this.procedures.queryMulti('usp_Import_ListBatches', params);
    return {
      items: ((rows ?? []) as unknown as BatchRow[]).map((r): ImportBatchListRow => ({ ...toBatchRow(r), issueCount: Number(r.IssueCount ?? 0) })),
      totalItems: Number((head?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  /** Đầu lần nạp + FileChecksum: gọi usp_Import_ListIssues lấy tập (1), một dòng cảnh báo (FETCH phải > 0) bỏ đi. */
  async getBatchFile(batchId: number): Promise<ImportBatchFile | null> {
    const [batch] = await this.procedures.queryMulti('usp_Import_ListIssues', {
      BatchID: { type: sql.Int, value: batchId },
      Search: { type: sql.NVarChar(100), value: null },
      RuleCode: { type: sql.NVarChar(30), value: null },
      SortColumn: { type: sql.NVarChar(20), value: 'issueId' },
      SortDesc: { type: sql.Bit, value: false },
      Offset: { type: sql.Int, value: 0 },
      Limit: { type: sql.Int, value: 1 },
    });
    const head = batch?.[0] as unknown as BatchRow | undefined;
    return head ? { ...toBatchRow(head), fileChecksum: head.FileChecksum ?? null } : null;
  }

  async listIssues(batchId: number, filter: ImportIssueListFilter) {
    const params: ProcParams = {
      BatchID: { type: sql.Int, value: batchId },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      RuleCode: { type: sql.NVarChar(30), value: filter.ruleCode ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    };
    const [batch, total, rows] = await this.procedures.queryMulti('usp_Import_ListIssues', params);
    const head = batch?.[0] as unknown as BatchRow | undefined;
    return {
      batch: head ? toBatchRow(head) : null,
      items: ((rows ?? []) as unknown as IssueRow[]).map(toIssueRow),
      totalItems: Number((total?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }
}
