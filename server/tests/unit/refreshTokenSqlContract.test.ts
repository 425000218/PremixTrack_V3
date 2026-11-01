// Kiểm TĨNH (không cần CSDL) migration 006, schema và 4 SP refresh token (Q-012, US-ALL-03): cột, ràng buộc, tên và kiểu tham số,
// chốt chặn G3 (không công thức nghiệp vụ trong SQL), G7 (chỉ THROW 50400/50401), G9 (SP không tự lấy giờ), G10, khóa UPDLOCK, HOLDLOCK
// và thứ tự COMMIT trước THROW ở nhánh reuse. Hành vi thật kiểm ở tests/db/refreshToken.db.test.ts (chủ dự án chạy migration và SP lên DB trước).
// Chặng 2 (API) sẽ thêm phần repository khớp tên SP, tham số, cột trả về vào file này.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { SqlRefreshTokenRepository } from '../../src/modules/auth/repositories/sql-refresh-token.repository.js';
import { summarizeSchema } from '../support/sqlSchema.js';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w.]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const issue = read('database/procedures/auth/usp_Auth_IssueRefreshToken.sql');
const rotate = read('database/procedures/auth/usp_Auth_RotateRefreshToken.sql');
const revoke = read('database/procedures/auth/usp_Auth_RevokeRefreshToken.sql');
const revokeUser = read('database/procedures/auth/usp_Auth_RevokeUserRefreshTokens.sql');
const migration6 = read('database/migrations/006_sys_Refresh_Token.sql');
const schemaText = read('database/schema/PremixTrack_V3_Schema.sql');
const columns = ['TokenID', 'UserID', 'TokenHash', 'IssuedAt', 'ExpiresAt', 'UsedAt', 'RevokedAt', 'IpAddress'];

describe('bảng sys_Refresh_Token: schema khớp migration 006 và đủ 6 loại ràng buộc (skill.md)', () => {
  const schema = summarizeSchema(schemaText);
  const fromMigration = summarizeSchema(migration6.replace(/^ +/gm, ''));
  const table = /CREATE TABLE dbo\.sys_Refresh_Token \(([\s\S]*?)\n\);/.exec(schemaText)![1];

  it('cột đúng thứ tự, schema và migration giống nhau', () => {
    expect(schema.tables.sys_Refresh_Token).toEqual(columns);
    expect(fromMigration.tables.sys_Refresh_Token).toEqual(columns);
  });

  it('PK, UNIQUE (hash), FK (người dùng), CHECK (hạn sau ngày phát), DEFAULT, NOT NULL', () => {
    expect(table).toContain('CONSTRAINT PK_sys_Refresh_Token PRIMARY KEY (TokenID)');
    expect(table).toMatch(/CONSTRAINT UQ_Refresh_Hash\s+UNIQUE \(TokenHash\)/);
    expect(table).toMatch(/CONSTRAINT FK_Refresh_User\s+FOREIGN KEY \(UserID\) REFERENCES dbo\.sys_User\(UserID\)/);
    expect(table).toMatch(/CONSTRAINT CK_Refresh_Expiry\s+CHECK \(ExpiresAt > IssuedAt\)/);
    expect(table).toContain('DEFAULT SYSUTCDATETIME()');
    expect(schema.unique).toContain('UQ_Refresh_Hash');
  });

  it('cột bắt buộc NOT NULL; chỉ UsedAt, RevokedAt, IpAddress cho NULL; hash là CHAR(64)', () => {
    const lines = table.split('\n').map((l) => l.trim());
    const col = (name: string) => lines.find((l) => l.startsWith(name + ' '))!;
    for (const c of ['TokenID', 'UserID', 'TokenHash', 'IssuedAt', 'ExpiresAt']) expect(col(c), c).toContain('NOT NULL');
    for (const c of ['UsedAt', 'RevokedAt', 'IpAddress']) expect(col(c), c).toMatch(/\bNULL,?$/);
    expect(col('TokenHash')).toContain('CHAR(64)');
  });

  it('chỉ mục theo UserID có ở cả schema và migration; migration chạy lại được và không DROP', () => {
    expect(schemaText).toContain('CREATE NONCLUSTERED INDEX IX_Refresh_User ON dbo.sys_Refresh_Token (UserID)');
    expect(migration6).toContain('IX_Refresh_User');
    expect(migration6).toContain("IF OBJECT_ID(N'dbo.sys_Refresh_Token', N'U') IS NULL");
    expect(migration6).toContain('BEGIN CATCH');
    expect(migration6).toContain('THROW');
    expect(noComments(migration6)).not.toMatch(/\bDROP\b/i);
  });
});

