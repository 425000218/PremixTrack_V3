// DTO của F03b: bộ 5 file ngày chốt, Forecast, lịch sử nạp (Swagger, class-validator). Đầu vào ghi là multipart; các trường
// ngoài file (confirmBackfill, periodMonth) kiểm ở đây. Lớp View chỉ mô tả hình dạng phản hồi cho tài liệu (GV-12).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { BATCH_TYPES, IMPORT_BATCH_SORT_COLUMNS, IMPORT_ISSUE_SORT_COLUMNS, type BatchType } from '../ports.js';
import { PreviousImportView, RowIssueView } from './import.dto.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Trường multipart luôn là chuỗi: 'true' / 'false' → boolean. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class DailySetUploadBody {
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'binary' }, description: '5 file .xlsx của một ngày chốt (mỗi file tối đa 20 MB)' })
  files!: unknown[];
}

export class DailySetCommitBody extends DailySetUploadBody {
  @ApiPropertyOptional({ type: Boolean, description: 'BR-38: bắt buộc true khi ngày chốt của bộ cũ hơn ngày mới nhất đã có (nạp bù); thiếu → 409' })
  confirmBackfill?: boolean;
}

/** Trường ngoài file của POST /imports/daily-set (multipart). */
export class DailySetCommitFields {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'confirmBackfill phải là true hoặc false' })
  confirmBackfill?: boolean;
}

export class ForecastUploadBody {
  @ApiProperty({ type: 'string', format: 'binary', description: 'File Forecast .xlsx (sheet "RM Usage"), tối đa 20 MB' })
  file!: unknown;

  @ApiPropertyOptional({ example: '2026-11', description: 'Tháng nhu cầu YYYY-MM; bỏ trống = tháng chứa ngày lập (BR-15b)' })
  periodMonth?: string;
}

/** Trường ngoài file của POST /imports/forecast và /imports/forecast/preview (multipart). */
export class ForecastFields {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'periodMonth phải có dạng YYYY-MM' })
  periodMonth?: string;
}

export class FilePreviewView {
  @ApiProperty({ enum: ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] }) batchType!: string;
  @ApiProperty() fileName!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày chốt C; Forecast: ngày lập' }) snapshotDate!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày cut-off D = C + 1 (BR-15e)' }) cutoffDate!: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, description: 'Chỉ Forecast: ngày 1 của tháng nhu cầu' }) periodMonth?: string | null;
  @ApiProperty() totalRows!: number;
  @ApiProperty({ description: 'Bằng số dòng sẽ ghi khi không lỗi; 0 khi có lỗi (cả file bị từ chối)' }) validRows!: number;
  @ApiProperty({ description: 'Dòng bỏ qua có chủ đích (TRANSIT của On Hand)' }) skippedRows!: number;
  @ApiProperty() errorRows!: number;
  @ApiProperty({ type: [RowIssueView] }) errors!: RowIssueView[];
  @ApiProperty({ type: [RowIssueView], description: 'Cặp ngoài Plant Items (BR-21a): vẫn nạp' }) warnings!: RowIssueView[];
  @ApiProperty() canCommit!: boolean;
  @ApiPropertyOptional({ type: PreviousImportView, nullable: true }) alreadyImported!: PreviousImportView | null;
}

export class SetErrorView {
  @ApiProperty({ example: 'Thiếu file PO receipt' }) message!: string;
}

export class BackfillView {
  @ApiProperty({ type: String, format: 'date' }) latestSnapshotDate!: string;
  @ApiProperty({ type: String, format: 'date' }) snapshotDate!: string;
}

export class DailySetPreviewView {
  @ApiProperty({ type: String, format: 'date', nullable: true }) snapshotDate!: string | null;
  @ApiProperty({ type: [SetErrorView], description: 'Lỗi cấp bộ: thiếu file (BR-17), trùng loại, file lạ, lệch ngày chốt' }) setErrors!: SetErrorView[];
  @ApiProperty({ type: [FilePreviewView] }) files!: FilePreviewView[];
  @ApiProperty({ description: 'false khi thiếu file hoặc còn lỗi' }) canCommit!: boolean;
  @ApiProperty({ type: BackfillView, nullable: true, description: 'BR-38: nạp bù, kèm hai ngày' }) backfill!: BackfillView | null;
}

