// Chốt chặn tĩnh: repo không chứa bí mật (.agent/rules.md mục Bảo mật; chủ dự án duyệt 17/10/2026).
// Thay cho công cụ secret scan bên ngoài (gitleaks chưa có trong danh sách công nghệ; secret scanning
// của GitHub cho repo private cần gói trả phí). Chạy trong `npm test`, nên CI của PR cũng chạy.
// Quét mọi file git theo dõi + file mới chưa bị .gitignore chặn (bắt được cả file chưa commit).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(__dirname, '../../..');

/** Loại trừ có chủ đích — mỗi dòng phải có lý do. */
const EXCLUDED = new Set([
  // Chính file này: chứa chuỗi mẫu để tự kiểm bộ lọc.
  'server/tests/unit/noSecretsInRepo.test.ts',
]);

/** File nhị phân: không đọc như văn bản. */
const BINARY = /\.(pdf|png|jpe?g|gif|ico|webp|xlsx?|docx?|pptx?|zip|woff2?|ttf)$/i;

/** Tên file .env thật (cho phép `.env.example`). */
const ENV_FILE = /(^|\/)\.env(\.(?!example$)[^/]+)?$/;

const FORBIDDEN: [string, RegExp][] = [
  // Dòng kiểu .env gán giá trị cho biến bí mật. `JWT_SECRET=` để trống (như .env.example) không bị bắt;
  // `process.env.JWT_SECRET = SECRET` trong test không bắt vì không đứng đầu dòng.
  ['biến bí mật có giá trị', /^[ \t]*(?:export[ \t]+)?(?:JWT_SECRET|DB_PASSWORD|DB_TEST_PASSWORD|PT_APP_PASSWORD)[ \t]*=[ \t]*[^\s#]/m],
  // Mật khẩu trong chuỗi kết nối "Server=…;Password=…". Bỏ qua chỗ giữ chỗ: <…>, $(…), ${…}, {…}, ***.
  ['Password=/PWD= trong chuỗi kết nối', /;[ \t]*(?:Password|Pwd)[ \t]*=[ \t]*[^;'"`\s<${*]/i],
  ['khóa riêng PEM', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

function repoFiles(): string[] {
  const out = execFileSync(
    'git',
    ['-c', 'core.quotepath=off', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  return out
    .split('\0')
    .filter((f) => f && !EXCLUDED.has(f) && existsSync(path.join(repoRoot, f)));
}

describe('repo không chứa bí mật', () => {
  const files = repoFiles();

  it('có file để quét, và bộ lọc bắt đúng mẫu (tự kiểm)', () => {
    expect(files.length).toBeGreaterThan(50);
    expect('server/.env').toMatch(ENV_FILE);
    expect('client/.env.local').toMatch(ENV_FILE);
    expect('server/.env.example').not.toMatch(ENV_FILE);
    const [secret, connPwd, pem] = FORBIDDEN.map(([, re]) => re);
    expect('PORT=3000\nJWT_SECRET=abc123').toMatch(secret);
    expect('JWT_SECRET=\nDB_PASSWORD=').not.toMatch(secret);
    expect('  process.env.JWT_SECRET = SECRET;').not.toMatch(secret);
    expect('Server=db;User Id=app;Password=Thu@1234;').toMatch(connPwd);
    expect('Server=db;PWD=x').toMatch(connPwd);
    expect('Server=db;Password=<mật khẩu>;').not.toMatch(connPwd);
    expect('Server=db;Password=$(PT_APP_PASSWORD)').not.toMatch(connPwd);
    expect('const password = env.DB_PASSWORD;').not.toMatch(connPwd);
    expect('-----BEGIN RSA PRIVATE KEY-----').toMatch(pem);
    expect('-----BEGIN PRIVATE KEY-----').toMatch(pem);
  });

  it('không có file .env thật', () => {
    expect(files.filter((f) => ENV_FILE.test(f))).toEqual([]);
  });

  it('không có chuỗi giống bí mật', () => {
    const hits: string[] = [];
    for (const f of files) {
      if (BINARY.test(f)) continue;
      const text = readFileSync(path.join(repoRoot, f), 'utf8');
      for (const [name, re] of FORBIDDEN) if (re.test(text)) hits.push(`${f}: ${name}`);
    }
    expect(hits).toEqual([]);
  });
});
