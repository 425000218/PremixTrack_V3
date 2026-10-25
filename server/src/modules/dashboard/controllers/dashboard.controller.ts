// Lớp 1: /api/v1/dashboard — Bảng điều khiển (F05). Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không công thức.
// Quyền dashboard.view kiểm ở Guard; phạm vi nhà máy (G5) kiểm ở service. Không có route ghi.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { DashboardQueryDto, DashboardSummaryView } from '../dto/dashboard.dto.js';
import { GetDashboardSummaryService, type DashboardSummary } from '../services/get-dashboard-summary.service.js';

@ApiTags('Bảng điều khiển')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('dashboard')
export class DashboardController {
  constructor(@Inject(GetDashboardSummaryService) private readonly getSummary: GetDashboardSummaryService) {}

  @Get('summary')
  @RequirePermission('dashboard.view')
  @ApiOperation({
    summary: 'Tổng quan: số cặp theo mức, ma trận NL × NM, tồn bị khóa, cờ dữ liệu, lần nạp gần nhất',
    description:
      'Quyền dashboard.view. Ngày chốt mặc định là ngày mới nhất đã nạp; chưa nạp lần nào → 200 với hasData = false. Chỉ đọc kết quả vị thế đã tính (không tính lại DOI, mức; BR-10); lọc nhà máy, Category, Nhóm giống bảng Vị thế nên tổng các mức = số dòng bảng vị thế. FACTORY chỉ thấy cột nhà máy được gán.',
  })
  @ApiEnvelope(200, 'Tổng quan', DashboardSummaryView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền dashboard.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chỉ định chưa nạp', 'NOT_FOUND')
  async summary(@CurrentUser() user: SessionUser, @Query() query: DashboardQueryDto): Promise<ApiResult<DashboardSummary>> {
    return ok(await this.getSummary.execute({ user: toAuthUser(user), ...query }));
  }
}
