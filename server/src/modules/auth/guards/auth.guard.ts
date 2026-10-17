// Guard TOÀN CỤC (APP_GUARD) — mặc định từ chối (G5, GV-11, đặc tả 3.4). Thứ tự kiểm cố định:
//   1. route @Public() → cho qua;
//   2. xác thực: Bearer token hợp lệ, chưa thu hồi, tài khoản còn hoạt động (đọc lại từ CSDL mỗi request, A6) — sai → 401;
//   3. phân quyền: đủ mọi mã ở @RequirePermission và ít nhất một mã ở @RequireAnyPermission (theo mã, không so tên
//      vai trò) — thiếu → 403.
// Phạm vi nhà máy: user.factoryScope / factoryIds gắn vào request; service của từng module kiểm bằng domain canAccessFactory.
import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ForbiddenError } from '../../../common/errors.js';
import { hasPermission, type Permission } from '../domain/permissions.js';
import { AuthenticateRequestService } from '../services/authenticate-request.service.js';
import { ANY_PERMISSIONS_KEY, bearerTokenOf, IS_PUBLIC_KEY, PERMISSIONS_KEY, type AuthenticatedRequest } from './auth.decorators.js';

export const PERMISSION_DENIED = 'Bạn không có quyền thực hiện thao tác này';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthenticateRequestService) private readonly authenticate: AuthenticateRequestService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    req.auth = await this.authenticate.execute(bearerTokenOf(req)); // 401 trước

    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, targets) ?? [];
    if (!required.every((p) => hasPermission(req.auth!.user, p))) throw new ForbiddenError(PERMISSION_DENIED); // 403 sau
    const anyOf = this.reflector.getAllAndOverride<Permission[] | undefined>(ANY_PERMISSIONS_KEY, targets);
    if (anyOf && !anyOf.some((p) => hasPermission(req.auth!.user, p))) throw new ForbiddenError(PERMISSION_DENIED);
    return true;
  }
}
