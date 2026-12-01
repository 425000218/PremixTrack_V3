// Chốt chặn tĩnh cho giao diện (đặc tả mục 11; chủ dự án chốt 16/10/2026: access token JWT chỉ giữ trong bộ nhớ của trang).
// Quét client/src: không dùng sessionStorage, document.cookie, IndexedDB, Cache Storage ở BẤT KỲ đâu; localStorage cũng cấm, TRỪ hai thư mục
// client/src/i18n/ và client/src/theme/ và chỉ với đúng hai khóa premixtrack_language, premixtrack_theme (AC-ALL-04.7, Q-059: nới có điều kiện,
// không phải làm yếu — giá trị hai khóa là vi/en và system/light/dark, không phải token, tên đăng nhập hay dữ liệu cá nhân).
// Refresh token (Q-012) ở cookie HttpOnly nên client không bao giờ đọc nó; test này chính là bằng chứng client không tự lưu token.
// Kiểm bằng trình duyệt thật: Playwright MCP (docs/playwright-mcp). Bỏ chú thích trước khi quét.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');

/** Chỉ hai khóa được phép trong localStorage (AC-ALL-04.7, AC-ALL-05.5). */
const ALLOWED_KEYS = ['premixtrack_language', 'premixtrack_theme'];
/** Họ khóa thứ ba (Q-064, chủ dự án yêu cầu 06/11/2026): lựa chọn cột bảng, khóa đầy đủ premixtrack_cols:u<userId>:<bảng>, chỉ ở ui/columns/. */
/** Họ khóa thứ tư (chủ dự án yêu cầu 08/11/2026, AC-LAY-01.5): chế độ thanh bên, khóa đầy đủ premixtrack_sidebar:u<userId>, chỉ ở layout/sidebar/. */
/** Họ khóa thứ sáu (chủ dự án duyệt 01/12/2026, UI-10, AC-ALL-07.23): khối gợi ý nào đang mở, premixtrack_help:<khối>, giá trị 1/0, chỉ ở ui/help/. */
/** Họ khóa thứ bảy (chủ dự án yêu cầu 01/12/2026, AC-ALL-07.24): hàng tổng của bảng nào đang thu gọn, premixtrack_summary:<bảng>, giá trị 1/0, chỉ ở ui/summary/. */
const ALLOWED_PREFIXES = ['premixtrack_cols', 'premixtrack_sidebar', 'premixtrack_help', 'premixtrack_summary'];
const SUMMARY_DIR = path.join(clientSrc, 'ui', 'summary');
const HELP_DIR = path.join(clientSrc, 'ui', 'help');
const COLUMNS_DIR = path.join(clientSrc, 'ui', 'columns');
const SIDEBAR_DIR = path.join(clientSrc, 'layout', 'sidebar');
/** Hai khóa thứ năm (chủ dự án duyệt 29/11/2026, AC-DEL-02.9, như bản FE): "Đã gửi" và ghi chú của Chụp lịch; CHỈ ở đúng một file delivery-plans/snapshotStore.ts. */
const SNAPSHOT_KEYS = ['premixtrack_delivery_snapshot_notes', 'premixtrack_delivery_snapshots'];
const SNAPSHOT_STORE_FILE = path.join(clientSrc, 'delivery-plans', 'snapshotStore.ts');
/** Chỉ sáu thư mục này được nhắc tới localStorage. */
const LOCAL_STORAGE_DIRS = [path.join(clientSrc, 'i18n'), path.join(clientSrc, 'theme'), COLUMNS_DIR, SIDEBAR_DIR, HELP_DIR, SUMMARY_DIR];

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
  return LOCAL_STORAGE_DIRS.some((dir) => file.startsWith(dir + path.sep)) || file === SNAPSHOT_STORE_FILE;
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
    expect(mayUseLocalStorage(path.join(COLUMNS_DIR, 'columnPrefs.ts'))).toBe(true);
    expect(mayUseLocalStorage(path.join(clientSrc, 'ui', 'DataTable.tsx'))).toBe(false); // chỉ thư mục columns/, không cả ui/
    expect(mayUseLocalStorage(path.join(clientSrc, 'i18n-extra', 'x.ts'))).toBe(false); // không khớp theo tiền tố chuỗi
    expect(mayUseLocalStorage(path.join(clientSrc, 'themes', 'x.ts'))).toBe(false);
    expect(mayUseLocalStorage(SNAPSHOT_STORE_FILE)).toBe(true);
    expect(mayUseLocalStorage(path.join(clientSrc, 'delivery-plans', 'SnapshotDialog.tsx'))).toBe(false); // chỉ đúng một file, không cả thư mục
  });

  it('AC-ALL-04.7: tự kiểm — bắt được khóa lạ và hằng khóa lạ', () => {
    expect(storageCallKeys("store.setItem('token', v); localStorage.getItem(KEY_X)")).toEqual(["'token'", 'KEY_X']);
    expect(keyConstants("export const LANGUAGE_STORAGE_KEY = 'premixtrack_language';")).toEqual([['LANGUAGE_STORAGE_KEY', 'premixtrack_language']]);
    expect(keyConstants("const AUTH_STORAGE_KEY: string = 'jwt'")).toEqual([['AUTH_STORAGE_KEY', 'jwt']]);
  });

  it.each(files.map((f) => [path.relative(clientSrc, f), f]))('%s', (_rel, file) => {
    const text = code(readFileSync(file, 'utf8'));
    for (const [name, re] of ALWAYS_FORBIDDEN) expect(text, name).not.toMatch(re);
    if (!mayUseLocalStorage(file)) expect(text, 'localStorage chỉ được dùng trong client/src/i18n/, theme/, ui/columns/, ui/help/, ui/summary/, layout/sidebar/ và delivery-plans/snapshotStore.ts').not.toMatch(LOCAL_STORAGE);
    expect(text, 'localStorage.clear/key/length').not.toMatch(LOCAL_STORAGE_ENUMERATION);
  });

  describe('AC-ALL-04.7, AC-ALL-05.5: localStorage chỉ có đúng hai khóa', () => {
    const allowedFiles = files.filter(mayUseLocalStorage);
    const inColumns = (f: string) => f.startsWith(COLUMNS_DIR + path.sep);
    // Hai khóa cố định của i18n/ và theme/; ui/columns/ có họ khóa riêng nên xét riêng ở dưới.
    const inSidebar = (f: string) => f.startsWith(SIDEBAR_DIR + path.sep);
    const inHelp = (f: string) => f.startsWith(HELP_DIR + path.sep);
    const inSummary = (f: string) => f.startsWith(SUMMARY_DIR + path.sep);
    const fixedKeyFiles = allowedFiles.filter((f) => !inColumns(f) && !inSidebar(f) && !inHelp(f) && !inSummary(f) && f !== SNAPSHOT_STORE_FILE);

    it('mọi hằng *_STORAGE_KEY ở i18n/ và theme/ có giá trị thuộc đúng hai khóa', () => {
      const constants = fixedKeyFiles.flatMap((f) => keyConstants(code(readFileSync(f, 'utf8'))));
      for (const [name, value] of constants) expect(ALLOWED_KEYS, `${name} = ${value}`).toContain(value);
      // Cả hai khóa phải có thật.
      expect(constants.map(([, v]) => v).sort()).toEqual(['premixtrack_language', 'premixtrack_theme']);
    });

    it('mọi lời gọi getItem/setItem/removeItem ở i18n/ và theme/ dùng một trong hai khóa (qua hằng hoặc chuỗi)', () => {
      const constantNames = new Set(fixedKeyFiles.flatMap((f) => keyConstants(code(readFileSync(f, 'utf8')))).map(([n]) => n));
      for (const file of fixedKeyFiles) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) {
          const literal = /^['"`](.*)['"`]$/.exec(arg)?.[1];
          const ok = literal !== undefined ? ALLOWED_KEYS.includes(literal) : constantNames.has(arg);
          expect(ok, `${path.relative(clientSrc, file)}: khóa ${arg} không thuộc ${ALLOWED_KEYS.join(', ')}`).toBe(true);
        }
      }
    });

    it('AC-POS-01.6: ui/columns/ chỉ ghi vào họ khóa premixtrack_cols (khóa ghép từ hằng COLUMNS_KEY_PREFIX qua storageKey), không khóa nào khác', () => {
      const text = code(readFileSync(path.join(COLUMNS_DIR, 'columnPrefs.ts'), 'utf8'));
      expect(keyConstants(text), 'không có hằng *_STORAGE_KEY ở đây').toEqual([]);
      expect([...text.matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)].map((m) => m[1])).toEqual(['premixtrack_cols']);
      expect(text).toContain('`${COLUMNS_KEY_PREFIX}:u${userId ?? 0}:${tableId}`');
      // Mọi lời gọi kho nhận biến `key` (đã ghép bởi storageKey), không chuỗi tự do.
      for (const file of allowedFiles.filter(inColumns)) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) expect(arg, path.relative(clientSrc, file)).toBe('key');
      }
      // Thư mục columns/ không đụng khóa chủ đề, ngôn ngữ.
      for (const file of allowedFiles.filter(inColumns)) {
        const t = code(readFileSync(file, 'utf8'));
        for (const k of ALLOWED_KEYS) expect(t, `${file}: ${k}`).not.toContain(k);
      }
    });

    it('AC-LAY-01.5: layout/sidebar/ chỉ ghi vào họ khóa premixtrack_sidebar (ghép từ hằng SIDEBAR_KEY_PREFIX qua sidebarKey), mọi lời gọi kho nhận biến key', () => {
      const text = code(readFileSync(path.join(SIDEBAR_DIR, 'sidebarMode.ts'), 'utf8'));
      expect(keyConstants(text)).toEqual([]);
      expect([...text.matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)].map((m) => m[1])).toEqual(['premixtrack_sidebar']);
      expect(text).toContain('`${SIDEBAR_KEY_PREFIX}:u${userId ?? 0}`');
      for (const file of allowedFiles.filter(inSidebar)) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) expect(arg, path.relative(clientSrc, file)).toBe('key');
        for (const k of ALLOWED_KEYS) expect(code(readFileSync(file, 'utf8')), `${file}: ${k}`).not.toContain(k);
      }
    });

    it('AC-ALL-07.23: ui/help/ chỉ ghi vào họ khóa premixtrack_help (ghép từ hằng HELP_KEY_PREFIX qua helpKey), mọi lời gọi kho nhận biến key', () => {
      const text = code(readFileSync(path.join(HELP_DIR, 'helpState.ts'), 'utf8'));
      expect(keyConstants(text)).toEqual([]);
      expect([...text.matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)].map((m) => m[1])).toEqual(['premixtrack_help']);
      expect(text).toContain('`${HELP_KEY_PREFIX}:${topic}`');
      for (const file of allowedFiles.filter(inHelp)) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) expect(arg, path.relative(clientSrc, file)).toBe('key');
        for (const k of ALLOWED_KEYS) expect(code(readFileSync(file, 'utf8')), `${file}: ${k}`).not.toContain(k);
      }
    });

    it('AC-ALL-07.24: ui/summary/ chỉ ghi vào họ khóa premixtrack_summary (ghép từ hằng SUMMARY_KEY_PREFIX qua summaryKey), mọi lời gọi kho nhận biến key', () => {
      const text = code(readFileSync(path.join(SUMMARY_DIR, 'summaryState.ts'), 'utf8'));
      expect(keyConstants(text)).toEqual([]);
      expect([...text.matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)].map((m) => m[1])).toEqual(['premixtrack_summary']);
      expect(text).toContain('`${SUMMARY_KEY_PREFIX}:${tableId}`');
      for (const file of allowedFiles.filter(inSummary)) {
        for (const arg of storageCallKeys(code(readFileSync(file, 'utf8')))) expect(arg, path.relative(clientSrc, file)).toBe('key');
        for (const k of ALLOWED_KEYS) expect(code(readFileSync(file, 'utf8')), `${file}: ${k}`).not.toContain(k);
      }
    });

    it('AC-DEL-02.9: delivery-plans/snapshotStore.ts chỉ dùng đúng hai khóa Chụp lịch (qua hằng STORE_KEY, NOTE_KEY), không khóa nào khác', () => {
      const text = code(readFileSync(SNAPSHOT_STORE_FILE, 'utf8'));
      expect([...text.matchAll(/['"`](premixtrack[^'"`]*)['"`]/g)].map((m) => m[1]).sort()).toEqual(SNAPSHOT_KEYS);
      expect(new Set(storageCallKeys(text))).toEqual(new Set(['STORE_KEY', 'NOTE_KEY']));
      for (const k of ALLOWED_KEYS) expect(text).not.toContain(k);
    });

    it('mọi chuỗi premixtrack_… ở toàn client/src là một trong hai khóa cố định hoặc họ khóa cột (không khóa lạ trá hình)', () => {
      for (const file of files) {
        for (const m of code(readFileSync(file, 'utf8')).matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)) {
          if (SNAPSHOT_KEYS.includes(m[1])) {
            expect(file, `${m[1]} chỉ được ở delivery-plans/snapshotStore.ts`).toBe(SNAPSHOT_STORE_FILE);
            continue;
          }
          expect([...ALLOWED_KEYS, ...ALLOWED_PREFIXES], `${path.relative(clientSrc, file)}: ${m[1]}`).toContain(m[1]);
          if (m[1] === 'premixtrack_cols') expect(inColumns(file), `${m[1]} chỉ được ở ui/columns/`).toBe(true);
          if (m[1] === 'premixtrack_sidebar') expect(inSidebar(file), `${m[1]} chỉ được ở layout/sidebar/`).toBe(true);
          if (m[1] === 'premixtrack_help') expect(inHelp(file), `${m[1]} chỉ được ở ui/help/`).toBe(true);
          if (m[1] === 'premixtrack_summary') expect(inSummary(file), `${m[1]} chỉ được ở ui/summary/`).toBe(true);
        }
      }
    });
  });
});

// AC-ALL-05.3, .5: đoạn áp chủ đề sớm nằm ở client/public/theme-init.js (file riêng vì helmet() cấm script nội tuyến), nạp từ client/index.html.
// File này CŨNG được dùng localStorage nhưng chỉ với đúng khóa premixtrack_theme, và vẫn cấm sessionStorage, cookie, IndexedDB, Cache Storage.
describe('AC-ALL-05.3, .5: client/public/theme-init.js và client/index.html', () => {
  const clientRoot = path.resolve(__dirname, '../../../client');
  const themeInit = readFileSync(path.join(clientRoot, 'public/theme-init.js'), 'utf8');
  const themeInitCode = code(themeInit);
  const indexHtml = readFileSync(path.join(clientRoot, 'index.html'), 'utf8');
  const themeStorage = code(readFileSync(path.join(clientSrc, 'theme/themeStorage.ts'), 'utf8'));

  it('theme-init.js chỉ đọc đúng hai khóa: THEME_STORAGE_KEY (chủ đề) và LANGUAGE_STORAGE_KEY (tiêu đề tab theo ngôn ngữ, M4b)', () => {
    const keyInSource = keyConstants(themeStorage).find(([name]) => name === 'THEME_STORAGE_KEY')?.[1];
    expect(keyInSource).toBe('premixtrack_theme');
    const calls = storageCallKeys(themeInitCode);
    const langKey = keyConstants(code(readFileSync(path.join(clientSrc, 'i18n/storage.ts'), 'utf8'))).find(([name]) => name === 'LANGUAGE_STORAGE_KEY')?.[1];
    expect(langKey).toBe('premixtrack_language');
    expect(calls).toEqual([`'${keyInSource}'`, `'${langKey}'`]);
    expect([...themeInitCode.matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)].map((m) => m[1])).toEqual([keyInSource, langKey]);
  });

  it('đúng hai khóa tổng cộng ở toàn client (src + public + index.html)', () => {
    const keys = new Set<string>();
    const texts = [...sourceFiles(clientSrc).map((f) => readFileSync(f, 'utf8')), themeInit, indexHtml];
    for (const text of texts) for (const m of code(text).matchAll(/['"`](premixtrack_[A-Za-z0-9_]*)['"`]/g)) keys.add(m[1]);
    expect([...keys].sort()).toEqual([...ALLOWED_KEYS, ...ALLOWED_PREFIXES, ...SNAPSHOT_KEYS].sort());
  });

  it('theme-init.js không dùng sessionStorage, cookie, IndexedDB, Cache Storage; không ghi (chỉ đọc), không clear/key/length', () => {
    for (const [name, re] of ALWAYS_FORBIDDEN) expect(themeInitCode, name).not.toMatch(re);
    expect(themeInitCode).not.toMatch(LOCAL_STORAGE_ENUMERATION);
    expect(themeInitCode, 'chỉ ghi khi người dùng đổi (ThemeProvider), không ghi lúc khởi tạo').not.toMatch(/\.\s*(setItem|removeItem)\s*\(/);
  });

  it('theme-init.js chỉ nhận ba giá trị light, dark, system (giá trị lạ, kho ném lỗi → Theo máy); chạy thật trong vm', () => {
    /** Chạy theme-init.js với localStorage/matchMedia giả; trả về [có lớp dark?, color-scheme]. */
    function run(stored: string | 'THROW' | null, machineDark: boolean): [boolean, string] {
      const classes = new Set<string>();
      const root = { classList: { add: (c: string) => classes.add(c) }, style: { colorScheme: '' } };
      const window = {
        localStorage: {
          getItem: (k: string) => {
            if (stored === 'THROW') throw new Error('blocked');
            return k === 'premixtrack_theme' ? stored : null;
          },
        },
        matchMedia: () => ({ matches: machineDark }),
      };
      vm.runInNewContext(themeInit, { window, document: { documentElement: root } });
      return [classes.has('dark'), root.style.colorScheme];
    }
    expect(run('dark', false)).toEqual([true, 'dark']); // Tối ghi đè máy sáng
    expect(run('light', true)).toEqual([false, 'light']); // Sáng ghi đè máy tối
    expect(run('system', true)).toEqual([true, 'dark']);
    expect(run('system', false)).toEqual([false, 'light']);
    expect(run(null, true)).toEqual([true, 'dark']); // chưa chọn → Theo máy
    for (const bad of ['blue', 'DARK', '', 'null', 'dark ']) expect(run(bad, false), bad).toEqual([false, 'light']); // giá trị lạ → Theo máy (máy sáng)
    expect(run('blue', true)).toEqual([true, 'dark']);
    expect(run('THROW', true)).toEqual([true, 'dark']); // kho ném lỗi → Theo máy
  });

  it('AC-ALL-04.2: theme-init.js đặt tiêu đề tab tiếng Anh khi ngôn ngữ đã chọn là en (bằng common.pageTitle của từ điển), vi hoặc kho lỗi giữ nguyên', async () => {
    const dict = await import(pathToFileURL(path.join(clientSrc, 'i18n/messages/common.ts')).href);
    function title(stored: string | 'THROW' | null): string {
      const doc = { title: 'GỐC', documentElement: { classList: { add: () => undefined }, style: { colorScheme: '' } } };
      const window = {
        localStorage: {
          getItem: (k: string) => {
            if (stored === 'THROW') throw new Error('blocked');
            return k === 'premixtrack_language' ? stored : null;
          },
        },
        matchMedia: () => ({ matches: false }),
      };
      vm.runInNewContext(themeInit, { window, document: doc });
      return doc.title;
    }
    expect(title('en')).toBe(dict.en.pageTitle);
    expect(title('vi')).toBe('GỐC');
    expect(title(null)).toBe('GỐC');
    expect(title('THROW')).toBe('GỐC');
  });

  it('index.html nạp theme-init.js bằng <script src> đặt trong <head> trước thẻ module, và KHÔNG có script nội tuyến', () => {
    const scripts = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    expect(scripts.length).toBeGreaterThanOrEqual(2);
    for (const [, attrs, body] of scripts) {
      expect(attrs, 'mọi script phải có src (CSP của helmet cấm nội tuyến)').toMatch(/\bsrc="[^"]+"/);
      expect(body.trim(), 'script không có thân nội tuyến').toBe('');
    }
    const head = /<head>([\s\S]*?)<\/head>/i.exec(indexHtml)?.[1] ?? '';
    expect(head).toMatch(/<script src="\/theme-init\.js"><\/script>/);
    expect(indexHtml.indexOf('/theme-init.js')).toBeLessThan(indexHtml.indexOf('/src/main.tsx'));
    expect(indexHtml).not.toMatch(/\bon[a-z]+\s*=\s*["']/i); // không trình xử lý sự kiện nội tuyến
  });

  it('index.css đổi variant dark sang lớp .dark (Sáng/Tối chọn tay ghi đè được máy) và không còn @media prefers-color-scheme', () => {
    const css = readFileSync(path.join(clientSrc, 'index.css'), 'utf8');
    expect(css).toMatch(/@custom-variant dark \(&:where\(\.dark, \.dark \*\)\)/);
    expect(css).not.toMatch(/@media\s*\(prefers-color-scheme/);
  });
});
