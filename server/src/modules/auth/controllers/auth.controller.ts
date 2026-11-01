// Lớp 1: /api/v1/auth — chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ.
// Access token (JWT Bearer, 15 phút) chỉ có trong body của login / refresh / change-password; không bao giờ có mật khẩu, hash (BR-29).
// Refresh token (Q-012, US-ALL-03) KHÔNG có trong body: chỉ ở cookie HttpOnly do controller đặt, đọc, xóa (guards/refresh-cookie.ts).
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../../common/errors.js';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { APP_CONFIG, type AppConfig } from '../../../config/configuration.js';
import { ChangePasswordDto, LoginDto, LoginView, MeView, TokenView } from '../dto/auth.dto.js';
import { bearerTokenOf, clientIp, CurrentUser, Public } from '../guards/auth.decorators.js';
import { clearRefreshCookie, refreshTokenOf, setRefreshCookie } from '../guards/refresh-cookie.js';
import type { SessionUser } from '../ports.js';
import { ChangePasswordService, type ChangePasswordResult } from '../services/change-password.service.js';
import { LoginService, type LoginResult } from '../services/login.service.js';
import { LogoutService } from '../services/logout.service.js';
import { RefreshSessionService } from '../services/refresh-session.service.js';

type MeResult = SessionUser & { timeZone: string };

@ApiTags('Xác thực')
@Controller('auth')
export class AuthController {
  private readonly cookieSecure: boolean;

  constructor(
    @Inject(LoginService) private readonly login: LoginService,
    @Inject(RefreshSessionService) private readonly refreshSession: RefreshSessionService,
    @Inject(ChangePasswordService) private readonly changePassword: ChangePasswordService,
    @Inject(LogoutService) private readonly logout: LogoutService,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.cookieSecure = config.getOrThrow<AppConfig>(APP_CONFIG).auth.cookieSecure;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập', description: 'Quá 5 lần sai trong 15 phút từ một IP → 429. Sai tên, mật khẩu hoặc tài khoản khóa: một thông báo chung.' })
  @ApiEnvelope(200, 'Access token Bearer (15 phút) + người dùng, vai trò, phạm vi nhà máy, quyền. Refresh token ở cookie HttpOnly pt_refresh (Set-Cookie), không có trong body', LoginView)
  @ApiError(400, 'Thiếu tên đăng nhập hoặc mật khẩu', 'VALIDATION_ERROR')
  @ApiError(401, 'Tên đăng nhập hoặc mật khẩu không đúng', 'UNAUTHORIZED')
  @ApiError(429, 'Đăng nhập sai quá nhiều lần (có header Retry-After)', 'TOO_MANY_REQUESTS')
  async loginUser(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResult<LoginResult & { user: MeResult }>> {
    const { refresh, ...result } = await this.login.execute({ username: body.username, password: body.password, ipAddress: clientIp(req) });
    setRefreshCookie(res, refresh.token, refresh.expiresAt, this.cookieSecure);
    return ok({ ...result, user: { ...result.user, timeZone: this.clock.timeZone } }, 'Đăng nhập thành công');
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Làm mới phiên bằng refresh token ở cookie',
    description:
      'Xoay vòng: trả access token mới và đặt cookie refresh mới; token cũ không dùng lại được. Dùng lại token đã xoay vòng → 401 và mọi refresh token của người đó bị thu hồi. Không cần Bearer.',
  })
  @ApiEnvelope(200, 'Access token mới + người dùng (như /auth/login); Set-Cookie refresh mới', LoginView)
  @ApiError(401, 'Không có cookie, sai, hết hạn, đã thu hồi hoặc đã dùng, hoặc tài khoản bị khóa (cookie bị xóa)', 'UNAUTHORIZED')
  async refreshUser(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<ApiResult<LoginResult & { user: MeResult }>> {
    try {
      const { refresh, ...result } = await this.refreshSession.execute({ refreshToken: refreshTokenOf(req), ipAddress: clientIp(req) });
      setRefreshCookie(res, refresh.token, refresh.expiresAt, this.cookieSecure);
      return ok({ ...result, user: { ...result.user, timeZone: this.clock.timeZone } }, 'Đã làm mới phiên');
    } catch (err) {
      // Cookie đã hỏng hoặc bị thu hồi thì xóa luôn để trình duyệt khỏi gửi lại mỗi lần.
      if (err instanceof UnauthorizedError) clearRefreshCookie(res, this.cookieSecure);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Đăng xuất',
    description: 'Thu hồi access token đang gửi kèm (nếu có) và refresh token ở cookie (CSDL), xóa cookie. Gọi API hoặc /auth/refresh sau đó → 401.',
  })
  @ApiEnvelope(200, 'Đã đăng xuất', null)
  async logoutUser(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<ApiResult<null>> {
    await this.logout.execute({ bearerToken: bearerTokenOf(req), refreshToken: refreshTokenOf(req), ipAddress: clientIp(req) });
    clearRefreshCookie(res, this.cookieSecure);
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
    description:
      'Mật khẩu mới ≥ 8 ký tự. Thành công: mọi access token và refresh token cũ của tài khoản bị thu hồi; phản hồi có access token mới và đặt cookie refresh mới cho phiên này.',
  })
  @ApiEnvelope(200, 'Đã đổi mật khẩu; token mới thay token cũ', TokenView)
  @ApiError(400, 'Mật khẩu hiện tại sai hoặc mật khẩu mới không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async changeOwnPassword(
    @CurrentUser() user: SessionUser,
    @Body() body: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResult<ChangePasswordResult>> {
    const { refresh, ...result } = await this.changePassword.execute({
      user,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      ipAddress: clientIp(req),
    });
    setRefreshCookie(res, refresh.token, refresh.expiresAt, this.cookieSecure);
    return ok(result, 'Đã đổi mật khẩu');
  }
}
