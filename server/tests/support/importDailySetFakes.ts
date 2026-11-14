// Repository, đơn vị giao dịch giả cho test service và e2e của F03b (không cần CSDL). Dữ liệu ảo (BR-30).
// FakeImportUnitOfWork mô phỏng ĐÚNG ngữ nghĩa transaction: các thao tác ghi lại trong `ops`; `run` thành công → chuyển vào
// `committed`; `run` ném lỗi → `rolledBack` tăng, `committed` không đổi (AC-SUP-04.1: lỗi giữa chừng hoàn tác toàn bộ).
// SP thật (xóa rồi chèn, cập nhật TO, ...) kiểm ở tests/db/importDailySet.db.test.ts.
import type { AuditEntry } from '../../src/common/audit/audit-writer.js';
import type { DateRange } from '../../src/modules/import/domain/dates.js';
import type { ForecastRecord } from '../../src/modules/import/domain/forecast.js';
import type { MovementRecord } from '../../src/modules/import/domain/movement.js';
import type { SohRecord } from '../../src/modules/import/domain/onHand.js';
import type { NewSupplier, PoPendingRecord } from '../../src/modules/import/domain/poPending.js';
import type { PoReceiptRecord } from '../../src/modules/import/domain/poReceipt.js';
import type { PairQty } from '../../src/modules/import/domain/qualityChecks.js';
import type { TransferRecord } from '../../src/modules/import/domain/transfer.js';
import type {
  BatchType,
  ImportBatchFile,
  ImportBatchListFilter,
  ImportBatchListRow,
  ImportBatchRow,
  ImportHistoryRepository,
  ImportIssueListFilter,
  ImportIssueRow,
  ImportLookupRepository,
  ImportReference,
  ImportTransaction,
  ImportUnitOfWork,
  NewImportBatch,
  QualityIssueWrite,
  ReplaceCounts,
} from '../../src/modules/import/ports.js';
import { zzReference } from './dailySetWorkbooks.js';

export class FakeImportLookup implements ImportLookupRepository {
  reference: ImportReference = zzReference();
  /** `receiptKey(số POR, MaterialID)` → ngày nhận đã lưu. */
  stored = new Map<string, string>();
  latest: Partial<Record<BatchType, string>> = {};
  loads = 0;

  async loadReference(): Promise<ImportReference> {
    this.loads += 1;
    return this.reference;
  }

  async storedReceiptDates(numbers: string[]): Promise<Map<string, string>> {
    return new Map([...this.stored].filter(([k]) => numbers.some((n) => k.startsWith(`${n.toUpperCase()}|`))));
  }

  async latestSnapshotDates(): Promise<Partial<Record<BatchType, string>>> {
    return { ...this.latest };
  }
}

export interface Op {
  op: string;
  batchId?: number;
  args?: unknown;
}

export class FakeImportTransaction implements ImportTransaction {
  constructor(private readonly host: FakeImportUnitOfWork) {}
  private ops: Op[] = [];
  readonly staged = this.ops;

  private async step<T>(op: string, result: T, batchId?: number, args?: unknown): Promise<T> {
    if (this.host.failAt === op) throw new Error(`SP ${op} lỗi giữa chừng (giả lập)`);
    this.ops.push({ op, batchId, args: structuredClone(args) });
    return result;
  }

  async createBatch(batch: NewImportBatch): Promise<number> {
    const id = this.host.nextBatchId++;
    return this.step('createBatch', id, id, batch);
  }
  async writeOnHand(batchId: number, rows: SohRecord[]): Promise<ReplaceCounts> {
    return this.step('writeOnHand', { replacedRows: this.host.replaced, insertedRows: rows.length }, batchId, rows);
  }
  async writeMovement(batchId: number, rows: MovementRecord[]): Promise<ReplaceCounts> {
    return this.step('writeMovement', { replacedRows: this.host.replaced, insertedRows: rows.length }, batchId, rows);
  }
  async writePoPending(batchId: number, rows: PoPendingRecord[], newSuppliers: NewSupplier[]) {
    return this.step(
      'writePoPending',
      { replacedRows: this.host.replaced, insertedRows: rows.length, newSuppliers: newSuppliers.length },
      batchId,
      { rows, newSuppliers },
    );
  }
  async writePoReceipt(batchId: number, range: DateRange, rows: PoReceiptRecord[]): Promise<ReplaceCounts> {
    return this.step('writePoReceipt', { replacedRows: this.host.replaced, insertedRows: rows.length }, batchId, { range, rows });
  }
  async writeTransfer(batchId: number, rows: TransferRecord[]) {
    return this.step('writeTransfer', { insertedRows: rows.length, updatedRows: 0, keptNewerRows: 0 }, batchId, rows);
  }
  async writeForecast(batchId: number, week: number | null, rows: ForecastRecord[]): Promise<ReplaceCounts> {
    return this.step('writeForecast', { replacedRows: this.host.replaced, insertedRows: rows.length }, batchId, { week, rows });
  }
  async writeQualityIssues(batchId: number, issues: QualityIssueWrite[]): Promise<number> {
    return this.step('writeQualityIssues', issues.length, batchId, issues);
  }
  async getPreviousMovement(snapshotDate: string) {
    return this.step('getPreviousMovement', this.host.previous, undefined, { snapshotDate });
  }
  async getReceiptsBetween(fromDate: string, toDate: string): Promise<PairQty[]> {
    return this.step('getReceiptsBetween', this.host.receiptsBetween, undefined, { fromDate, toDate });
  }
  async writeAudit(entry: AuditEntry): Promise<void> {
    await this.step('writeAudit', undefined, undefined, entry);
  }
}