describe('usp_Auth_*RefreshToken khai báo tham số (AC-ALL-03.1 → .5)', () => {
  it('usp_Auth_IssueRefreshToken', () => {
    expect(declaredParams(issue, 'usp_Auth_IssueRefreshToken')).toEqual([
      ['UserID', 'INT'], ['TokenHash', 'CHAR'], ['Now', 'DATETIME2'], ['ExpiresAt', 'DATETIME2'], ['IpAddress', 'NVARCHAR'],
    ]);
  });
  it('usp_Auth_RotateRefreshToken', () => {
    expect(declaredParams(rotate, 'usp_Auth_RotateRefreshToken')).toEqual([
      ['OldTokenHash', 'CHAR'], ['NewTokenHash', 'CHAR'], ['Now', 'DATETIME2'], ['NewExpiresAt', 'DATETIME2'], ['IpAddress', 'NVARCHAR'],
    ]);
  });
  it('usp_Auth_RevokeRefreshToken', () => {
    expect(declaredParams(revoke, 'usp_Auth_RevokeRefreshToken')).toEqual([['TokenHash', 'CHAR'], ['Now', 'DATETIME2']]);
  });
  it('usp_Auth_RevokeUserRefreshTokens', () => {
    expect(declaredParams(revokeUser, 'usp_Auth_RevokeUserRefreshTokens')).toEqual([['UserID', 'INT'], ['Now', 'DATETIME2']]);
  });
  it('SP không nhận token gốc, chỉ nhận hash (Q-012)', () => {
    const procs = { usp_Auth_IssueRefreshToken: issue, usp_Auth_RotateRefreshToken: rotate, usp_Auth_RevokeRefreshToken: revoke };
    for (const [name, text] of Object.entries(procs)) {
      for (const [param] of declaredParams(text, name).filter(([p]) => /Token/.test(p))) expect(param, name).toMatch(/Hash$/);
    }
  });
});