export class ImportedFileView {
  @ApiProperty({ enum: ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER'] }) batchType!: string;
  @ApiProperty() batchId!: number;
  @ApiProperty() fileName!: string;
  @ApiProperty() insertedRows!: number;
  @ApiProperty({ description: 'Dòng cũ bị thay (TO: dòng cập nhật)' }) replacedRows!: number;
}

export class QualityResultView {
  @ApiProperty({ description: 'Số cảnh báo kiểm chéo BR-15d đã ghi' }) warnings!: number;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } }) byRule!: Record<string, number>;
  @ApiProperty({ type: [String], description: 'Quy tắc không kiểm được với bộ này' }) skipped!: string[];
}

export class ImportDailySetResultView {
  @ApiProperty({ type: String, format: 'date' }) snapshotDate!: string;
  @ApiProperty({ description: 'Đã nạp bù (BR-38)' }) backfill!: boolean;
  @ApiProperty({ type: [ImportedFileView] }) batches!: ImportedFileView[];
  @ApiProperty({ description: 'TO: dòng giữ nguyên vì đã có bản của ngày chốt mới hơn (BR-19a)' }) transferKeptNewerRows!: number;
  @ApiProperty({ description: 'NCC mới tự tạo từ PO Pending (BR-21)' }) newSuppliers!: number;
  @ApiProperty({ description: 'Cảnh báo cặp ngoài Plant Items (BR-21a)' }) pairWarnings!: number;
  @ApiProperty({ type: QualityResultView }) quality!: QualityResultView;
}

export class ForecastPreviewFactoryView {
  @ApiProperty() factoryId!: number;
  @ApiProperty({ description: 'Mã nhà máy có dòng trong file' }) factoryCode!: string;
  @ApiProperty({ description: 'Số dòng hiện có của nhà máy này ở version (tháng, ngày lập) của file; sẽ bị thay khi ghi, 0 = chưa có (BR-56)' })
  replacedRows!: number;
}

export class ForecastPreviewView extends FilePreviewView {
  @ApiProperty({ type: Number, nullable: true, description: 'Tuần trong tên file' }) week!: number | null;
  @ApiProperty({
    type: [ForecastPreviewFactoryView],
    description: 'Nhà máy có trong file và số dòng sẽ thay của từng nhà máy; rỗng khi file còn lỗi hoặc thiếu ngày lập (Q-077, AC-SUP-03.4)',
  })
  factories!: ForecastPreviewFactoryView[];
}

export class ImportForecastResultView {
  @ApiProperty() batchId!: number;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày 1 của tháng nhu cầu' }) periodMonth!: string;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày lập = version' }) versionDate!: string;
  @ApiProperty() week!: number;
  @ApiProperty({ description: 'Dòng cũ của cùng version đã bị thay (BR-15b)' }) replacedRows!: number;
  @ApiProperty() insertedRows!: number;
  @ApiProperty({ description: 'Cảnh báo cặp ngoài Plant Items (BR-21a)' }) warnings!: number;
}

export class ImportBatchView {
  @ApiProperty() batchId!: number;
  @ApiProperty({ enum: BATCH_TYPES }) batchType!: string;
  @ApiProperty({ type: String, format: 'date' }) snapshotDate!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) cutoffDate!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) periodMonth!: string | null;
  @ApiProperty() fileName!: string;
  @ApiProperty({ description: 'Số dòng đọc' }) totalRows!: number;
  @ApiProperty({ description: 'Số dòng hợp lệ (đã ghi)' }) validRows!: number;
  @ApiProperty() errorRows!: number;
  @ApiProperty() importedByUsername!: string;
  @ApiProperty() importedByName!: string;
  @ApiProperty({ type: String, format: 'date-time', description: 'UTC' }) importedAt!: string;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
}

