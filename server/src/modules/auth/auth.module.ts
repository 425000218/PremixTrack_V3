// Module F01: đăng nhập, xem mình, đổi mật khẩu, đăng xuất (bước 1), làm mới phiên bằng refresh token (Q-012); quản lý tài khoản, danh sách vai trò (bước 2);
// Guard toàn cục cho MỌI route của ứng dụng (G5). Gắn cài đặt lớp Repository vào interface ở ports.ts bằng DI token (E.0).
import { Module, type Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './controllers/auth.controller.js';
import { RolesController } from './controllers/roles.controller.js';
import { UsersController } from './controllers/users.controller.js';
import { AuthGuard } from './guards/auth.guard.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from './infrastructure/in-memory-stores.js';
import { JwtTokenService } from './infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  REFRESH_TOKEN_REPOSITORY,
  ROLE_REPOSITORY,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
  USER_ACCOUNT_REPOSITORY,
} from './ports.js';
import { SqlAuthUserRepository } from './repositories/sql-auth-user.repository.js';
import { SqlRefreshTokenRepository } from './repositories/sql-refresh-token.repository.js';
import { SqlRoleRepository } from './repositories/sql-role.repository.js';
import { SqlUserAccountRepository } from './repositories/sql-user-account.repository.js';
import { AuthorizeApiDocsService } from './services/authorize-api-docs.service.js';
import { AuthenticateRequestService } from './services/authenticate-request.service.js';
import { ChangePasswordService } from './services/change-password.service.js';
import { CreateInitialAdminService } from './services/create-initial-admin.service.js';
import { CreateRoleService } from './services/create-role.service.js';
import { CreateUserService } from './services/create-user.service.js';
import { DeleteUserService } from './services/delete-user.service.js';
import { DeleteRoleService } from './services/delete-role.service.js';
import { ListPermissionsService } from './services/list-permissions.service.js';
import { ListRolesService } from './services/list-roles.service.js';
import { ListUsersService } from './services/list-users.service.js';
import { LoginService } from './services/login.service.js';
import { LogoutService } from './services/logout.service.js';
import { RefreshSessionService } from './services/refresh-session.service.js';
import { ResetUserPasswordService } from './services/reset-user-password.service.js';
import { SetUserFactoriesService } from './services/set-user-factories.service.js';
import { UpdateRoleService } from './services/update-role.service.js';
import { UpdateUserService } from './services/update-user.service.js';

/** Cài đặt lớp Repository / hạ tầng; CLI dùng lại (cli/cli.module.ts). */
export const AUTH_INFRASTRUCTURE: Provider[] = [
  { provide: AUTH_USER_REPOSITORY, useClass: SqlAuthUserRepository },
  { provide: REFRESH_TOKEN_REPOSITORY, useClass: SqlRefreshTokenRepository },
  { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
  { provide: TOKEN_SERVICE, useClass: JwtTokenService },
  { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
  { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
];

/** Repository của quản lý tài khoản, vai trò (bước 2). */
export const USER_ADMIN_INFRASTRUCTURE: Provider[] = [
  { provide: USER_ACCOUNT_REPOSITORY, useClass: SqlUserAccountRepository },
  { provide: ROLE_REPOSITORY, useClass: SqlRoleRepository },
];

/** Lớp Service (mỗi use case một service) và Guard toàn cục; test e2e dùng lại với repository giả. */
export const AUTH_SERVICES: Provider[] = [
  LoginService,
  AuthenticateRequestService,
  AuthorizeApiDocsService,
  ChangePasswordService,
  LogoutService,
  RefreshSessionService,
  CreateInitialAdminService,
  { provide: APP_GUARD, useClass: AuthGuard },
];

/** Service quản lý tài khoản, vai trò (bước 2); test e2e dùng lại. */
export const USER_ADMIN_SERVICES: Provider[] = [
  ListUsersService,
  CreateUserService,
  UpdateUserService,
  SetUserFactoriesService,
  ResetUserPasswordService,
  DeleteUserService,
  ListRolesService,
  CreateRoleService,
  UpdateRoleService,
  DeleteRoleService,
  ListPermissionsService,
];

@Module({
  controllers: [AuthController, UsersController, RolesController],
  providers: [...AUTH_INFRASTRUCTURE, ...USER_ADMIN_INFRASTRUCTURE, ...AUTH_SERVICES, ...USER_ADMIN_SERVICES],
  exports: [AuthenticateRequestService, AuthorizeApiDocsService],
})
export class AuthModule {}
