// Chốt chặn tĩnh cho giao diện (đặc tả mục 11; chủ dự án chốt 16/10/2026: access token JWT chỉ giữ trong bộ nhớ của trang).
// Quét client/src: không dùng sessionStorage, document.cookie, IndexedDB, Cache Storage ở BẤT KỲ đâu; localStorage cũng cấm, TRỪ hai thư mục
// client/src/i18n/ và client/src/theme/ và chỉ với đúng hai khóa premixtrack_language, premixtrack_theme (AC-ALL-04.7, Q-059: nới có điều kiện,
// không phải làm yếu — giá trị hai khóa là vi/en và system/light/dark, không phải token, tên đăng nhập hay dữ liệu cá nhân).
// Refresh token (Q-012) ở cookie HttpOnly nên client không bao giờ đọc nó; test này chính là bằng chứng client không tự lưu token.
// Kiểm bằng trình duyệt thật: Playwright MCP (docs/playwright-mcp). Bỏ chú thích trước khi quét.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');

/** Chỉ hai khóa được phép trong localStorage (AC-ALL-04.7, AC-ALL-05.5). */
const ALLOWED_KEYS = ['premixtrack_language', 'premixtrack_theme'];
/** Chỉ hai thư mục này được nhắc tới localStorage. */
const LOCAL_STORAGE_DIRS = [path.join(clientSrc, 'i18n'), path.join(clientSrc, 'theme')];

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

/** File có nằm trong thư mục được phép dùng localStorage không (so theo đường dẫn đầy đủ, không so tiền tố chuỗi). */
function mayUseLocalStorage(file: string): boolean {
  return LOCAL_STORAGE_DIRS.some((dir) => file.startsWith(dir + path.sep));
}

/** Mọi mẫu cấm ở MỌI file kể cả i18n/, theme/. */
const ALWAYS_FORBIDDEN: [string, RegExp][] = [
  ['sessionStorage', /\bsessionStorage\b/],
  ['document.cookie', /\bdocument\s*\.\s*cookie\b/],
  ['indexedDB', /\bindexedDB\b/],
  ['Cache Storage', /\bcaches\s*\.\s*open\b/],
];
const LOCAL_STORAGE = /\blocalStorage\b/;
/** Duyệt toàn bộ kho (liệt kê khóa) hoặc xóa hàng loạt: không cần cho hai khóa cố định nên cấm luôn. */
const LOCAL_STORAGE_ENUMERATION = /\blocalStorage\s*\.\s*(clear|key|length)\b/;

/** Các lời gọi getItem/setItem/removeItem: trả về biểu thức đối số đầu tiên. */
function storageCallKeys(text: string): string[] {
  return [...text.matchAll(/\.\s*(?:getItem|setItem|removeItem)\s*\(\s*([^,)\n]+)/g)].map((m) => m[1].trim());
}

