// Chốt chặn tĩnh cho giao diện (đặc tả mục 11; chủ dự án chốt 16/10/2026: access token JWT chỉ giữ trong bộ nhớ của trang).
// Quét client/src: không dùng localStorage, sessionStorage, document.cookie, IndexedDB, Cache Storage. Refresh token (Q-012) ở cookie HttpOnly
// nên client không bao giờ đọc nó; test này chính là bằng chứng client không tự lưu gì. Kiểm bằng trình duyệt thật: Playwright MCP (docs/playwright-mcp). Bỏ chú thích trước khi quét.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|jsx)$/.test(name) ? [full] : [];
  });
}

/** Bỏ chú thích /* … *\/ và // … (giữ "://" trong URL). */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const FORBIDDEN: [string, RegExp][] = [
  ['localStorage', /\blocalStorage\b/],
  ['sessionStorage', /\bsessionStorage\b/],
  ['document.cookie', /\bdocument\s*\.\s*cookie\b/],
  ['indexedDB', /\bindexedDB\b/],
  ['Cache Storage', /\bcaches\s*\.\s*open\b/],
];

describe('client/src không lưu token ra bộ nhớ bền của trình duyệt', () => {
  const files = sourceFiles(clientSrc);

  it('có file để quét, và quét được cả mẫu cấm (tự kiểm bộ lọc)', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(code('// localStorage trong chú thích')).not.toMatch(FORBIDDEN[0][1]);
    expect(code('window.localStorage.setItem("t", x)')).toMatch(FORBIDDEN[0][1]);
    expect(code('const u = "http://x"; sessionStorage.x = 1')).toMatch(FORBIDDEN[1][1]);
  });

  it.each(files.map((f) => [path.relative(clientSrc, f), f]))('%s', (_rel, file) => {
    const text = code(readFileSync(file, 'utf8'));
    for (const [name, re] of FORBIDDEN) expect(text, name).not.toMatch(re);
  });
});
