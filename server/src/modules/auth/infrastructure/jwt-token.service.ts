// Ký và kiểm JWT Bearer bằng @nestjs/jwt (danh sách công nghệ #7). HS256 cố định khi ký và khi kiểm (chống đổi thuật toán).
// Payload chỉ có sub (UserID) và jti; không có mật khẩu, vai trò, quyền (payload chỉ mã hóa base64, ai cũng đọc được;
// quyền đọc lại từ CSDL mỗi request — A6). Khóa: JWT_SECRET; hạn: JWT_EXPIRES_IN (mặc định 15 phút, Q-012).
// Cũng sinh và băm refresh token (infrastructure/refresh-token.ts): chuỗi ngẫu nhiên, không phải JWT.
import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../../../common/errors.js';
import { APP_CONFIG, type AppConfig } from '../../../config/configuration.js';
import type { IssuedToken, NewRefreshToken, TokenService, VerifiedToken } from '../ports.js';
import { SESSION_INVALID } from '../services/authenticate-request.service.js';
import { createRefreshToken, hashRefreshToken, isRefreshTokenFormat } from './refresh-token.js';

interface Claims {
  sub?: unknown;
  jti?: unknown;
  iat?: unknown;
  exp?: unknown;
}

@Injectable()
export class JwtTokenService implements TokenService {
  private readonly jwt: JwtService;
  private readonly ttlSeconds: number;
  private readonly refreshTtlDays: number;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const { auth } = config.getOrThrow<AppConfig>(APP_CONFIG);
    let secret = auth.jwtSecret;
    if (secret === null) {
      // Chỉ máy dev/test (production đã bị loadConfig chặn): khóa tạm, mất khi khởi động lại — không có khóa viết cứng.
      secret = randomBytes(48).toString('base64');
      new Logger('Auth').warn('Chưa đặt JWT_SECRET: dùng khóa tạm, khởi động lại server là phải đăng nhập lại');
    }
    this.ttlSeconds = auth.tokenTtlSeconds;
    this.refreshTtlDays = auth.refreshTokenTtlDays;
    this.jwt = new JwtService({
      secret,
      signOptions: { algorithm: 'HS256', expiresIn: this.ttlSeconds },
      verifyOptions: { algorithms: ['HS256'] },
    });
  }

  issue(userId: number, issuedAfterMs?: number): IssuedToken {
    const payload: { sub: string; iat?: number } = { sub: String(userId) };
    // iat chỉ có độ phân giải giây: token mới sau khi thu hồi mọi token tới mốc T phải có iat·1000 > T, nên lấy giây kế tiếp
    // (sớm hơn giờ thật tối đa 1 giây; exp tính từ iat này).
    if (issuedAfterMs !== undefined) payload.iat = Math.floor(issuedAfterMs / 1000) + 1;
    const token = this.jwt.sign(payload, { jwtid: randomUUID() });
    return { token, expiresInSeconds: this.ttlSeconds };
  }

  newRefreshToken(now: Date): NewRefreshToken {
    return createRefreshToken(now, this.refreshTtlDays);
  }

  hashRefreshToken(token: string): string | null {
    return isRefreshTokenFormat(token) ? hashRefreshToken(token) : null;
  }

  verify(token: string): VerifiedToken {
    let claims: Claims;
    try {
      claims = this.jwt.verify<Claims & object>(token);
    } catch {
      throw new UnauthorizedError(SESSION_INVALID);
    }
    const userId = Number(claims.sub);
    const valid =
      Number.isInteger(userId) &&
      userId > 0 &&
      typeof claims.jti === 'string' &&
      claims.jti !== '' &&
      typeof claims.iat === 'number' &&
      typeof claims.exp === 'number';
    if (!valid) throw new UnauthorizedError(SESSION_INVALID);
    return { userId, tokenId: claims.jti as string, issuedAtMs: (claims.iat as number) * 1000, expiresAtMs: (claims.exp as number) * 1000 };
  }
}
