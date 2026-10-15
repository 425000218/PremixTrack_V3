// domain/loginThrottle.ts — đáp án tính tay (G4): 5 lần sai / 15 phút (900 000 ms) / IP.
import { describe, expect, it } from 'vitest';
import { LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS, loginRetryAfterSeconds, recentFailures } from '../../src/modules/auth/domain/loginThrottle.js';

const MIN = 60_000;

describe('loginThrottle', () => {
  it('hằng số đúng chốt 10/10/2026: 5 lần, 15 phút', () => {
    expect(LOGIN_MAX_FAILURES).toBe(5);
    expect(LOGIN_WINDOW_MS).toBe(900_000);
  });

  it('4 lần sai → chưa chặn', () => {
    expect(loginRetryAfterSeconds([0, MIN, 2 * MIN, 3 * MIN], 4 * MIN)).toBe(0);
  });

  it('5 lần sai ở phút 0,1,2,3,4; lúc phút 5 → chờ tới phút 15 = 600 giây', () => {
    // lần cũ nhất (phút 0) ra khỏi cửa sổ lúc 0 + 900 000 ms; (900 000 − 300 000) / 1000 = 600
    expect(loginRetryAfterSeconds([0, MIN, 2 * MIN, 3 * MIN, 4 * MIN], 5 * MIN)).toBe(600);
  });

  it('6 lần sai ở phút 0..5; lúc phút 5 → chờ tới khi lần thứ 2 (phút 1) ra khỏi cửa sổ = 660 giây', () => {
    // còn 6 lần, cần xuống còn 4: lần ở phút 1 ra lúc 60 000 + 900 000 = 960 000; (960 000 − 300 000) / 1000 = 660
    expect(loginRetryAfterSeconds([0, MIN, 2 * MIN, 3 * MIN, 4 * MIN, 5 * MIN], 5 * MIN)).toBe(660);
  });

  it('biên cửa sổ: đúng 15 phút sau lần sai đầu thì lần đó không còn tính; 1 ms trước đó còn chặn 1 giây', () => {
    const five = [0, MIN, 2 * MIN, 3 * MIN, 4 * MIN];
    expect(loginRetryAfterSeconds(five, 900_000)).toBe(0);
    expect(loginRetryAfterSeconds(five, 899_999)).toBe(1);
  });

  it('không phụ thuộc thứ tự đầu vào; bỏ lần sai ở tương lai', () => {
    expect(recentFailures([3, 1, 2, 50], 10, 100)).toEqual([1, 2, 3]);
    expect(loginRetryAfterSeconds([4 * MIN, 0, 2 * MIN, MIN, 3 * MIN], 5 * MIN)).toBe(600);
  });
});
