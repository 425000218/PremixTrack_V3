// Repository, hasher, audit, đồng hồ giả cho test service và e2e của F01a (không cần CSDL). Dữ liệu ảo (BR-30).
import type { AuditEntry, AuditWriter } from '../../src/common/audit/audit-writer.js';
import type { AppClock } from '../../src/common/time/app-clock.js';
import { resolvePermissions } from '../../src/modules/auth/domain/permissions.js';
import type { AuthUserRepository, LoginCredentials, NewInitialAdmin, PasswordHasher, SessionUser } from '../../src/modules/auth/ports.js';
import { SEED_SCOPE, seedPermissions, type SeedRole } from '../fixtures/seedRoles.js';

export interface FakeUser {
  user: SessionUser;
  passwordHash: string;
}

/** Người dùng ảo theo vai trò khởi tạo (quyền đúng đáp án seed). */
export function fakeUser(userId: number, username: string, role: SeedRole, passwordHash: string, factoryIds: number[] = []): FakeUser {
  return {
    passwordHash,
    user: {
      userId,
      username,
      fullName: `Người dùng ${username}`,
      email: null,
      role,
      roleName: role,
      factoryScope: SEED_SCOPE[role],
      isActive: true,
      factoryIds,
      // Như SqlAuthUserRepository: quyền từ dòng CSDL qua resolvePermissions (ADMIN đủ danh mục).
      permissions: resolvePermissions(role, seedPermissions(role)),
    },
  };
}

export class FakeAuthUserRepository implements AuthUserRepository {
  readonly users = new Map<number, FakeUser>();
  readonly passwordChanges: { userId: number; passwordHash: string; ipAddress: string | null }[] = [];
  readonly created: NewInitialAdmin[] = [];
  /** Đếm số lần đọc người dùng của phiên (chứng minh đọc lại mỗi request, A6). */
  sessionReads = 0;

  constructor(users: FakeUser[] = []) {
    for (const u of users) this.users.set(u.user.userId, u);
  }

  async findCredentials(username: string): Promise<LoginCredentials | null> {
    const found = [...this.users.values()].find((u) => u.user.username === username);
    return found ? { userId: found.user.userId, username: found.user.username, passwordHash: found.passwordHash, isActive: found.user.isActive } : null;
  }

  async findSessionUser(userId: number): Promise<SessionUser | null> {
    this.sessionReads += 1;
    const found = this.users.get(userId);
    return found ? structuredClone(found.user) : null;
  }

  async changePassword(userId: number, passwordHash: string, ipAddress: string | null): Promise<void> {
    const found = this.users.get(userId);
    if (!found) throw Object.assign(new Error('Phiên đăng nhập không còn hiệu lực'), { number: 50401 });
    found.passwordHash = passwordHash;
    this.passwordChanges.push({ userId, passwordHash, ipAddress });
  }

  async createInitialAdmin(admin: NewInitialAdmin): Promise<number> {
    this.created.push(admin);
    return 100 + this.created.length;
  }
}

/** Hasher nhanh cho test service: "hash" = "h:" + mật khẩu; ghi lại mọi lần so. */
export class FakeHasher implements PasswordHasher {
  readonly verifyCalls: { password: string; hash: string }[] = [];

  async hash(password: string): Promise<string> {
    return `h:${password}`;
  }

  async verify(password: string, hash: string): Promise<boolean> {
    this.verifyCalls.push({ password, hash });
    return hash === `h:${password}`;
  }
}

export class RecordingAuditWriter implements AuditWriter {
  readonly entries: AuditEntry[] = [];

  async write(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
  }
}

/** Đồng hồ chỉnh tay. */
export class FakeClock {
  readonly timeZone = 'Asia/Ho_Chi_Minh';

  constructor(public nowMs: number) {}

  now(): Date {
    return new Date(this.nowMs);
  }

  today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  advance(ms: number): void {
    this.nowMs += ms;
  }

  asAppClock(): AppClock {
    return this as unknown as AppClock;
  }
}