export class FakeImportUnitOfWork implements ImportUnitOfWork {
  /** Thao tác đã commit (qua mọi lần `run` thành công). */
  readonly committed: Op[] = [];
  rolledBack = 0;
  runs = 0;
  /** Tên thao tác sẽ ném lỗi (vd 'writePoReceipt'): mô phỏng SP lỗi giữa chừng. */
  failAt: string | null = null;
  nextBatchId = 500;
  /** Số dòng cũ bị thay mà SP "báo" (mọi thao tác xóa-rồi-chèn). */
  replaced = 0;
  /** Kết quả usp_Import_GetPreviousMovement: ngày chốt liền trước và số của ngày đó. */
  previous: { previousDate: string | null; rows: MovementRecord[] } = { previousDate: null, rows: [] };
  receiptsBetween: PairQty[] = [];

  async run<T>(work: (tx: ImportTransaction) => Promise<T>): Promise<T> {
    this.runs += 1;
    const tx = new FakeImportTransaction(this);
    try {
      const result = await work(tx);
      this.committed.push(...tx.staged);
      return result;
    } catch (err) {
      this.rolledBack += 1;
      throw err;
    }
  }

  opsOf(name: string): Op[] {
    return this.committed.filter((o) => o.op === name);
  }
}

export class FakeImportHistory implements ImportHistoryRepository {
  batches: ImportBatchListRow[] = [];
  issues = new Map<number, ImportIssueRow[]>();
  lastBatchFilter: ImportBatchListFilter | null = null;
  lastIssueFilter: ImportIssueListFilter | null = null;

  async listBatches(filter: ImportBatchListFilter) {
    this.lastBatchFilter = filter;
    return { items: this.batches.slice(filter.offset, filter.limit === null ? undefined : filter.offset + filter.limit), totalItems: this.batches.length };
  }

  async listIssues(batchId: number, filter: ImportIssueListFilter) {
    this.lastIssueFilter = filter;
    const batch: ImportBatchRow | null = this.batches.find((b) => b.batchId === batchId) ?? null;
    const all = this.issues.get(batchId) ?? [];
    return { batch, items: all.slice(filter.offset, filter.limit === null ? undefined : filter.offset + filter.limit), totalItems: all.length };
  }

  /** FileChecksum theo BatchID (US-SUP-12); thiếu → null như CSDL chưa chạy bản SP mới. */
  checksums = new Map<number, string>();

  async getBatchFile(batchId: number): Promise<ImportBatchFile | null> {
    const found = this.batches.find((b) => b.batchId === batchId);
    if (!found) return null;
    const { issueCount: _ignored, ...batch } = found;
    return { ...batch, fileChecksum: this.checksums.get(batchId) ?? null };
  }
}

export function batchRow(over: Partial<ImportBatchListRow> = {}): ImportBatchListRow {
  return {
    batchId: 1,
    batchType: 'ONHAND',
    snapshotDate: '2026-10-05',
    cutoffDate: '2026-10-06',
    periodMonth: null,
    fileName: 'On Hand (Cut off 06h 061026).xlsx',
    totalRows: 5,
    validRows: 5,
    errorRows: 0,
    importedByUsername: 'thu.planner',
    importedByName: 'Người dùng thu.planner',
    importedAt: '2026-10-26T01:00:00.000Z',
    notes: null,
    issueCount: 0,
    ...over,
  };
}
