// Lớp 1: /api/v1/roles, /api/v1/permissions — danh sách và quản lý vai trò (đặc tả 5.1, F01c). GET /roles mở cho role.view
// HOẶC user.view (màn hình Tài khoản cần ô chọn vai trò — plan TASK-B02 D2); tạo, sửa, xóa cần role.manage. Chỉ nhận
// request, gọi service, trả gói phản hồi; quy tắc A1 → A4 ở service, domain và SP.
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import type { PermissionCatalog } from '../domain/permissionCatalog.js';
import { CreateRoleDto, ListRolesQueryDto, PermissionCatalogView, UpdateRoleDto } from '../dto/role.dto.js';
import { RoleSummaryView } from '../dto/user.dto.js';
import { clientIp, CurrentUser, RequireAnyPermission, RequirePermission } from '../guards/auth.decorators.js';
import type { RoleSummary, SessionUser } from '../ports.js';
import { CreateRoleService } from '../services/create-role.service.js';
import { DeleteRoleService } from '../services/delete-role.service.js';
import { ListPermissionsService } from '../services/list-permissions.service.js';
import { ListRolesService } from '../services/list-roles.service.js';
import { UpdateRoleService } from '../services/update-role.service.js';
import type { UserAdminActor } from '../services/user-admin.support.js';

const actorOf = (user: SessionUser, req: Request): UserAdminActor => ({ user, ipAddress: clientIp(req) });

@ApiTags('Phân quyền')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller()
export class RolesController {
  constructor(
    @Inject(ListRolesService) private readonly listRoles: ListRolesService,
    @Inject(CreateRoleService) private readonly createRole: CreateRoleService,
    @Inject(UpdateRoleService) private readonly updateRole: UpdateRoleService,
    @Inject(DeleteRoleService) private readonly deleteRole: DeleteRoleService,
    @Inject(ListPermissionsService) private readonly listPermissions: ListPermissionsService,
  ) {}

  @Get('roles')
  @RequireAnyPermission('role.view', 'user.view')
  @ApiOperation({
    summary: 'Danh sách vai trò',
    description:
      'Quyền role.view hoặc user.view. Phân trang (pageSize all / 50 / 20 / 10), sắp xếp, lọc phạm vi, tìm mã, tên, mô tả. ADMIN có bộ 21 quyền cố định (A4, Q-028).',
  })
  @ApiListEnvelope(200, 'Vai trò, phạm vi, quyền, số người dùng + meta phân trang', RoleSummaryView)
  @ApiError(400, 'Tham số phân trang, sắp xếp, lọc không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu cả role.view và user.view', 'FORBIDDEN')
  async list(@Query() query: ListRolesQueryDto): Promise<ApiResult<RoleSummary[]>> {
    const { items, meta } = await this.listRoles.execute({ page: toPageRequest(query), factoryScope: query.factoryScope });
    return paginated(items, meta);
  }

  @Get('permissions')
  @RequirePermission('role.view')
  @ApiOperation({
    summary: 'Danh mục mã quyền',
    description: 'Quyền role.view. Danh mục là hằng số trong code (A1): mã, nhóm, nhãn, mã thuộc bộ cố định của ADMIN.',
  })
  @ApiEnvelope(200, 'Nhóm quyền và các mã quyền', PermissionCatalogView)
  @ApiError(403, 'Thiếu quyền role.view', 'FORBIDDEN')
  catalog(): ApiResult<PermissionCatalog> {
    return ok(this.listPermissions.execute());
  }

  @Post('roles')
  @RequirePermission('role.manage')
  @ApiOperation({
    summary: 'Tạo vai trò và quyền',
    description: 'Quyền role.manage. Vai trò, quyền và nhật ký role.create ghi trong một transaction (A1, A2, A3). Mã không đổi được sau khi tạo.',
  })
  @ApiEnvelope(201, 'Vai trò vừa tạo', RoleSummaryView)
  @ApiError(400, 'Mã sai mẫu, tên rỗng hoặc quá dài, phạm vi sai, mã quyền lạ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền role.manage, hoặc gán mã quyền người gọi không có (BR-59; details liệt kê mã vượt)', 'FORBIDDEN')
  @ApiError(409, 'Trùng mã hoặc trùng tên vai trò', 'CONFLICT')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateRoleDto, @Req() req: Request): Promise<ApiResult<RoleSummary>> {
    return ok(await this.createRole.execute({ actor: actorOf(user, req), ...body }), 'Đã tạo vai trò');
  }

  @Put('roles/:code')
  @RequirePermission('role.manage')
  @ApiOperation({
    summary: 'Sửa vai trò (tên, mô tả, phạm vi, quyền)',
    description:
      'Quyền role.manage. Thay toàn bộ quyền trong một transaction; hiệu lực ở request kế tiếp của người thuộc vai trò (A6). Vai trò ADMIN không sửa được (A4).',
  })
  @ApiEnvelope(200, 'Vai trò sau khi sửa', RoleSummaryView)
  @ApiError(400, 'Dữ liệu sai, mã quyền lạ, đổi sang ASSIGNED khi còn tài khoản chưa gán nhà máy (A3)', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền role.manage, vai trò ADMIN, hoặc gán mã quyền người gọi không có (BR-59)', 'FORBIDDEN')
  @ApiError(404, 'Không có vai trò này', 'NOT_FOUND')
  @ApiError(409, 'Trùng tên vai trò', 'CONFLICT')
  async update(
    @CurrentUser() user: SessionUser,
    @Param('code') code: string,
    @Body() body: UpdateRoleDto,
    @Req() req: Request,
  ): Promise<ApiResult<RoleSummary>> {
    return ok(await this.updateRole.execute({ actor: actorOf(user, req), roleCode: code, ...body }), 'Đã lưu vai trò');
  }

  @Delete('roles/:code')
  @RequirePermission('role.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa vai trò chưa có người dùng', description: 'Quyền role.manage. Dòng quyền xóa theo. ADMIN không xóa được (A4).' })
  @ApiEnvelope(204, 'Đã xóa, không có thân phản hồi', null)
  @ApiError(403, 'Thiếu quyền role.manage, hoặc vai trò ADMIN', 'FORBIDDEN')
  @ApiError(404, 'Không có vai trò này', 'NOT_FOUND')
  @ApiError(409, 'Vai trò còn người dùng (details: số người)', 'CONFLICT')
  async remove(@CurrentUser() user: SessionUser, @Param('code') code: string, @Req() req: Request): Promise<void> {
    await this.deleteRole.execute({ actor: actorOf(user, req), roleCode: code });
  }
}
