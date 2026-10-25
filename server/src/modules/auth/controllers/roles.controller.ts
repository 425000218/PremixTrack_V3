// Lớp 1: GET /api/v1/roles — danh sách vai trò (đặc tả 5.1). Bước 2 làm sớm để màn hình Tài khoản có ô chọn vai trò
// (plan TASK-B02 D2): quyền role.view HOẶC user.view. Bước 14 thêm phân trang, lọc và tạo / sửa / xóa vai trò.
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { RoleSummaryView } from '../dto/user.dto.js';
import { RequireAnyPermission } from '../guards/auth.decorators.js';
import type { RoleSummary } from '../ports.js';
import { ListRolesService } from '../services/list-roles.service.js';

@ApiTags('Phân quyền')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(@Inject(ListRolesService) private readonly listRoles: ListRolesService) {}

  @Get()
  @RequireAnyPermission('role.view', 'user.view')
  @ApiOperation({ summary: 'Danh sách vai trò', description: 'Quyền role.view hoặc user.view. ADMIN có bộ 20 quyền cố định (A4).' })
  @ApiListEnvelope(200, 'Vai trò, phạm vi, quyền, số người dùng', RoleSummaryView, false)
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  @ApiError(403, 'Thiếu cả role.view và user.view', 'FORBIDDEN')
  async list(): Promise<ApiResult<RoleSummary[]>> {
    return ok(await this.listRoles.execute());
  }
}
