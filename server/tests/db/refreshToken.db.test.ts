// test:db cho 4 SP refresh token (Q-012, US-ALL-03) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK; tên đăng nhập
// bắt đầu bằng "zz_rt". Cần bảng sys_Refresh_Token (migration 006) và 4 SP đã chạy trên DB (xem local-development.md mục 22).
// SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng.
//
// NGOẠI LỆ G8, mặc định TẮT: nhánh reuse COMMIT việc thu hồi rồi mới THROW 50401. Trong transaction bao ngoài của test, COMMIT của SP chỉ giảm
// @@TRANCOUNT, rồi CATCH ROLLBACK tất cả, nên không quan sát được "thu hồi còn hiệu lực sau THROW". Ca đó cần ghi thật (autocommit) rồi tự dọn,
// chỉ chạy khi đặt DB_TEST_ALLOW_COMMIT=1 và chủ dự án đã duyệt (login test cần quyền DELETE các dòng zz_rt của sys_Refresh_Token, sys_Audit_Log, sys_User).
import { createHash } from 'node:crypto';
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const FAKE_HASH = '$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2'; // chuỗi dạng bcrypt, không ứng với mật khẩu nào
const NOW = new Date('2099-03-10T08:00:00Z');
const LATER = new Date('2099-03-17T08:00:00Z'); // NOW + 7 ngày (app tính, SP không tính)
const AFTER_EXPIRY = new Date('2099-03-18T08:00:00Z');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const bad = (e: unknown) => e as { number?: number; message: string };

async function insertUser(tx: Transaction, username: string, isActive = true): Promise<number> {
  const r = await new sql.Request(tx)
    .input('u', sql.NVarChar(50), username).input('h', sql.NVarChar(255), FAKE_HASH).input('a', sql.Bit, isActive)
    .query<{ UserID: number }>(`INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode, IsActive) OUTPUT INSERTED.UserID
                                VALUES (@u, @h, N'Tài khoản thử refresh', N'VIEWER', @a)`);
  return r.recordset[0].UserID;
}
const issue = (tx: Transaction, userId: number, hash: string, now = NOW, expires = LATER) =>
  new sql.Request(tx)
    .input('UserID', sql.Int, userId).input('TokenHash', sql.Char(64), hash).input('Now', sql.DateTime2(0), now)
    .input('ExpiresAt', sql.DateTime2(0), expires).input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute('dbo.usp_Auth_IssueRefreshToken');
const rotate = (tx: Transaction, oldHash: string, newHash: string, now = NOW, expires = LATER) =>
  new sql.Request(tx)
    .input('OldTokenHash', sql.Char(64), oldHash).input('NewTokenHash', sql.Char(64), newHash).input('Now', sql.DateTime2(0), now)
    .input('NewExpiresAt', sql.DateTime2(0), expires).input('IpAddress', sql.NVarChar(45), '10.0.0.9')
    .execute<{ UserID: number }>('dbo.usp_Auth_RotateRefreshToken');
const revoke = (tx: Transaction, hash: string) =>
  new sql.Request(tx).input('TokenHash', sql.Char(64), hash).input('Now', sql.DateTime2(0), NOW).execute<{ RevokedCount: number }>('dbo.usp_Auth_RevokeRefreshToken');
const revokeUser = (tx: Transaction, userId: number) =>
  new sql.Request(tx).input('UserID', sql.Int, userId).input('Now', sql.DateTime2(0), NOW).execute<{ RevokedCount: number }>('dbo.usp_Auth_RevokeUserRefreshTokens');
interface TokenRow { TokenHash: string; UsedAt: Date | null; RevokedAt: Date | null; ExpiresAt: Date; IpAddress: string | null }
const rows = async (tx: Transaction, userId: number) =>
  (await new sql.Request(tx).input('u', sql.Int, userId).query<TokenRow>(
    `SELECT TokenHash, UsedAt, RevokedAt, ExpiresAt, IpAddress FROM dbo.sys_Refresh_Token WHERE UserID = @u ORDER BY TokenID`)).recordset;

