// Lớp 1: /api/v1/imports/forecast — xem trước và ghi file Forecast RM Usage (F03b, đặc tả 5.3; US-SUP-03).
// Chỉ nhận file và tháng nhu cầu, gọi service, trả gói phản hồi. Quyền import.run ở Guard; phạm vi ALL ở service.
import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { requireXlsxUpload, XlsxFileInterceptor, type UploadedFileLike } from '../../../common/http/xlsx-upload.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { ForecastFields, ForecastPreviewView, ForecastUploadBody, ImportForecastResultView } from '../dto/import-f03b.dto.js';
import {
  ImportForecastService,
  PreviewForecastService,
  type ForecastPreview,
  type ImportForecastResult,
} from '../services/import-forecast.service.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.run, hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@ApiError(413, 'File lớn hơn 20 MB', 'PAYLOAD_TOO_LARGE')
@Controller('imports/forecast')
export class ForecastImportController {
  constructor(
    @Inject(PreviewForecastService) private readonly preview: PreviewForecastService,
    @Inject(ImportForecastService) private readonly importForecast: ImportForecastService,
  ) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ForecastUploadBody })
  @ApiOperation({
    summary: 'Xem trước file Forecast (không ghi)',
    description:
      'Đọc sheet "RM Usage", xoay ma trận NL × nhà máy thành dòng; mã nhà máy, NL không có trong Master → lỗi dòng (BR-21). ' +
      'Tháng nhu cầu mặc định là tháng chứa ngày lập trong tên file, đổi được bằng periodMonth (BR-15b).',
  })
  @ApiEnvelope(200, 'Kết quả xem trước', ForecastPreviewView)
  @ApiError(400, 'Chưa chọn file, không phải .xlsx, tháng sai định dạng', 'VALIDATION_ERROR')
  async previewFile(
    @CurrentUser() user: SessionUser,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() body: ForecastFields,
  ): Promise<ForecastPreview> {
    return this.preview.execute({ user, file: requireXlsxUpload(file), periodMonth: body.periodMonth });
  }

  @Post()
  @RequirePermission('import.run')
  @UseInterceptors(XlsxFileInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ForecastUploadBody })
  @ApiOperation({
    summary: 'Ghi file Forecast',
    description:
      'Server đọc, kiểm lại file; có lỗi thì từ chối cả file. Một file = một version (tháng nhu cầu, ngày lập); ' +
      'nạp lại cùng version thì thay các dòng của version đó (BR-15b, BR-14). Ghi lần nạp, cảnh báo, nhật ký trong một transaction.',
  })
  @ApiEnvelope(201, 'Lần nạp và số dòng thay, ghi', ImportForecastResultView)
  @ApiError(400, 'File sai (danh sách lỗi theo dòng trong error.details)', 'VALIDATION_ERROR')
  async importFile(
    @CurrentUser() user: SessionUser,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() body: ForecastFields,
    @Req() req: Request,
  ): Promise<ApiResult<ImportForecastResult>> {
    const result = await this.importForecast.execute({
      user,
      ipAddress: clientIp(req),
      file: requireXlsxUpload(file),
      periodMonth: body.periodMonth,
    });
    return ok(result, 'Đã nạp Forecast');
  }
}
