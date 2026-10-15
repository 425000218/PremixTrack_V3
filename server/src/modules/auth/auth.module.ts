// Module F01a: đăng nhập, xem mình, đổi mật khẩu, đăng xuất; Guard toàn cục cho MỌI route của ứng dụng (G5).
// Gắn cài đặt lớp Repository vào interface ở ports.ts bằng DI token (đặc tả E.0).
import { Module, type Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './controllers/auth.controller.js';
import { AuthGuard } from './guards/auth.guard.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from './infrastructure/in-memory-stores.js';
import { JwtTokenService } from './infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
} from './ports.js';
import { SqlAuthUserRepository } from './repositories/sql-auth-user.repository.js';
import { AuthenticateRequestService } from './services/authenticate-request.service.js';
import { ChangePasswordService } from './services/change-password.service.js';
import { CreateInitialAdminService } from './services/create-initial-admin.service.js';
import { LoginService } from './services/login.service.js';
import { LogoutService } from './services/logout.service.js';

/** Cài đặt lớp Repository / hạ tầng; CLI dùng lại (cli/cli.module.ts). */
export const AUTH_INFRASTRUCTURE: Provider[] = [
  { provide: AUTH_USER_REPOSITORY, useClass: SqlAuthUserRepository },
  { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
  { provide: TOKEN_SERVICE, useClass: JwtTokenService },
  { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
  { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
];

/** Lớp Service (mỗi use case một service) và Guard toàn cục; test e2e dùng lại với repository giả. */
export const AUTH_SERVICES: Provider[] = [
  LoginService,
  AuthenticateRequestService,
  ChangePasswordService,
  LogoutService,
  CreateInitialAdminService,
  { provide: APP_GUARD, useClass: AuthGuard },
];

@Module({
  controllers: [AuthController],
  providers: [...AUTH_INFRASTRUCTURE, ...AUTH_SERVICES],
  exports: [AuthenticateRequestService],
})
export class AuthModule {}
