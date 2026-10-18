// Mô tả Swagger cho route nạp Master Data (GV-12). Đầu vào là multipart (một file), không có trường JSON nên không có
// DTO class-validator; file được kiểm ở common/http/xlsx-upload.ts. Các lớp dưới chỉ mô tả hình dạng phản hồi.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class XlsxUploadBody {
  @ApiProperty({ type: 'string', format: 'binary', description: 'File .xlsx, tối đa 20 MB' })
  file!: unknown;
}

export class RowIssueView {
  @ApiProperty({ example: 'Items' }) sheet!: string;
  @ApiPropertyOptional({ example: 4, description: 'Số dòng như Excel; không có khi lỗi cấp sheet' }) row?: number;
  @ApiPropertyOptional({ example: 'UOM' }) column?: string;
  @ApiProperty({ example: 'Đơn vị "Bao" không phải Kg' }) message!: string;
}

export class SheetRowsView {
  @ApiProperty() plants!: number;
  @ApiProperty() items!: number;
  @ApiProperty() plantItems!: number;
  @ApiProperty() vendors!: number;
}

export class PreviousImportView {
  @ApiProperty() batchId!: number;
  @ApiProperty({ example: '2026-10-17T02:15:00.000Z', description: 'UTC' }) importedAt!: string;
}

export class MasterDataPreviewView {
  @ApiProperty() fileName!: string;
  @ApiProperty() totalRows!: number;
  @ApiProperty({ description: 'Bằng totalRows khi không lỗi; 0 khi có lỗi (cả file bị từ chối)' }) validRows!: number;
  @ApiProperty() errorRows!: number;
  @ApiProperty({ type: SheetRowsView }) sheetRows!: SheetRowsView;
  @ApiProperty({ type: [RowIssueView] }) errors!: RowIssueView[];
  @ApiProperty() canCommit!: boolean;
  @ApiPropertyOptional({ type: PreviousImportView, nullable: true, description: 'Lần nạp cũ có cùng nội dung file' })
  alreadyImported!: PreviousImportView | null;
}

export class MasterEntityResultView {
  @ApiProperty({ description: 'Số dòng của bảng có trong file' }) inFile!: number;
  @ApiProperty() inserted!: number;
  @ApiProperty({ description: 'Gồm cả dòng chỉ được bật lại' }) updated!: number;
  @ApiProperty() unchanged!: number;
  @ApiProperty({ description: 'Ngưng dùng trước đó, có lại trong file → bật lại (BR-31a)' }) reactivated!: number;
  @ApiProperty({ description: 'Có trong CSDL, vắng trong file → ngưng dùng (BR-31a)' }) deactivated!: number;
}

export class MasterCountsView {
  @ApiProperty({ type: MasterEntityResultView }) factories!: MasterEntityResultView;
  @ApiProperty({ type: MasterEntityResultView }) materials!: MasterEntityResultView;
  @ApiProperty({ type: MasterEntityResultView }) suppliers!: MasterEntityResultView;
  @ApiProperty({ type: MasterEntityResultView }) factoryMaterials!: MasterEntityResultView;
}

export class ImportMasterDataResultView {
  @ApiProperty() batchId!: number;
  @ApiProperty({ example: '2026-10-17', description: 'Ngày nạp theo APP_TIMEZONE' }) importDate!: string;
  @ApiProperty() totalRows!: number;
  @ApiProperty({ type: MasterCountsView }) counts!: MasterCountsView;
}
