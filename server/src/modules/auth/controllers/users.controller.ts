// Lớp 1: /api/v1/users — quản lý tài khoản (F01b, đặc tả 5.1; plan TASK-B02). Chỉ nhận request, gọi service, trả gói
// phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền theo mã (user.view / create / update / delete) kiểm ở Guard toàn cục;
// A7, tự thao tác, phạm vi nhà máy kiểm ở service. Không bao giờ trả mật khẩu, hash (BR-29).
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, SetUserFactoriesDto, UpdateUserDto, UserAccountView } from '../dto/user.dto.js';
import { clientIp, CurrentUser, RequirePermission } from '../guards/auth.decorators.js';
import type { SessionUser, UserAccount } from '../ports.js';
import { CreateUserService } from '../services/create-user.service.js';
import { DeleteUserService } from '../services/delete-user.service.js';
import { ListUsersService } from '../services/list-users.service.js';
import { ResetUserPasswordService } from '../services/reset-user-password.service.js';
import { SetUserFactoriesService } from '../services/set-user-factories.service.js';
import { UpdateUserService } from '../services/update-user.service.js';
import type { UserAdminActor } from '../services/user-admin.support.js';

const actorOf = (user: SessionUser, req: Request): UserAdminActor => ({ user, ipAddress: clientIp(req) });

@ApiTags('Tài khoản')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('users')
export class UsersController {
  constructor(
    @Inject(ListUsersService) private readonly listUsers: ListUsersService,
    @Inject(CreateUserService) private readonly createUser: CreateUserService,
    @Inject(UpdateUserService) private readonly updateUser: UpdateUserService,
    @Inject(SetUserFactoriesService) private readonly setFactories: SetUserFactoriesService,
    @Inject(ResetUserPasswordService) private readonly resetPassword: ResetUserPasswordService,
    @Inject(DeleteUserService) private readonly deleteUser: DeleteUserService,
  ) {}

  @Get()
  @RequirePermission('user.view')
  @ApiOperation({
    summary: 'Danh sách tài khoản',
    description: 'Quyền user.view. Phân trang (pageSize all / 50 / 20 / 10), sắp xếp, lọc vai trò, trạng thái, nhà máy; tìm username, họ tên, email.',
  })
  @ApiListEnvelope(200, 'Tài khoản của trang + meta phân trang', UserAccountView)
  @ApiError(400, 'Tham số phân trang, sắp xếp, lọc không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền user.view', 'FORBIDDEN')
  async list(@Query() query: ListUsersQueryDto): Promise<ApiResult<UserAccount[]>> {
    const { items, meta } = await this.listUsers.execute({
      page: toPageRequest(query),
      role: query.role,
      isActive: query.isActive,
      factoryId: query.factoryId,
    });
    return paginated(items, meta);
  }

  @Post()
  @RequirePermission('user.create')
  @ApiOperation({
    summary: 'Tạo tài khoản',
    description: 'Quyền user.create. Vai trò phạm vi ASSIGNED phải có ≥ 1 nhà máy. Chỉ ADMIN được gán vai trò ADMIN (A7).',
  })
  @ApiEnvelope(201, 'Tài khoản vừa tạo', UserAccountView)
  @ApiError(400, 'Dữ liệu sai, vai trò lạ, thiếu hoặc sai nhà máy, mật khẩu < 8 ký tự', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền, không phải ADMIN mà gán vai trò ADMIN (A7), hoặc vai trò có quyền người gọi không có (BR-59)', 'FORBIDDEN')
  @ApiError(409, 'Tên đăng nhập đã có', 'CONFLICT')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateUserDto, @Req() req: Request): Promise<ApiResult<UserAccount>> {
    const account = await this.createUser.execute({ actor: actorOf(user, req), ...body });
    return ok(account, 'Đã tạo tài khoản');
  }

  @Put(':id')
  @RequirePermission('user.update')
  @ApiOperation({
    summary: 'Sửa tài khoản (họ tên, email, vai trò, khóa / mở khóa)',
    description: 'Quyền user.update. Hiệu lực ở request kế tiếp của người đó (A6). Không tự khóa, tự đổi vai trò. A7.',
  })
  @ApiEnvelope(200, 'Tài khoản sau khi sửa', UserAccountView)
  @ApiError(400, 'Dữ liệu sai, vai trò lạ, đổi sang vai trò ASSIGNED khi chưa có nhà máy', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền, tự khóa / tự đổi vai trò, A7, hoặc đổi sang vai trò có quyền người gọi không có (BR-59)', 'FORBIDDEN')
  @ApiError(404, 'Không có tài khoản này', 'NOT_FOUND')
  async update(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateUserDto,
    @Req() req: Request,
  ): Promise<ApiResult<UserAccount>> {
    const account = await this.updateUser.execute({ actor: actorOf(user, req), userId: id, ...body });
    return ok(account, 'Đã lưu tài khoản');
  }

  @Put(':id/factories')
  @RequirePermission('user.update')
  @ApiOperation({ summary: 'Gán nhà máy', description: 'Quyền user.update. Thay toàn bộ danh sách. Vai trò ASSIGNED không được còn 0 nhà máy. A7.' })
  @ApiEnvelope(200, 'Tài khoản sau khi gán', UserAccountView)
  @ApiError(400, 'Danh sách rỗng với vai trò ASSIGNED, hoặc nhà máy không tồn tại', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền hoặc A7', 'FORBIDDEN')
  @ApiError(404, 'Không có tài khoản này', 'NOT_FOUND')
  async assignFactories(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: SetUserFactoriesDto,
    @Req() req: Request,
  ): Promise<ApiResult<UserAccount>> {
    const account = await this.setFactories.execute({ actor: actorOf(user, req), userId: id, factoryIds: body.factoryIds });
    return ok(account, 'Đã gán nhà máy');
  }

  @Put(':id/password')
  @RequirePermission('user.update')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Đặt lại mật khẩu (Q-052)',
    description: 'Quyền user.update. Mật khẩu ≥ 8 ký tự; không cho chính mình. Mọi phiên đang mở của người đó bị thu hồi.',
  })
  @ApiEnvelope(204, 'Đã đặt lại, không có thân phản hồi', null)
  @ApiError(400, 'Mật khẩu < 8 ký tự hoặc đặt cho chính mình', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền hoặc A7', 'FORBIDDEN')
  @ApiError(404, 'Không có tài khoản này', 'NOT_FOUND')
  async setPassword(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ResetUserPasswordDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.resetPassword.execute({ actor: actorOf(user, req), userId: id, newPassword: body.newPassword });
  }

  @Delete(':id')
  @RequirePermission('user.delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Xóa tài khoản chưa có dữ liệu (D3)',
    description: 'Quyền user.delete. Đã có dữ liệu (kể cả nhật ký thao tác) → 409 kèm từng loại và số dòng; hãy khóa tài khoản.',
  })
  @ApiEnvelope(204, 'Đã xóa, không có thân phản hồi', null)
  @ApiError(403, 'Thiếu quyền, tự xóa, hoặc A7', 'FORBIDDEN')
  @ApiError(404, 'Không có tài khoản này', 'NOT_FOUND')
  @ApiError(409, 'Tài khoản đã có dữ liệu (details: từng loại + số dòng)', 'CONFLICT')
  async remove(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number, @Req() req: Request): Promise<void> {
    await this.deleteUser.execute({ actor: actorOf(user, req), userId: id });
  }
}
