// Refresh token (Q-012, US-ALL-03; AC-ALL-03.1, .2): hàm thuần sinh, băm, kiểm dạng; cookie đặt đúng cờ, đọc đúng một cookie.
// Không cần CSDL, không cần Nest.
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { API_PREFIX } from '../../src/app.setup.js';
import { createRefreshToken, hashRefreshToken, isRefreshTokenFormat } from '../../src/modules/auth/infrastructure/refresh-token.js';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  clearRefreshCookie,
  refreshTokenOf,
  setRefreshCookie,
} from '../../src/modules/auth/guards/refresh-cookie.js';

const NOW = new Date('2026-11-01T01:00:00Z');

describe('createRefreshToken / hashRefreshToken', () => {
  it('băm SHA-256 hex 64 ký tự (vector chuẩn của "abc")', () => {
    expect(hashRefreshToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('32 byte ngẫu nhiên → 43 ký tự base64url (không + / =); hash khớp SHA-256 của chuỗi; hạn đúng số ngày từ `now`', () => {
    const t = createRefreshToken(NOW, 7, () => Buffer.alloc(32, 0xfb));
    expect(t.token).toHaveLength(43);
    expect(t.token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(t.hash).toBe(createHash('sha256').update(t.token).digest('hex'));
    expect(t.expiresAt.toISOString()).toBe('2026-11-08T01:00:00.000Z');
    expect(isRefreshTokenFormat(t.token)).toBe(true);
  });

  it('mỗi lần sinh một token khác nhau, hash khác nhau', () => {
    const a = createRefreshToken(NOW, 7);
    const b = createRefreshToken(NOW, 7);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
  });

  it.each([[''], ['A'.repeat(42)], ['A'.repeat(44)], ['A'.repeat(42) + '+'], ['A'.repeat(42) + '='], ['A'.repeat(42) + ' '], ['é'.repeat(43)]])(
    'từ chối chuỗi sai dạng %j',
    (value) => {
      expect(isRefreshTokenFormat(value)).toBe(false);
    },
  );
});

describe('cookie refresh (AC-ALL-03.1)', () => {
  const req = (cookie?: string) => ({ headers: cookie === undefined ? {} : { cookie } }) as Request;

  it('tên cookie và Path khớp tiền tố API (Path=/api/v1/auth, giữ để /logout đọc được cookie)', () => {
    expect(REFRESH_COOKIE_NAME).toBe('pt_refresh');
    expect(REFRESH_COOKIE_PATH).toBe(`/${API_PREFIX}/auth`);
    expect(REFRESH_COOKIE_PATH).toBe('/api/v1/auth');
  });

  it.each([
    [undefined, null],
    ['', null],
    ['a=1; b=2', null],
    ['pt_refresh=', ''],
    ['pt_refresh=abc', 'abc'],
    ['a=1; pt_refresh=abc; b=2', 'abc'],
    ['a=1;pt_refresh=abc', 'abc'],
    ['xpt_refresh=abc', null],
    ['pt_refresh_old=abc', null],
    ['pt_refresh=%E0%A4%A', null],
    ['pt_refresh=a%2Bb', 'a+b'],
  ])('đọc từ header Cookie %j → %j', (header, expected) => {
    expect(refreshTokenOf(req(header))).toBe(expected);
  });

  function fakeRes() {
    const calls: { kind: 'set' | 'clear'; name: string; value?: string; options: Record<string, unknown> }[] = [];
    const res = {
      cookie: (name: string, value: string, options: Record<string, unknown>) => calls.push({ kind: 'set', name, value, options }),
      clearCookie: (name: string, options: Record<string, unknown>) => calls.push({ kind: 'clear', name, options }),
    } as unknown as Response;
    return { res, calls };
  }

  it('đặt cookie: HttpOnly, SameSite=Strict, Path=/api/v1/auth, hạn = hạn token; Secure theo tham số', () => {
    const expiresAt = new Date('2026-11-08T01:00:00Z');
    for (const secure of [true, false]) {
      const { res, calls } = fakeRes();
      setRefreshCookie(res, 'tok', expiresAt, secure);
      expect(calls).toEqual([
        { kind: 'set', name: 'pt_refresh', value: 'tok', options: { httpOnly: true, secure, sameSite: 'strict', path: '/api/v1/auth', expires: expiresAt } },
      ]);
    }
  });

  it('xóa cookie dùng ĐÚNG path và cờ đã đặt (khác path thì trình duyệt giữ cookie cũ)', () => {
    const { res, calls } = fakeRes();
    clearRefreshCookie(res, true);
    expect(calls).toEqual([{ kind: 'clear', name: 'pt_refresh', options: { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/v1/auth' } }]);
  });
});