describe('usp_Auth_*RefreshToken chốt chặn', () => {
  const all = { issue, rotate, revoke, revokeUser };

  it('CREATE OR ALTER, SET NOCOUNT ON, XACT_ABORT, TRY/CATCH có THROW, transaction (GV-03)', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).toMatch(/CREATE OR ALTER PROCEDURE dbo\.usp_Auth_\w*RefreshTokens?/);
      expect(code, name).toContain('SET NOCOUNT ON');
      expect(code, name).toContain('SET XACT_ABORT ON');
      expect(code, name).toContain('BEGIN TRY');
      expect(code, name).toMatch(/BEGIN CATCH[\s\S]*THROW;/);
      expect(code, name).toContain('BEGIN TRANSACTION');
      expect(code, name).toContain('COMMIT TRANSACTION');
      expect(code, name).toMatch(/IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION/);
    }
  });

  it('G7: không RAISERROR; lỗi nghiệp vụ chỉ THROW 50400 / 50401', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/RAISERROR/i);
      for (const m of code.matchAll(/THROW\s+(\d+)/g)) expect(['50400', '50401'], `${name}: ${m[1]}`).toContain(m[1]);
    }
  });

  it('G3, G9, G10: không công thức/hạn sống trong SQL, SP không tự lấy giờ, không hàm chỉ có ở SQL Server 2022', () => {
    for (const [name, text] of Object.entries(all)) {
      const code = noComments(text);
      expect(code, name).not.toMatch(/\/\s*30\b|\*\s*30\b|ISNULL\(\s*LeadTimeDays|DATEADD|INTERVAL/i);
      expect(code, name).not.toMatch(/GETDATE|GETUTCDATE|SYSDATETIME|SYSUTCDATETIME|CURRENT_TIMESTAMP/i);
      expect(code, name).not.toMatch(/\b(GREATEST|LEAST|DATETRUNC|GENERATE_SERIES|DATE_BUCKET|JSON_OBJECT|IS DISTINCT FROM)\b/i);
    }
  });

  it('SP xoay vòng khóa dòng token (UPDLOCK, HOLDLOCK) trước khi ghi, để hai request cùng token không cùng thành công', () => {
    const code = noComments(rotate);
    expect(code).toMatch(/FROM dbo\.sys_Refresh_Token t WITH \(UPDLOCK, HOLDLOCK\)\s+WHERE t\.TokenHash = @OldTokenHash/);
    expect(code.indexOf('UPDLOCK')).toBeLessThan(code.indexOf('SET UsedAt = @Now'));
  });

  it('nhánh reuse: thu hồi mọi token của user, ghi nhật ký FAILURE, COMMIT rồi MỚI THROW 50401 (không THROW trong transaction)', () => {
    const code = noComments(rotate);
    expect(code).toMatch(/UPDATE dbo\.sys_Refresh_Token SET RevokedAt = @Now WHERE UserID = @UserID AND RevokedAt IS NULL/);
    expect(code).toContain("@Action = N'auth.refresh.reuse'");
    expect(code).toContain("@Result = N'FAILURE'");
    expect(code).toMatch(/SET @Reuse = 1;[\s\S]*?COMMIT TRANSACTION;[\s\S]*?IF @Reuse = 1\s+THROW 50401/);
    // Giữa SET @Reuse = 1 và COMMIT đầu tiên không có THROW nào.
    const reuseBranch = /SET @Reuse = 1;([\s\S]*?)COMMIT TRANSACTION;/.exec(code)![1];
    expect(reuseBranch).not.toMatch(/THROW/);
  });

  it('thu hồi chỉ UPDATE RevokedAt (idempotent), không DELETE; mã nhật ký không chứa token', () => {
    for (const text of [revoke, revokeUser]) {
      const code = noComments(text);
      expect(code).toMatch(/UPDATE dbo\.sys_Refresh_Token SET RevokedAt = @Now/);
      expect(code).not.toMatch(/\bDELETE\b/i);
      expect(code).toContain('RevokedAt IS NULL');
    }
    expect(noComments(rotate)).not.toMatch(/@Detail\s*=\s*[^,]*@(Old|New)TokenHash/);
  });
});

describe('G1: không chuỗi giống lỗi mã hóa trong SP (kể cả chữ "Ã" hoa hợp lệ như "ĐÃ")', () => {
  // test:db schema G1 so nhị phân và báo nhầm khi comment có chữ "Ã" hoa (đã gặp ở usp_Auth_RotateRefreshToken, 01/11/2026).
  it.each(Object.entries({ issue, rotate, revoke, revokeUser }))('%s', (_name, text) => {
    expect(text).not.toMatch(/Ã|á»|áº|Ä‘/);
  });
});

// ----- Repository (chặng 2): tên SP, tên và kiểu tham số, cột trả về khớp file .sql; gọi qua ProcedureService, không SQL tay -----
function recorder(rows: Record<string, unknown>[] = [], fail?: unknown) {
  const calls: { procedure: string; params: ProcParams }[] = [];
  const service = {
    query: async (procedure: string, params: ProcParams = {}) => {
      calls.push({ procedure, params });
      if (fail) throw fail;
      return rows;
    },
    execute: async (procedure: string, params: ProcParams = {}) => {
      calls.push({ procedure, params });
      if (fail) throw fail;
      return [1];
    },
  } as unknown as ProcedureService;
  return { calls, repo: new SqlRefreshTokenRepository(service) };
}
const typeName = (p: { type: unknown }) => {
  const t = p.type as { type?: { name?: string }; name?: string } | (() => { type: { name: string } });
  const resolved = typeof t === 'function' ? t() : t;
  return ((resolved as { type?: { name?: string } }).type?.name ?? (resolved as { name?: string }).name ?? '').toUpperCase();
};
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const NOW = new Date('2026-11-01T01:00:00Z');
const LATER = new Date('2026-11-08T01:00:00Z');

