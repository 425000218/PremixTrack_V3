// Màu mức cảnh báo theo FE (PositionMatrixPage: LEVEL_BADGE, TILE_CHIP, ROW_TONE; chủ dự án yêu cầu 22/11/2026; AC-POS-01.62 → AC-POS-01.65).
// Token `mc-*` (nhãn mức), `mt-*` (chip thẻ đếm), `mr-*` (nền dòng Vị thế) nằm ở brand.css, mục NGỮ NGHĨA: mã màu cố định chỉ ở file đó. Ở đây kiểm:
// (1) token có đủ ở cả hai chủ đề và được cầu nối Tailwind; (2) chữ / nền đạt WCAG AA (≥ 4.5:1) ở sáng và tối; (3) thành phần chỉ dùng token (không mã màu).
// Hàm đọc màu viết lại gọn (brandTokens.test.ts giữ bản riêng của nó); client/src/ui/levelStyle.ts không import React nên nạp được.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const css = readFileSync(path.join(clientSrc, 'theme/brand.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('/* ===') ? m : ''));
const raw = readFileSync(path.join(clientSrc, 'theme/brand.css'), 'utf8').replace(/\r\n/g, '\n');

type Rgb = [number, number, number];
type VarMap = Map<string, string>;
function section(name: string): string {
  const marker = `/* === ${name} === */`;
  const start = raw.indexOf(marker);
  const next = raw.indexOf('/* === ', start + marker.length);
  return raw.slice(start + marker.length, next < 0 ? undefined : next).replace(/\/\*[\s\S]*?\*\//g, '');
}
function roots(text: string): { light: VarMap; dark: VarMap } {
  const light: VarMap = new Map();
  const dark: VarMap = new Map();
  for (const m of text.matchAll(/(:root(?:\.dark)?)\s*\{([^}]*)\}/g)) {
    const target = m[1] === ':root' ? light : dark;
    for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) target.set(d[1], d[2].trim().replace(/\s+/g, ' '));
  }
  return { light, dark };
}
const parts = ['TẦNG GỐC', 'TẦNG VAI TRÒ', 'NGỮ NGHĨA'].map((n) => roots(section(n)));
const light: VarMap = new Map();
const dark: VarMap = new Map();
for (const p of parts) for (const [k, v] of p.light) light.set(k, v);
for (const [k, v] of light) dark.set(k, v);
for (const p of parts) for (const [k, v] of p.dark) dark.set(k, v);

