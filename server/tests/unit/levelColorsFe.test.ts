// Màu mức cảnh báo (AC-POS-01.62 → AC-POS-01.65, AC-ALL-06.10). Ban đầu theo FE (PositionMatrixPage: LEVEL_BADGE, TILE_CHIP, ROW_TONE; 22/11/2026);
// sửa 02/12/2026 (chủ dự án yêu cầu tối đa 3 màu): chỉ Nguy cấp đỏ, Cảnh báo hổ phách; Cân đối, Tồn dư, Không nhu cầu là ô trung tính phân biệt bằng biểu tượng.
// Kiểm: (1) token đủ hai chủ đề, token cũ của lục / lam / xám đã bỏ; (2) chữ / nền ≥ 4.5:1 sáng và tối; (3) một nơi (ui/levelStyle.ts) gán lớp màu mức,
// chỉ 2 mức có màu, mọi thành phần khác chỉ đọc bảng đó. Hàm đọc màu viết lại gọn (brandTokens.test.ts giữ bản riêng); levelStyle.ts không import React nên nạp được.
import { readdirSync, readFileSync } from 'node:fs';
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

const MC = ['mc-critical-bg', 'mc-critical-fg', 'mc-critical-line', 'mc-warning-bg', 'mc-warning-fg', 'mc-warning-line'];
const MT = ['critical', 'warning'].flatMap((l) => [`mt-${l}-bg`, `mt-${l}-fg`]);
const MR = ['critical', 'warning'].flatMap((l) => [`mr-${l}-bg`, `mr-${l}-hover`]);
const ALL = [...MC, ...MT, ...MR];
/** Token riêng của ba mức trung tính trước 02/12/2026 (lục, lam, xám theo FE; vạch mép trái): không được quay lại. */
const REMOVED = ['mc-neutral-bg', 'mc-none-bg', 'mc-neutral-fg', 'mc-neutral-line', 'mt-balanced-bg', 'mt-balanced-fg', 'mt-overstock-bg', 'mt-overstock-fg', 'mt-none-bg', 'mt-none-fg', 'mr-critical-stripe', 'mr-warning-stripe'];

// Sửa 02/12/2026 (chủ dự án yêu cầu tối đa 3 màu trên toàn app): chỉ Nguy cấp (đỏ rose) và Cảnh báo (hổ phách) còn token màu riêng ở mục NGỮ NGHĨA;
// Cân đối, Tồn dư, Không nhu cầu dùng chung ô trung tính `level-neutral*` của tầng vai trò (brandTokens.test.ts đo). Trước đó: lục, lam, xám theo TILE_CHIP của FE.
describe('AC-POS-01.62 → AC-POS-01.65: token màu mức ở brand.css (tối đa 3 màu, sửa 02/12/2026)', () => {
  it('đủ token Nguy cấp, Cảnh báo ở cả hai chủ đề và có cầu nối Tailwind `--color-*`', () => {
    for (const n of ALL) {
      expect(light.has(`--${n}`), `sáng ${n}`).toBe(true);
      expect(css).toContain(`--color-${n}: var(--${n});`);
    }
    const darkOwn = roots(section('NGỮ NGHĨA')).dark;
    for (const n of ALL) expect(darkOwn.has(`--${n}`), `khối :root.dark ${n}`).toBe(true);
  });
  it('không còn token màu riêng cho Cân đối, Tồn dư, Không nhu cầu (lục, lam, xám FE) hay vạch mép trái', () => {
    for (const n of REMOVED) {
      expect(light.has(`--${n}`), n).toBe(false);
      expect(css).not.toContain(`--color-${n}:`);
    }
    expect(raw).not.toMatch(/--level-(?:balanced|overstock|none)(?:-fg|-border)?:/);
  });
  it('giá trị đỏ / hổ phách giữ như FE: Nguy cấp rose-50 / rose-700 / rose-200; Cảnh báo amber-400 10% / amber-700; nền dòng red-50, amber-50', () => {
    expect(light.get('--mc-critical-bg')).toBe('#fff1f2');
    expect(light.get('--mc-critical-fg')).toBe('#be123c');
    expect(light.get('--mc-critical-line')).toBe('#fecdd3');
    expect(light.get('--mc-warning-bg')).toBe('color-mix(in srgb, #fbbf24 10%, var(--paper))');
    expect(light.get('--mc-warning-fg')).toBe('#b45309');
    expect(dark.get('--mc-critical-bg')).toBe('color-mix(in srgb, #f43f5e 15%, var(--paper-dark))');
    expect(dark.get('--mc-critical-fg')).toBe('#fda4af');
    expect([light.get('--mt-critical-bg'), light.get('--mt-warning-bg')]).toEqual(['#fff1f2', '#fffbeb']);
    expect([light.get('--mr-critical-bg'), light.get('--mr-critical-hover')]).toEqual(['#fef2f2', '#fee6e6']);
    expect([light.get('--mr-warning-bg'), light.get('--mr-warning-hover')]).toEqual(['#fffbeb', '#fef3c7']);
    expect(dark.get('--mr-critical-bg')).toBe('color-mix(in srgb, #ef4444 16%, var(--paper-dark))');
    expect(dark.get('--mr-critical-hover')).toBe('color-mix(in srgb, #ef4444 26%, var(--paper-dark))');
  });
});