describe('SqlRefreshTokenRepository khớp 4 SP', () => {
  const sameNames = (params: ProcParams, sp: string) =>
    expect(Object.keys(params)).toEqual(declaredParams(read(`database/procedures/auth/${sp}.sql`), sp).map(([n]) => n).filter((n) => Object.keys(params).includes(n)));

  it('issue → usp_Auth_IssueRefreshToken: đủ 5 tham số đúng tên, đúng kiểu (CHAR(64) cho hash, DATETIME2 cho mốc), IP cắt còn 45 ký tự', async () => {
    const { calls, repo } = recorder();
    await repo.issue(7, HASH_A, NOW, LATER, 'x'.repeat(60));
    const [{ procedure, params }] = calls;
    expect(procedure).toBe('usp_Auth_IssueRefreshToken');
    expect(Object.keys(params)).toEqual(declaredParams(issue, 'usp_Auth_IssueRefreshToken').map(([n]) => n));
    expect(typeName(params.TokenHash)).toBe('CHAR');
    expect(typeName(params.Now)).toBe('DATETIME2');
    expect(typeName(params.ExpiresAt)).toBe('DATETIME2');
    expect(params.TokenHash.value).toBe(HASH_A);
    expect((params.IpAddress.value as string).length).toBe(45);
    sameNames(params, 'usp_Auth_IssueRefreshToken');
  });

  it('rotate → usp_Auth_RotateRefreshToken: tham số đúng tên; trả UserID từ cột UserID', async () => {
    const { calls, repo } = recorder([{ UserID: 7 }]);
    await expect(repo.rotate(HASH_A, HASH_B, NOW, LATER, '10.0.0.1')).resolves.toBe(7);
    const [{ procedure, params }] = calls;
    expect(procedure).toBe('usp_Auth_RotateRefreshToken');
    expect(Object.keys(params)).toEqual(declaredParams(rotate, 'usp_Auth_RotateRefreshToken').map(([n]) => n));
    expect(noComments(rotate)).toContain('SELECT @UserID AS UserID;');
  });

  it('rotate: THROW 50401 của SP (mọi lý do từ chối, kể cả reuse) → null; lỗi khác (mất kết nối, 50400) vẫn ném lên', async () => {
    await expect(recorder([], Object.assign(new Error('Phiên đăng nhập không còn hiệu lực'), { number: 50401 })).repo.rotate(HASH_A, HASH_B, NOW, LATER, null)).resolves.toBeNull();
    const boom = Object.assign(new Error('mất kết nối'), { number: 53 });
    await expect(recorder([], boom).repo.rotate(HASH_A, HASH_B, NOW, LATER, null)).rejects.toBe(boom);
    const bad = Object.assign(new Error('sai dữ liệu'), { number: 50400 });
    await expect(recorder([], bad).repo.rotate(HASH_A, HASH_B, NOW, LATER, null)).rejects.toBe(bad);
  });

  it('rotate: SP không trả dòng nào → null (không đoán UserID)', async () => {
    await expect(recorder([]).repo.rotate(HASH_A, HASH_B, NOW, LATER, null)).resolves.toBeNull();
  });

  it('revoke → usp_Auth_RevokeRefreshToken; revokeAllForUser → usp_Auth_RevokeUserRefreshTokens, tham số đúng tên', async () => {
    const a = recorder();
    await a.repo.revoke(HASH_A, NOW);
    expect(a.calls[0].procedure).toBe('usp_Auth_RevokeRefreshToken');
    expect(Object.keys(a.calls[0].params)).toEqual(declaredParams(revoke, 'usp_Auth_RevokeRefreshToken').map(([n]) => n));
    const b = recorder();
    await b.repo.revokeAllForUser(7, NOW);
    expect(b.calls[0].procedure).toBe('usp_Auth_RevokeUserRefreshTokens');
    expect(Object.keys(b.calls[0].params)).toEqual(declaredParams(revokeUser, 'usp_Auth_RevokeUserRefreshTokens').map(([n]) => n));
    expect(typeName(b.calls[0].params.UserID)).toBe('INT');
  });

  it('repository không tự viết SQL: chỉ gọi usp_Auth_*, không có SELECT / INSERT / UPDATE', () => {
    const code = noComments(read('server/src/modules/auth/repositories/sql-refresh-token.repository.ts'));
    expect(code).not.toMatch(/\b(SELECT|INSERT|UPDATE|DELETE)\b\s/);
    expect([...code.matchAll(/'(usp_\w+)'/g)].map((m) => m[1]).sort()).toEqual([
      'usp_Auth_IssueRefreshToken',
      'usp_Auth_RevokeRefreshToken',
      'usp_Auth_RevokeUserRefreshTokens',
      'usp_Auth_RotateRefreshToken',
    ]);
  });
});
