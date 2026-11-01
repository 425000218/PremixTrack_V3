// Lớp Service của F01a với repository, hasher, token, audit giả (đặc tả E.0: test service bằng repository giả).
import { beforeEach, describe, expect, it } from 'vitest';
import { TooManyRequestsError, UnauthorizedError, ValidationError } from '../../src/common/errors.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { createRefreshToken, isRefreshTokenFormat, hashRefreshToken } from '../../src/modules/auth/infrastructure/refresh-token.js';
import type { IssuedToken, NewRefreshToken, TokenService, VerifiedToken } from '../../src/modules/auth/ports.js';
import { AuthenticateRequestService, LOGIN_REQUIRED, SESSION_INVALID } from '../../src/modules/auth/services/authenticate-request.service.js';
import { CHANGE_PASSWORD_THROTTLED, ChangePasswordService, WRONG_CURRENT_PASSWORD } from '../../src/modules/auth/services/change-password.service.js';
import { CreateInitialAdminService } from '../../src/modules/auth/services/create-initial-admin.service.js';
import { issuedAfterForLogin, LOGIN_FAILED, LOGIN_THROTTLED, LoginService } from '../../src/modules/auth/services/login.service.js';
import { LogoutService } from '../../src/modules/auth/services/logout.service.js';
import { RefreshSessionService } from '../../src/modules/auth/services/refresh-session.service.js';
import { ADMIN_PERMISSIONS, PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { FakeAuthUserRepository, FakeClock, FakeHasher, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';

const T0 = Date.UTC(2026, 9, 16, 1, 0, 0);
const IP = '192.0.2.1';
const ACCESS_TTL_SECONDS = 900; // 15 phút (Q-012)

/** Token giả: "t<n>" ↔ thông tin đã phát; iat theo đồng hồ giả (hoặc giây sau mốc issuedAfterMs như JwtTokenService). */
class FakeTokens implements TokenService {
  private n = 0;
  readonly issued = new Map<string, VerifiedToken>();

  constructor(private readonly clock: FakeClock) {}

  issue(userId: number, issuedAfterMs?: number): IssuedToken {
    const token = `t${++this.n}`;
    const iatSec = issuedAfterMs === undefined ? Math.floor(this.clock.nowMs / 1000) : Math.floor(issuedAfterMs / 1000) + 1;
    this.issued.set(token, { userId, tokenId: `jti-${this.n}`, issuedAtMs: iatSec * 1000, expiresAtMs: (iatSec + ACCESS_TTL_SECONDS) * 1000 });
    return { token, expiresInSeconds: ACCESS_TTL_SECONDS };
  }

  newRefreshToken(now: Date): NewRefreshToken {
    return createRefreshToken(now, 7);
  }

  hashRefreshToken(token: string): string | null {
    return isRefreshTokenFormat(token) ? hashRefreshToken(token) : null;
  }

  verify(token: string): VerifiedToken {
    const v = this.issued.get(token);
    if (!v || v.expiresAtMs <= this.clock.nowMs) throw new UnauthorizedError(SESSION_INVALID);
    return v;
  }
}

function setup() {
  const clock = new FakeClock(T0);
  const hasher = new FakeHasher();
  const users = new FakeAuthUserRepository([
    fakeUser(1, 'admin', 'ADMIN', 'h:matkhau-admin'),
    fakeUser(2, 'nhamay', 'FACTORY', 'h:matkhau-nm', [3, 1]),
    { ...fakeUser(3, 'bikhoa', 'VIEWER', 'h:matkhau-khoa'), user: { ...fakeUser(3, 'bikhoa', 'VIEWER', '').user, isActive: false } },
  ]);
  const tokens = new FakeTokens(clock);
  const refresh = new FakeRefreshTokenRepository((id) => users.users.get(id)?.user.isActive ?? false);
  const revoked = new InMemoryTokenRevocationStore();
  const attempts = new InMemoryLoginAttemptStore();
  const audit = new RecordingAuditWriter();
  const appClock = clock.asAppClock();
  return {
    clock,
    hasher,
    users,
    tokens,
    revoked,
    refresh,
    attempts,
    audit,
    login: new LoginService(users, hasher, tokens, attempts, audit, appClock, revoked, refresh),
    refreshSession: new RefreshSessionService(users, tokens, refresh, revoked, appClock),
    authenticate: new AuthenticateRequestService(tokens, revoked, users, appClock),
    changePassword: new ChangePasswordService(users, hasher, tokens, revoked, audit, appClock, attempts, refresh),
    logout: new LogoutService(tokens, revoked, refresh, users, audit, appClock),
    createAdmin: new CreateInitialAdminService(users, hasher),
  };
}

describe('LoginService', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('đúng tên, mật khẩu → token + người dùng có quyền; không có hash; ghi nhật ký SUCCESS', async () => {
    const r = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    expect(r).toMatchObject({ accessToken: 't1', tokenType: 'Bearer', expiresIn: ACCESS_TTL_SECONDS });
    expect(r.user.permissions).toEqual(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p)));
    expect(JSON.stringify(r)).not.toMatch(/passwordHash|h:matkhau/);
    expect(s.audit.entries).toEqual([expect.objectContaining({ userId: 1, action: 'auth.login', result: 'SUCCESS', ipAddress: IP })]);
  });

  it.each([
    ['sai mật khẩu', 'admin', 'sai-roi', 1, 'Sai mật khẩu'],
    ['tên không tồn tại', 'khongco', 'matkhau-admin', null, 'Tên đăng nhập không tồn tại'],
    ['tài khoản bị khóa (mật khẩu đúng)', 'bikhoa', 'matkhau-khoa', 3, 'Tài khoản đang bị khóa'],
  ])('%s → 401 cùng một thông báo chung, ghi nhật ký FAILURE', async (_case, username, password, userId, detail) => {
    const err = await s.login.execute({ username, password, ipAddress: IP }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as Error).message).toBe(LOGIN_FAILED);
    expect(s.audit.entries).toEqual([expect.objectContaining({ userId, username, action: 'auth.login', result: 'FAILURE', detail })]);
    expect(s.tokens.issued.size).toBe(0);
  });

  it('tên không tồn tại vẫn so bcrypt với hash giả (thời gian phản hồi tương đương)', async () => {
    await s.login.execute({ username: 'khongco', password: 'x', ipAddress: IP }).catch(() => undefined);
    expect(s.hasher.verifyCalls).toHaveLength(1);
    expect(s.hasher.verifyCalls[0].hash).toMatch(/^\$2b\$12\$/);
  });

  it('lần sai thứ 6 trong 15 phút → 429 kể cả mật khẩu đúng, không gọi CSDL, không ghi nhật ký', async () => {
    for (let i = 0; i < 5; i++) {
      s.clock.advance(60_000);
      await expect(s.login.execute({ username: 'admin', password: 'sai', ipAddress: IP })).rejects.toBeInstanceOf(UnauthorizedError);
    }
    const audited = s.audit.entries.length;
    const err = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TooManyRequestsError);
    expect((err as TooManyRequestsError).message).toBe(LOGIN_THROTTLED);
    // lần sai đầu ở T0 + 1 phút, bây giờ T0 + 5 phút → còn 11 phút = 660 giây
    expect((err as TooManyRequestsError).retryAfterSeconds).toBe(660);
    expect(s.hasher.verifyCalls).toHaveLength(5);
    expect(s.audit.entries).toHaveLength(audited);
  });

  it('IP khác không bị chặn; hết 15 phút thì IP cũ đăng nhập lại được', async () => {
    for (let i = 0; i < 5; i++) await s.login.execute({ username: 'admin', password: 'sai', ipAddress: IP }).catch(() => undefined);
    await expect(s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: '192.0.2.2' })).resolves.toBeDefined();
    s.clock.advance(15 * 60_000);
    await expect(s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP })).resolves.toBeDefined();
  });

  it('RS-02: 20 request đăng nhập sai chạy song song chỉ được so mật khẩu tối đa 5 lần, còn lại 429', async () => {
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => s.login.execute({ username: 'admin', password: 'sai', ipAddress: IP })));
    expect(s.hasher.verifyCalls).toHaveLength(5);
    expect(results.filter((r) => r.status === 'rejected' && r.reason instanceof TooManyRequestsError)).toHaveLength(15);
  });

  it('đăng nhập đúng không tính là lần sai', async () => {
    for (let i = 0; i < 10; i++) await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    expect(s.attempts.failures(IP, s.clock.nowMs)).toEqual([]);
  });
});