describe('AC-POS-01.65: tương phản WCAG AA (≥ 4.5:1) chữ / nền ở sáng và tối', () => {
  const themes = [['sáng', light], ['tối', dark]] as const;
  it('nhãn mức và chip thẻ đếm: chữ trên nền của chính nó (đỏ, hổ phách, trung tính)', () => {
    for (const [name, v] of themes) {
      for (const [fg, bg] of [['mc-critical-fg', 'mc-critical-bg'], ['mc-warning-fg', 'mc-warning-bg'], ['mt-critical-fg', 'mt-critical-bg'], ['mt-warning-fg', 'mt-warning-bg'], ['level-neutral-fg', 'level-neutral']]) {
        expect(pair(v, fg, bg), `${name} ${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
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
  it('ô trung tính đặt trên thẻ (surface-raised) và trên nền trang vẫn đọc được: chữ ≥ 4.5', () => {
    for (const [name, v] of themes) for (const bg of ['surface-raised', 'surface', 'page']) expect(pair(v, 'level-neutral-fg', bg), `${name} ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
});

describe('AC-POS-01.62 → AC-POS-01.64, AC-ALL-06.10: một nơi định nghĩa màu mức, chỉ 2 mức có màu, thành phần chỉ dùng token', () => {
  const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
  const style = read('ui/levelStyle.ts');
  type Mod = Record<'LEVEL_STYLE' | 'LEVEL_BADGE' | 'LEVEL_TILE' | 'LEVEL_ARC', Record<string, string>> & { LEVEL_ROW: Record<string, string>; LEVEL_NEUTRAL: string };
  const load = async () => (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'ui/levelStyle.ts')).href)) as Mod;
  const NEUTRAL3 = ['BALANCED', 'OVERSTOCK', 'NO_DEMAND'];

  it('levelStyle.ts: không hex, rgb, thang màu thô; Nguy cấp, Cảnh báo dùng token mc-*, mt-*, mr-*', () => {
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(|\b(?:rose|amber|emerald|blue|slate|red|green|sky|lime)-\d{2,3}\b/);
    expect(style).toContain('bg-mc-critical-bg text-mc-critical-fg');
    expect(style).toContain('bg-mt-critical-bg text-mt-critical-fg');
    expect(style).toContain('[&>td]:bg-mr-critical-bg hover:[&>td]:bg-mr-critical-hover');
    expect(style).toContain('[&>td]:bg-mr-warning-bg hover:[&>td]:bg-mr-warning-hover');
    expect(style).not.toMatch(/border-l-4|border-l-mr-/); // không vạch mép trái (AC-POS-01.40)
  });

  it('mọi bảng màu mức: ba mức Cân đối, Tồn dư, Không nhu cầu đều là LEVEL_NEUTRAL (cùng một lớp); chỉ Nguy cấp, Cảnh báo khác', async () => {
    const m = await load();
    for (const map of ['LEVEL_STYLE', 'LEVEL_BADGE', 'LEVEL_TILE'] as const) {
      for (const l of NEUTRAL3) expect(m[map][l], `${map}.${l}`).toContain(m.LEVEL_NEUTRAL);
      expect(new Set(NEUTRAL3.map((l) => m[map][l])).size, map).toBe(1);
      expect(new Set(Object.values(m[map])).size, `${map}: đỏ, vàng, trung tính`).toBe(3);
      for (const l of ['CRITICAL', 'WARNING']) expect(m[map][l], `${map}.${l}`).not.toContain('level-neutral');
    }
    expect(Object.keys(m.LEVEL_ROW)).toEqual(['CRITICAL', 'WARNING']); // dòng trung tính không tô nền
    expect(m.LEVEL_STYLE.CRITICAL).toBe('border-transparent bg-level-critical text-level-critical-fg');
    // vòng cơ cấu: năm nét khác nhau (đỏ, vàng, ba sắc xám) để cung kề nhau tách được
    expect(new Set(Object.values(m.LEVEL_ARC)).size).toBe(5);
    for (const v of Object.values(m.LEVEL_ARC)) expect(v).toMatch(/^stroke-level-mark-[a-z]+$/);
  });

  // Lớp vai level-* (ô mức, trung tính, cung vòng) chỉ được gán ở levelStyle.ts. Token mc-* đỏ / hổ phách còn được dùng lại cho tín hiệu khác (Báo cáo: dự báo giảm,
  // nhịp tiêu hao vượt) — vẫn nằm trong 3 màu, và token lục / lam / xám riêng đã bỏ hẳn (kiểm ở trên) nên không thể tô lại mức trung tính bằng màu.
  it('không file giao diện nào ngoài levelStyle.ts tự gán lớp màu mức level-* (ô mức, trung tính, cung vòng)', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(tsx?|css)$/.test(e.name)) files.push(p);
      }
    };
    walk(clientSrc);
    const offenders = files
      .filter((f) => !/[\\/]ui[\\/]levelStyle\.ts$|[\\/]theme[\\/]brand\.css$/.test(f))
      .filter((f) => /\b(?:bg|text|border|stroke|fill)-level-/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(clientSrc, f));
    expect(offenders).toEqual([]);
  });

  it('LevelBadge dùng LEVEL_BADGE; dòng Nguy cấp chữ extrabold; thẻ đếm dùng LEVEL_TILE; chip có chữ không kèm icon, icon chỉ còn ở ma trận qua LevelIcon', () => {
    const badge = read('ui/LevelBadge.tsx');
    expect(badge).toContain('LEVEL_BADGE[level]');
    expect(badge).not.toContain('LEVEL_STYLE');
    expect(badge).toContain("'font-extrabold'");
    expect(read('position/positionUi.tsx')).toContain("<LevelBadge level={level} compact strong={level === 'CRITICAL'} />");
    expect(read('ui/LevelStrip.tsx')).toContain('LEVEL_TILE[level]');
    // Sửa 03/12/2026 (chủ dự án bỏ icon mức, chỉ chữ + màu)
    expect(badge.slice(badge.indexOf('export function LevelBadge'))).not.toContain('<LevelIcon');
    for (const f of ['ui/LevelStrip.tsx', 'dashboard/LevelShareCard.tsx', 'dashboard/UrgentPairsCard.tsx']) expect(read(f), f).not.toMatch(/LevelIcon|lucide-react/);
    for (const f of ['dashboard/DashboardPage.tsx', 'dashboard/LevelShareCard.tsx', 'dashboard/UrgentPairsCard.tsx', 'ui/LevelStrip.tsx']) {
      expect(read(f), f).not.toMatch(/\b(?:CircleAlert|TriangleAlert|CircleCheck|CircleArrowUp|CircleMinus)\b/); // icon mức đi qua LevelIcon
    }
  });
});
