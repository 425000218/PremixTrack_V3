// Interface lớp Repository của module F03 Nạp dữ liệu (Controller → Service ← Repository, đặc tả E.0).
// Bước 4: nạp Master Data (plan TASK-B04). Bước 5 thêm bộ 5 file ngày chốt, Forecast, lịch sử nạp.
import type { AuditEntry } from '../../common/audit/audit-writer.js';
import type { AuditActor } from '../auth/ports.js';
import type { DateRange } from './domain/dates.js';
import type { ForecastRecord, ForecastRow } from './domain/forecast.js';
import type { MasterData } from './domain/masterData.js';
import type { MovementRecord, MovementRow } from './domain/movement.js';
import type { OnHandRow, SohRecord, TransitRow } from './domain/onHand.js';
import type { NewSupplier, PoPendingRecord, PoPendingRow } from './domain/poPending.js';
import type { PoReceiptRecord, PoReceiptRow } from './domain/poReceipt.js';
import type { PairQty } from './domain/qualityChecks.js';
import type { ReferenceData } from './domain/referenceData.js';
import type { RowIssue } from './domain/rowIssue.js';
import type { TransferRecord, TransferRow } from './domain/transfer.js';

/** Loại lần nạp (CHECK CK_Batch_Type của sys_Import_Batch). */
export const BATCH_TYPES = ['MASTER', 'ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] as const;
export type BatchType = (typeof BATCH_TYPES)[number];

/** File Master đã đọc: dữ liệu 4 sheet, lỗi cấp sheet / ô (parser), số dòng, SHA-256 của file gốc. */
export interface MasterDataFile {
  data: MasterData;
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}

export interface MasterDataFileReader {
  /** Không ném lỗi với file hỏng: trả issues (vd "Không đọc được file Excel"). */
  read(content: Uint8Array): MasterDataFile;
}

export const MASTER_DATA_FILE_READER = Symbol('MasterDataFileReader');

/** Lần nạp trước có cùng nội dung file (báo ở bản xem trước, F10). */
export interface PreviousImport {
  batchId: number;
  /** ISO 8601 UTC. */
  importedAt: string;
}

export interface ImportBatchLookup {
  /** usp_Import_FindByChecksum. */
  findByChecksum(batchType: BatchType, checksum: string): Promise<PreviousImport | null>;
}

export const IMPORT_BATCH_LOOKUP = Symbol('ImportBatchLookup');

/** Một dòng sheet Vendors sau khi Service suy SupplierType từ Group (domain supplierTypeFromGroup). */
export interface MasterVendorRow {
  supplierCode: string;
  supplierName: string;
  vendorGroup: string;
  country: string | null;
  supplierType: 'LOCAL' | 'IMPORT';
}

/** Dữ liệu ghi xuống usp_Import_MasterData: đã kiểm, đã làm tròn Bao (kg), không còn số dòng Excel. */
export interface MasterDataWrite {
  plants: { factoryCode: string; warehouseCode: string; factoryName: string | null; region: string; plantType: string | null }[];
  items: {
    materialCode: string;
    materialName: string;
    category: string;
    materialGroup: string;
    packingSpec: string | null;
    bagKg: number | null;
    itemType: string | null;
  }[];
  plantItems: { warehouseCode: string; materialCode: string }[];
  vendors: MasterVendorRow[];
}

export interface MasterImportBatchInfo {
  importDate: string;
  fileName: string;
  fileChecksum: string;
  totalRows: number;
  actorUserId: number;
  actorUsername: string;
  ipAddress: string | null;
}

export const MASTER_ENTITIES = ['factories', 'materials', 'suppliers', 'factoryMaterials'] as const;
export type MasterEntity = (typeof MASTER_ENTITIES)[number];

/** Số đếm thô SP trả cho một bảng (G3: "không đổi" do Service tính). */
export interface MasterEntityCounts {
  inFile: number;
  inserted: number;
  /** Gồm cả dòng chỉ được bật lại (IsActive 0 → 1). */
  updated: number;
  reactivated: number;
  deactivated: number;
}

export interface MasterDataImportRepository {
  /** usp_Import_MasterData: một transaction gồm lần nạp, 4 bảng, BR-31a, nhật ký. */
  importMasterData(
    data: MasterDataWrite,
    batch: MasterImportBatchInfo,
  ): Promise<{ batchId: number; counts: Record<MasterEntity, MasterEntityCounts> }>;
}

export const MASTER_DATA_IMPORT_REPOSITORY = Symbol('MasterDataImportRepository');

/** Chỗ tìm file gốc của một lần nạp (US-SUP-12): dữ liệu lấy từ sys_Import_Batch, không nhận đường dẫn từ client. */
export interface StoredFileRef {
  batchType: BatchType;
  batchId: number;
  fileName: string;
  /** SHA-256 của file (null khi SP chưa trả cột này): tìm file tạm hoặc file cũ đặt tên theo checksum. */
  fileChecksum: string | null;
}

export interface RawFileStorage {
  /** Trước khi gọi SP: lưu tạm <BatchType>/_tmp/<SHA-256>.xlsx; đã có file cùng tên thì bỏ qua. Lỗi → dừng lần nạp. */
  saveTemp(batchType: BatchType, checksum: string, content: Uint8Array): Promise<void>;
  /** Sau khi SP trả BatchID: chuyển file tạm sang <BatchType>/<BatchID>_<tên đã làm sạch>; trả đường dẫn tương đối. */
  finalize(batchType: BatchType, checksum: string, batchId: number, fileName: string, content: Uint8Array): Promise<string>;
  /** Nội dung file của lần nạp (tên mới → file tạm → tên SHA-256 cũ); null = không còn trên đĩa. */
  read(ref: StoredFileRef): Promise<Uint8Array | null>;
}

export const RAW_FILE_STORAGE = Symbol('RawFileStorage');

// ---------------------------------------------------------------------------------------------------------------------
// Bước 5 (F03b): bộ 5 file ngày chốt, Forecast, lịch sử nạp. Plan: docs/modules/M03-import.md.
// ---------------------------------------------------------------------------------------------------------------------

/** 5 loại file của một ngày chốt (domain/dailySet.ts DailySetType) và Forecast. */
export type DatedBatchType = 'ONHAND' | 'MOVEMENT' | 'PO_PENDING' | 'POR' | 'TRANSFER';

/** Kết quả đọc một file giao dịch hoặc Forecast: dòng thô, lỗi cấp file / ô, số dòng, SHA-256 của file gốc. */
export interface OnHandFile {
  rows: OnHandRow[];
  transitRows: TransitRow[];
  issues: RowIssue[];
  totalRows: number;
  skippedRows: number;
  checksum: string;
}
export interface MovementFile {
  rows: MovementRow[];
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}
export interface PoPendingFile {
  rows: PoPendingRow[];
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}
export interface PoReceiptFile {
  rows: PoReceiptRow[];
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}
export interface TransferFile {
  rows: TransferRow[];
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}
export interface ForecastFile {
  sheet: string;
  rows: ForecastRow[];
  issues: RowIssue[];
  /** Số ô có số liệu (đơn vị của totalRows, validRows). */
  totalRows: number;
  materialRows: number;
  checksum: string;
}

/** Đọc 6 loại file Excel. Không ném lỗi với file hỏng: trả issues (vd "Không đọc được file Excel"). */
export interface ImportFileReader {
  readOnHand(content: Uint8Array): OnHandFile;
  readMovement(content: Uint8Array): MovementFile;
  readPoPending(content: Uint8Array): PoPendingFile;
  readPoReceipt(content: Uint8Array): PoReceiptFile;
  readTransfer(content: Uint8Array): TransferFile;
  readForecast(content: Uint8Array): ForecastFile;
}

export const IMPORT_FILE_READER = Symbol('ImportFileReader');

/** Mã tra cứu để kiểm dòng (usp_Import_GetReference): domain ReferenceData + mã NCC + kg mỗi bao. */
export interface ImportReference {
  data: ReferenceData;
  /** Mã NCC đã có (viết hoa). */
  supplierCodes: Set<string>;
  /** MaterialID → kg mỗi bao, chỉ NL có Bao (kg). */
  bagKgByMaterial: Map<number, number>;
}

/** Đọc ngoài transaction, ở bước phân tích (xem trước và trước khi ghi). */
export interface ImportLookupRepository {
  /** usp_Import_GetReference. */
  loadReference(): Promise<ImportReference>;
  /** usp_Import_LookupReceipts: `receiptKey(số POR, MaterialID)` → ngày nhận đã lưu, chỉ các số POR trong danh sách. */
  storedReceiptDates(receiptNumbers: string[]): Promise<Map<string, string>>;
  /** usp_Import_GetLatest: ngày chốt mới nhất đã nạp theo từng loại; loại chưa nạp không có khóa (BR-38). */
  latestSnapshotDates(): Promise<Partial<Record<BatchType, string>>>;
}

export const IMPORT_LOOKUP_REPOSITORY = Symbol('ImportLookupRepository');

/** Thông tin một lần nạp (usp_Import_CreateBatch). */
export interface NewImportBatch {
  batchType: Exclude<BatchType, 'MASTER'>;
  /** Ngày chốt C (bộ 5 file) hoặc ngày lập (Forecast), YYYY-MM-DD. */
  snapshotDate: string;
  cutoffDate: string | null;
  /** Ngày 1 của tháng nhu cầu; chỉ FORECAST. */
  periodMonth: string | null;
  fileName: string;
  fileChecksum: string;
  totalRows: number;
  validRows: number;
  importedBy: number;
  notes: string | null;
}

/** Số đếm thô của SP ghi theo "xóa rồi chèn". */
export interface ReplaceCounts {
  replacedRows: number;
  insertedRows: number;
}

/** Cảnh báo chất lượng ghi xuống usp_Import_WriteQualityIssues (Q-004 chưa chốt: severity luôn WARNING). */
export interface QualityIssueWrite {
  ruleCode: string;
  severity: 'INFO' | 'WARNING' | 'ERROR';
  factoryId: number | null;
  materialId: number | null;
  detail: string;
}

/** Mọi thao tác ghi, đọc trong MỘT transaction của lần nạp (lỗi ở bất kỳ bước nào → hoàn tác toàn bộ). */
export interface ImportTransaction {
  createBatch(batch: NewImportBatch): Promise<number>;
  writeOnHand(batchId: number, rows: SohRecord[]): Promise<ReplaceCounts>;
  writeMovement(batchId: number, rows: MovementRecord[]): Promise<ReplaceCounts>;
  writePoPending(batchId: number, rows: PoPendingRecord[], newSuppliers: NewSupplier[]): Promise<ReplaceCounts & { newSuppliers: number }>;
  writePoReceipt(batchId: number, range: DateRange, rows: PoReceiptRecord[]): Promise<ReplaceCounts>;
  writeTransfer(batchId: number, rows: TransferRecord[]): Promise<{ insertedRows: number; updatedRows: number; keptNewerRows: number }>;
  writeForecast(batchId: number, week: number | null, rows: ForecastRecord[]): Promise<ReplaceCounts>;
  writeQualityIssues(batchId: number, issues: QualityIssueWrite[]): Promise<number>;
  /** usp_Import_GetPreviousMovement: ngày chốt Movement liền trước và số của ngày đó. */
  getPreviousMovement(snapshotDate: string): Promise<{ previousDate: string | null; rows: MovementRecord[] }>;
  /** usp_Import_GetReceiptsBetween: phiếu nhận có ngày nhận trong khoảng (thấy cả phiếu vừa ghi). */
  getReceiptsBetween(fromDate: string, toDate: string): Promise<PairQty[]>;
  /** Nhật ký thao tác (usp_Audit_Write) trong cùng transaction với dữ liệu. */
  writeAudit(entry: AuditEntry): Promise<void>;
}

export interface ImportUnitOfWork {
  run<T>(work: (tx: ImportTransaction) => Promise<T>): Promise<T>;
}

export const IMPORT_UNIT_OF_WORK = Symbol('ImportUnitOfWork');

/** Một lần nạp trong lịch sử (usp_Import_ListBatches, usp_Import_ListIssues). */
export interface ImportBatchRow {
  batchId: number;
  batchType: BatchType;
  snapshotDate: string;
  cutoffDate: string | null;
  periodMonth: string | null;
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  importedByUsername: string;
  importedByName: string;
  /** ISO 8601 UTC. */
  importedAt: string;
  notes: string | null;
}

export interface ImportBatchListRow extends ImportBatchRow {
  issueCount: number;
}

export interface ImportIssueRow {
  issueId: number;
  ruleCode: string;
  severity: string;
  factoryId: number | null;
  factoryCode: string | null;
  materialId: number | null;
  materialCode: string | null;
  materialName: string | null;
  detail: string | null;
}

export const IMPORT_BATCH_SORT_COLUMNS = [
  'batchId',
  'batchType',
  'snapshotDate',
  'fileName',
  'totalRows',
  'validRows',
  'errorRows',
  'importedBy',
  'importedAt',
  'issueCount',
] as const;
export type ImportBatchSortColumn = (typeof IMPORT_BATCH_SORT_COLUMNS)[number];

export const IMPORT_ISSUE_SORT_COLUMNS = ['issueId', 'ruleCode', 'severity', 'factoryCode', 'materialCode'] as const;
export type ImportIssueSortColumn = (typeof IMPORT_ISSUE_SORT_COLUMNS)[number];

export interface ImportBatchListFilter {
  search?: string;
  batchType?: BatchType;
  snapshotFrom?: string;
  snapshotTo?: string;
  importedBy?: string;
  sort: ImportBatchSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = lấy tất cả. */
  limit: number | null;
}

export interface ImportIssueListFilter {
  search?: string;
  ruleCode?: string;
  sort: ImportIssueSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  limit: number | null;
}

export interface ImportHistoryRepository {
  listBatches(filter: ImportBatchListFilter): Promise<{ items: ImportBatchListRow[]; totalItems: number }>;
  /** batch = null khi không có lần nạp với id này (→ 404). */
  listIssues(batchId: number, filter: ImportIssueListFilter): Promise<{ batch: ImportBatchRow | null; items: ImportIssueRow[]; totalItems: number }>;
  /** Đầu lần nạp kèm FileChecksum (usp_Import_ListIssues, tập kết quả 1); null khi không có lần nạp (→ 404). US-SUP-12. */
  getBatchFile(batchId: number): Promise<ImportBatchFile | null>;
}

export interface ImportBatchFile extends ImportBatchRow {
  /** null khi SP trên CSDL chưa có cột FileChecksum (bản trước 1.3.6): chỉ tìm được file theo tên mới. */
  fileChecksum: string | null;
}

/** Một sheet của file đã nạp, đọc thô (US-SUP-12): ô là giá trị đã tính (không công thức), ô rỗng = null. */
export type SheetCell = string | number | boolean | null;

export interface WorkbookContent {
  sheets: string[];
  /** Sheet đang đọc; null khi file không có sheet. */
  activeSheet: string | null;
  /** Số dòng Excel của rows[0] (vùng dữ liệu của sheet có thể không bắt đầu ở dòng 1). */
  firstRow: number;
  /** Mọi dòng của vùng dữ liệu, theo thứ tự trong file; rows[i] là dòng Excel firstRow + i. */
  rows: SheetCell[][];
}

export interface WorkbookContentReader {
  /** Đọc một sheet (không có / không khớp tên → sheet đầu). null = không đọc được file Excel. */
  readSheet(content: Uint8Array, sheet?: string): WorkbookContent | null;
}

export const WORKBOOK_CONTENT_READER = Symbol('WorkbookContentReader');

export const IMPORT_HISTORY_REPOSITORY = Symbol('ImportHistoryRepository');

// ── TASK-du-bao-chot PR-B: file chốt dự báo (US-SUP-11; BR-55 → BR-57). Gọi usp_Forecast_ListVersions / ListSelections / SelectFinal.

export const FORECAST_VERSION_SORT_COLUMNS = ['periodMonth', 'factoryCode', 'versionDate', 'importedAt', 'fileName', 'pairCount', 'totalKg'] as const;
export type ForecastVersionSortColumn = (typeof FORECAST_VERSION_SORT_COLUMNS)[number];

/** Một version dự báo của một nhà máy trong một tháng (dữ liệu thô của SP; nhãn "đang dùng" do domain tính). */
export interface ForecastVersionRow {
  /** Ngày 1 của tháng nhu cầu, YYYY-MM-DD. */
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  /** Ngày bản (ngày lập file), YYYY-MM-DD. */
  versionDate: string;
  forecastWeek: number | null;
  /** Lần nạp mới nhất đã ghi dòng của version-nhà máy này (BR-56). */
  batchId: number;
  fileName: string;
  importedAt: string;
  importedByUsername: string;
  importedByName: string;
  pairCount: number;
  totalKg: number;
}

export interface ForecastVersionFilter {
  /** Ngày 1 của tháng; bỏ trống = mọi tháng. */
  periodMonth?: string;
  factoryId?: number;
  search?: string;
  sort: ForecastVersionSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = lấy tất cả. */
  limit: number | null;
}

/** Một dòng lịch sử chọn file chốt (chỉ thêm dòng, BR-57). versionDate null = "về mặc định". */
export interface ForecastSelectionRow {
  selectionId: number;
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  versionDate: string | null;
  effectiveDate: string;
  reason: string | null;
  selectedByUsername: string;
  selectedByName: string;
  selectedAt: string;
}

export interface NewForecastSelection {
  periodMonth: string;
  factoryId: number;
  /** null = về mặc định. */
  versionDate: string | null;
  effectiveDate: string;
  reason: string | null;
}

export interface ForecastVersionRepository {
  /** usp_Forecast_ListVersions (lọc, tìm, sắp xếp, phân trang ở SP). */
  listVersions(filter: ForecastVersionFilter): Promise<{ items: ForecastVersionRow[]; totalItems: number }>;
  /** usp_Forecast_ListSelections: mới nhất trước (ngày hiệu lực, rồi SelectionID) trong từng (tháng, nhà máy). */
  listSelections(filter: { periodMonth?: string; factoryId?: number }): Promise<ForecastSelectionRow[]>;
  /** usp_Position_ListSnapshotDates: ngày chốt mới nhất đã nạp On Hand; null = chưa nạp ngày nào. */
  latestSnapshotDate(): Promise<string | null>;
  /** usp_Forecast_SelectFinal: thêm MỘT dòng chọn + nhật ký trong một transaction; trả SelectionID. 404 (50404) khi không có nhà máy / version. */
  selectFinal(selection: NewForecastSelection, actor: AuditActor): Promise<number>;
  /** usp_Forecast_PreviewReplace (chỉ đọc): số dòng đang có của version (tháng, ngày lập), theo nhà máy; nhà máy chưa có dòng không có mặt (Q-077). */
  previewReplace(periodMonth: string, versionDate: string): Promise<{ factoryId: number; factoryCode: string; existingRows: number }[]>;
}

export const FORECAST_VERSION_REPOSITORY = Symbol('ForecastVersionRepository');

/** B3 (AC-SUP-04.8 → .12): ERP giả lập MOCK_SV. Chỉ biết ngày và loại; địa chỉ, khóa nằm trong cấu hình của lớp hạ tầng. */
export interface ErpExportPort {
  /** Mô tả nguồn (không có khóa): id, nhãn, địa chỉ gốc (chỉ để đưa vào chi tiết kết nối cho người có quyền), host:cổng. */
  describe(): { id: string; label: string; baseUrl: string | null; host: string | null; zeroTrust: boolean };
  isConfigured(): boolean;
  /** host:cổng của ERP để hiện ở giao diện; null = chưa cấu hình. */
  hostLabel(): string | null;
  health(): Promise<boolean>;
  list(date: string, trace?: import('./domain/erpExports.js').ErpCallRecord[]): Promise<import('./domain/erpExports.js').ErpExportEntry[]>;
  /** Tải một file; ném lỗi 413/502/504 theo AC-SUP-04.12; đã đối chiếu SHA-256 với `expected`. */
  download(date: string, type: string, expected: { size: number; sha256: string }, trace?: import('./domain/erpExports.js').ErpCallRecord[]): Promise<Uint8Array>;
}

/** Các nguồn ERP đã cấu hình (B3b): nguồn đầu là mặc định. `find` trả null khi id không thuộc danh sách (client không chỉ định được nguồn ngoài danh sách). */
export interface ErpSourcesPort {
  all(): ErpExportPort[];
  defaultId(): string | null;
  find(id: string): ErpExportPort | null;
}

export const ERP_EXPORT_CLIENT = Symbol('ErpSourcesPort');

/** B2 (AC-SUP-04.16 → .22): thư mục ngày `<ddmmyy>` dưới IMPORT_RAW_DIR ở máy chủ. Chỉ đọc; client không chỉ định đường dẫn. */
export interface DailyFolderFile {
  type: import('./domain/dailySet.js').DailySetType;
  fileName: string;
  size: number;
  sha256: string;
  content: Uint8Array;
}

export interface DailyFolderIgnored {
  name: string;
  reason: import('./domain/dailyFolder.js').FolderIgnoreReason;
}

export interface DailyFolderContent {
  files: DailyFolderFile[];
  ignored: DailyFolderIgnored[];
}

export interface DailyFolderPort {
  /** Thư mục ngày hợp lệ (tên `ddmmyy` đúng lịch), mới nhất trước, tối đa 60; kèm số file nhận diện được. 503 khi gốc không đọc được. */
  listDates(): Promise<{ date: string; folder: string; fileCount: number }[]>;
  /** Đọc thư mục của một ngày (YYYY-MM-DD). 404 khi chưa có; 503 khi không đọc được. */
  read(date: string): Promise<DailyFolderContent>;
}

export const DAILY_FOLDER = Symbol('DailyFolderPort');
