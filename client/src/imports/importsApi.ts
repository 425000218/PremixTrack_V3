// Gọi API nạp dữ liệu (F03). Trình duyệt chỉ gửi file (multipart), không đọc Excel (DEC-05): mọi kiểm tra ở server.
import { apiDownload, apiGet, apiRequest, type ApiSuccess } from '../api/client';
import { downloadBlob } from '../delivery-plans/downloadBlob';

export interface RowIssue {
  sheet: string;
  row?: number;
  column?: string;
  message: string;
}

export interface MasterDataPreview {
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  sheetRows: { plants: number; items: number; plantItems: number; vendors: number };
  errors: RowIssue[];
  canCommit: boolean;
  alreadyImported: { batchId: number; importedAt: string } | null;
}

export interface MasterEntityResult {
  inFile: number;
  inserted: number;
  updated: number;
  unchanged: number;
  reactivated: number;
  deactivated: number;
}

export interface ImportMasterDataResult {
  batchId: number;
  importDate: string;
  totalRows: number;
  counts: Record<'factories' | 'materials' | 'suppliers' | 'factoryMaterials', MasterEntityResult>;
}

export type DatedBatchType = 'ONHAND' | 'MOVEMENT' | 'PO_PENDING' | 'POR' | 'TRANSFER';
export type BatchType = 'MASTER' | DatedBatchType | 'FORECAST';
export const BATCH_TYPES: BatchType[] = ['MASTER', 'ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'];

/** Bản xem trước của một file giao dịch hoặc Forecast (server không trả records hay checksum). */
export interface FilePreview {
  batchType: DatedBatchType | 'FORECAST';
  fileName: string;
  snapshotDate: string | null;
  cutoffDate: string | null;
  periodMonth?: string | null;
  totalRows: number;
  validRows: number;
  skippedRows: number;
  errorRows: number;
  errors: RowIssue[];
  warnings: RowIssue[];
  canCommit: boolean;
  alreadyImported: { batchId: number; importedAt: string } | null;
}

export interface Backfill {
  latestSnapshotDate: string;
  snapshotDate: string;
}

export interface DailySetPreview {
  snapshotDate: string | null;
  setErrors: { message: string }[];
  files: FilePreview[];
  canCommit: boolean;
  backfill: Backfill | null;
}

export interface ImportedFile {
  batchType: DatedBatchType;
  batchId: number;
  fileName: string;
  insertedRows: number;
  replacedRows: number;
}

export interface ImportDailySetResult {
  snapshotDate: string;
  backfill: boolean;
  batches: ImportedFile[];
  transferKeptNewerRows: number;
  newSuppliers: number;
  pairWarnings: number;
  quality: { warnings: number; byRule: Record<string, number>; skipped: string[] };
}

export interface ForecastPreview extends FilePreview {
  week: number | null;
  /** Nhà máy có trong file và số dòng hiện có sẽ bị thay của từng nhà máy (rỗng khi file còn lỗi). */
  factories: { factoryId: number; factoryCode: string; replacedRows: number }[];
}

export interface ImportForecastResult {
  batchId: number;
  periodMonth: string;
  versionDate: string;
  week: number;
  replacedRows: number;
  insertedRows: number;
  warnings: number;
}

export interface ImportBatch {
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
  importedAt: string;
  notes: string | null;
  issueCount: number;
}

export interface ImportIssue {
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

export interface ImportBatchDetail {
  batch: Omit<ImportBatch, 'issueCount'>;
  issues: ImportIssue[];
}

function formOf(file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  return form;
}

function setFormOf(files: File[], fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const f of files) form.append('files', f);
  return form;
}

export async function previewMasterData(file: File): Promise<MasterDataPreview> {
  return (await apiRequest<MasterDataPreview>('POST', '/imports/master-data/preview', { body: formOf(file) })).data;
}

/** Gửi lại đúng file đã xem trước; server đọc, kiểm lại từ đầu (không dùng kết quả xem trước). */
export async function importMasterData(file: File): Promise<ImportMasterDataResult> {
  return (await apiRequest<ImportMasterDataResult>('POST', '/imports/master-data', { body: formOf(file) })).data;
}

export async function previewDailySet(files: File[]): Promise<DailySetPreview> {
  return (await apiRequest<DailySetPreview>('POST', '/imports/daily-set/preview', { body: setFormOf(files) })).data;
}

