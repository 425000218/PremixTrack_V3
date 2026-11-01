// Cấu hình (server/.env): không có mặc định cho bí mật; chặn chạy lên DB của bản cũ; múi giờ hợp lệ (G9).
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/configuration.js';

describe('loadConfig', () => {
  it('env rỗng: chạy được, CSDL chưa cấu hình, DB PremixTrack_V3, múi giờ Việt Nam', () => {
    const c = loadConfig({});
    expect(c.port).toBe(3000);
    expect(c.timeZone).toBe('Asia/Ho_Chi_Minh');
    expect(c.database).toMatchObject({ configured: false, name: 'PremixTrack_V3', port: 1433, user: '', password: '' });
  });

  it('đủ host, user, mật khẩu thì coi là đã cấu hình', () => {
    const c = loadConfig({ DB_HOST: 'db.local', DB_USER: 'app', DB_PASSWORD: 'x', DB_PORT: '14333', DB_ENCRYPT: 'true' });
    expect(c.database).toMatchObject({ configured: true, port: 14333, encrypt: true });
  });

  it.each(['PremixTrackDB', 'PremixTrack_DB', 'premixtrackdb'])('từ chối DB_NAME=%s (DB của bản cũ)', (name) => {
    expect(() => loadConfig({ DB_NAME: name })).toThrow(/bản cũ/);
  });

  it('từ chối múi giờ sai, cổng sai, boolean sai', () => {
    expect(() => loadConfig({ APP_TIMEZONE: 'Asia/Hanoi_Typo' })).toThrow(/APP_TIMEZONE/);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ DB_ENCRYPT: 'co' })).toThrow(/DB_ENCRYPT/);
  });
});

describe('loadConfig: JWT (bước 1)', () => {
  it('mặc định: chưa có khóa (máy dev sinh khóa tạm), access token 15 phút = 900 giây (Q-012, trước đó 8h), refresh 7 ngày, cookie không Secure ở dev', () => {
    expect(loadConfig({}).trustProxyHops).toBe(0); // RS-03: mặc định không tin X-Forwarded-For
    expect(loadConfig({ TRUST_PROXY: '1' }).trustProxyHops).toBe(1);
    expect(loadConfig({}).auth).toEqual({ jwtSecret: null, tokenTtlSeconds: 900, refreshTokenTtlDays: 7, cookieSecure: false });
  });

  it.each([
    ['8h', 28_800],
    ['30m', 1_800],
    ['90s', 90],
    ['3600', 3_600],
    ['1d', 86_400],
  ])('JWT_EXPIRES_IN=%s → %i giây', (raw, seconds) => {
    expect(loadConfig({ JWT_EXPIRES_IN: raw }).auth.tokenTtlSeconds).toBe(seconds);
  });

  it('REFRESH_TOKEN_TTL_DAYS đổi số ngày; COOKIE_SECURE mặc định theo NODE_ENV=production và ghi đè được (Q-012)', () => {
    expect(loadConfig({ REFRESH_TOKEN_TTL_DAYS: '30' }).auth.refreshTokenTtlDays).toBe(30);
    for (const raw of ['0', '-1', '1.5', 'bay']) expect(() => loadConfig({ REFRESH_TOKEN_TTL_DAYS: raw }), raw).toThrow(/REFRESH_TOKEN_TTL_DAYS/);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'k'.repeat(32) }).auth.cookieSecure).toBe(true);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'k'.repeat(32), COOKIE_SECURE: 'false' }).auth.cookieSecure).toBe(false);
    expect(loadConfig({ COOKIE_SECURE: 'true' }).auth.cookieSecure).toBe(true);
    expect(() => loadConfig({ COOKIE_SECURE: 'co' })).toThrow(/COOKIE_SECURE/);
  });

  it('từ chối hạn sai dạng hoặc bằng 0', () => {
    for (const raw of ['8 giờ', '-1h', '0', '1.5h', 'h']) expect(() => loadConfig({ JWT_EXPIRES_IN: raw }), raw).toThrow(/JWT_EXPIRES_IN/);
  });

  it('khóa ngắn hơn 32 ký tự bị từ chối; production bắt buộc có khóa', () => {
    expect(() => loadConfig({ JWT_SECRET: 'ngan' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    const secret = 'x'.repeat(32);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: secret }).auth.jwtSecret).toBe(secret);
  });
});
