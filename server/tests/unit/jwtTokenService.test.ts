// JwtTokenService (lớp 3): HS256 cố định, payload chỉ sub + jti (+ iat, exp), hạn theo JWT_EXPIRES_IN, từ chối token giả mạo.
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '../../src/common/errors.js';
import { APP_CONFIG, loadConfig } from '../../src/config/configuration.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';

const SECRET = 'khoa-thu-nghiem-chi-dung-trong-test-0123456789';

function service(env: Record<string, string> = {}) {
  const config = loadConfig({ JWT_SECRET: SECRET, ...env });
  return new JwtTokenService({ getOrThrow: (key: string) => (key === APP_CONFIG ? config : undefined) } as unknown as ConfigService);
}

function decodePart(token: string, i: 0 | 1): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[i], 'base64url').toString('utf8')) as Record<string, unknown>;
}

describe('JwtTokenService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('header HS256; payload chỉ có sub, jti, iat, exp (không mật khẩu, vai trò, quyền); hạn mặc định 15 phút (Q-012)', () => {
    const { token, expiresInSeconds } = service().issue(42);
    expect(decodePart(token, 0)).toEqual({ alg: 'HS256', typ: 'JWT' });
    const payload = decodePart(token, 1);
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'jti', 'sub']);
    expect(payload.sub).toBe('42');
    expect((payload.exp as number) - (payload.iat as number)).toBe(15 * 60);
    expect(expiresInSeconds).toBe(900);
  });

  it('JWT_EXPIRES_IN đổi hạn token', () => {
    const { token, expiresInSeconds } = service({ JWT_EXPIRES_IN: '30m' }).issue(1);
    const p = decodePart(token, 1);
    expect((p.exp as number) - (p.iat as number)).toBe(1800);
    expect(expiresInSeconds).toBe(1800);
  });

  it('verify trả userId, jti, iat, exp; mỗi token một jti', () => {
    const s = service();
    const a = s.verify(s.issue(7).token);
    const b = s.verify(s.issue(7).token);
    expect(a.userId).toBe(7);
    expect(a.tokenId).not.toBe(b.tokenId);
    expect(a.expiresAtMs - a.issuedAtMs).toBe(900_000);
  });

  it('issuedAfterMs → iat là giây kế tiếp sau mốc (token mới sau khi thu hồi)', () => {
    const s = service();
    const mark = Date.now();
    const v = s.verify(s.issue(7, mark).token);
    expect(v.issuedAtMs).toBe((Math.floor(mark / 1000) + 1) * 1000);
    // exp tính từ iat đã đặt (jsonwebtoken dùng payload.iat làm mốc): thời hạn vẫn đúng 15 phút
    expect(v.expiresAtMs - v.issuedAtMs).toBe(900_000);
  });

  it('refresh token: ngẫu nhiên, không phải JWT, hạn REFRESH_TOKEN_TTL_DAYS; hashRefreshToken từ chối chuỗi sai dạng (Q-012)', () => {
    const s = service({ REFRESH_TOKEN_TTL_DAYS: '3' });
    const now = new Date('2026-11-01T00:00:00Z');
    const a = s.newRefreshToken(now);
    const b = s.newRefreshToken(now);
    expect(a.token).not.toBe(b.token);
    expect(a.token.split('.')).toHaveLength(1);
    expect(a.expiresAt.toISOString()).toBe('2026-11-04T00:00:00.000Z');
    expect(s.hashRefreshToken(a.token)).toBe(a.hash);
    expect(s.hashRefreshToken('khong-dung-dang')).toBeNull();
    expect(s.hashRefreshToken(a.token + 'x')).toBeNull();
    // refresh token KHÔNG xác minh được như access token
    expect(() => s.verify(a.token)).toThrow(UnauthorizedError);
  });

  it('token hết hạn → 401', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-16T00:00:00Z'));
    const s = service({ JWT_EXPIRES_IN: '60' });
    const { token } = s.issue(1);
    vi.setSystemTime(new Date('2026-10-16T00:01:01Z'));
    expect(() => s.verify(token)).toThrow(UnauthorizedError);
  });

  it('từ chối: sai khóa, HS512 cùng khóa (đổi thuật toán), alg none, sửa payload, thiếu jti, sub không phải số', () => {
    const s = service();
    const forge = (secret: string, algorithm: 'HS256' | 'HS512', payload: object, jwtid?: string) =>
      new JwtService({ secret }).sign(payload, { algorithm, expiresIn: 600, ...(jwtid ? { jwtid } : {}) });
    const valid = s.issue(1).token;
    const [h, , sig] = valid.split('.');
    const tampered = `${h}.${Buffer.from(JSON.stringify({ sub: '2', jti: 'x', iat: 1, exp: 9_999_999_999 })).toString('base64url')}.${sig}`;
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: '1', jti: 'x', iat: Math.floor(Date.now() / 1000), exp: 9_999_999_999 }),
    ).toString('base64url')}.`;
    const cases = [
      forge('khoa-khac-hoan-toan-0123456789-abcdefgh', 'HS256', { sub: '1' }, 'j'),
      forge(SECRET, 'HS512', { sub: '1' }, 'j'),
      none,
      tampered,
      forge(SECRET, 'HS256', { sub: '1' }),
      forge(SECRET, 'HS256', { sub: 'admin' }, 'j'),
      'abc',
    ];
    for (const t of cases) expect(() => s.verify(t), t).toThrow(UnauthorizedError);
  });

  it('không có JWT_SECRET (máy dev): mỗi tiến trình một khóa tạm; token của khóa này không dùng được ở khóa kia', () => {
    const cfg = loadConfig({});
    const make = () => new JwtTokenService({ getOrThrow: () => cfg } as unknown as ConfigService);
    const a = make();
    const b = make();
    expect(() => b.verify(a.issue(1).token)).toThrow(UnauthorizedError);
  });
});
