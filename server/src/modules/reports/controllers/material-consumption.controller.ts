// Lớp 1: GET /api/v1/reports/material-consumption — báo cáo R3 "Tiêu hao" (M15, US-RPT-03). Chỉ nhận request, gọi service,
// trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền report.view kiểm ở Guard; phạm vi nhà máy (BR-75) kiểm ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { MaterialConsumptionQueryDto, MaterialConsumptionView } from '../dto/material-consumption.dto.js';
import { GetMaterialConsumptionService, type MaterialConsumptionResult } from '../services/get-material-consumption.service.js';

@ApiTags('Báo cáo')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
@Controller('reports')
export class MaterialConsumptionController {
  constructor(@Inject(GetMaterialConsumptionService) private readonly getReport: GetMaterialConsumptionService) {}

  @Get('material-consumption')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R3 Tiêu hao: nguyên liệu sản xuất đã dùng theo kỳ, so với dự báo tháng',
    description:
      'Quyền report.view. Mặc định từ ngày 1 của tháng trước tháng chứa ngày chốt mới nhất đến ngày chốt đó, kỳ tuần. Tiêu hao ngày tách từ Wip Issue MTD (BR-15a); ngày chốt đầu tiên của tháng không có ngày trước để trừ thì lấy nguyên MTD và gắn cờ "gộp" (BR-78). % dự báo = MTD cuối kỳ ÷ dự báo tháng theo BR-55 × 100. Lọc khoảng ngày (kỳ ngày tối đa 92 ngày, tuần và tháng tối đa 366 ngày), kiểu kỳ, nhà máy, nguyên liệu, Category, Nhóm; tìm mã, tên nguyên liệu; sắp xếp; phân trang (all / 50 / 20 / 10, mặc định 50). Khối chart tính trên toàn bộ dòng sau lọc nên không đổi khi đổi trang; kỳ tháng thêm đường dự báo nét đứt. ASSIGNED chỉ thấy nhà máy được gán (BR-75).',
  })
  @ApiExtraModels(MaterialConsumptionView)
  @ApiResponse({
    status: 200,
    description: 'Ngày chốt, khoảng đã dùng, khối chart (kỳ, chuỗi, điểm, tóm tắt) và dòng của trang + meta phân trang',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data', 'meta'],
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string' },
        data: { $ref: getSchemaPath(MaterialConsumptionView) },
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
  @ApiError(400, 'Tham số không hợp lệ (khoảng ngày, kiểu kỳ, sắp xếp, tham số lạ)', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: MaterialConsumptionQueryDto): Promise<ApiResult<MaterialConsumptionResult['data']>> {
    const { data, meta } = await this.getReport.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }
}