export class ImportBatchListItemView extends ImportBatchView {
  @ApiProperty({ description: 'Số cảnh báo chất lượng của lần nạp' }) issueCount!: number;
}

export class ImportIssueView {
  @ApiProperty() issueId!: number;
  @ApiProperty({ example: 'MOV_BALANCE' }) ruleCode!: string;
  @ApiProperty({ enum: ['INFO', 'WARNING', 'ERROR'] }) severity!: string;
  @ApiProperty({ type: Number, nullable: true }) factoryId!: number | null;
  @ApiProperty({ type: String, nullable: true }) factoryCode!: string | null;
  @ApiProperty({ type: Number, nullable: true }) materialId!: number | null;
  @ApiProperty({ type: String, nullable: true }) materialCode!: string | null;
  @ApiProperty({ type: String, nullable: true }) materialName!: string | null;
  @ApiProperty({ type: String, nullable: true }) detail!: string | null;
}

export class ImportBatchDetailView {
  @ApiProperty({ type: ImportBatchView }) batch!: ImportBatchView;
  @ApiProperty({ type: [ImportIssueView], description: 'Cảnh báo của lần nạp, một trang (phân trang ở meta)' }) issues!: ImportIssueView[];
}

export class ListImportBatchesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: IMPORT_BATCH_SORT_COLUMNS, default: 'importedAt' })
  @IsOptional()
  @IsIn(IMPORT_BATCH_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${IMPORT_BATCH_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: BATCH_TYPES, description: 'Loại file' })
  @IsOptional()
  @IsIn(BATCH_TYPES as unknown as string[], { message: `Loại file chỉ là: ${BATCH_TYPES.join(', ')}` })
  batchType?: BatchType;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt từ (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'snapshotFrom phải là ngày YYYY-MM-DD' })
  snapshotFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt đến (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'snapshotTo phải là ngày YYYY-MM-DD' })
  snapshotTo?: string;

  @ApiPropertyOptional({ description: 'Tên đăng nhập người nạp (khớp đúng)' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(50)
  importedBy?: string;
}

export class GetImportBatchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: IMPORT_ISSUE_SORT_COLUMNS, default: 'issueId' })
  @IsOptional()
  @IsIn(IMPORT_ISSUE_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${IMPORT_ISSUE_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ description: 'Mã quy tắc cảnh báo (vd MOV_BALANCE), khớp đúng' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(30)
  ruleCode?: string;
}

// ── US-SUP-12: xem nội dung file gốc của một lần nạp (GET /imports/:batch/content).

export class GetImportFileContentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Tên sheet (khớp đúng); bỏ trống hoặc không có trong file → sheet đầu', maxLength: 31 })
  @IsOptional()
  @IsString()
  @MaxLength(31, { message: 'Tên sheet tối đa 31 ký tự' })
  sheet?: string;
}

export class SheetRowView {
  @ApiProperty({ description: 'Số dòng trong Excel' }) rowNumber!: number;
  @ApiProperty({
    type: 'array',
    items: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }], nullable: true },
    description: 'Giá trị thô của ô (không có công thức; ngày Excel là số serial); ô rỗng = null',
  })
  cells!: (string | number | boolean | null)[];
}

export class ImportFileContentView {
  @ApiProperty({ type: ImportBatchView }) batch!: ImportBatchView;
  @ApiProperty({ type: [String] }) sheets!: string[];
  @ApiProperty({ type: String, nullable: true, description: 'Sheet đang xem' }) activeSheet!: string | null;
  @ApiProperty({ description: 'Số cột của bảng (dòng dài nhất)' }) columnCount!: number;
  @ApiProperty({ type: SheetRowView, nullable: true, description: 'Dòng có dữ liệu đầu tiên của sheet (tiêu đề)' }) header!: SheetRowView | null;
  @ApiProperty({ type: [SheetRowView], description: 'Một trang dòng dữ liệu (bỏ dòng trống, đã lọc theo search); phân trang ở meta' }) rows!: SheetRowView[];
}
