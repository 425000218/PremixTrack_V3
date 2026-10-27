// Domain M09: đổi ngày theo múi giờ ứng dụng sang UTC (G9) và che giá trị bí mật trong chi tiết nhật ký. Hàm thuần.
import { describe, expect, it } from 'vitest';
import { isCalendarDate, maskSecrets, nextDay, startOfDayUtc } from '../../src/modules/audit/domain/auditView.js';

describe('AC-ADM-03.1: ngày lịch và khoảng UTC', () => {
  it.each([
    ['2026-10-27', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-10-32', false],
    ['27/10/2026', false],
    ['', false],
  ])('isCalendarDate(%s) = %s', (value, expected) => {
    expect(isCalendarDate(value)).toBe(expected);
  });

  it('nextDay qua cuối tháng, cuối năm', () => {
    expect(nextDay('2026-10-31')).toBe('2026-11-01');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
  });

  it('00:00 ngày 01/10/2026 giờ Việt Nam (UTC+7) = 17:00 UTC ngày 30/09', () => {
    expect(startOfDayUtc('2026-10-01', 'Asia/Ho_Chi_Minh').toISOString()).toBe('2026-09-30T17:00:00.000Z');
  });

  it('UTC giữ nguyên; múi giờ có giờ mùa hè vẫn đúng 00:00 địa phương', () => {
    expect(startOfDayUtc('2026-10-01', 'UTC').toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(startOfDayUtc('2026-07-01', 'America/New_York').toISOString()).toBe('2026-07-01T04:00:00.000Z');
    expect(startOfDayUtc('2026-01-01', 'America/New_York').toISOString()).toBe('2026-01-01T05:00:00.000Z');
  });
});

describe('AC-ADM-03.1: che mật khẩu, token trong chi tiết', () => {
  it('null giữ null; chi tiết thường (BR-53) giữ nguyên', () => {
    expect(maskSecrets(null)).toBeNull();
    const detail = '{"old":{"blockedQtyKg":100},"new":{"blockedQtyKg":200}}';
    expect(maskSecrets(detail)).toBe(detail);
    expect(maskSecrets('{"added":["role.view"],"removed":[]}')).toBe('{"added":["role.view"],"removed":[]}');
  });

  it('khóa JSON bí mật bị che, khóa khác giữ nguyên', () => {
    expect(maskSecrets('{"password":"abc 123","passwordHash":"$2b$12$x","accessToken":"a.b.c","note":"ok"}')).toBe(
      '{"password":"***","passwordHash":"***","accessToken":"***","note":"ok"}',
    );
  });

  it('dạng văn bản "khóa: giá trị" bị che', () => {
    expect(maskSecrets('Đặt lại mật khẩu: Abc12345 cho user; token=xyz')).toBe('Đặt lại mật khẩu: *** cho user; token=***');
  });
});
