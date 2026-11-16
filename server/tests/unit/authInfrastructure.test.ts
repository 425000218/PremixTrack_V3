// Lớp 3 của F01a không cần CSDL: bcrypt, kho trong bộ nhớ, đổi dòng usp_Auth_GetCurrentUser sang SessionUser,
// và đáp án quyền 4 vai trò khởi tạo khớp file seed (AC-T39.01 phần tĩnh).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_PERMISSIONS, PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { BCRYPT_ROUNDS, BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { splitIds, toSessionUser, type SessionUserRow } from '../../src/modules/auth/repositories/sql-auth-user.repository.js';
import { SEED_ROLE_CODES, SEED_SCOPE, seedPermissions } from '../fixtures/seedRoles.js';

describe('BcryptPasswordHasher', () => {
  it('12 vòng; hash khác mật khẩu, mỗi lần một salt; compare đúng / sai', async () => {
    const h = new BcryptPasswordHasher();
    expect(BCRYPT_ROUNDS).toBe(12);
    const a = await h.hash('mat-khau-thu');
    const b = await h.hash('mat-khau-thu');
    expect(a).toMatch(/^\$2[aby]\$12\$/);
    expect(a).not.toContain('mat-khau-thu');
    expect(a).not.toBe(b);
    expect(await h.verify('mat-khau-thu', a)).toBe(true);
    expect(await h.verify('mat-khau-sai', a)).toBe(false);
  });
});

describe('InMemoryLoginAttemptStore', () => {
  it('đếm theo IP, chỉ trong cửa sổ 15 phút', () => {
    const s = new InMemoryLoginAttemptStore();
    s.recordFailure('a', 0);
    s.recordFailure('a', 60_000);
    s.recordFailure('b', 60_000);
    expect(s.failures('a', 120_000)).toEqual([0, 60_000]);
    expect(s.failures('a', 900_000)).toEqual([60_000]);
    expect(s.failures('c', 0)).toEqual([]);
  });
});

describe('InMemoryTokenRevocationStore', () => {
  const tok = (userId: number, tokenId: string, issuedAtMs: number) => ({ userId, tokenId, issuedAtMs, expiresAtMs: issuedAtMs + 1000 });

  it('thu hồi theo jti (đăng xuất)', () => {
    const s = new InMemoryTokenRevocationStore();
    s.revokeToken('x', 5000);
    expect(s.isRevoked(tok(1, 'x', 0), 10)).toBe(true);
    expect(s.isRevoked(tok(1, 'y', 0), 10)).toBe(false);
  });

  it('thu hồi theo người dùng tới mốc (đổi mật khẩu): token phát tại / trước mốc bị từ chối, sau mốc dùng được; người khác không ảnh hưởng', () => {
    const s = new InMemoryTokenRevocationStore();
    s.revokeUserTokensUpTo(1, 5000);
    expect(s.isRevoked(tok(1, 'a', 4000), 0)).toBe(true);
    expect(s.isRevoked(tok(1, 'b', 5000), 0)).toBe(true);
    expect(s.isRevoked(tok(1, 'c', 6000), 0)).toBe(false);
    expect(s.isRevoked(tok(2, 'd', 4000), 0)).toBe(false);
    s.revokeUserTokensUpTo(1, 3000); // mốc không lùi lại
    expect(s.isRevoked(tok(1, 'a', 4000), 0)).toBe(true);
  });
});

describe('SqlAuthUserRepository: đổi dòng CSDL', () => {
  const row = (over: Partial<SessionUserRow>): SessionUserRow => ({
    UserID: 5,
    Username: 'nm1',
    FullName: 'Nhà máy 1',
    Email: null,
    RoleCode: 'FACTORY',
    IsActive: true,
    RoleName: 'Nhà máy',
    FactoryScope: 'ASSIGNED',
    FactoryIds: '3,1,2',
    Permissions: 'block.view,dashboard.view,ma.la',
    ...over,
  });

  it('nhà máy tăng dần; quyền theo thứ tự danh mục, bỏ mã lạ; không có trường hash', () => {
    const u = toSessionUser(row({}))!;
    expect(u.factoryIds).toEqual([1, 2, 3]);
    expect(u.permissions).toEqual(['dashboard.view', 'block.view']);
    expect(Object.keys(u)).not.toContain('passwordHash');
  });

  it('AC-ADM-04.4: ADMIN luôn đủ mọi quyền trong danh mục, bỏ qua dòng CSDL thiếu hay thừa (A4, BR-58)', () => {
    expect(toSessionUser(row({ RoleCode: 'ADMIN', FactoryScope: 'ALL', Permissions: null }))!.permissions).toEqual(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p)));
    const thua = row({ RoleCode: 'ADMIN', FactoryScope: 'ALL', Permissions: 'import.run,block.create,audit.view' });
    expect(toSessionUser(thua)!.permissions).toEqual(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p)));
    expect(toSessionUser(thua)!.permissions).toEqual([...PERMISSIONS]);
    expect(toSessionUser(row({ RoleCode: 'ADMIN', FactoryScope: 'ALL', Permissions: 'ma.la' }))!.permissions).not.toContain('ma.la');
  });

  it('phạm vi nhà máy lạ → null (mặc định từ chối, G5); không có nhà máy → []', () => {
    expect(toSessionUser(row({ FactoryScope: 'MOI' }))).toBeNull();
    expect(toSessionUser(row({ FactoryIds: null }))!.factoryIds).toEqual([]);
    expect(splitIds('1,x,-2,4')).toEqual([1, 4]);
  });
});

describe('đáp án 4 vai trò khởi tạo khớp database/seed/02_sys_Role.sql', () => {
  const seed = readFileSync(path.resolve(__dirname, '../../../database/seed/02_sys_Role.sql'), 'utf8');
  const pairs = [...seed.matchAll(/\(N'([A-Z_]+)',\s*N'([a-z.-]+)'\)/g)].map((m) => [m[1], m[2]] as const);

  it.each(SEED_ROLE_CODES)('%s: đúng danh sách quyền và phạm vi', (role) => {
    const fromSql = pairs.filter(([r]) => r === role).map(([, p]) => p);
    expect(PERMISSIONS.filter((p) => fromSql.includes(p))).toEqual(seedPermissions(role));
    expect(fromSql).toHaveLength(seedPermissions(role).length);
    expect(seed).toMatch(new RegExp(`N'${role}',[^\\n]*N'${SEED_SCOPE[role]}'`));
  });

  it('tổng 77 dòng quyền (35 + 24 + 11 + 7)', () => {
    expect(pairs).toHaveLength(77);
  });
});