/** Hằng khóa dạng `XXX_STORAGE_KEY = '…'` → [tên hằng, giá trị]. */
function keyConstants(text: string): [string, string][] {
  return [...text.matchAll(/\b([A-Z][A-Z0-9_]*_STORAGE_KEY)\b\s*(?::\s*[\w.]+\s*)?=\s*['"`]([^'"`]*)['"`]/g)].map((m) => [m[1], m[2]]);
}

describe('client/src không lưu token ra bộ nhớ bền của trình duyệt', () => {
  const files = sourceFiles(clientSrc);

  it('có file để quét, và quét được cả mẫu cấm (tự kiểm bộ lọc)', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(code('// localStorage trong chú thích')).not.toMatch(LOCAL_STORAGE);
    expect(code('window.localStorage.setItem("t", x)')).toMatch(LOCAL_STORAGE);
    expect(code('const u = "http://x"; sessionStorage.x = 1')).toMatch(ALWAYS_FORBIDDEN[0][1]);
    expect(code('localStorage.clear()')).toMatch(LOCAL_STORAGE_ENUMERATION);
  });

  it('AC-ALL-04.7: tự kiểm — chỉ i18n/ và theme/ được phép, so theo đường dẫn đầy đủ', () => {
    expect(mayUseLocalStorage(path.join(clientSrc, 'i18n', 'storage.ts'))).toBe(true);
    expect(mayUseLocalStorage(path.join(clientSrc, 'i18n', 'messages', 'common.ts'))).toBe(true);
    expect(mayUseLocalStorage(path.join(clientSrc, 'theme', 'themeStorage.ts'))).toBe(true);
    expect(mayUseLocalStorage(path.join(clientSrc, 'auth', 'authApi.ts'))).toBe(false);
    expect(mayUseLocalStorage(path.join(clientSrc, 'api', 'client.ts'))).toBe(false);
    expect(mayUseLocalStorage(path.join(clientSrc, 'i18n-extra', 'x.ts'))).toBe(false); // không khớp theo tiền tố chuỗi
    expect(mayUseLocalStorage(path.join(clientSrc, 'themes', 'x.ts'))).toBe(false);
  });

  it('AC-ALL-04.7: tự kiểm — bắt được khóa lạ và hằng khóa lạ', () => {
    expect(storageCallKeys("store.setItem('token', v); localStorage.getItem(KEY_X)")).toEqual(["'token'", 'KEY_X']);
    expect(keyConstants("export const LANGUAGE_STORAGE_KEY = 'premixtrack_language';")).toEqual([['LANGUAGE_STORAGE_KEY', 'premixtrack_language']]);
    expect(keyConstants("const AUTH_STORAGE_KEY: string = 'jwt'")).toEqual([['AUTH_STORAGE_KEY', 'jwt']]);
  });

  it.each(files.map((f) => [path.relative(clientSrc, f), f]))('%s', (_rel, file) => {
    const text = code(readFileSync(file, 'utf8'));
    for (const [name, re] of ALWAYS_FORBIDDEN) expect(text, name).not.toMatch(re);
    if (!mayUseLocalStorage(file)) expect(text, 'localStorage chỉ được dùng trong client/src/i18n/ và client/src/theme/').not.toMatch(LOCAL_STORAGE);
    expect(text, 'localStorage.clear/key/length').not.toMatch(LOCAL_STORAGE_ENUMERATION);
  });

  describe('AC-ALL-04.7, AC-ALL-05.5: localStorage chỉ có đúng hai khóa', () => {
    const allowedFiles = files.filter(mayUseLocalStorage);

    it('mọi hằng *_STORAGE_KEY ở i18n/ và theme/ có giá trị thuộc đúng hai khóa', () => {
      const constants = allowedFiles.flatMap((f) => keyConstants(code(readFileSync(f, 'utf8'))));
      for (const [name, value] of constants) expect(ALLOWED_KEYS, `${name} = ${value}`).toContain(value);
      // Khóa ngôn ngữ phải có thật (theme/ do task sáng/tối thêm sau).
      expect(constants.map(([, v]) => v)).toContain('premixtrack_language');
    });

    it('mọi lời gọi getItem/setItem/removeItem ở i18n/ và theme/ dùng một trong hai khóa (qua hằng hoặc chuỗi)', () => {
      const constantNames = new Set(allowedFiles.flatMap((f) => keyConstants(code(readFileSync(f, 'utf8')))).map(([n]) => n));
      for (const file of allowedFiles) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) {
          const literal = /^['"`](.*)['"`]$/.exec(arg)?.[1];
          const ok = literal !== undefined ? ALLOWED_KEYS.includes(literal) : constantNames.has(arg);
          expect(ok, `${path.relative(clientSrc, file)}: khóa ${arg} không thuộc ${ALLOWED_KEYS.join(', ')}`).toBe(true);
        }
      }
    });

    it('mọi chuỗi premixtrack_… ở toàn client/src là một trong hai khóa (không khóa lạ trá hình)', () => {
      for (const file of files) {
        for (const m of code(readFileSync(file, 'utf8')).matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)) {
          expect(ALLOWED_KEYS, `${path.relative(clientSrc, file)}: ${m[1]}`).toContain(m[1]);
        }
      }
    });
  });
});
