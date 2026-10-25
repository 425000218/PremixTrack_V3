// Lớp 1: /api/v1/imports/daily-set — xem trước và ghi bộ 5 file của một ngày chốt (F03b, đặc tả 5.3, 6.3; US-SUP-04).
// Chỉ nhận file, kiểm file tải lên, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ.
// Quyền import.run kiểm ở Guard toàn cục; phạm vi ALL kiểm ở service.
import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { requireXlsxUploads, XlsxFilesInterceptor, type UploadedFileLike } from '../../../common/http/xlsx-upload.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { DailySetCommitBody, DailySetCommitFields, DailySetPreviewView, DailySetUploadBody, ImportDailySetResultView } from '../dto/import-f03b.dto.js';
import { ImportDailySetService, type ImportDailySetResult } from '../services/import-daily-set.service.js';
import { PreviewDailySetService, type DailySetPreview } from '../services/preview-daily-set.service.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.run, hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@ApiError(413, 'Một file lớn hơn 20 MB', 'PAYLOAD_TOO_LARGE')
@Controller('imports/daily-set')
export class DailySetImportController {
  constructor(
    @Inject(PreviewDailySetService) private readonly preview: PreviewDailySetService,
    @Inject(ImportDailySetService) private readonly importDailySet: ImportDailySetService,
  ) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFilesInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: DailySetUploadBody })
  @ApiOperation({
    summary: 'Xem trước bộ 5 file ngày chốt (không ghi)',
    description:
      'Nhận loại file theo tên, kiểm đủ 5 loại (BR-17), đọc ngày cut-off D và đề xuất ngày chốt C = D − 1 (BR-15e), kiểm sheet, cột (BR-22), ' +
      'mã lạ, số sai, đơn vị khác kg, trùng khóa (BR-21, BR-22a). Báo nạp bù kèm hai ngày (BR-38).',
  })
  @ApiEnvelope(200, 'Kết quả xem trước từng file và của cả bộ', DailySetPreviewView)
  @ApiError(400, 'Chưa chọn file, không phải .xlsx, nội dung không phải file Excel', 'VALIDATION_ERROR')
  async previewSet(@CurrentUser() user: SessionUser, @UploadedFiles() files: UploadedFileLike[] | undefined): Promise<DailySetPreview> {
    return this.preview.execute({ user, files: requireXlsxUploads(files) });
  }

  @Post()
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFilesInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: DailySetCommitBody })
  @ApiOperation({
    summary: 'Ghi bộ 5 file ngày chốt',
    description:
      'Server đọc, kiểm lại cả bộ; thiếu file, lệch ngày chốt, có lỗi dòng thì từ chối cả bộ. Hợp lệ: MỘT transaction, mỗi file một lần nạp, ghi theo ' +
      'đặc tả 8.3 (nạp lại cùng ngày chốt thì thay, không nhân đôi), kiểm chéo BR-15d ghi cảnh báo, lưu file gốc, ghi nhật ký. Lỗi giữa chừng → hoàn tác toàn bộ. ' +
      'Nạp bù (ngày chốt cũ hơn ngày mới nhất đã có) phải gửi confirmBackfill = true (BR-38).',
  })
  @ApiEnvelope(201, 'Lần nạp của từng file, số dòng ghi, cảnh báo chất lượng', ImportDailySetResultView)
  @ApiError(400, 'Bộ file sai (danh sách lỗi theo file, sheet, dòng, cột trong error.details)', 'VALIDATION_ERROR')
  @ApiError(409, 'Nạp bù thiếu confirmBackfill = true (BR-38), hoặc SP báo xung đột', 'CONFLICT')
  async importSet(
    @CurrentUser() user: SessionUser,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
    @Body() body: DailySetCommitFields,
    @Req() req: Request,
  ): Promise<ApiResult<ImportDailySetResult>> {
    const result = await this.importDailySet.execute({
      user,
      ipAddress: clientIp(req),
      files: requireXlsxUploads(files),
      confirmBackfill: body.confirmBackfill === true,
    });
    return ok(result, `Đã nạp bộ 5 file ngày chốt ${result.snapshotDate}`);
  }
}
