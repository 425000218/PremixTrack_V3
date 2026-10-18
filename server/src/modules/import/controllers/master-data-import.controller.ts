// Lớp 1: /api/v1/imports/master-data — nạp file Master Data (F03a, đặc tả 5.3; plan TASK-B04 F6).
// Chỉ nhận file, kiểm file tải lên, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ.
// Quyền import.run kiểm ở Guard toàn cục; phạm vi ALL kiểm ở service (F7).
import { Controller, HttpCode, HttpStatus, Inject, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { requireXlsxUpload, XlsxFileInterceptor, type UploadedFileLike } from '../../../common/http/xlsx-upload.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { ImportMasterDataResultView, MasterDataPreviewView, XlsxUploadBody } from '../dto/import.dto.js';
import { ImportMasterDataService, type ImportMasterDataResult } from '../services/import-master-data.service.js';
import { PreviewMasterDataService, type MasterDataPreview } from '../services/preview-master-data.service.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.run, hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@ApiError(413, 'File lớn hơn 20 MB', 'PAYLOAD_TOO_LARGE')
@Controller('imports/master-data')
export class MasterDataImportController {
  constructor(
    @Inject(PreviewMasterDataService) private readonly preview: PreviewMasterDataService,
    @Inject(ImportMasterDataService) private readonly importMasterData: ImportMasterDataService,
  ) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: XlsxUploadBody })
  @ApiOperation({
    summary: 'Xem trước file Master Data (không ghi)',
    description: 'Đọc 4 sheet Plants, Items, Plant Items, Vendors; kiểm cột bắt buộc (BR-22) và từng dòng. Lỗi dòng nằm trong data.errors.',
  })
  @ApiEnvelope(200, 'Kết quả xem trước', MasterDataPreviewView)
  @ApiError(400, 'Chưa chọn file, không phải .xlsx, nội dung không phải file Excel', 'VALIDATION_ERROR')
  async previewFile(@CurrentUser() user: SessionUser, @UploadedFile() file: UploadedFileLike | undefined): Promise<MasterDataPreview> {
    const upload = requireXlsxUpload(file);
    return this.preview.execute({ user, ...upload });
  }

  @Post()
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: XlsxUploadBody })
  @ApiOperation({
    summary: 'Ghi file Master Data',
    description:
      'Server đọc, kiểm lại file; có lỗi thì từ chối cả file. Không lỗi: một transaction cập nhật theo mã 4 bảng danh mục (BR-31), ' +
      'mã vắng trong file → ngưng dùng, có lại → bật lại (BR-31a), ghi lần nạp và nhật ký.',
  })
  @ApiEnvelope(201, 'Lần nạp và số đếm theo từng bảng', ImportMasterDataResultView)
  @ApiError(400, 'File sai (danh sách lỗi theo sheet, dòng, cột trong error.details)', 'VALIDATION_ERROR')
  @ApiError(409, 'Mã kho đã thuộc nhà máy khác không có trong file, hoặc đang có lần nạp Master khác', 'CONFLICT')
  async importFile(
    @CurrentUser() user: SessionUser,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Req() req: Request,
  ): Promise<ApiResult<ImportMasterDataResult>> {
    const upload = requireXlsxUpload(file);
    const result = await this.importMasterData.execute({ user, ipAddress: clientIp(req), ...upload });
    return ok(result, 'Đã nạp Master Data');
  }
}
