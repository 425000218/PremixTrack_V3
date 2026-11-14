// Lớp 1: GET /api/v1/imports và GET /api/v1/imports/:batch — lịch sử nạp và cảnh báo của từng lần nạp (F03b, US-SUP-08).
// GET /imports/:batch/file và /content (US-SUP-12): tải lại, xem nội dung file gốc của lần nạp.
// Quyền import.view kiểm ở Guard. Danh sách phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc, tìm (GV-08).
import { Controller, Get, HttpStatus, Inject, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../../common/http/content-disposition.js';
import { ApiResult, paginated } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { RequirePermission } from '../../auth/guards/auth.decorators.js';
import {
  GetImportBatchQueryDto,
  GetImportFileContentQueryDto,
  ImportFileContentView,
  ImportBatchDetailView,
  ImportBatchListItemView,
  ListImportBatchesQueryDto,
} from '../dto/import-f03b.dto.js';
import type { ImportBatchListRow } from '../ports.js';
import {
  GetImportBatchService,
  ListImportBatchesService,
  type ImportBatchDetail,
} from '../services/import-history.services.js';
import { DownloadImportFileService, GetImportFileContentService, XLSX_CONTENT_TYPE, type ImportFileContent } from '../services/import-file.services.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.view', 'FORBIDDEN')
@Controller('imports')
export class ImportHistoryController {
  constructor(
    @Inject(ListImportBatchesService) private readonly listBatches: ListImportBatchesService,
    @Inject(GetImportBatchService) private readonly getBatch: GetImportBatchService,
    @Inject(DownloadImportFileService) private readonly downloadFile: DownloadImportFileService,
    @Inject(GetImportFileContentService) private readonly fileContent: GetImportFileContentService,
  ) {}

  @Get()
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Lịch sử nạp',
    description:
      'Quyền import.view. Lọc loại file, khoảng ngày chốt, người nạp; tìm tên file, người nạp; sắp xếp; phân trang (all / 50 / 20 / 10). ' +
      'Mỗi dòng kèm số cảnh báo chất lượng.',
  })
  @ApiListEnvelope(200, 'Lần nạp của trang + meta phân trang', ImportBatchListItemView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  async list(@Query() query: ListImportBatchesQueryDto): Promise<ApiResult<ImportBatchListRow[]>> {
    const { items, meta } = await this.listBatches.execute({
      page: toPageRequest(query),
      batchType: query.batchType,
      snapshotFrom: query.snapshotFrom,
      snapshotTo: query.snapshotTo,
      importedBy: query.importedBy,
    });
    return paginated(items, meta);
  }

  @Get(':batch')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Chi tiết một lần nạp và cảnh báo của lần nạp đó',
    description: 'Quyền import.view. Cảnh báo phân trang, sắp xếp, lọc theo mã quy tắc, tìm theo chi tiết, nhà máy, nguyên liệu.',
  })
  @ApiEnvelope(200, 'Lần nạp + một trang cảnh báo (meta phân trang là của cảnh báo)', ImportBatchDetailView)
  @ApiError(404, 'Không có lần nạp với số này', 'NOT_FOUND')
  async detail(@Param('batch', ParseIntPipe) batch: number, @Query() query: GetImportBatchQueryDto): Promise<ApiResult<ImportBatchDetail>> {
    const { detail, meta } = await this.getBatch.execute({ batchId: batch, page: toPageRequest(query), ruleCode: query.ruleCode });
    return new ApiResult(detail, undefined, meta);
  }

  @Get(':batch/file')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Tải lại file gốc của lần nạp (US-SUP-12)',
    description:
      'Quyền import.view. Trả đúng file .xlsx đã nạp (không bọc gói JSON), tên file gốc ở Content-Disposition (filename* UTF-8). ' +
      'Server tự tìm file theo BatchID và tên file (lần nạp cũ: theo FileChecksum); không nhận đường dẫn từ client. Chỉ đọc, không ghi nhật ký.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiResponse({ status: 200, description: 'File .xlsx đã nạp (Content-Disposition: attachment)', content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } } })
  @ApiError(404, 'Không có lần nạp với số này, hoặc file gốc không còn trên máy chủ', 'NOT_FOUND')
  async file(@Param('batch', ParseIntPipe) batch: number, @Res() res: Response): Promise<void> {
    const file = await this.downloadFile.execute(batch);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', attachmentDisposition(file.fileName));
    res.setHeader('Content-Length', String(file.content.byteLength));
    res.setHeader('Cache-Control', 'no-store');
    res.status(HttpStatus.OK).send(Buffer.from(file.content));
  }

  @Get(':batch/content')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Xem nội dung file gốc của lần nạp, theo sheet (US-SUP-12)',
    description:
      'Quyền import.view. Đọc file đã nạp: danh sách sheet, dòng tiêu đề (dòng có dữ liệu đầu tiên), các dòng dữ liệu giá trị thô (không công thức). ' +
      'sheet chọn sheet (mặc định sheet đầu); search tìm trong mọi ô (không phân biệt hoa thường); phân trang all / 50 / 20 / 10 (meta). Thứ tự dòng giữ như trong file.',
  })
  @ApiEnvelope(200, 'Nội dung một trang của sheet + meta phân trang', ImportFileContentView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(404, 'Không có lần nạp, file không còn trên máy chủ, hoặc không đọc được file Excel', 'NOT_FOUND')
  async content(@Param('batch', ParseIntPipe) batch: number, @Query() query: GetImportFileContentQueryDto): Promise<ApiResult<ImportFileContent>> {
    const { content, meta } = await this.fileContent.execute({ batchId: batch, sheet: query.sheet, page: toPageRequest(query) });
    return new ApiResult(content, undefined, meta);
  }
}
