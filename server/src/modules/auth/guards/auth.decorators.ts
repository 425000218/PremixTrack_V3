// Decorator của lớp Controller cho xác thực, phân quyền (đặc tả 3.4, G5):
//   @Public()                    — route không cần đăng nhập (chỉ health, đăng nhập, đăng xuất);
//   @RequirePermission('<mã>')   — cần mọi mã quyền liệt kê (danh mục ở domain/permissions.ts);
//   @CurrentUser()               — người dùng của request do AuthGuard gắn (đã đọc lại từ CSDL, A6).
import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { UnauthorizedError } from '../../../common/errors.js';
import type { Permission } from '../domain/permissions.js';
import type { SessionUser, VerifiedToken } from '../ports.js';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const PERMISSIONS_KEY = 'auth:permissions';
export const ANY_PERMISSIONS_KEY = 'auth:anyPermissions';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermission = (...permissions: [Permission, ...Permission[]]) => SetMetadata(PERMISSIONS_KEY, permissions);

/** Cần ít nhất một mã liệt kê (vd GET /roles: role.view hoặc user.view — plan TASK-B02 D2). */
export const RequireAnyPermission = (...permissions: [Permission, Permission, ...Permission[]]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, permissions);

/** Request sau khi AuthGuard xác thực xong. */
export interface AuthenticatedRequest extends Request {
  auth?: { user: SessionUser; token: VerifiedToken };
}

/** Token trong header "Authorization: Bearer <token>"; không có hoặc sai dạng → null. */
export function bearerTokenOf(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return m ? m[1] : null;
}

/** IP của client (rate limit, nhật ký). Sau reverse proxy phải bật "trust proxy" mới lấy được IP thật. */
export function clientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): SessionUser => {
  const user = ctx.switchToHttp().getRequest<AuthenticatedRequest>().auth?.user;
  if (!user) throw new UnauthorizedError('Yêu cầu đăng nhập');
  return user;
});