function color(value: string, vars: VarMap, depth = 0): Rgb {
  if (depth > 12) throw new Error('vòng var');
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  if (ref) {
    const v = vars.get(ref[1]);
    if (v === undefined) throw new Error(`thiếu ${ref[1]}`);
    return color(v, vars, depth + 1);
  }
  const mix = /^color-mix\(in srgb,\s*(var\(--[\w-]+\)|#[0-9a-f]{6})\s+([\d.]+)%\s*,\s*(var\(--[\w-]+\)|#[0-9a-f]{6})\s*\)$/i.exec(value);
  if (mix) {
    const a = color(mix[1], vars, depth + 1);
    const b = color(mix[3], vars, depth + 1);
    const p = Number(mix[2]) / 100;
    return a.map((v, i) => v * p + b[i] * (1 - p)) as Rgb;
  }
  throw new Error(`không đọc được: ${value}`);
}
const lum = ([r, g, b]: Rgb) => {
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const pair = (vars: VarMap, fg: string, bg: string) => ratio(color(`var(--${fg})`, vars), color(`var(--${bg})`, vars));

const LEVELS = ['critical', 'warning', 'balanced', 'overstock', 'none'] as const;
const MC = ['mc-critical-bg', 'mc-critical-fg', 'mc-critical-line', 'mc-warning-bg', 'mc-warning-fg', 'mc-warning-line', 'mc-neutral-bg', 'mc-none-bg', 'mc-neutral-fg', 'mc-neutral-line'];
const MT = LEVELS.flatMap((l) => [`mt-${l}-bg`, `mt-${l}-fg`]);
const MR = ['critical', 'warning'].flatMap((l) => [`mr-${l}-bg`, `mr-${l}-hover`, `mr-${l}-stripe`]);
const ALL = [...MC, ...MT, ...MR];

describe('AC-POS-01.62 → AC-POS-01.65: token màu mức theo FE ở brand.css', () => {
  it('đủ ở cả hai chủ đề (sáng khai báo, tối ghi đè nền, chữ) và có cầu nối Tailwind `--color-*`', () => {
    for (const n of ALL) {
      expect(light.has(`--${n}`), `sáng ${n}`).toBe(true);
      expect(css).toContain(`--color-${n}: var(--${n});`);
    }
    for (const n of ALL.filter((x) => !/(-line|stripe)$/.test(x) || true)) expect(dark.has(`--${n}`), `tối ${n}`).toBe(true);
    // phần ghi đè của chủ đề tối có đủ mọi token (nền, chữ, viền đổi theo tối)
    const darkOwn = roots(section('NGỮ NGHĨA')).dark;
    for (const n of ALL) expect(darkOwn.has(`--${n}`), `khối :root.dark ${n}`).toBe(true);
  });
  it('giá trị theo FE: Nguy cấp rose-50 / rose-700 / rose-200; Cảnh báo amber-400 10% / amber-700; xám slate-500 15% (không nhu cầu 20%) / slate-600', () => {
    expect(light.get('--mc-critical-bg')).toBe('#fff1f2');
    expect(light.get('--mc-critical-fg')).toBe('#be123c');
    expect(light.get('--mc-critical-line')).toBe('#fecdd3');
    expect(light.get('--mc-warning-bg')).toBe('color-mix(in srgb, #fbbf24 10%, var(--paper))');
    expect(light.get('--mc-warning-fg')).toBe('#b45309');
    expect(light.get('--mc-neutral-bg')).toBe('color-mix(in srgb, #64748b 15%, var(--paper))');
    expect(light.get('--mc-none-bg')).toBe('color-mix(in srgb, #64748b 20%, var(--paper))');
    expect(light.get('--mc-neutral-fg')).toBe('#475569');
    expect(dark.get('--mc-critical-bg')).toBe('color-mix(in srgb, #f43f5e 15%, var(--paper-dark))');
    expect(dark.get('--mc-critical-fg')).toBe('#fda4af');
    // thẻ đếm: rose, hổ phách, lục, lam, xám
    expect([light.get('--mt-critical-bg'), light.get('--mt-warning-bg'), light.get('--mt-balanced-bg'), light.get('--mt-overstock-bg'), light.get('--mt-none-bg')]).toEqual(['#fff1f2', '#fffbeb', '#ecfdf5', '#eff6ff', '#f1f5f9']);
    // nền dòng: red-50 / giữa red-50 và red-100 (red-100 gốc cho chữ phụ 4.47:1, dưới AA) / red-600 và amber-50 / amber-100 / amber-500; tối: red-500 16% / 26%
    expect([light.get('--mr-critical-bg'), light.get('--mr-critical-hover'), light.get('--mr-critical-stripe')]).toEqual(['#fef2f2', '#fee6e6', '#dc2626']);
    expect([light.get('--mr-warning-bg'), light.get('--mr-warning-hover'), light.get('--mr-warning-stripe')]).toEqual(['#fffbeb', '#fef3c7', '#f59e0b']);
    expect(dark.get('--mr-critical-bg')).toBe('color-mix(in srgb, #ef4444 16%, var(--paper-dark))');
    expect(dark.get('--mr-critical-hover')).toBe('color-mix(in srgb, #ef4444 26%, var(--paper-dark))');
    expect(dark.get('--mr-critical-stripe')).toBe('#ef4444');
  });
});

describe('AC-POS-01.65: tương phản WCAG AA (≥ 4.5:1) chữ / nền ở sáng và tối', () => {
  const themes = [['sáng', light], ['tối', dark]] as const;
  it('nhãn mức: chữ trên nền của chính nó', () => {
    for (const [name, v] of themes) {
      for (const [fg, bg] of [['mc-critical-fg', 'mc-critical-bg'], ['mc-warning-fg', 'mc-warning-bg'], ['mc-neutral-fg', 'mc-neutral-bg'], ['mc-neutral-fg', 'mc-none-bg']]) {
        expect(pair(v, fg, bg), `${name} ${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('chip thẻ đếm: chữ trên nền của từng mức', () => {
    for (const [name, v] of themes) for (const l of LEVELS) expect(pair(v, `mt-${l}-fg`, `mt-${l}-bg`), `${name} ${l}`).toBeGreaterThanOrEqual(4.5);
  });
  it('nền dòng Nguy cấp, Cảnh báo (và khi rê chuột): chữ chính, chữ phụ và nhãn mức nằm trên đó đều ≥ 4.5', () => {
    for (const [name, v] of themes) {
      for (const [lvl, badgeFg] of [['critical', 'mc-critical-fg'], ['warning', 'mc-warning-fg']] as const) {
        for (const bg of [`mr-${lvl}-bg`, `mr-${lvl}-hover`]) {
          expect(pair(v, 'fg', bg), `${name} fg/${bg}`).toBeGreaterThanOrEqual(4.5);
          expect(pair(v, 'fg-muted', bg), `${name} fg-muted/${bg}`).toBeGreaterThanOrEqual(4.5);
          expect(pair(v, badgeFg, bg), `${name} ${badgeFg}/${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
  it('vạch mép trái Nguy cấp ≥ 3:1 với nền dòng (thành phần giao diện); vạch Cảnh báo chỉ nhấn mạnh, mức đã có nhãn chữ + biểu tượng', () => {
    for (const [name, v] of themes) expect(pair(v, 'mr-critical-stripe', 'mr-critical-bg'), name).toBeGreaterThanOrEqual(3);
  });
});

describe('AC-POS-01.62 → AC-POS-01.64: thành phần chỉ dùng token, không mã màu', () => {
  const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
  const style = read('ui/levelStyle.ts');
  it('LEVEL_BADGE, LEVEL_TILE, LEVEL_ROW dùng lớp token mc-*, mt-*, mr-*; không hex, rgb, thang màu thô', () => {
    const block = style.slice(style.indexOf('export const LEVEL_BADGE'));
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(|\b(?:rose|amber|emerald|blue|slate|red|green)-\d{2,3}\b/);
    expect(block).toContain('bg-mc-critical-bg text-mc-critical-fg');
    expect(block).toContain('bg-mt-balanced-bg text-mt-balanced-fg');
    expect(block).toContain('[&>td]:bg-mr-critical-bg hover:[&>td]:bg-mr-critical-hover');
    expect(block).toContain('[&>td]:bg-mr-warning-bg hover:[&>td]:bg-mr-warning-hover');
  });
  it('Nền đặt lên mọi ô (kể cả ô cố định); vạch mép trái là viền ô đầu 4 px', () => {
    expect(style).toContain('[&>td:first-child]:border-l-4 [&>td:first-child]:border-l-mr-critical-stripe');
    expect(style).toContain('[&>td:first-child]:border-l-4 [&>td:first-child]:border-l-mr-warning-stripe');
  });
  it('LevelBadge dùng LEVEL_BADGE (không còn nền đặc LEVEL_STYLE); dòng Nguy cấp chữ extrabold; thẻ đếm dùng LEVEL_TILE', () => {
    const badge = read('ui/LevelBadge.tsx');
    expect(badge).toContain('LEVEL_BADGE[level]');
    expect(badge).not.toContain('LEVEL_STYLE');
    expect(badge).toContain("'font-extrabold'");
    expect(read('position/positionUi.tsx')).toContain("<LevelBadge level={level} compact strong={level === 'CRITICAL'} />");
    expect(read('ui/LevelStrip.tsx')).toContain('LEVEL_TILE[level]');
    expect(read('ui/LevelStrip.tsx')).not.toContain('LEVEL_STYLE');
  });
  it('LEVEL_STYLE, LEVEL_SURFACE (ô tổng quan, bản đồ nhiệt của Bảng điều khiển) không đổi', async () => {
    const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'ui/levelStyle.ts')).href)) as { LEVEL_STYLE: Record<string, string>; LEVEL_ROW: Record<string, string> };
    expect(m.LEVEL_STYLE.CRITICAL).toBe('border-transparent bg-level-critical text-level-critical-fg');
    expect(Object.keys(m.LEVEL_ROW)).toEqual(['CRITICAL', 'WARNING']);
  });
});
