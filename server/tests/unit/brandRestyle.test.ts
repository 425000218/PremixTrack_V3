// Áp giao diện bản mẫu vào V3 (18/11/2026, chủ dự án duyệt): AC-ALL-06.27 → AC-ALL-06.31. Test tĩnh, đọc file bằng node:fs.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientDir = path.resolve(__dirname, '../../../client');
const src = path.join(clientDir, 'src');
const read = (rel: string) => readFileSync(path.join(src, rel), 'utf8').replace(/\r\n/g, '\n');
const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = path.join(dir, n);
    return statSync(f).isDirectory() ? files(f) : /\.tsx?$/.test(n) ? [f] : [];
  });
}

describe('thành phần chỉ dùng token hình dáng (AC-ALL-06.27)', () => {
  it('AC-ALL-06.27: không số px trực tiếp cho bo góc hay bóng ở client/src (rounded-[…], shadow-[…])', () => {
    const offenders = files(src).filter((f) => /\brounded(?:-[a-z]{1,2})?-\[|\bshadow-\[/.test(stripComments(readFileSync(f, 'utf8'))));
    // Ngoại lệ có sẵn từ trước: tròn 50% của ảnh đại diện (AC-LAY-02, rounded-full bị cấm nên dùng 50%).
    expect(offenders.map((f) => path.relative(src, f).replace(/\\/g, '/')).filter((f) => f !== 'layout/UserMenu.tsx')).toEqual([]);
  });

  it('AC-ALL-06.27: nút, ô nhập, thẻ dùng vai trò rounded-control / rounded-card và bóng token', () => {
    const s = read('ui/styles.ts');
    expect(s).toMatch(/BUTTON_BASE[^\n]*rounded-control/);
    expect(s).toMatch(/export const INPUT =[^\n]*rounded-control/);
    expect(s).toMatch(/export const CARD = '[^']*rounded-card[^']*shadow-card/);
    expect(s).toMatch(/CARD_INTERACTIVE[^\n]*hover:-translate-y-0\.5[^\n]*hover:shadow-lift/);
    expect(read('ui/Dialog.tsx')).toMatch(/rounded-card[^\n]*shadow-lift/);
    expect(read('ui/Drawer.tsx')).toContain('shadow-lift');
    expect(read('ui/DataTable.tsx')).toContain('rounded-card border border-line bg-surface shadow-card');
  });
});

describe('một nơi cấu hình thương hiệu (AC-ALL-06.28)', () => {
  it('AC-ALL-06.28: brand.config.ts có tên và bốn logo; tiêu đề tab trong index.html khớp cấu hình (VI) và theme-init.js khớp (EN)', async () => {
    const cfg = await import(/* @vite-ignore */ pathToFileURL(path.join(src, 'theme/brand.config.ts')).href);
    const dict = await import(/* @vite-ignore */ pathToFileURL(path.join(src, 'i18n/messages/common.ts')).href);
    expect(cfg.BRAND.name).toBe('PremixTrack');
    for (const v of ['horizontal', 'vertical'] as const)
      for (const m of ['light', 'dark'] as const) expect(existsSync(path.join(clientDir, 'public', cfg.BRAND.logo[v][m].src)), `${v}/${m}`).toBe(true);
    expect(dict.vi.appName).toBe(cfg.BRAND.name);
    expect(dict.vi.pageTitle.startsWith(cfg.BRAND.name)).toBe(true);
    expect(dict.en.pageTitle.startsWith(cfg.BRAND.name)).toBe(true);
    const html = readFileSync(path.join(clientDir, 'index.html'), 'utf8');
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(dict.vi.pageTitle);
    expect(readFileSync(path.join(clientDir, 'public/theme-init.js'), 'utf8')).toContain(`'${dict.en.pageTitle}'`);
  });

  it('AC-ALL-06.28: thanh bên, ngăn kéo và trang Đăng nhập đọc tên và phụ đề từ cấu hình qua từ điển, không viết cứng', () => {
    const side = read('layout/Sidebar.tsx');
    expect(side).toContain('t.common.appName');
    expect(side).toContain('t.common.brandSubtitle');
    expect(read('auth/LoginPage.tsx')).toContain('t.common.appName');
    expect(read('layout/BrandLogo.tsx')).toContain('BRAND.logo[variant]');
    expect(stripComments(read('layout/Sidebar.tsx'))).not.toContain("'PremixTrack'");
  });

  it('AC-ALL-06.28: có tài liệu hướng dẫn đổi thương hiệu', () => {
    const doc = readFileSync(path.resolve(clientDir, '../docs/operations/doi-thuong-hieu.md'), 'utf8');
    for (const k of ['brand.css', 'brand.config.ts', '--radius-card', '--brand-blue', 'logo']) expect(doc).toContain(k);
  });
});

describe('khung trang, biểu tượng, chuyển động (AC-ALL-06.29 → .31)', () => {
  it('AC-ALL-06.29 (sửa D2 30/11/2026): nền trang phẳng, không quầng sáng (bỏ bg-page-glow); đổi màn hiện dần (page-enter theo đường dẫn)', () => {
    const app = read('layout/AppLayout.tsx');
    expect(app).not.toContain('page-glow');
    expect(app).toContain('key={pathname}');
    expect(app).toContain('page-enter');
    expect(read('index.css')).toMatch(/\.page-enter \{\s*animation: page-in/);
  });

  it('AC-ALL-06.30: biểu tượng menu, thẻ số liệu, mức cảnh báo lấy từ lucide-react; navIcons không còn đường vẽ tay', () => {
    const pkg = JSON.parse(readFileSync(path.join(clientDir, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['lucide-react']).toBeDefined();
    expect(readFileSync(path.join(clientDir, 'package-lock.json'), 'utf8')).toContain('node_modules/lucide-react');
    expect(read('layout/navIcons.tsx')).toContain("from 'lucide-react'");
    expect(read('layout/navIcons.tsx')).not.toContain('<path');
    expect(read('ui/LevelBadge.tsx')).toContain("from 'lucide-react'");
    expect(read('ui/StatCard.tsx')).toContain("from 'lucide-react'");
    expect(read('roles/RolesPage.tsx')).toContain('<StatCard');
  });

  it('AC-ALL-06.31: mọi chuyển động tắt khi prefers-reduced-motion; nút, ô nhập, hàng bảng dùng chung một TRANSITION 150ms', () => {
    const css = read('index.css');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*transition-duration: 0\.01ms !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation-duration: 0\.01ms !important/);
    expect(read('ui/styles.ts')).toContain('duration-150');
    expect(read('ui/DataTable.tsx')).toContain('${TRANSITION}');
  });
});
