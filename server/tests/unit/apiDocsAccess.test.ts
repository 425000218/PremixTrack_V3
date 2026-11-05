// AC-DOC-01.x: cổng vào /api/docs (Basic Auth + quyền api-docs.view). Domain (đọc header) và service với repository giả.
import { beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenError, TooManyRequestsError, UnauthorizedError } from '../../src/common/errors.js';
import { isApiDocsPath, parseBasicAuthorization } from '../../src/modules/auth/domain/basicAuth.js';
import { InMemoryLoginAttemptStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { AuthorizeApiDocsService } from '../../src/modules/auth/services/authorize-api-docs.service.js';
import { LOGIN_FAILED } from '../../src/modules/auth/services/login.service.js';
import { FakeAuthUserRepository, FakeClock, FakeHasher, fakeUser } from '../support/authFakes.js';

const basic = (user: string, pass: string) => `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;

describe('AC-DOC-01.1: đọc header Authorization', () => {
  it('Basic đúng → tên + mật khẩu; mật khẩu có dấu ":" giữ nguyên phần sau dấu ":" đầu', () => {
    expect(parseBasicAuthorization(basic('a', 'b:c d'))).toEqual({ username: 'a', password: 'b:c d' });
  });
  it.each([
    undefined,
    '',
    'Bearer abc',
    'Basic',
    'Basic !!!',
    `Basic ${Buffer.from('khongcohaicham').toString('base64')}`,
    `Basic ${Buffer.from('a:').toString('base64')}`,
    `Basic ${'A'.repeat(2000)}`,
  ])('sai dạng %s → null', (h) => {
    expect(parseBasicAuthorization(h as string | undefined)).toBeNull();
  });
  it('đường dẫn thuộc trang tài liệu (kể cả hoa thường, docs-json) nhưng không lẫn /api/docsx hay /api/v1', () => {
    for (const p of ['/api/docs', '/api/docs/', '/api/docs/swagger-ui.css', '/api/docs-json', '/api/docs-yaml', '/API/DOCS']) expect(isApiDocsPath(p)).toBe(true);
    for (const p of ['/api/docsx', '/api/v1/health', '/api', '/docs']) expect(isApiDocsPath(p)).toBe(false);
  });
});

describe('AC-DOC-01.2: AuthorizeApiDocsService', () => {
  let users: FakeAuthUserRepository;
  let hasher: FakeHasher;
  let clock: FakeClock;
  let attempts: InMemoryLoginAttemptStore;
  let service: AuthorizeApiDocsService;
  const IP = '192.0.2.9';

  beforeEach(() => {
    users = new FakeAuthUserRepository([fakeUser(1, 'admin', 'ADMIN', 'h:mk-admin'), fakeUser(2, 'planner', 'PLANNER', 'h:mk-planner')]);
    hasher = new FakeHasher();
    clock = new FakeClock(Date.UTC(2026, 10, 5, 1, 0, 0));
    attempts = new InMemoryLoginAttemptStore();
    service = new AuthorizeApiDocsService(users, hasher, attempts, clock.asAppClock());
  });

  const run = (authorization: string | undefined) => service.execute({ authorization, ipAddress: IP });

  it('AC-DOC-01.2: thiếu header → 401 chung, không đụng CSDL', async () => {
    await expect(run(undefined)).rejects.toBeInstanceOf(UnauthorizedError);
    expect(users.sessionReads).toBe(0);
  });
  it('AC-DOC-01.3: sai mật khẩu và tên không tồn tại → cùng một thông báo 401, đều so bcrypt', async () => {
    const a = await run(basic('admin', 'sai')).catch((e) => e);
    const b = await run(basic('khong.co', 'sai')).catch((e) => e);
    expect(a).toBeInstanceOf(UnauthorizedError);
    expect(b).toBeInstanceOf(UnauthorizedError);
    expect(a.message).toBe(LOGIN_FAILED);
    expect(b.message).toBe(LOGIN_FAILED);
    expect(hasher.verifyCalls).toHaveLength(2);
  });
  it('AC-DOC-01.4: đúng mật khẩu nhưng thiếu api-docs.view → 403', async () => {
    await expect(run(basic('planner', 'mk-planner'))).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('AC-DOC-01.5: đủ quyền → cho qua và đọc lại quyền từ CSDL mỗi lượt (A6)', async () => {
    await expect(run(basic('admin', 'mk-admin'))).resolves.toBeUndefined();
    await run(basic('admin', 'mk-admin'));
    expect(users.sessionReads).toBe(2);
  });
  it('AC-DOC-01.6: tài khoản khóa, dù đúng mật khẩu → 401 chung (không lộ trạng thái khóa)', async () => {
    users.users.get(1)!.user.isActive = false;
    const e = await run(basic('admin', 'mk-admin')).catch((x) => x);
    expect(e).toBeInstanceOf(UnauthorizedError);
    expect(e.message).toBe(LOGIN_FAILED);
  });
  it('AC-DOC-01.7: sai 5 lần / IP → lần sau 429 kể cả đúng mật khẩu; khóa riêng, không chạm khóa đăng nhập của app', async () => {
    for (let i = 0; i < 5; i++) await run(basic('admin', 'sai')).catch(() => undefined);
    await expect(run(basic('admin', 'mk-admin'))).rejects.toBeInstanceOf(TooManyRequestsError);
    expect(attempts.failures(IP, clock.nowMs)).toHaveLength(0);
  });
});
