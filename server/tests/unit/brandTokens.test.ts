// Chốt chặn tĩnh cho nhận diện ĐH Lạc Hồng (Q-060, US-ALL-06, Gói module M13, mốc M1).
// Đọc client/src/theme/brand.css và mã client bằng node:fs, không cần trình duyệt. Tương phản tính bằng hàm thuần ở dưới;
// đáp án mẫu ở ca "đáp án tính tay" lấy từ docs/modules/M13 mục 3. Kiểm bằng trình duyệt thật: Playwright MCP (docs/playwright-mcp).
// Đặt CONTRAST_TABLE=<đường dẫn file> khi chạy để ghi bảng tương phản (dạng bảng Markdown) cho mô tả PR.
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../..');
const clientDir = path.join(root, 'client');
const clientSrc = path.join(clientDir, 'src');
const publicDir = path.join(clientDir, 'public');
const brandCssPath = path.join(clientSrc, 'theme/brand.css');
const fontsDir = path.join(publicDir, 'fonts');

function listFiles(dir: string, exts: RegExp): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listFiles(full, exts);
    return exts.test(name) ? [full] : [];
  });
}

const rel = (file: string) => path.relative(clientDir, file).split(path.sep).join('/');
/** Bỏ chú thích /* … *\/, // … (giữ "://" trong URL) và <!-- … -->. */
function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const brandCss = readFileSync(brandCssPath, 'utf8');
const brandRaw = brandCss.replace(/\r\n/g, '\n');

