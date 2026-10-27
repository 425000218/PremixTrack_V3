// Lớp 1: GET /api/v1/audit-logs — xem nhật ký thao tác (M09, F01c; AC-ADM-03.1 → .4). Chỉ đọc: KHÔNG có route sửa hoặc xóa
// (bảng sys_Audit_Log chỉ thêm dòng, G2a). Quyền audit.view (ADMIN) kiểm ở Guard toàn cục.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { RequirePermission } from '../../auth/guards/auth.decorators.js';
import { AuditLogEntryView, ListAuditLogsQueryDto } from '../dto/audit.dto.js';
import type { AuditLogEntry } from '../ports.js';
import { ListAuditLogsService } from '../services/list-audit-logs.service.js';

@ApiTags('Nhật ký thao tác')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(@Inject(ListAuditLogsService) private readonly listLogs: ListAuditLogsService) {}

  @Get()
  @RequirePermission('audit.view')
  @ApiOperation({
    summary: 'Xem nhật ký thao tác',
    description:
      'Quyền audit.view. Mới nhất trước. Phân trang (pageSize all / 50 / 20 / 10), sắp xếp, lọc người, hành động, đối tượng, kết quả, khoảng ngày; tìm tên đăng nhập, hành động, đối tượng, khóa, chi tiết. Không có API sửa hoặc xóa.',
  })
  @ApiListEnvelope(200, 'Dòng nhật ký của trang + meta phân trang', AuditLogEntryView)
  @ApiError(400, 'Tham số phân trang, sắp xếp, lọc, khoảng ngày không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền audit.view', 'FORBIDDEN')
  async list(@Query() query: ListAuditLogsQueryDto): Promise<ApiResult<AuditLogEntry[]>> {
    const page = toPageRequest(query);
    // Không chọn cột sắp xếp thì mới nhất trước.
    if (!query.sort && !query.order) page.order = 'desc';
    const { items, meta } = await this.listLogs.execute({
      page,
      userId: query.userId,
      action: query.action,
      entityType: query.entityType,
      result: query.result,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });
    return paginated(items, meta);
  }
}
