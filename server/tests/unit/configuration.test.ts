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