/** Mọi file giao diện phải quét màu: client/src/**, index.html, public/**.{js,css,html}. */
function scannedFiles(): string[] {
  return [
    ...listFiles(clientSrc, /\.(ts|tsx|css)$/),
    path.join(clientDir, 'index.html'),
    ...listFiles(publicDir, /\.(js|css|html)$/),
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Bộ lọc màu cố định (AC-ALL-06.3). Tách thành hàm để ca tự kiểm chứng bắt được chuỗi mẫu cấm.

const CSS_COLOR_NAMES =
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(
    ' ',
  );
const NAME_ALT = CSS_COLOR_NAMES.join('|');

const HEX_COLOR = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b/;
const COLOR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/;
/** Tên màu CSS trong giá trị khai báo `thuộc-tính: … tên …` (file .css). */
const CSS_DECL_COLOR_NAME = new RegExp(`(?:^|[:\\s,(])(?:${NAME_ALT})(?=[\\s;,)}!]|$)`, 'i');
/** Tên màu CSS làm giá trị của thuộc tính màu trong TS/TSX (`color: 'red'`, `fill="blue"`). */
const SCRIPT_COLOR_NAME = new RegExp(
  `\\b(?:color|backgroundColor|background|borderColor|fill|stroke|stopColor|outlineColor)\\s*[:=]\\s*\\{?\\s*['"\`]\\s*(?:${NAME_ALT})\\b`,
  'i',
);

function fixedColorHits(file: string, text: string): string[] {
  const code = stripComments(text);
  const hits: string[] = [];
  if (HEX_COLOR.test(code.replace(/&#\d+;/g, ''))) hits.push('mã thập lục phân');
  if (COLOR_FUNCTION.test(code)) hits.push('hàm màu (rgb(, hsl(, oklch(, color-mix(…)');
  if (file.endsWith('.css')) {
    const decls = [...code.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)];
    if (decls.some((d) => CSS_DECL_COLOR_NAME.test(' ' + d[2]))) hits.push('tên màu CSS');
  } else if (SCRIPT_COLOR_NAME.test(code)) {
    hits.push('tên màu CSS');
  }
  return hits;
}

describe('brand.css: mã màu chỉ ở một file (AC-ALL-06.3)', () => {
  it('AC-ALL-06.3: không file nào ngoài brand.css có hex, rgb(, hsl(, oklch(, color-mix( hay tên màu CSS', () => {
    const offenders: string[] = [];
    for (const file of scannedFiles()) {
      if (path.resolve(file) === path.resolve(brandCssPath)) continue;
      const hits = fixedColorHits(file, readFileSync(file, 'utf8'));
      if (hits.length) offenders.push(`${rel(file)}: ${hits.join(', ')}`);
    }
    expect(offenders).toEqual([]);
  });

  it('AC-ALL-06.3: tự kiểm bộ lọc, bắt được chuỗi mẫu cấm và bỏ qua chuỗi hợp lệ', () => {
    const bad: [string, string][] = [
      ['a.tsx', 'const c = "#fff";'],
      ['a.tsx', 'style={{ color: "#1E2A3F" }}'],
      ['a.css', '.x { background: rgb(1 2 3); }'],
      ['a.css', '.x { color: hsl(10 20% 30%); }'],
      ['a.css', '.x { border: 1px solid oklch(0.5 0.1 200); }'],
      ['a.css', '.x { color: color-mix(in srgb, red 50%, blue); }'],
      ['a.css', '.x { color: tomato; }'],
      ['a.tsx', 'const s = { color: "red" };'],
      ['a.tsx', '<path fill="blue" />'],
      ['index.html', '<meta name="theme-color" content="#101826" />'],
    ];
    for (const [file, text] of bad) expect(fixedColorHits(file, text), `${file}: ${text}`).not.toEqual([]);
    const good: [string, string][] = [
      ['a.tsx', 'className="bg-primary text-fg border-line"'],
      ['a.tsx', '// #fff trong chú thích\nconst a = 1;'],
      ['a.css', '.x { color: var(--fg); background: transparent; color-scheme: dark; } /* red #fff */'],
      ['a.tsx', '<path fill="currentColor" />'],
      ['index.html', '<a href="#main">Bỏ qua</a>'],
    ];
    for (const [file, text] of good) expect(fixedColorHits(file, text), `${file}: ${text}`).toEqual([]);
  });

  it('AC-ALL-06.1: không đen thuần (#000, #000000, black, rgb(0 0 0)) ở bất kỳ file nào của client, kể cả brand.css', () => {
    const BLACK = /#0{3}(?:0{3})?\b|\bblack\b|\b(?:bg|text|border|ring|fill|stroke)-black\b|rgba?\(\s*0[\s,]+0[\s,]+0/i;
    expect(BLACK.test('bg-black/40')).toBe(true);
    expect(BLACK.test('#000')).toBe(true);
    expect(BLACK.test('rgb(0 0 0 / 0.4)')).toBe(true);
    const offenders = scannedFiles()
      .filter((file) => BLACK.test(stripComments(readFileSync(file, 'utf8'))))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  // Quầng sáng nền `--page-glow` đã BỎ (D2, chủ dự án duyệt 30/11/2026, sửa AC-ALL-06.27): không còn là ngoại lệ, không còn biến hay lớp `bg-page-glow`.
  // Ngoại lệ nền Đăng nhập (A4, 25/11/2026) đã BỎ (D5, chủ dự án duyệt 30/11/2026, sửa AC-ALL-01.7): `--login-hero` nay là một màu phẳng.
  // Ngoại lệ (26/11/2026, chủ dự án duyệt, AC-DEL-03.16): gạch chéo cột Chủ nhật `--weekend-hatch`, đúng MỘT khai báo repeating-linear-gradient.
  const WEEKEND_DECLARATION = /--weekend-hatch:\s*repeating-linear-gradient\([^;]*;/g;
  it('AC-ALL-06.1, AC-ALL-06.27 (D2): không gradient (CSS lẫn lớp Tailwind) ở client trừ gạch Chủ nhật; không còn quầng sáng --page-glow', () => {
    const GRADIENT = /gradient|\bbg-(?:linear|radial|conic)-/i;
    expect(GRADIENT.test('bg-gradient-to-r')).toBe(true);
    expect(GRADIENT.test('background: linear-gradient(red, blue)')).toBe(true);
    expect(GRADIENT.test('bg-linear-to-r')).toBe(true); // Tailwind 4 đặt tên gradient là bg-linear-*, bg-radial-*, bg-conic-*
    expect(GRADIENT.test('bg-primary text-fg')).toBe(false);
    const offenders = scannedFiles()
      .filter((file) => GRADIENT.test(stripComments(readFileSync(file, 'utf8')).replace(WEEKEND_DECLARATION, '')))
      .map(rel);
    expect(offenders).toEqual([]);
    // D2: quầng sáng nền không còn ở đâu trong client (biến, lớp tiện ích, chỗ dùng).
    const glowUsers = scannedFiles()
      .filter((file) => /page-glow/.test(stripComments(readFileSync(file, 'utf8'))))
      .map(rel);
    expect(glowUsers).toEqual([]);
    // AC-DEL-03.16: gạch chéo Chủ nhật đúng một khai báo, chỉ pha từ --fg và transparent, tối đa 10%.
    const hatches = stripComments(brandRaw).match(WEEKEND_DECLARATION) ?? [];
    expect(hatches.length).toBe(1);
    expect(hatches[0]).toMatch(/color-mix\(in srgb, var\(--fg\) (?:\d|10)%, transparent\)/);
    expect(hatches[0].replace(/var\(--fg\)/g, '')).not.toMatch(/#|\brgb|\bhsl|var\(/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Phân tích brand.css: cắt theo marker, đọc biến theo chủ đề.

function section(name: string): string {
  const marker = `/* === ${name} === */`;
  const start = brandRaw.indexOf(marker);
  if (start < 0) throw new Error(`brand.css thiếu marker ${marker}`);
  const next = brandRaw.indexOf('/* === ', start + marker.length);
  return brandRaw.slice(start + marker.length, next < 0 ? undefined : next);
}

type VarMap = Map<string, string>;
/** Đọc khối `:root { … }` và `:root.dark { … }` của một phần. */
function readRoots(text: string): { light: VarMap; dark: VarMap } {
  const light: VarMap = new Map();
  const dark: VarMap = new Map();
  const body = stripComments(text);
  for (const m of body.matchAll(/(:root(?:\.dark)?)\s*\{([^}]*)\}/g)) {
    const target = m[1] === ':root' ? light : dark;
    for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) target.set(d[1], d[2].trim().replace(/\s+/g, ' '));
  }
  return { light, dark };
}

/** Hai khối :root (gốc + vai trò + ngữ nghĩa) gộp theo chủ đề: dark = light bị khối dark ghi đè, đúng như CSS tính ra. */
function themeMaps(): { light: VarMap; dark: VarMap } {
  const parts = [section('TẦNG GỐC'), section('TẦNG VAI TRÒ'), section('NGỮ NGHĨA')].map(readRoots);
  const light: VarMap = new Map();
  const dark: VarMap = new Map();
  for (const p of parts) for (const [k, v] of p.light) light.set(k, v);
  for (const [k, v] of light) dark.set(k, v);
  for (const p of parts) for (const [k, v] of p.dark) dark.set(k, v);
  return { light, dark };
}

/** Thang `slate`, `sky` ghi đè Tailwind (khối `@theme { … }` thường, không `inline`); cố định, không theo chủ đề. */
function scaleVars(): VarMap {
  const out: VarMap = new Map();
  for (const m of stripComments(brandRaw).matchAll(/@theme\s*\{([^}]*)\}/g))
    for (const d of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(d[1], d[2].trim().replace(/\s+/g, ' '));
  return out;
}

type Rgb = [number, number, number];
function resolveColor(name: string, vars: VarMap, depth = 0): Rgb {
  if (depth > 12) throw new Error(`vòng lặp var ở ${name}`);
  const value = vars.get(name);
  if (value === undefined) throw new Error(`brand.css chưa khai báo ${name}`);
  return parseColor(value, vars, depth);
}
function parseColor(value: string, vars: VarMap, depth: number): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  if (ref) return resolveColor(ref[1], vars, depth + 1);
  const mix = /^color-mix\(in srgb,\s*(var\(--[\w-]+\)|#[0-9a-f]{6})\s+([\d.]+)%\s*,\s*(var\(--[\w-]+\)|#[0-9a-f]{6}|transparent)\s*\)$/i.exec(value);
  if (mix) {
    if (/transparent/i.test(mix[3])) throw new Error(`không tính tương phản màu trong suốt: ${value}`);
    const a = parseColor(mix[1], vars, depth + 1);
    const b = parseColor(mix[3], vars, depth + 1);
    const p = Number(mix[2]) / 100;
    return a.map((v, i) => v * p + b[i] * (1 - p)) as Rgb;
  }
  throw new Error(`không đọc được giá trị màu: ${value}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Tương phản WCAG 2.x (hàm thuần).

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const hexRgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

describe('tầng gốc (AC-ALL-06.1)', () => {
  const gốc = readRoots(section('TẦNG GỐC')).light;
  it('AC-ALL-06.1: đúng ba màu thương hiệu sáng, ba màu tối, nền và chữ, nhiều hơn không có', () => {
    const got = Object.fromEntries([...gốc].map(([k, v]) => [k, v.toUpperCase()]));
    expect(got).toEqual({
      '--brand-red': '#8D1D41',
      '--brand-yellow': '#DFB240',
      '--brand-blue': '#274F9D',
      '--brand-red-dark': '#E5738F',
      '--brand-yellow-dark': '#DFB240',
      '--brand-blue-dark': '#8FAEEA',
      '--paper': '#FFFFFF',
      '--paper-dark': '#101826',
      '--ink': '#1E2A3F',
      '--ink-dark': '#E6EBF5',
    });
  });

  it('AC-ALL-06.1: tầng gốc không có khối chủ đề tối riêng (mười giá trị đặc, không đổi theo lớp dark)', () => {
    expect(readRoots(section('TẦNG GỐC')).dark.size).toBe(0);
  });
});

describe('tầng vai trò (AC-ALL-06.2)', () => {
  const vaiTro = readRoots(section('TẦNG VAI TRÒ'));
  const gốc = readRoots(section('TẦNG GỐC')).light;
  const REQUIRED = [
    'primary', 'primary-fg', 'primary-hover', 'accent', 'accent-fg', 'highlight', 'highlight-fg', 'surface', 'surface-raised',
    'surface-muted', 'page', 'fg', 'fg-muted', 'line', 'line-strong', 'overlay', 'level-critical', 'level-critical-fg', 'level-warning',
    'level-warning-fg', 'level-neutral', 'level-neutral-fg', 'level-neutral-line', // sửa 02/12/2026: tối đa 3 màu, ba mức không cảnh báo chung ô trung tính
    'level-mark-critical', 'level-mark-warning', 'level-mark-balanced', 'level-mark-overstock', 'level-mark-none',
  ];
  const VAR_ONLY = /^var\(--[\w-]+\)$/;
  const MIX_OF_VARS = /^color-mix\(in srgb,\s*var\(--[\w-]+\)\s+[\d.]+%\s*,\s*(?:var\(--[\w-]+\)|transparent)\s*\)$/;

  it('AC-ALL-06.2: mỗi vai trò chỉ là var(--…) hoặc color-mix của các var, không có mã màu', () => {
    const bad: string[] = [];
    for (const [theme, map] of [['sáng', vaiTro.light], ['tối', vaiTro.dark]] as const)
      for (const [k, v] of map) if (!VAR_ONLY.test(v) && !MIX_OF_VARS.test(v)) bad.push(`${theme} ${k}: ${v}`);
    expect(bad).toEqual([]);
  });

  it('AC-ALL-06.2: mọi var(--…) trong tầng vai trò trỏ tới tầng gốc hoặc vai trò khác có khai báo', () => {
    const known = new Set([...gốc.keys(), ...vaiTro.light.keys(), ...vaiTro.dark.keys()]);
    const missing: string[] = [];
    for (const map of [vaiTro.light, vaiTro.dark])
      for (const [k, v] of map) for (const m of v.matchAll(/var\((--[\w-]+)\)/g)) if (!known.has(m[1])) missing.push(`${k} → ${m[1]}`);
    expect(missing).toEqual([]);
  });

  it('AC-ALL-06.2: đủ các vai trò bắt buộc ở chủ đề sáng, và các vai đổi theo chủ đề có bản tối (primary, accent, surface, fg, line)', () => {
    for (const name of REQUIRED) expect(vaiTro.light.has(`--${name}`), `thiếu --${name} (sáng)`).toBe(true);
    for (const name of ['primary', 'primary-fg', 'accent', 'accent-fg', 'surface', 'surface-raised', 'page', 'fg', 'fg-muted', 'line', 'line-strong'])
      expect(vaiTro.dark.has(`--${name}`), `thiếu --${name} (tối)`).toBe(true);
  });

  it('AC-ALL-06.2: mặc định xanh = primary, đỏ = accent, vàng = highlight; highlight-fg là chữ ink', () => {
    expect(vaiTro.light.get('--primary')).toBe('var(--brand-blue)');
    expect(vaiTro.dark.get('--primary')).toBe('var(--brand-blue-dark)');
    expect(vaiTro.light.get('--accent')).toBe('var(--brand-red)');
    expect(vaiTro.dark.get('--accent')).toBe('var(--brand-red-dark)');
    expect(vaiTro.light.get('--highlight')).toBe('var(--brand-yellow)');
    expect(vaiTro.light.get('--highlight-fg')).toBe('var(--ink)');
  });

  it('AC-ALL-06.2: cầu nối Tailwind (@theme inline) có đủ tên cho mọi vai trò và trỏ đúng var cùng tên', () => {
    const bridge = section('CẦU NỐI TAILWIND');
    expect(bridge).toMatch(/@theme inline\s*\{/);
    for (const name of REQUIRED) expect(bridge, `thiếu --color-${name}`).toContain(`--color-${name}: var(--${name});`);
  });

  it('AC-ALL-06.2: khối ngữ nghĩa (danger, warning, success, info) không trỏ về màu thương hiệu', () => {
    expect(section('NGỮ NGHĨA')).not.toMatch(/--brand-/);
  });
});

describe('cấu hình Tailwind 4 (AC-ALL-06.11)', () => {
  const indexCss = readFileSync(path.join(clientSrc, 'index.css'), 'utf8');
  it('AC-ALL-06.11: không có tailwind.config.*; còn @custom-variant dark; index.css nạp brand.css; body dùng tên vai trò', () => {
    const configs = readdirSync(clientDir).filter((n) => n.startsWith('tailwind.config.'));
    expect(configs).toEqual([]);
    expect(indexCss).toMatch(/@custom-variant dark \(&:where\(\.dark, \.dark \*\)\);/);
    expect(indexCss).toMatch(/@import '\.\/theme\/brand\.css';/);
    expect(indexCss).toMatch(/body \{[^}]*bg-page[^}]*text-fg/);
  });

  it('AC-ALL-06.11: chế độ tối chỉ theo lớp dark, brand.css không dùng prefers-color-scheme', () => {
    expect(stripComments(brandRaw)).not.toMatch(/prefers-color-scheme/);
  });
});

describe('phẳng (AC-ALL-06.5)', () => {
  // SỬA 18/11/2026 (chủ dự án duyệt áp giao diện bản mẫu, AC-ALL-06.27): bỏ "bo 4px, không bóng"; bo góc theo bốn vai trò, hai bóng nhẹ theo token.
  // Thang cũ của Tailwind (rounded, rounded-sm…) vẫn tắt bóng và trỏ về vai trò nên đổi vai trò là đổi cả ứng dụng.
  it('AC-ALL-06.27: bo góc theo vai trò (card 12px, control 8px, chip 6px, pill tròn) và thang cũ trỏ về vai trò', () => {
    const t = scaleVars();
    expect(t.get('--radius-card')).toBe('12px');
    expect(t.get('--radius-control')).toBe('8px');
    expect(t.get('--radius-chip')).toBe('6px');
    expect(t.get('--radius-pill')).toBe('9999px');
    expect(t.get('--radius')).toBe('var(--radius-control)');
    const legacy: Record<string, string> = { xs: 'chip', sm: 'chip', md: 'control', lg: 'control', xl: 'card', '2xl': 'card', '3xl': 'card' };
    for (const [k, role] of Object.entries(legacy)) expect(t.get(`--radius-${k}`), `--radius-${k}`).toBe(`var(--radius-${role})`);
  });

  it('AC-ALL-06.27: hai bóng nhẹ shadow-card, shadow-lift (token, dựng từ màu chữ, có bản tối); bóng của Tailwind vẫn tắt hết', () => {
    const t = scaleVars();
    for (const k of ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl']) expect(t.get(`--shadow-${k}`), `--shadow-${k}`).toBe('0 0 #0000');
    for (const k of ['card', 'lift']) {
      const v = t.get(`--shadow-${k}`) ?? '';
      expect(v, `--shadow-${k}`).toContain('color-mix(in srgb, var(--ink)');
      expect(v, `--shadow-${k}: không màu cố định`).not.toMatch(/#|rgba?\(|hsl\(/);
      expect(stripComments(brandRaw), `bản tối của --shadow-${k}`).toMatch(new RegExp(`:root\\.dark \\{[^}]*--shadow-${k}:`));
    }
  });

  // Danh sách miễn trừ: số lần dùng lớp bo lớn / bóng nặng ĐO 03/11/2026 (đầu M1), chia khối theo mốc để các PR sau không sửa chung hàng.
  // M4a và M4b đã đưa mọi khối về 0: danh sách rỗng, mọi file client không còn lớp bo lớn hay bóng nặng (AC-ALL-06.21). Muốn miễn trừ mới phải thêm khối có lý do.
  // `rounded-lg` đã là 4px nhờ --radius-lg trong brand.css nhưng AC-ALL-06.5 vẫn liệt kê nên đếm cùng.
  type Exempt = Record<string, Record<string, number>>;
  const EXEMPT: { block: string; reason: string; files: Exempt }[] = [];
  const HEAVY = /(?<![\w-])(?:[\w-]+:)*(shadow-(?:md|lg|xl|2xl)|drop-shadow(?:-[\w/[\]]+)?|rounded-(?:xl|2xl|3xl|full|lg))(?![\w-])/g;

  function counts(text: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const m of stripComments(text).matchAll(HEAVY)) out[m[1]] = (out[m[1]] ?? 0) + 1;
    return out;
  }

  it('AC-ALL-06.5: tự kiểm bộ lọc, bắt lớp bo lớn, bóng nặng (kể cả có tiền tố biến thể) và bỏ qua lớp hợp lệ', () => {
    expect(counts('className="rounded-xl shadow-md md:rounded-full hover:shadow-2xl drop-shadow-lg"')).toEqual({
      'rounded-xl': 1,
      'shadow-md': 1,
      'rounded-full': 1,
      'shadow-2xl': 1,
      'drop-shadow-lg': 1,
    });
    expect(counts('className="rounded rounded-sm rounded-md shadow-sm border shadow-none rounded-fullish"')).toEqual({});
  });

  it('AC-ALL-06.5: số lớp bo lớn / bóng nặng ở từng file khớp danh sách miễn trừ (chỉ được giảm, về 0 ở cuối M4)', () => {
    const allowed: Record<string, Record<string, number>> = {};
    for (const b of EXEMPT) for (const [file, c] of Object.entries(b.files)) allowed[file] = c;
    const actual: Record<string, Record<string, number>> = {};
    for (const file of listFiles(clientSrc, /\.(ts|tsx)$/)) {
      const c = counts(readFileSync(file, 'utf8'));
      if (Object.keys(c).length) actual[rel(file)] = c;
    }
    expect(actual).toEqual(allowed);
  });

  it('AC-ALL-06.5: mỗi khối miễn trừ có lý do', () => {
    for (const b of EXEMPT) expect(b.reason.length, b.block).toBeGreaterThan(10);
  });
});

describe('tương phản WCAG (AC-ALL-06.7, AC-ALL-06.8, AC-ALL-06.10)', () => {
  const themes = themeMaps();

  it('AC-ALL-06.7: đáp án tính tay của M13 (đỏ/trắng 8,81; xanh/trắng 7,80; vàng/trắng 1,98; ink/vàng 7,26; tối 6,08, 8,96, 7,97; trắng/xanh nhạt 2,23)', () => {
    const c = (a: string, b: string) => Number(contrast(hexRgb(a), hexRgb(b)).toFixed(2));
    expect(c('#8D1D41', '#FFFFFF')).toBe(8.81);
    expect(c('#274F9D', '#FFFFFF')).toBe(7.8);
    expect(c('#DFB240', '#FFFFFF')).toBe(1.98);
    expect(c('#1E2A3F', '#DFB240')).toBe(7.26);
    expect(c('#1E2A3F', '#FFFFFF')).toBe(14.4);
    expect(c('#E5738F', '#101826')).toBe(6.08);
    expect(c('#DFB240', '#101826')).toBe(8.96);
    expect(c('#8FAEEA', '#101826')).toBe(7.97);
    expect(c('#E6EBF5', '#101826')).toBe(14.88);
    expect(c('#FFFFFF', '#8FAEEA')).toBe(2.23);
  });

  // [chữ, nền, ngưỡng, ghi chú]: 4,5 chữ thường; 3 thành phần giao diện (viền, biểu tượng, vòng focus, vạch nhận diện).
  type Pair = [string, string, number, string];
  const PAIRS: Pair[] = [
    ['fg', 'surface', 4.5, 'chữ chính trên nền thẻ'],
    ['fg', 'page', 4.5, 'chữ chính trên nền trang'],
    ['fg', 'surface-muted', 4.5, 'chữ trên nền nhạt'],
    ['fg', 'surface-raised', 4.5, 'chữ trên thẻ nổi'],
    ['fg-muted', 'surface', 4.5, 'chữ phụ'],
    ['fg-muted', 'page', 4.5, 'chữ phụ trên nền trang'],
    ['fg-muted', 'surface-muted', 4.5, 'chữ phụ trên nền nhạt'],
    ['fg-muted', 'surface-raised', 4.5, 'chữ phụ trên thẻ nổi'],
    ['primary-fg', 'primary', 4.5, 'nút chính'],
    ['primary-fg', 'primary-hover', 4.5, 'nút chính khi rê chuột'],
    ['primary', 'surface', 4.5, 'liên kết, chữ nhấn trên nền'],
    ['primary', 'page', 4.5, 'liên kết trên nền trang'],
    ['primary', 'surface-raised', 4.5, 'liên kết trên thẻ nổi'],
    ['accent-fg', 'accent', 4.5, 'chữ trên nền nhận diện'],
    ['utility-bar-fg', 'utility-bar', 4.5, 'chữ trên thanh tiện ích xanh'],
    ['accent', 'surface', 3, 'vạch/viền/chữ lớn nhận diện'],
    ['accent', 'surface-raised', 3, 'vạch nhận diện trên thẻ nổi'],
    ['highlight-fg', 'highlight', 4.5, 'nền nhấn vàng'],
    ['primary', 'primary-soft', 4.5, 'chữ xanh trên dải nền xanh nhạt 5% (đầu thẻ, hộp thoại)'],
    ['primary', 'primary-tint', 4.5, 'tiêu đề bảng, nút phụ khi rê chuột'],
    ['fg', 'primary-soft', 4.5, 'chữ chính trên hàng chẵn của bảng'],
    ['fg', 'primary-tint', 4.5, 'chữ chính trên hàng đang rê chuột'],
    ['fg-muted', 'primary-soft', 4.5, 'chữ phụ trên hàng chẵn'],
    ['fg-muted', 'primary-tint', 4.5, 'chữ phụ trên hàng đang rê chuột'],
    ['danger-soft-fg', 'surface', 4.5, 'thông báo lỗi dưới ô nhập'],
    ['danger-soft-fg', 'surface-raised', 4.5, 'thông báo lỗi trong hộp thoại'],
    ['line-strong', 'surface', 3, 'viền ô nhập, biểu tượng'],
    ['line-strong', 'surface-raised', 3, 'viền trên thẻ nổi'],
    ['level-critical-fg', 'level-critical', 4.5, 'badge CRITICAL'],
    ['level-warning-fg', 'level-warning', 4.5, 'badge WARNING'],
    ['level-neutral-fg', 'level-neutral', 4.5, 'ô trung tính Cân đối / Tồn dư / Không nhu cầu (02/12/2026)'],
    // Cung vòng "Cơ cấu mức cặp" (thành phần đồ họa ≥ 3:1 với nền thẻ): đỏ và ba sắc xám; vàng thương hiệu < 3:1 trên nền trắng, có chú giải chữ + số (AC-VIE-01.11).
    ...(['critical', 'balanced', 'overstock', 'none'] as const).flatMap((n): Pair[] => [
      [`level-mark-${n}`, 'surface', 3, `cung vòng mức ${n}`],
      [`level-mark-${n}`, 'surface-raised', 3, `cung vòng mức ${n} trên thẻ nổi`],
    ]),
    ...(['danger', 'warning', 'success', 'info'] as const).flatMap((n): Pair[] => [
      [`${n}-fg`, n, 4.5, `nút/nhãn ${n}`],
      [`${n}-soft-fg`, `${n}-soft`, 4.5, `thông báo ${n}`],
      [`${n}`, 'surface', 3, `biểu tượng/viền ${n}`],
    ]),
    ['danger-fg', 'danger-hover', 4.5, 'nút xóa khi rê chuột'],
    // AC-RPT-00.8, Q-126: 9 màu chuỗi biểu đồ Báo cáo ≥ 3:1 với nền thẻ (thành phần đồ họa), cả hai chủ đề.
    ...Array.from({ length: 9 }, (_, i): Pair => [`chart-${i + 1}`, 'surface', 3, `chuỗi biểu đồ ${i + 1}`]),
    ['chart-axis', 'surface', 4.5, 'chữ trục, chú giải biểu đồ'],
  ];

  for (const theme of ['light', 'dark'] as const) {
    it(`AC-ALL-06.7: mọi cặp token cốt lõi đạt ngưỡng ở chủ đề ${theme === 'light' ? 'sáng' : 'tối'}`, () => {
      const vars = themes[theme];
      const fails: string[] = [];
      for (const [fg, bg, min, note] of PAIRS) {
        const ratio = contrast(resolveColor(`--${fg}`, vars), resolveColor(`--${bg}`, vars));
        if (process.env.CONTRAST_TABLE) appendFileSync(process.env.CONTRAST_TABLE, `| ${theme} | ${fg} / ${bg} | ${ratio.toFixed(2)} | ${min} | ${note} |\n`);
        if (ratio < min) fails.push(`${fg} / ${bg}: ${ratio.toFixed(2)} < ${min} (${note})`);
      }
      expect(fails).toEqual([]);
    });
  }

  it('AC-ALL-06.8: vàng không làm chữ trên nền sáng và không làm nền cho chữ trắng; chữ trắng không đặt trên xanh nhạt/đỏ nhạt tối', () => {
    expect(contrast(resolveColor('--highlight', themes.light), resolveColor('--paper', themes.light))).toBeLessThan(3);
    expect(contrast(resolveColor('--paper', themes.light), resolveColor('--highlight', themes.light))).toBeLessThan(3);
    expect(contrast(resolveColor('--paper', themes.dark), resolveColor('--primary', themes.dark))).toBeLessThan(3);
    expect(contrast(resolveColor('--paper', themes.dark), resolveColor('--accent', themes.dark))).toBeLessThan(4.5);
    // chữ đặt trên các nền đó phải là highlight-fg / primary-fg / accent-fg (đã kiểm ở trên), không phải paper
    expect(themes.dark.get('--primary-fg')).toBe('var(--paper-dark)');
    expect(themes.dark.get('--accent-fg')).toBe('var(--paper-dark)');
    expect(themes.light.get('--highlight-fg')).toBe('var(--ink)');
  });

  it('AC-ALL-06.10 (sửa 02/12/2026, tối đa 3 màu): vai level-* chỉ có đỏ (accent) cho Nguy cấp, vàng (highlight) cho Cảnh báo; ba mức còn lại trung tính xám', () => {
    const roles = readRoots(section('TẦNG VAI TRÒ'));
    const keys = [...roles.light.keys()].filter((k) => k.startsWith('--level-')).sort();
    // Nguy cấp, Cảnh báo: nền + chữ (4); trung tính: nền, chữ, viền (3); cung vòng cơ cấu: 5 mức (5). Không còn token riêng cho Cân đối / Tồn dư / Không nhu cầu.
    const want = ['critical', 'critical-fg', 'warning', 'warning-fg', 'neutral', 'neutral-fg', 'neutral-line', 'mark-critical', 'mark-warning', 'mark-balanced', 'mark-overstock', 'mark-none'];
    expect(keys).toEqual(want.map((x) => `--level-${x}`).sort());
    const get = (k: string) => roles.light.get(`--level-${k}`);
    expect([get('critical'), get('critical-fg'), get('mark-critical')]).toEqual(['var(--accent)', 'var(--accent-fg)', 'var(--accent)']);
    expect([get('warning'), get('warning-fg'), get('mark-warning')]).toEqual(['var(--highlight)', 'var(--highlight-fg)', 'var(--highlight)']);
    expect([get('neutral'), get('neutral-fg'), get('neutral-line')]).toEqual(['var(--surface-muted)', 'var(--fg)', 'var(--line)']);
    // Ba sắc xám của cung: chỉ pha ink với paper (không sắc màu nào khác), đậm → vừa → nhạt; chủ đề tối pha ink-dark với paper-dark.
    for (const [map, ink, paper] of [[roles.light, 'ink', 'paper'], [roles.dark, 'ink-dark', 'paper-dark']] as const) {
      const pct = ['balanced', 'overstock', 'none'].map((k) => {
        const v = map.get(`--level-mark-${k}`) ?? '';
        const m = /^color-mix\(in srgb, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)$/.exec(v);
        expect(m, `${ink} ${k}: ${v}`).not.toBeNull();
        expect([m![1], m![3]], k).toEqual([ink, paper]);
        return Number(m![2]);
      });
      expect(pct[0]).toBeGreaterThan(pct[1]);
      expect(pct[1]).toBeGreaterThan(pct[2]);
    }
  });

  it('AC-ALL-06.21: brand.css không còn ghi đè thang slate/sky của Tailwind (M4b đã bỏ lớp cũ), index.css không còn mẹo text-slate-400', () => {
    const css = stripComments(brandRaw);
    expect(css).not.toMatch(/--color-(?:slate|sky)-\d/);
    expect(stripComments(readFileSync(path.join(clientSrc, 'index.css'), 'utf8'))).not.toMatch(/slate|sky/);
  });

  it('AC-ALL-06.7: tự kiểm hàm tương phản (trắng/đen = 21, cặp bằng nhau = 1)', () => {
    expect(contrast([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
    expect(contrast([10, 20, 30], [10, 20, 30])).toBeCloseTo(1, 5);
  });
});

describe('font Roboto tự lưu (AC-ALL-06.6)', () => {
  const faces = [...stripComments(brandRaw).matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  const faceOf = (body: string) => ({
    family: /font-family:\s*'([^']+)'/.exec(body)?.[1],
    weight: /font-weight:\s*(\d+)/.exec(body)?.[1],
    display: /font-display:\s*(\w+)/.exec(body)?.[1],
    urls: [...body.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]),
    range: /unicode-range:\s*([^;]+)/.exec(body)?.[1] ?? '',
  });

  it('AC-ALL-06.6: có đủ @font-face cho 400, 500, 700 × latin, latin-ext, vietnamese; font-display swap', () => {
    const parsed = faces.map(faceOf);
    expect(parsed.length).toBe(9);
    for (const w of ['400', '500', '700'])
      for (const set of ['latin', 'latin-ext', 'vietnamese']) {
        const f = parsed.find((p) => p.urls[0] === `/fonts/roboto-${set}-${w}-normal.woff2`);
        expect(f, `thiếu roboto-${set}-${w}`).toBeDefined();
        expect(f?.family).toBe('Roboto');
        expect(f?.weight).toBe(w);
        expect(f?.display).toBe('swap');
      }
  });

  it('AC-ALL-06.6: tập vietnamese phủ dấu tiếng Việt (U+1EA0-1EF9, U+0110-0111, U+01A0-01A1, U+01AF-01B0)', () => {
    for (const f of faces.map(faceOf).filter((p) => /vietnamese/.test(p.urls[0]))) {
      for (const r of ['U+1EA0-1EF9', 'U+0110-0111', 'U+01A0-01A1', 'U+01AF-01B0']) expect(f.range, f.urls[0]).toContain(r);
    }
  });

  it('AC-ALL-06.6: mọi url() của @font-face là đường dẫn cùng nguồn /fonts/… và file có thật; không URL ngoài', () => {
    for (const f of faces.map(faceOf))
      for (const u of f.urls) {
        expect(u, u).toMatch(/^\/fonts\/[\w-]+\.woff2$/);
        expect(existsSync(path.join(fontsDir, path.basename(u))), `thiếu file ${u}`).toBe(true);
      }
    const external = scannedFiles().filter((f) => /\.(css|html)$/.test(f)).filter((f) => /https?:\/\/|\/\/fonts\.|@import\s+url/i.test(stripComments(readFileSync(f, 'utf8'))));
    expect(external.map(rel)).toEqual([]);
  });

  it('AC-ALL-06.6: font-family mặc định Roboto có dự phòng hệ thống; tổng dung lượng font < 400 kB', () => {
    const sans = scaleVars().get('--font-sans') ?? '';
    expect(sans).toMatch(/^'Roboto',/);
    expect(sans).toContain('system-ui');
    const total = readdirSync(fontsDir)
      .filter((n) => n.endsWith('.woff2'))
      .reduce((sum, n) => sum + statSync(path.join(fontsDir, n)).size, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(400 * 1024);
  });

  it('AC-ALL-06.6: mọi file font có tên trong LICENSE-Roboto.txt (nguồn, giấy phép) và ngược lại; có README.md', () => {
    const license = readFileSync(path.join(fontsDir, 'LICENSE-Roboto.txt'), 'utf8');
    expect(license).toContain('SIL Open Font License');
    expect(license).toContain('@fontsource/roboto');
    const files = readdirSync(fontsDir).filter((n) => n.endsWith('.woff2'));
    expect(files.length).toBeGreaterThan(0);
    for (const n of files) expect(license, n).toContain(n);
    const listed = [...license.matchAll(/^(roboto-[\w-]+\.woff2)$/gm)].map((m) => m[1]);
    for (const n of listed) expect(files, `LICENSE-Roboto.txt nêu ${n} nhưng file không có`).toContain(n);
    expect(existsSync(path.join(fontsDir, 'README.md'))).toBe(true);
  });
});
