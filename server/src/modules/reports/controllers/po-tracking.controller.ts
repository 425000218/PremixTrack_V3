// Lớp 1: GET /api/v1/reports/po-tracking và /reports/po-tracking/suppliers — báo cáo R5 "Theo dõi PO" (M15, US-RPT-05). Chỉ nhận request,
// gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền report.view kiểm ở Guard; phạm vi nhà máy (BR-75) kiểm ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { PoSupplierSummaryQueryDto, PoSupplierSummaryView, PoTrackingQueryDto, PoTrackingView } from '../dto/po-tracking.dto.js';
import { GetPoTrackingService, type PoTrackingResult } from '../services/get-po-tracking.service.js';
import { ListPoSuppliersService, type PoSupplierSummaryResult } from '../services/list-po-suppliers.service.js';

const pagedSchema = (model: Function) => ({
  type: 'object',
  required: ['success', 'message', 'data', 'meta'],
  properties: {
    success: { type: 'boolean', example: true },
    message: { type: 'string' },
    data: { $ref: getSchemaPath(model) },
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
});

@ApiTags('Báo cáo')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
@ApiError(404, 'Ngày chốt không có bản PO Pending', 'NOT_FOUND')
@Controller('reports')
export class PoTrackingController {
  constructor(
    @Inject(GetPoTrackingService) private readonly getReport: GetPoTrackingService,
    @Inject(ListPoSuppliersService) private readonly listSuppliers: ListPoSuppliersService,
  ) {}

  @Get('po-tracking')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R5 Theo dõi PO: chi tiết PO còn lại, tuổi, PO trễ, phần chưa có lịch, xu hướng',
    description:
      'Quyền report.view. Mặc định ngày chốt mới nhất; xu hướng 30 ngày đến ngày chốt (tối đa 92 ngày). Mỗi dòng là (PO, nhà máy, nguyên liệu) còn lại > 0. Tuổi PO theo BR-19c (mốc ngày chốt hoặc hôm nay theo cấu hình); chưa có lịch = còn lại − kế hoạch giao sau ngày chốt (BR-80). Lọc nhà máy, NCC, nguyên liệu, chỉ PO trễ, chỉ chưa có lịch; tìm số PO, mã và tên NCC, nguyên liệu; sắp xếp; phân trang (all / 50 / 20 / 10, mặc định 50). Khối chart không đổi khi đổi trang. ASSIGNED chỉ thấy nhà máy được gán (BR-75).',
  })
  @ApiExtraModels(PoTrackingView)
  @ApiResponse({ status: 200, description: 'Ngày chốt, mốc tuổi, khoảng xu hướng, khối chart và dòng của trang + meta phân trang', schema: pagedSchema(PoTrackingView) })
  @ApiError(400, 'Tham số không hợp lệ (ngày, khoảng xu hướng, sắp xếp, tham số lạ)', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: PoTrackingQueryDto): Promise<ApiResult<PoTrackingResult['data']>> {
    const { data, meta } = await this.getReport.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }

  @Get('po-tracking/suppliers')
  @RequirePermission('report.view')
  @ApiOperation({
    summary: 'R5 Tóm tắt PO theo NCC: số PO, còn lại, chưa có lịch, số PO trễ, tuổi trễ cũ nhất',
    description:
      'Quyền report.view. Cùng ngày chốt và quy tắc với chi tiết nhưng tính trên mọi PO còn lại (không áp "chỉ PO trễ"). Lọc ngày chốt, nhà máy; tìm mã, tên NCC; sắp xếp; phân trang (all / 50 / 20 / 10, mặc định 50).',
  })
  @ApiExtraModels(PoSupplierSummaryView)
  @ApiResponse({ status: 200, description: 'Ngày chốt, mốc tuổi và dòng tóm tắt của trang + meta phân trang', schema: pagedSchema(PoSupplierSummaryView) })
  @ApiError(400, 'Tham số không hợp lệ (ngày, sắp xếp, tham số lạ)', 'VALIDATION_ERROR')
  async suppliers(@CurrentUser() user: SessionUser, @Query() query: PoSupplierSummaryQueryDto): Promise<ApiResult<PoSupplierSummaryResult['data']>> {
    const { data, meta } = await this.listSuppliers.execute(toAuthUser(user), query);
    return new ApiResult(data, undefined, meta);
  }
}