describe('AuthenticateRequestService (Guard gọi mỗi request)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('không có token → 401 "Yêu cầu đăng nhập"; token lạ → 401', async () => {
    await expect(s.authenticate.execute(null)).rejects.toThrow(LOGIN_REQUIRED);
    await expect(s.authenticate.execute('khong-phai-token')).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('đọc lại người dùng từ CSDL mỗi request: đổi quyền, khóa tài khoản có hiệu lực ngay (A6)', async () => {
    const { accessToken } = await s.login.execute({ username: 'nhamay', password: 'matkhau-nm', ipAddress: IP });
    const before = s.users.sessionReads;
    const first = await s.authenticate.execute(accessToken);
    expect(first.user).toMatchObject({ userId: 2, factoryScope: 'ASSIGNED', factoryIds: [3, 1] });
    s.users.users.get(2)!.user.permissions = [];
    expect((await s.authenticate.execute(accessToken)).user.permissions).toEqual([]);
    s.users.users.get(2)!.user.isActive = false;
    await expect(s.authenticate.execute(accessToken)).rejects.toThrow(SESSION_INVALID);
    expect(s.users.sessionReads - before).toBe(3);
  });

  it('tài khoản đã bị xóa → 401', async () => {
    const { accessToken } = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    s.users.users.delete(1);
    await expect(s.authenticate.execute(accessToken)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('token hết hạn → 401', async () => {
    const { accessToken } = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    s.clock.advance(ACCESS_TTL_SECONDS * 1000);
    await expect(s.authenticate.execute(accessToken)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('LogoutService', () => {
  it('thu hồi token đang dùng → request sau 401; token khác của cùng người vẫn dùng được', async () => {
    const s = setup();
    const a = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    const b = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    await s.logout.execute({ bearerToken: a.accessToken, refreshToken: null, ipAddress: IP });
    await expect(s.authenticate.execute(a.accessToken)).rejects.toThrow(SESSION_INVALID);
    await expect(s.authenticate.execute(b.accessToken)).resolves.toBeDefined();
  });

  it('không có token hoặc token hỏng: không lỗi, không ghi nhật ký', async () => {
    const s = setup();
    await expect(s.logout.execute({ bearerToken: null, refreshToken: null, ipAddress: IP })).resolves.toBeUndefined();
    await expect(s.logout.execute({ bearerToken: 'hong', refreshToken: 'khong-dung-dang', ipAddress: IP })).resolves.toBeUndefined();
    expect(s.audit.entries).toEqual([]);
  });

  it('AC-ALL-03.4: thu hồi refresh token trong CSDL (chỉ token của cookie) và ghi nhật ký auth.logout kèm tên đăng nhập', async () => {
    const s = setup();
    const a = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    const b = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    s.audit.entries.length = 0;
    await s.logout.execute({ bearerToken: a.accessToken, refreshToken: a.refresh.token, ipAddress: IP });
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    await expect(s.refreshSession.execute({ refreshToken: b.refresh.token, ipAddress: IP })).resolves.toBeDefined();
    expect(s.audit.entries).toEqual([expect.objectContaining({ action: 'auth.logout', result: 'SUCCESS', userId: 1, username: 'admin', ipAddress: IP })]);
  });

  it('AC-ALL-03.4: access token đã hết hạn nhưng cookie còn: vẫn thu hồi refresh token, không ghi nhật ký (không biết người dùng)', async () => {
    const s = setup();
    const a = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    s.audit.entries.length = 0;
    s.clock.advance(ACCESS_TTL_SECONDS * 1000);
    await s.logout.execute({ bearerToken: a.accessToken, refreshToken: a.refresh.token, ipAddress: IP });
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    expect(s.audit.entries).toEqual([]);
  });
});

describe('Đăng nhập phát refresh token (AC-ALL-03.1)', () => {
  it('lưu HASH (không lưu chuỗi gốc), hạn 7 ngày tính từ lúc đăng nhập, mỗi lần đăng nhập một token khác', async () => {
    const s = setup();
    const a = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    const b = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    expect(a.refresh.token).not.toBe(b.refresh.token);
    expect(isRefreshTokenFormat(a.refresh.token)).toBe(true);
    expect(a.refresh.expiresAt.getTime()).toBe(T0 + 7 * 86_400_000);
    expect(s.refresh.rows).toHaveLength(2);
    expect(s.refresh.rows[0].hash).toBe(hashRefreshToken(a.refresh.token));
    expect(s.refresh.rows.some((r) => r.hash === a.refresh.token)).toBe(false);
  });

  it('đăng nhập sai hoặc tài khoản khóa: không phát refresh token', async () => {
    const s = setup();
    await expect(s.login.execute({ username: 'admin', password: 'sai', ipAddress: IP })).rejects.toThrow(LOGIN_FAILED);
    await expect(s.login.execute({ username: 'bikhoa', password: 'matkhau-khoa', ipAddress: IP })).rejects.toThrow(LOGIN_FAILED);
    expect(s.refresh.rows).toEqual([]);
  });
});

describe('RefreshSessionService (AC-ALL-03.2, .3, .6)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });
  const login = () => s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });

  it('AC-ALL-03.2: xoay vòng → access token mới + người dùng + refresh token mới; token cũ không dùng lại được', async () => {
    const a = await login();
    s.clock.advance(60_000);
    const r = await s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP });
    expect(r).toMatchObject({ tokenType: 'Bearer', expiresIn: ACCESS_TTL_SECONDS, user: { userId: 1, username: 'admin' } });
    expect(r.accessToken).not.toBe(a.accessToken);
    expect(r.refresh.token).not.toBe(a.refresh.token);
    expect(r.refresh.expiresAt.getTime()).toBe(T0 + 60_000 + 7 * 86_400_000);
    await expect(s.authenticate.execute(r.accessToken)).resolves.toBeDefined();
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
  });

  it('AC-ALL-03.2: đọc lại người dùng từ CSDL (A6): quyền đổi giữa hai lần refresh thì access token mới phản ánh', async () => {
    const a = await login();
    const reads = s.users.sessionReads;
    await s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP });
    expect(s.users.sessionReads).toBe(reads + 1);
  });

  it('AC-ALL-03.3: dùng lại token đã xoay → 401 và token mới (đang cầm) cũng hết dùng; có ghi nhận phát hiện dùng lại', async () => {
    const a = await login();
    const b = await s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP });
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    expect(s.refresh.reuseDetected).toEqual([1]);
    await expect(s.refreshSession.execute({ refreshToken: b.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    expect(s.refresh.liveCount(1)).toBe(0);
  });

  it('hết hạn sau 7 ngày → 401', async () => {
    const a = await login();
    s.clock.advance(7 * 86_400_000);
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
  });

  it.each([[null], [''], ['khong-dung-dang'], ['A'.repeat(42)], ['A'.repeat(44)], ['A'.repeat(42) + '+']])(
    'cookie %j sai dạng → 401 mà không hỏi CSDL',
    async (cookie) => {
      let called = 0;
      const rotate = s.refresh.rotate.bind(s.refresh);
      s.refresh.rotate = async (...args) => {
        called += 1;
        return rotate(...args);
      };
      await expect(s.refreshSession.execute({ refreshToken: cookie, ipAddress: IP })).rejects.toBeInstanceOf(UnauthorizedError);
      expect(called).toBe(0);
    },
  );

  it('chuỗi đúng dạng nhưng không có trong CSDL → 401 cùng thông báo', async () => {
    await expect(s.refreshSession.execute({ refreshToken: 'A'.repeat(43), ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
  });

  it('tài khoản bị khóa sau khi đăng nhập → 401, không phát token mới (SP không thu hồi ở nhánh này; việc thu hồi do dịch vụ khóa tài khoản làm)', async () => {
    const a = await login();
    s.users.users.get(1)!.user.isActive = false;
    await expect(s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    expect(s.refresh.rows).toHaveLength(1);
    expect(s.refresh.rows[0].usedAt).toBeNull();
  });

  it('sau khi đổi mật khẩu ở máy khác: access token mới của lần refresh không bị mốc thu hồi quét nhầm (cùng giây)', async () => {
    const a = await login();
    s.revoked.revokeUserTokensUpTo(1, T0);
    const r = await s.refreshSession.execute({ refreshToken: a.refresh.token, ipAddress: IP });
    await expect(s.authenticate.execute(r.accessToken)).resolves.toBeDefined();
  });
});

describe('ChangePasswordService', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  async function session(username = 'admin', password = 'matkhau-admin') {
    const r = await s.login.execute({ username, password, ipAddress: IP });
    return { token: r.accessToken, user: r.user };
  }

  it('mật khẩu hiện tại sai → 400, hash giữ nguyên, ghi nhật ký FAILURE, token cũ vẫn dùng được (AC-01.06)', async () => {
    const { token, user } = await session();
    const err = await s.changePassword
      .execute({ user, currentPassword: 'sai', newPassword: 'matkhau-moi-1', ipAddress: IP })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).message).toBe(WRONG_CURRENT_PASSWORD);
    expect(s.users.users.get(1)!.passwordHash).toBe('h:matkhau-admin');
    expect(s.users.passwordChanges).toEqual([]);
    expect(s.audit.entries.at(-1)).toMatchObject({ action: 'auth.change-password', result: 'FAILURE' });
    await expect(s.authenticate.execute(token)).resolves.toBeDefined();
  });

  it('RS-07: sai mật khẩu hiện tại lần thứ 6 trong 15 phút → 429 kể cả mật khẩu đúng; đúng ở lần trước thì không tính', async () => {
    const { user } = await session();
    for (let i = 0; i < 5; i++) {
      await expect(s.changePassword.execute({ user, currentPassword: 'sai', newPassword: 'matkhau-moi-1', ipAddress: IP })).rejects.toBeInstanceOf(ValidationError);
    }
    const err = await s.changePassword.execute({ user, currentPassword: 'matkhau-admin', newPassword: 'matkhau-moi-1', ipAddress: IP }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TooManyRequestsError);
    expect((err as Error).message).toBe(CHANGE_PASSWORD_THROTTLED);
    expect(s.users.passwordChanges).toEqual([]);
  });

  it('mật khẩu mới < 8 ký tự → 400, không đọc CSDL', async () => {
    const { user } = await session();
    await expect(s.changePassword.execute({ user, currentPassword: 'matkhau-admin', newPassword: '1234567', ipAddress: IP })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(s.users.passwordChanges).toEqual([]);
  });

  it('đúng → lưu HASH mới (không lưu mật khẩu thô); mọi token cũ 401; token mới dùng được (plan D10)', async () => {
    const { token, user } = await session();
    const other = await session(); // phiên ở máy khác
    s.clock.advance(1500);
    const r = await s.changePassword.execute({ user, currentPassword: 'matkhau-admin', newPassword: 'matkhau-moi-1', ipAddress: IP });
    expect(s.users.passwordChanges).toEqual([{ userId: 1, passwordHash: 'h:matkhau-moi-1', ipAddress: IP }]);
    expect(r).toMatchObject({ tokenType: 'Bearer', expiresIn: ACCESS_TTL_SECONDS });
    await expect(s.authenticate.execute(token)).rejects.toThrow(SESSION_INVALID);
    await expect(s.authenticate.execute(other.token)).rejects.toThrow(SESSION_INVALID);
    await expect(s.authenticate.execute(r.accessToken)).resolves.toMatchObject({ user: { userId: 1 } });
  });

  it('token phát trong cùng giây với lúc đổi mật khẩu cũng bị thu hồi (iat chỉ có độ phân giải giây)', async () => {
    s.clock.nowMs = T0 + 400; // phát lúc giây T0, ms 400
    const { token, user } = await session();
    s.clock.nowMs = T0 + 900; // đổi mật khẩu cùng giây
    const r = await s.changePassword.execute({ user, currentPassword: 'matkhau-admin', newPassword: 'matkhau-moi-1', ipAddress: IP });
    await expect(s.authenticate.execute(token)).rejects.toThrow(SESSION_INVALID);
    await expect(s.authenticate.execute(r.accessToken)).resolves.toBeDefined();
  });

  it('hồi quy (bước 2): đăng nhập lại bằng mật khẩu mới trong CÙNG GIÂY với lúc đổi → token mới dùng được', async () => {
    s.clock.nowMs = T0 + 200;
    const { user } = await session();
    s.clock.nowMs = T0 + 500;
    await s.changePassword.execute({ user, currentPassword: 'matkhau-admin', newPassword: 'matkhau-moi-1', ipAddress: IP });
    s.clock.nowMs = T0 + 800; // máy khác đăng nhập ngay, vẫn trong giây T0
    const again = await s.login.execute({ username: 'admin', password: 'matkhau-moi-1', ipAddress: IP });
    await expect(s.authenticate.execute(again.accessToken)).resolves.toMatchObject({ user: { userId: 1 } });
  });
});

describe('issuedAfterForLogin (iat sau mốc thu hồi)', () => {
  it('chưa có mốc → undefined; mốc cùng giây → mốc; mốc ở giây trước → undefined (không làm lùi iat, exp)', () => {
    expect(issuedAfterForLogin(undefined, T0 + 500)).toBeUndefined();
    expect(issuedAfterForLogin(T0 + 100, T0 + 999)).toBe(T0 + 100);
    expect(issuedAfterForLogin(T0 + 999, T0 + 1000)).toBeUndefined();
    expect(issuedAfterForLogin(T0 - 3_600_000, T0)).toBeUndefined();
  });
});

describe('CreateInitialAdminService', () => {
  it('đúng → gọi repository với hash, không có mật khẩu thô', async () => {
    const s = setup();
    const r = await s.createAdmin.execute({ username: ' quantri ', fullName: ' Quản trị ', email: '', password: 'matkhau-dau-tien' });
    expect(r).toEqual({ userId: 101, username: 'quantri' });
    expect(s.users.created).toEqual([{ username: 'quantri', fullName: 'Quản trị', email: null, passwordHash: 'h:matkhau-dau-tien' }]);
  });

  it('tên sai mẫu, họ tên rỗng, email sai, mật khẩu < 8 → 400 kèm từng trường, không ghi', async () => {
    const s = setup();
    const err = (await s.createAdmin
      .execute({ username: 'a b', fullName: ' ', email: 'khong-co-a-cong', password: 'ngan' })
      .catch((e: unknown) => e)) as ValidationError;
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.details.map((d) => d.field).sort()).toEqual(['email', 'fullName', 'password', 'username']);
    expect(s.users.created).toEqual([]);
  });
});

describe('ChangePasswordService và refresh token (AC-ALL-03.5)', () => {
  it('thu hồi mọi refresh token của người đó (kể cả máy khác), phát một token mới cho phiên đang đổi; người khác không bị đụng', async () => {
    const s = setup();
    const here = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    const other = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    const nm = await s.login.execute({ username: 'nhamay', password: 'matkhau-nm', ipAddress: IP });
    s.clock.advance(1000);
    const res = await s.changePassword.execute({ user: here.user, currentPassword: 'matkhau-admin', newPassword: 'matkhau-moi-1', ipAddress: IP });

    await expect(s.refreshSession.execute({ refreshToken: here.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    await expect(s.refreshSession.execute({ refreshToken: other.refresh.token, ipAddress: IP })).rejects.toThrow(SESSION_INVALID);
    await expect(s.refreshSession.execute({ refreshToken: nm.refresh.token, ipAddress: IP })).resolves.toBeDefined();

    // Token mới của phiên đang đổi dùng được ngay, nên người dùng không bị đẩy ra trang đăng nhập khi access token hết hạn.
    expect(res.refresh.token).not.toBe(here.refresh.token);
    await expect(s.refreshSession.execute({ refreshToken: res.refresh.token, ipAddress: IP })).resolves.toMatchObject({ user: { userId: 1 } });
  });

  it('mật khẩu hiện tại sai: không thu hồi gì', async () => {
    const s = setup();
    const a = await s.login.execute({ username: 'admin', password: 'matkhau-admin', ipAddress: IP });
    await expect(s.changePassword.execute({ user: a.user, currentPassword: 'sai', newPassword: 'matkhau-moi-1', ipAddress: IP })).rejects.toBeInstanceOf(ValidationError);
    expect(s.refresh.liveCount(1)).toBe(1);
  });
});
