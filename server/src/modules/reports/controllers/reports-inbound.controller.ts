// Lớp 1: GET /api/v1/reports/inbound-schedule — báo cáo R1 "Lịch nhập" (US-RPT-01). Chỉ nhận request, gọi service, trả gói phản hồi.
// Không SQL, không công thức. Quyền report.view kiểm ở Guard; phạm vi nhà máy (BR-75) kiểm ở service.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExtension, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { InboundScheduleQueryDto, InboundScheduleView } from '../dto/inbound-schedule.dto.js';
import { ListInboundScheduleService, type InboundScheduleReport } from '../services/list-inbound-schedule.service.js';
import { toReportPageRequest } from '../services/report-query.js';

@ApiTags('Báo cáo (F10)')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền report.view, hoặc nhà máy ngoài phạm vi được giao (BR-75)', 'FORBIDDEN')
@Controller('reports')
export class ReportsInboundController {
  constructor(@Inject(ListInboundScheduleService) private readonly inbound: ListInboundScheduleService) {}

  @Get('inbound-schedule')
  @RequirePermission('report.view')
  @ApiExtension('x-permission', 'report.view')
  @ApiOperation({
    summary: 'R1 Lịch nhập: lượng nhà máy nhận theo kỳ, từ NCC và nội bộ',
    description:
      'Quyền report.view, chỉ đọc. Mặc định 4 tuần từ Thứ 2 của tuần chứa ngày chốt, kỳ tuần. Mỗi dòng là (kỳ, nhà máy, nguồn): đã nhận, kế hoạch đến ngày chốt, chênh, dự kiến sau ngày chốt, tổng nhập, xuất nội bộ (BR-76). ' +
      'Kỳ ngày tối đa 92 ngày, kỳ tuần và tháng tối đa 366 ngày (BR-74). Khối chart và poRemainingKg tính trên toàn bộ dòng sau lọc, không đổi khi đổi trang. Phân trang all / 50 / 20 / 10 (mặc định 50), sắp xếp và tìm theo mã, tên nguồn.',
  })
  @ApiEnvelope(200, 'Báo cáo R1; meta phân trang của các dòng ở gói phản hồi', InboundScheduleView)
  @ApiError(400, 'Khoảng ngày hoặc tham số không hợp lệ', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: InboundScheduleQueryDto): Promise<ApiResult<InboundScheduleReport>> {
    const { report, meta } = await this.inbound.execute({ user: toAuthUser(user), query, page: toReportPageRequest(query) });
    return new ApiResult(report, undefined, meta);
  }
}
