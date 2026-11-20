// Lớp 1: GET /api/v1/reports/forecast-changes và /reports/forecast-changes/months — báo cáo R4 "Biến động dự báo" (M15, US-RPT-04).
// Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền report.view kiểm ở Guard; phạm vi (BR-75) ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { ForecastChangesQueryDto, ForecastChangesView, ForecastMonthView } from '../dto/forecast-changes.dto.js';
import { GetForecastChangesService, ListForecastMonthsService, type ForecastChangesResult } from '../services/get-forecast-changes.service.js';

@ApiTags('Báo cáo')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
@Controller('reports')
export class ForecastChangesController {
  constructor(
    @Inject(GetForecastChangesService) private readonly getReport: GetForecastChangesService,
    @Inject(ListForecastMonthsService) private readonly listMonths: ListForecastMonthsService,
  ) {}

  @Get('forecast-changes/months')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R4 Danh sách tháng có dự báo (cho ô chọn tháng)',
    description: 'Quyền report.view. Mỗi tháng kèm số phiên bản (ngày lập file) khác nhau, chỉ tính nhà máy trong phạm vi (BR-75); tháng mới nhất trước. Không phân trang.',
  })
  @ApiExtraModels(ForecastMonthView)
  @ApiResponse({
    status: 200,
    description: 'Danh sách tháng',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data'],
      properties: { success: { type: 'boolean', example: true }, message: { type: 'string' }, data: { type: 'array', items: { $ref: getSchemaPath(ForecastMonthView) } } },
    },
  })
  async months(@CurrentUser() user: SessionUser): Promise<ApiResult<{ periodMonth: string; versionCount: number }[]>> {
    return new ApiResult(await this.listMonths.execute(toAuthUser(user)));
  }

  @Get('forecast-changes')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R4 Biến động dự báo: dự báo của một tháng qua các phiên bản (file Forecast)',
    description:
      'Quyền report.view. Mặc định tháng của ngày chốt mới nhất. Mỗi dòng (phiên bản, nhà máy, nguyên liệu) kèm chênh so bản trước và bản đầu CỦA NHÀ MÁY (kg, %), nhãn "đang dùng" theo BR-55 (chỉ khi tháng đang xem là tháng của ngày chốt) và "không có dự báo" khi nhà máy có file nhưng nguyên liệu không có dòng (BR-79). Lọc tháng, nhà máy, nguyên liệu, chỉ dòng có thay đổi; tìm mã, tên nguyên liệu; sắp xếp; phân trang (all / 50 / 20 / 10, mặc định 50). Khối chart tính trên toàn bộ dòng sau lọc nên không đổi khi đổi trang. Báo cáo chỉ đọc, không chọn file chốt (việc đó ở Nạp dữ liệu).',
  })
  @ApiExtraModels(ForecastChangesView)
  @ApiResponse({
    status: 200,
    description: 'Tháng đã dùng, ngày chốt, khối chart và dòng của trang + meta phân trang',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data', 'meta'],
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string' },
        data: { $ref: getSchemaPath(ForecastChangesView) },
        meta: {
          type: 'object',
          properties: {
            page: { type: 'integer', example: 1 },
            pageSize: { oneOf: [{ type: 'integer', example: 50 }, { type: 'string', enum: ['all'] }] },
            totalItems: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
      },
    },
  })
  @ApiError(400, 'Tham số không hợp lệ (tháng, sắp xếp, tham số lạ)', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: ForecastChangesQueryDto): Promise<ApiResult<ForecastChangesResult['data']>> {
    const { data, meta } = await this.getReport.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }
}
