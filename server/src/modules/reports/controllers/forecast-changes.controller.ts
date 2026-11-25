// Lớp 1: GET /api/v1/reports/forecast-changes — báo cáo R4 "Biến động dự báo" (M15, US-RPT-04; làm lại 25/11/2026, Q-131).
// Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền report.view kiểm ở Guard; phạm vi (BR-75) ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { ForecastChangesQueryDto, ForecastChangesView } from '../dto/forecast-changes.dto.js';
import { GetForecastChangesService, type ForecastChangesResult } from '../services/get-forecast-changes.service.js';

@ApiTags('Báo cáo')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
@Controller('reports')
export class ForecastChangesController {
  constructor(
    @Inject(GetForecastChangesService) private readonly getReport: GetForecastChangesService,
  ) {}

  @Get('forecast-changes')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R4 Biến động dự báo: so các lần nạp Forecast với nhau (kiểu sheet PV_COMPARE)',
    description:
      'Quyền report.view. Mỗi dòng là (nhà máy, nguyên liệu); mỗi cột là một lần nạp Forecast (VersionDate), xuyên tháng, mặc định 6 lần gần nhất (`versions` để chọn tay, tối thiểu 2). Hai bản so sánh `newVersion` và `oldVersion` mặc định là hai lần nạp mới nhất đang hiển thị; bản mới phải sau bản trước (sai → 400). Mỗi dòng kèm chênh kg, % (1 chữ số lẻ) và cờ "Mới" khi bản trước bằng 0 hoặc không có dòng (BR-79). Bản không có dòng thì ô null và không có điểm trên đường biến động. `total` là tổng các dòng sau lọc. Lọc nhà máy, nhóm, loại, nguyên liệu, chỉ dòng có thay đổi, chỉ dòng giảm; tìm mã, tên nguyên liệu; sắp xếp (kể cả cột một lần nạp `date:YYYY-MM-DD`); phân trang (all / 50 / 20 / 10, mặc định 50). Báo cáo chỉ đọc, không chọn file chốt (việc đó ở Nạp dữ liệu).',
  })
  @ApiExtraModels(ForecastChangesView)
  @ApiResponse({
    status: 200,
    description: 'Danh sách lần nạp, các lần nạp đang hiển thị, cặp đang so, hàng tổng và dòng của trang + meta phân trang',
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
  @ApiError(400, 'Tham số không hợp lệ (ngày nạp, bản mới không sau bản trước, sắp xếp, tham số lạ)', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: ForecastChangesQueryDto): Promise<ApiResult<ForecastChangesResult['data']>> {
    const { data, meta } = await this.getReport.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }
}
