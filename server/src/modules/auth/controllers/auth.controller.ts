// Lớp 1: /api/v1/auth — chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ.
// Token chỉ có trong body của login / change-password (JWT Bearer); không bao giờ có mật khẩu, hash (BR-29).
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { ChangePasswordDto, LoginDto, LoginView, MeView, TokenView } from '../dto/auth.dto.js';
import { bearerTokenOf, clientIp, CurrentUser, Public } from '../guards/auth.decorators.js';
import type { SessionUser } from '../ports.js';
import { ChangePasswordService, type ChangePasswordResult } from '../services/change-password.service.js';
import { LoginService, type LoginResult } from '../services/login.service.js';
import { LogoutService } from '../services/logout.service.js';

type MeResult = SessionUser & { timeZone: string };

@ApiTags('Xác thực')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(LoginService) private readonly login: LoginService,
    @Inject(ChangePasswordService) private readonly changePassword: ChangePasswordService,
    @Inject(LogoutService) private readonly logout: LogoutService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập', description: 'Quá 5 lần sai trong 15 phút từ một IP → 429. Sai tên, mật khẩu hoặc tài khoản khóa: một thông báo chung.' })
  @ApiEnvelope(200, 'Token Bearer + người dùng, vai trò, phạm vi nhà máy, quyền', LoginView)
  @ApiError(400, 'Thiếu tên đăng nhập hoặc mật khẩu', 'VALIDATION_ERROR')
  @ApiError(401, 'Tên đăng nhập hoặc mật khẩu không đúng', 'UNAUTHORIZED')
  @ApiError(429, 'Đăng nhập sai quá nhiều lần (có header Retry-After)', 'TOO_MANY_REQUESTS')
  async loginUser(@Body() body: LoginDto, @Req() req: Request): Promise<ApiResult<LoginResult & { user: MeResult }>> {
    const result = await this.login.execute({ username: body.username, password: body.password, ipAddress: clientIp(req) });
    return ok({ ...result, user: { ...result.user, timeZone: this.clock.timeZone } }, 'Đăng nhập thành công');
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất', description: 'Thu hồi token đang gửi kèm (nếu có); gọi API bằng token đó sau này → 401.' })
  @ApiEnvelope(200, 'Đã đăng xuất', null)
  logoutUser(@Req() req: Request): ApiResult<null> {
    this.logout.execute(bearerTokenOf(req));
    return ok(null, 'Đã đăng xuất');
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Thông tin người đang đăng nhập', description: 'Đọc lại từ CSDL mỗi request (A6).' })
  @ApiEnvelope(200, 'Người dùng, vai trò, phạm vi nhà máy, nhà máy gán, quyền, múi giờ ứng dụng', MeView)
  @ApiError(401, 'Chưa đăng nhập, token sai / hết hạn / đã thu hồi, hoặc tài khoản bị khóa', 'UNAUTHORIZED')
  me(@CurrentUser() user: SessionUser): ApiResult<MeResult> {
    return ok({ ...user, timeZone: this.clock.timeZone });
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Đổi mật khẩu của mình',
    description: 'Mật khẩu mới ≥ 8 ký tự. Thành công: mọi token cũ của tài khoản bị thu hồi, phản hồi có token mới.',
  })
  @ApiEnvelope(200, 'Đã đổi mật khẩu; token mới thay token cũ', TokenView)
  @ApiError(400, 'Mật khẩu hiện tại sai hoặc mật khẩu mới không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async changeOwnPassword(
    @CurrentUser() user: SessionUser,
    @Body() body: ChangePasswordDto,
    @Req() req: Request,
  ): Promise<ApiResult<ChangePasswordResult>> {
    const result = await this.changePassword.execute({
      user,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      ipAddress: clientIp(req),
    });
    return ok(result, 'Đã đổi mật khẩu');
  }
}