/** Gửi lại đủ 5 file; `confirmBackfill` chỉ đặt true khi người dùng đã xác nhận nạp bù (BR-38). */
export async function importDailySet(files: File[], confirmBackfill: boolean): Promise<ImportDailySetResult> {
  const form = setFormOf(files, confirmBackfill ? { confirmBackfill: 'true' } : {});
  return (await apiRequest<ImportDailySetResult>('POST', '/imports/daily-set', { body: form })).data;
}

/** Một nguồn ERP trong danh sách cấu hình (B3b): chỉ mã, nhãn, host:cổng, có trả lời không; không URL đầy đủ, không khóa. */
export interface ErpSourceStatus {
  id: string;
  label: string;
  host: string | null;
  reachable: boolean;
}

/** B3: trạng thái kết nối ERP giả lập; nguồn đầu danh sách là mặc định. */
export interface ErpStatus {
  configured: boolean;
  defaultSourceId: string | null;
  sources: ErpSourceStatus[];
}

export interface ErpFile {
  type: string;
  fileName: string;
  size: number;
  sha256: string;
}

/** Một lời gọi tới ERP (chi tiết kết nối, AC-SUP-04.28): không header, không khóa, không thân phản hồi. */
export interface ErpCall {
  method: string;
  path: string;
  status: number;
  ms: number;
  size: number;
  /** X-Request-Id đã gửi (AC-SUP-04.40), để đặt cạnh nhật ký của ERP. */
  requestId: string;
  sha256?: string;
}

/** Chỉ có trong phản hồi khi người gọi có system-config.edit (server quyết, AC-SUP-04.27). */
export interface ErpConnection {
  sourceId: string;
  label: string;
  baseUrl: string;
  /** Nguồn có Cloudflare Access Service Token (chỉ cờ, không giá trị). */
  zeroTrust: boolean;
  calls: ErpCall[];
}

/** Xem trước bộ file lấy từ ERP: như `DailySetPreview` kèm danh sách file ERP (dùng sha256 khi ghi, Q-094). */
export interface ErpDailySetPreview extends DailySetPreview {
  erp: { date: string; files: ErpFile[]; sourceId: string; label: string; host: string | null };
  connection?: ErpConnection;
}

export async function getErpStatus(): Promise<ErpStatus> {
  return (await apiGet<ErpStatus>('/imports/erp/status')).data;
}

/** Chỉ gửi NGÀY xuất (YYYY-MM-DD): server tự gọi ERP đã cấu hình, client không chỉ định được địa chỉ (AC-SUP-04.10). */
export async function previewErpDailySet(date: string, sourceId?: string): Promise<ErpDailySetPreview> {
  return (await apiRequest<ErpDailySetPreview>('POST', '/imports/erp/daily-set/preview', { body: { date, ...(sourceId ? { sourceId } : {}) } })).data;
}

/** Ghi bộ file lấy từ ERP; `checksums` lấy từ bản xem trước, lệch → 409 (Q-094); `confirmBackfill` như BR-38. */
export async function importErpDailySet(date: string, checksums: Record<string, string>, confirmBackfill: boolean, sourceId?: string): Promise<ImportDailySetResult & { connection?: ErpConnection }> {
  return (await apiRequest<ImportDailySetResult & { connection?: ErpConnection }>('POST', '/imports/erp/daily-set', { body: { date, checksums, ...(sourceId ? { sourceId } : {}), ...(confirmBackfill ? { confirmBackfill: true } : {}) } })).data;
}

/** B2: một ngày có thư mục `<ddmmyy>` trên máy chủ (server liệt kê, 60 ngày mới nhất). */
export interface FolderDate {
  date: string;
  folder: string;
  fileCount: number;
}

export interface FolderFile {
  type: string;
  fileName: string;
  size: number;
  sha256: string;
}

export interface FolderDailySetPreview extends DailySetPreview {
  folder: { date: string; files: FolderFile[]; ignored: { name: string; reason: string }[] };
}

export async function getFolderDates(): Promise<FolderDate[]> {
  return (await apiGet<FolderDate[]>('/imports/folder/dates')).data;
}

/** Chỉ gửi NGÀY (YYYY-MM-DD): server tự dựng tên thư mục, client không chỉ định được đường dẫn (AC-SUP-04.18). */
export async function previewFolderDailySet(date: string): Promise<FolderDailySetPreview> {
  return (await apiRequest<FolderDailySetPreview>('POST', '/imports/folder/daily-set/preview', { body: { date } })).data;
}