describe.skipIf(!dbConfigured)('stored procedure refresh token trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('bảng sys_Refresh_Token và 4 SP có trong CSDL (AC-ALL-03.1)', async () => {
    const t = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.sys_Refresh_Token')`);
    expect(t.recordset[0].n).toBe(8);
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name IN (N'usp_Auth_IssueRefreshToken', N'usp_Auth_RotateRefreshToken', N'usp_Auth_RevokeRefreshToken', N'usp_Auth_RevokeUserRefreshTokens') ORDER BY name`);
    expect(r.recordset.map((x) => x.name)).toEqual(['usp_Auth_IssueRefreshToken', 'usp_Auth_RevokeRefreshToken', 'usp_Auth_RevokeUserRefreshTokens', 'usp_Auth_RotateRefreshToken']);
  });

  it('AC-ALL-03.1: phát token lưu hash, hạn do app truyền, chưa dùng, chưa thu hồi', () =>
    withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_issue');
      await issue(tx, u, sha('a'));
      const [row] = await rows(tx, u);
      expect(row.TokenHash).toBe(sha('a'));
      expect(row.ExpiresAt.toISOString()).toBe(LATER.toISOString());
      expect(row.UsedAt).toBeNull();
      expect(row.RevokedAt).toBeNull();
      expect(row.IpAddress).toBe('10.0.0.9');
    }));

  it('AC-ALL-03.2: xoay vòng → trả UserID, token cũ UsedAt, token mới chèn với hạn mới', () =>
    withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_rot');
      await issue(tx, u, sha('a'));
      const r = await rotate(tx, sha('a'), sha('b'), new Date('2099-03-11T08:00:00Z'), new Date('2099-03-18T08:00:00Z'));
      expect(r.recordset).toEqual([{ UserID: u }]);
      const [oldRow, newRow] = await rows(tx, u);
      expect(oldRow.UsedAt?.toISOString()).toBe('2099-03-11T08:00:00.000Z');
      expect(oldRow.RevokedAt).toBeNull();
      expect(newRow.TokenHash).toBe(sha('b'));
      expect(newRow.UsedAt).toBeNull();
      expect(newRow.ExpiresAt.toISOString()).toBe('2099-03-18T08:00:00.000Z');
    }));

  it('AC-ALL-03.2: chuỗi xoay vòng a → b → c, mỗi token chỉ dùng một lần', () =>
    withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_chain');
      await issue(tx, u, sha('a'));
      await rotate(tx, sha('a'), sha('b'));
      await rotate(tx, sha('b'), sha('c'));
      const all = await rows(tx, u);
      expect(all.map((r) => [r.TokenHash, r.UsedAt !== null])).toEqual([[sha('a'), true], [sha('b'), true], [sha('c'), false]]);
    }));

  it.each([
    ['token không tồn tại', async (tx: Transaction) => rotate(tx, sha('khong-co'), sha('x'))],
    ['token hết hạn', async (tx: Transaction) => { const u = await insertUser(tx, 'zz_rt_exp'); await issue(tx, u, sha('a')); return rotate(tx, sha('a'), sha('b'), AFTER_EXPIRY, new Date('2099-03-25T08:00:00Z')); }],
    ['token đã thu hồi', async (tx: Transaction) => { const u = await insertUser(tx, 'zz_rt_rev'); await issue(tx, u, sha('a')); await revoke(tx, sha('a')); return rotate(tx, sha('a'), sha('b')); }],
    ['tài khoản đã khóa', async (tx: Transaction) => { const u = await insertUser(tx, 'zz_rt_lock'); await issue(tx, u, sha('a')); await new sql.Request(tx).query(`UPDATE dbo.sys_User SET IsActive = 0 WHERE UserID = ${u}`); return rotate(tx, sha('a'), sha('b')); }],
  ])('AC-ALL-03.2: %s → 50401', async (_name, work) => {
    const err = await withRollback(pool, async (tx) => work(tx).catch((e: unknown) => e));
    expect(bad(err).number).toBe(50401);
  });

  it('AC-ALL-03.3: dùng lại token đã xoay → 50401 (thu hồi và nhật ký xem ca DB_TEST_ALLOW_COMMIT bên dưới)', async () => {
    const err = await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_reuse');
      await issue(tx, u, sha('a'));
      await rotate(tx, sha('a'), sha('b'));
      return rotate(tx, sha('a'), sha('c')).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50401);
  });

  it.each([
    ['hash sai độ dài', (tx: Transaction) => issue(tx, 1, 'abc')],
    ['hạn không sau thời điểm phát', (tx: Transaction) => issue(tx, 1, sha('a'), NOW, NOW)],
  ])('phát token: %s → 50400', async (_n, work) => {
    const err = await withRollback(pool, async (tx) => work(tx).catch((e: unknown) => e));
    expect(bad(err).number).toBe(50400);
  });

  it('phát token cho tài khoản đã khóa → 50401', async () => {
    const err = await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_issue_lock', false);
      return issue(tx, u, sha('a')).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50401);
  });

  it('hash trùng bị UNIQUE chặn (UQ_Refresh_Hash)', async () => {
    const err = await withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_dup');
      await issue(tx, u, sha('a'));
      return issue(tx, u, sha('a')).catch((e: unknown) => e);
    });
    expect(bad(err).message).toContain('UQ_Refresh_Hash');
  });

  it('AC-ALL-03.4: thu hồi một token (đăng xuất) → RevokedAt; gọi lại hoặc token lạ → 0 dòng, không lỗi', () =>
    withRollback(pool, async (tx) => {
      const u = await insertUser(tx, 'zz_rt_logout');
      await issue(tx, u, sha('a'));
      expect((await revoke(tx, sha('a'))).recordset[0].RevokedCount).toBe(1);
      expect((await rows(tx, u))[0].RevokedAt?.toISOString()).toBe(NOW.toISOString());
      expect((await revoke(tx, sha('a'))).recordset[0].RevokedCount).toBe(0);
      expect((await revoke(tx, sha('khong-co'))).recordset[0].RevokedCount).toBe(0);
    }));

  it('AC-ALL-03.5: thu hồi mọi token của một người, không đụng người khác; gọi lại → 0', () =>
    withRollback(pool, async (tx) => {
      const u1 = await insertUser(tx, 'zz_rt_all1');
      const u2 = await insertUser(tx, 'zz_rt_all2');
      await issue(tx, u1, sha('a1'));
      await rotate(tx, sha('a1'), sha('b1'));
      await issue(tx, u2, sha('a2'));
      expect((await revokeUser(tx, u1)).recordset[0].RevokedCount).toBe(2);
      expect((await rows(tx, u1)).every((r) => r.RevokedAt !== null)).toBe(true);
      expect((await rows(tx, u2))[0].RevokedAt).toBeNull();
      expect((await revokeUser(tx, u1)).recordset[0].RevokedCount).toBe(0);
    }));
});

// Ca ghi thật, tự dọn (ngoại lệ G8, xem đầu file). Tắt mặc định.
describe.skipIf(!dbConfigured || process.env.DB_TEST_ALLOW_COMMIT !== '1')('AC-ALL-03.3 reuse: thu hồi còn hiệu lực sau THROW 50401 (ghi thật, tự dọn)', () => {
  let pool: ConnectionPool;
  const username = 'zz_rt_commit';
  const cleanup = async () => {
    await pool.request().input('n', sql.NVarChar(50), username).query(
      `DELETE t FROM dbo.sys_Refresh_Token t JOIN dbo.sys_User u ON u.UserID = t.UserID WHERE u.Username = @n;
       DELETE FROM dbo.sys_Audit_Log WHERE Username = @n;
       DELETE FROM dbo.sys_User WHERE Username = @n;`);
  };
  beforeAll(async () => {
    pool = await connect();
    await cleanup();
  });
  afterAll(async () => {
    try {
      await cleanup();
    } finally {
      await pool?.close();
    }
  });

  it('token cũ bị trình lại → 50401, MỌI token của user có RevokedAt, nhật ký auth.refresh.reuse FAILURE', async () => {
    const u = (await pool.request().input('u', sql.NVarChar(50), username).input('h', sql.NVarChar(255), FAKE_HASH).query<{ UserID: number }>(
      `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode) OUTPUT INSERTED.UserID VALUES (@u, @h, N'Tài khoản thử reuse', N'VIEWER')`)).recordset[0].UserID;
    const call = (name: string, inputs: [string, sql.ISqlType | (() => sql.ISqlType), unknown][]) => {
      const req = pool.request();
      for (const [k, t, v] of inputs) req.input(k, t as sql.ISqlType, v);
      return req.execute(`dbo.${name}`);
    };
    await call('usp_Auth_IssueRefreshToken', [['UserID', sql.Int, u], ['TokenHash', sql.Char(64), sha('a')], ['Now', sql.DateTime2(0), NOW], ['ExpiresAt', sql.DateTime2(0), LATER], ['IpAddress', sql.NVarChar(45), null]]);
    const rot = (o: string, n: string) => call('usp_Auth_RotateRefreshToken', [['OldTokenHash', sql.Char(64), sha(o)], ['NewTokenHash', sql.Char(64), sha(n)], ['Now', sql.DateTime2(0), NOW], ['NewExpiresAt', sql.DateTime2(0), LATER], ['IpAddress', sql.NVarChar(45), '10.0.0.9']]);
    await rot('a', 'b');
    const err = await rot('a', 'c').catch((e: unknown) => e);
    expect(bad(err).number).toBe(50401);

    const tokens = (await pool.request().input('u', sql.Int, u).query<TokenRow>(`SELECT TokenHash, UsedAt, RevokedAt, ExpiresAt, IpAddress FROM dbo.sys_Refresh_Token WHERE UserID = @u`)).recordset;
    expect(tokens).toHaveLength(2); // không có dòng 'c': lần rotate lỗi không chèn gì
    expect(tokens.every((t) => t.RevokedAt !== null)).toBe(true);
    const audit = (await pool.request().input('n', sql.NVarChar(50), username).query<{ Result: string; Detail: string }>(
      `SELECT Result, Detail FROM dbo.sys_Audit_Log WHERE Username = @n AND Action = N'auth.refresh.reuse'`)).recordset;
    expect(audit).toHaveLength(1);
    expect(audit[0].Result).toBe('FAILURE');
    expect(audit[0].Detail).not.toContain(sha('a'));

    // và token mới (b) cũng không còn dùng được
    const err2 = await rot('b', 'd').catch((e: unknown) => e);
    expect(bad(err2).number).toBe(50401);
  });
});
