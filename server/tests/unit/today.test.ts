// todayIn (server/src/shared/time/today.ts, TASK-026, DEC-19): "hôm nay" theo APP_TIMEZONE, dùng chung server và CLI.
// Máy chủ chạy UTC: 0h–7h sáng giờ Việt Nam vẫn là "hôm qua" theo giờ máy — hàm phải trả ngày Việt Nam.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME_ZONE, isValidTimeZone, todayIn } from '../../src/common/time/today.js';

const VN = 'Asia/Ho_Chi_Minh';

describe('todayIn', () => {
  it('17:00 UTC là 00:00 ngày hôm sau ở Việt Nam (AC-T26.01)', () => {
    expect(todayIn(VN, new Date('2026-10-09T17:00:00Z'))).toBe('2026-10-10');
    expect(todayIn('UTC', new Date('2026-10-09T17:00:00Z'))).toBe('2026-10-09');
  });

  it('16:59:59 UTC vẫn là ngày cũ ở Việt Nam', () => {
    expect(todayIn(VN, new Date('2026-10-09T16:59:59Z'))).toBe('2026-10-09');
  });

  it('qua năm và qua tháng', () => {
    expect(todayIn(VN, new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
    expect(todayIn(VN, new Date('2026-02-28T18:30:00Z'))).toBe('2026-03-01');
  });

  it('đầu giờ sáng Việt Nam (lúc lịch cảnh báo chạy) đúng ngày Việt Nam', () => {
    expect(todayIn(VN, new Date('2026-10-09T23:30:00Z'))).toBe('2026-10-10'); // 06:30 VN
  });

  it('dạng YYYY-MM-DD có số 0 đầu', () => {
    expect(todayIn(VN, new Date('2026-01-04T03:00:00Z'))).toBe('2026-01-04');
  });
});

describe('isValidTimeZone', () => {
  it('nhận tên IANA, từ chối tên sai', () => {
    expect(isValidTimeZone(DEFAULT_TIME_ZONE)).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Asia/Hanoi_Typo')).toBe(false);
    expect(isValidTimeZone('GMT+7 nhé')).toBe(false);
  });
});