/** Ghi bộ file từ thư mục máy chủ; `checksums` lấy từ bản xem trước, lệch → 409. */
export async function importFolderDailySet(date: string, checksums: Record<string, string>, confirmBackfill: boolean): Promise<ImportDailySetResult> {
  return (await apiRequest<ImportDailySetResult>('POST', '/imports/folder/daily-set', { body: { date, checksums, ...(confirmBackfill ? { confirmBackfill: true } : {}) } })).data;
}

function forecastFormOf(file: File, periodMonth: string): FormData {
  const form = new FormData();
  if (periodMonth) form.append('periodMonth', periodMonth);
  form.append('file', file);
  return form;
}

export async function previewForecast(file: File, periodMonth: string): Promise<ForecastPreview> {
  return (await apiRequest<ForecastPreview>('POST', '/imports/forecast/preview', { body: forecastFormOf(file, periodMonth) })).data;
}

export async function importForecast(file: File, periodMonth: string): Promise<ImportForecastResult> {
  return (await apiRequest<ImportForecastResult>('POST', '/imports/forecast', { body: forecastFormOf(file, periodMonth) })).data;
}

export function listImportBatches(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ImportBatch[]>> {
  return apiGet<ImportBatch[]>(`/imports?${queryString}`, signal);
}

export function getImportBatch(batchId: number, queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ImportBatchDetail>> {
  return apiGet<ImportBatchDetail>(`/imports/${batchId}?${queryString}`, signal);
}

// ── File gốc của lần nạp (US-SUP-12): GET /imports/:batch/file, GET /imports/:batch/content (quyền import.view).

export type SheetCell = string | number | boolean | null;

export interface SheetRow {
  /** Số dòng trong Excel. */
  rowNumber: number;
  cells: SheetCell[];
}

export interface ImportFileContent {
  batch: Omit<ImportBatch, 'issueCount'>;
  sheets: string[];
  activeSheet: string | null;
  columnCount: number;
  /** Dòng có dữ liệu đầu tiên của sheet; null khi sheet trống. */
  header: SheetRow | null;
  rows: SheetRow[];
}

export function getImportFileContent(batchId: number, queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ImportFileContent>> {
  return apiGet<ImportFileContent>(`/imports/${batchId}/content?${queryString}`, signal);
}

/** Tải lại đúng file đã nạp; tên lưu là tên gốc lúc nạp. Lỗi (404 file không còn) ném ApiError trước khi tạo file. */
export async function downloadImportFile(batch: Pick<ImportBatch, 'batchId' | 'fileName'>): Promise<void> {
  const { blob } = await apiDownload(`/imports/${batch.batchId}/file`, undefined, batch.fileName, false, 'GET');
  downloadBlob(blob, batch.fileName);
}

// ── File chốt dự báo (US-SUP-11; BR-55 → BR-57): GET /imports/forecast/versions, /selections, PUT /imports/forecast/selection.

/** Một file dự báo của một nhà máy trong một tháng. `usage` và `selectable` do server tính (G3), giao diện không tự suy. */
export interface ForecastVersion {
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  versionDate: string;
  forecastWeek: number | null;
  batchId: number;
  fileName: string;
  importedAt: string;
  importedByUsername: string;
  importedByName: string;
  pairCount: number;
  totalKg: number;
  usage: 'SELECTED' | 'DEFAULT' | null;
  selectable: boolean;
}

export interface ForecastSelection {
  selectionId: number;
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  /** null = dòng "về mặc định". */
  versionDate: string | null;
  effectiveDate: string;
  reason: string | null;
  selectedByUsername: string;
  selectedByName: string;
  selectedAt: string;
}

export interface ForecastSelectionBody {
  periodMonth: string;
  factoryId: number;
  /** null = về mặc định. */
  versionDate: string | null;
  reason?: string;
}

export function listForecastVersions(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ForecastVersion[]>> {
  return apiGet<ForecastVersion[]>(`/imports/forecast/versions?${queryString}`, signal);
}

export function listForecastSelections(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ForecastSelection[]>> {
  return apiGet<ForecastSelection[]>(`/imports/forecast/selections?${queryString}`, signal);
}

/** Chọn file chốt hoặc về mặc định (import.run, phạm vi tất cả nhà máy). Ngày hiệu lực do server quyết (BR-57). */
export async function selectForecastFinal(body: ForecastSelectionBody): Promise<ForecastSelection> {
  return (await apiRequest<ForecastSelection>('PUT', '/imports/forecast/selection', { body })).data;
}
