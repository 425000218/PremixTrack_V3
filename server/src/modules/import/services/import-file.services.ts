// Use case: file gốc của lần nạp (US-SUP-12, theo TASK-046 của bản FE).
// - finalizeRawFiles: sau khi SP trả BatchID, đổi tên file tạm sang <BatchID>_<tên file> (AC-SUP-12.1). Dữ liệu đã commit nên lỗi ở
//   bước này chỉ ghi log cảnh báo, không làm hỏng lần nạp; file vẫn tìm được theo FileChecksum (AC-SUP-12.4).
// - GET /imports/:batch/file (tải lại, AC-SUP-12.2) và GET /imports/:batch/content (xem nội dung, AC-SUP-12.3).
// Quyền import.view ở Guard. Lần nạp không gắn nhà máy nên không lọc phạm vi nhà máy (như GET /imports). Chỉ đọc: không ghi nhật ký
// (bản FE cũng không ghi).
import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import { paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import {
  IMPORT_HISTORY_REPOSITORY,
  RAW_FILE_STORAGE,
  WORKBOOK_CONTENT_READER,
  type BatchType,
  type ImportBatchFile,
  type ImportBatchRow,
  type ImportHistoryRepository,
  type RawFileStorage,
  type SheetCell,
  type WorkbookContent,
  type WorkbookContentReader,
} from '../ports.js';

const logger = new Logger('ImportRawFile');

export interface RawFileToFinalize {
  batchType: BatchType;
  checksum: string;
  batchId: number;
  fileName: string;
  content: Uint8Array;
}

/** Đổi tên từng file tạm sang tên cuối; lỗi → log cảnh báo (không ném), trả số file đã xong. */
export async function finalizeRawFiles(storage: RawFileStorage, files: RawFileToFinalize[]): Promise<number> {
  let done = 0;
  for (const f of files) {
    try {
      await storage.finalize(f.batchType, f.checksum, f.batchId, f.fileName, f.content);
      done += 1;
    } catch (err) {
      // Không ghi tên file vào log (có thể chứa thông tin nghiệp vụ); BatchID và loại đủ để tra lại.
      logger.warn(`Không đổi được tên file gốc của lần nạp #${f.batchId} (${f.batchType}); file vẫn ở _tmp theo checksum: ${(err as Error).message}`);
    }
  }
  return done;
}

export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function loadFile(history: ImportHistoryRepository, storage: RawFileStorage, batchId: number): Promise<{ batch: ImportBatchFile; content: Uint8Array }> {
  const batch = await history.getBatchFile(batchId);
  if (!batch) throw new NotFoundError(`Không có lần nạp số ${batchId}`);
  const content = await storage.read({ batchType: batch.batchType, batchId: batch.batchId, fileName: batch.fileName, fileChecksum: batch.fileChecksum });
  if (!content) throw new NotFoundError(`File gốc của lần nạp số ${batchId} không còn trên máy chủ`);
  return { batch, content };
}

/** Đầu lần nạp trả ra API: bỏ FileChecksum (chỉ dùng ở server để tìm file). */
const publicBatch = (b: ImportBatchFile): ImportBatchRow => {
  const rest: Partial<ImportBatchFile> = { ...b };
  delete rest.fileChecksum;
  return rest as ImportBatchRow;
};

@Injectable()
export class DownloadImportFileService {
  constructor(
    @Inject(IMPORT_HISTORY_REPOSITORY) private readonly history: ImportHistoryRepository,
    @Inject(RAW_FILE_STORAGE) private readonly storage: RawFileStorage,
  ) {}

  async execute(batchId: number): Promise<{ fileName: string; content: Uint8Array; contentType: string }> {
    const { batch, content } = await loadFile(this.history, this.storage, batchId);
    return { fileName: batch.fileName, content, contentType: XLSX_CONTENT_TYPE };
  }
}

export interface SheetRow {
  /** Số dòng trong Excel (1 = dòng đầu của sheet). */
  rowNumber: number;
  cells: SheetCell[];
}

export interface ImportFileContent {
  batch: ImportBatchRow;
  sheets: string[];
  activeSheet: string | null;
  /** Số cột của bảng (dòng dài nhất của sheet). */
  columnCount: number;
  /** Dòng tiêu đề = dòng có dữ liệu đầu tiên (như bản FE); null khi sheet trống. */
  header: SheetRow | null;
  /** Một trang các dòng dữ liệu (sau tiêu đề, bỏ dòng trống, đã lọc theo ô tìm). */
  rows: SheetRow[];
}

const isBlank = (c: SheetCell) => c === null || (typeof c === 'string' && c.trim() === '');

/** Hàm thuần: tách tiêu đề, bỏ dòng trống, lọc theo từ khóa (không phân biệt hoa thường), cắt trang. */
export function pageSheet(sheet: WorkbookContent, page: PageRequest): { columnCount: number; header: SheetRow | null; rows: SheetRow[]; meta: PageMeta } {
  const all: SheetRow[] = [];
  let columnCount = 0;
  sheet.rows.forEach((cells, i) => {
    if (cells.every(isBlank)) return;
    columnCount = Math.max(columnCount, cells.length);
    all.push({ rowNumber: sheet.firstRow + i, cells });
  });
  const [header = null, ...data] = all;
  const pad = (r: SheetRow): SheetRow => ({ ...r, cells: Array.from({ length: columnCount }, (_, c) => r.cells[c] ?? null) });
  const q = page.search?.toLocaleLowerCase('vi');
  const matched = q ? data.filter((r) => r.cells.some((c) => c !== null && String(c).toLocaleLowerCase('vi').includes(q))) : data;
  const { items, meta } = paginateArray(matched, page);
  return { columnCount, header: header ? pad(header) : null, rows: items.map(pad), meta };
}

export interface GetImportFileContentInput {
  batchId: number;
  sheet?: string;
  page: PageRequest;
}

@Injectable()
export class GetImportFileContentService {
  constructor(
    @Inject(IMPORT_HISTORY_REPOSITORY) private readonly history: ImportHistoryRepository,
    @Inject(RAW_FILE_STORAGE) private readonly storage: RawFileStorage,
    @Inject(WORKBOOK_CONTENT_READER) private readonly reader: WorkbookContentReader,
  ) {}

  async execute(input: GetImportFileContentInput): Promise<{ content: ImportFileContent; meta: PageMeta }> {
    const { batch, content } = await loadFile(this.history, this.storage, input.batchId);
    const sheet = this.reader.readSheet(content, input.sheet);
    if (!sheet) throw new NotFoundError(`Không đọc được nội dung Excel của file gốc lần nạp số ${input.batchId}`);
    const { columnCount, header, rows, meta } = pageSheet(sheet, input.page);
    return { content: { batch: publicBatch(batch), sheets: sheet.sheets, activeSheet: sheet.activeSheet, columnCount, header, rows }, meta };
  }
}
