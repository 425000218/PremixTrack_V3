// Lớp 1: GET /api/v1/reports/supplier-receipts — báo cáo R2 "Nhập theo NCC" (M15, US-RPT-02). Chỉ nhận request, gọi service,
// trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền report.view kiểm ở Guard; phạm vi nhà máy (BR-75) kiểm ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { SupplierReceiptsQueryDto, SupplierReceiptsView } from '../dto/supplier-receipts.dto.js';
import { GetSupplierReceiptsService, type SupplierReceiptsResult } from '../services/get-supplier-receipts.service.js';

@ApiTags('Báo cáo')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
@Controller('reports')
export class SupplierReceiptsController {
  constructor(@Inject(GetSupplierReceiptsService) private readonly getReport: GetSupplierReceiptsService) {}

  @Get('supplier-receipts')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R2 Nhập theo NCC: kg và số phiếu nhận theo kỳ',
    description:
      'Quyền report.view. Mặc định 8 tuần kết thúc ở ngày chốt mới nhất, kỳ tuần. Lọc khoảng ngày (kỳ ngày tối đa 92 ngày, tuần và tháng tối đa 366 ngày), kiểu kỳ, nhà máy, nguyên liệu, NCC; tìm mã, tên NCC và nguyên liệu; sắp xếp; phân trang (all / 50 / 20 / 10, mặc định 50). Khối chart tính trên toàn bộ dòng sau lọc nên không đổi khi đổi trang; quá 8 NCC thì gộp nhóm "Khác" (BR-77). ASSIGNED chỉ thấy phiếu của nhà máy được gán (BR-75).',
  })
  @ApiExtraModels(SupplierReceiptsView)
  @ApiResponse({
    status: 200,
    description: 'Khoảng đã dùng, khối chart (kỳ, chuỗi, điểm, tóm tắt) và dòng của trang + meta phân trang',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data', 'meta'],
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string' },
        data: { $ref: getSchemaPath(SupplierReceiptsView) },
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
  async list(@CurrentUser() user: SessionUser, @Query() query: SupplierReceiptsQueryDto): Promise<ApiResult<SupplierReceiptsResult['data']>> {
    const { data, meta } = await this.getReport.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }
}
