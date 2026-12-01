// UI-1 "nền chung giao diện" (chủ dự án duyệt 30/11/2026, kế hoạch UI27): AC-ALL-06.35 → AC-ALL-06.38, cùng D1 (AC-ALL-07.14) và D2 (AC-ALL-06.27).
// Test tĩnh, đọc file bằng node:fs. Hành vi chạy thật (thanh trượt, gập mở, giảm chuyển động) đo trên trình duyệt, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(src, rel), 'utf8').replace(/\r\n/g, '\n');
const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const css = stripComments(read('index.css'));

/** Phần CSS nằm trong các khối `@media (prefers-reduced-motion: no-preference) { … }` (đếm ngoặc). */
function noPreferenceBlocks(text: string): string {
  const out: string[] = [];
  let at = text.indexOf('@media (prefers-reduced-motion: no-preference)');
  while (at !== -1) {
    let i = text.indexOf('{', at) + 1;
    const start = i;
    for (let depth = 1; depth > 0; i++) depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    out.push(text.slice(start, i - 1));
    at = text.indexOf('@media (prefers-reduced-motion: no-preference)', i);
  }
  return out.join('\n');
}

/** Bỏ các khối no-preference khỏi CSS: phần còn lại là CSS áp cả khi người dùng chọn giảm chuyển động. */
function withoutNoPreference(text: string): string {
  let rest = text;
  for (;;) {
    const at = rest.indexOf('@media (prefers-reduced-motion: no-preference)');
    if (at === -1) return rest;
    let i = rest.indexOf('{', at) + 1;
    for (let depth = 1; depth > 0; i++) depth += rest[i] === '{' ? 1 : rest[i] === '}' ? -1 : 0;
    rest = rest.slice(0, at) + rest.slice(i);
  }
}

describe('UI-1 token chuyển động (AC-ALL-06.35)', () => {
  it('AC-ALL-06.35: một nguồn token đường cong và thời lượng; ba hiệu ứng sẵn có dùng --ease-out, không còn ease-out trần', () => {
    expect(css).toMatch(/@theme static \{[^}]*--ease-out: cubic-bezier\(0\.2, 0, 0, 1\);/);
    expect(css).toMatch(/@theme static \{[^}]*--ease-in-out: cubic-bezier\(0\.4, 0, 0\.2, 1\);/);
    for (const t of ['--dur-fast: 120ms', '--dur-base: 200ms', '--dur-slow: 320ms']) expect(css).toContain(t);
    expect(css).toContain('animation: drawer-in 180ms var(--ease-out);');
    expect(css).toContain('animation: page-in 260ms var(--ease-out) backwards;'); // backwards: AC-LAY-05.4 (uiLayering.test.ts)
    expect(css).toContain('animation: toast-in 200ms var(--ease-out) both;');
    expect(css).not.toMatch(/\d+ms ease-out/);
  });

  it('AC-ALL-06.35: row-flash 1400ms nền vàng thương hiệu (highlight) mờ về trong suốt, không xanh lá; skel-pulse 900ms chỉ đổi độ mờ, không gradient', () => {
    const flash = css.slice(css.indexOf('@keyframes row-flash'), css.indexOf('@keyframes skel-pulse'));
    expect(flash).toContain('background-color: var(--row-flash)');
    expect(stripComments(read('theme/brand.css'))).toContain('--row-flash: color-mix(in srgb, var(--highlight) 35%, var(--surface));');
    expect(flash).toContain('background-color: transparent');
    expect(flash).not.toMatch(/success|green|emerald|level-balanced/);
    const skel = css.slice(css.indexOf('@keyframes skel-pulse'), css.indexOf('.skeleton {'));
    expect(skel).toMatch(/from \{\s*opacity: 0\.45;\s*\}\s*to \{\s*opacity: 1;\s*\}/);
    expect(css).toMatch(/\.skeleton \{[^}]*background-color: var\(--line\);/);
    expect(css).not.toMatch(/gradient/i);
    const motion = noPreferenceBlocks(css);
    expect(motion).toMatch(/tr\.row-flash > td,\s*\.row-flash:not\(tr\) \{\s*animation: row-flash 1400ms var\(--ease-out\) both;/);
    expect(motion).toContain('animation: skel-pulse 900ms var(--ease-in-out) infinite alternate;');
  });

  it('AC-ALL-06.35: mọi animation (row-flash, skeleton, drawer, toast) chỉ chạy trong prefers-reduced-motion: no-preference, trừ page-in đã có; khối reduce tắt mọi chuyển động còn lại', () => {
    const always = withoutNoPreference(css);
    const animated = [...always.matchAll(/animation:\s*([a-z-]+)/g)].map((m) => m[1]);
    expect(animated).toEqual(['page-in']); // page-in (AC-ALL-06.29) chỉ đổi độ mờ; khối reduce bên dưới rút còn 0,01ms
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation-duration: 0\.01ms !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*transition-duration: 0\.01ms !important/);
  });

  it('AC-ALL-06.35: không phép biến đổi (transform) trên khối cha có thể chứa hộp thoại fixed: chỉ thanh chỉ báo tab dùng transform', () => {
    // Trong index.css chỉ khai báo transition của thuộc tính transform cho .tab-indicator; không keyframes nào dùng transform.
    const keyframes = [...css.matchAll(/@keyframes [a-z-]+ \{[\s\S]*?\n\}/g)].map((m) => m[0]).join('\n');
    expect(keyframes).not.toContain('transform');
    expect([...css.matchAll(/transform/g)].length).toBe(1);
    expect(css).toMatch(/\.tab-indicator\[data-ready\] \{\s*transition:\s*transform var\(--dur-base\) var\(--ease-out\)/);
  });
});

describe('UI-1 gập/mở lưới 0fr ↔ 1fr (AC-ALL-06.36)', () => {
  it('AC-ALL-06.36: .collapse-grid chuyển grid-template-rows 200ms; chỉ cắt tràn khi đang đóng hoặc đang chuyển; vẫn nối chuỗi bảng lấp màn hình', () => {
    expect(css).toMatch(/\.collapse-grid \{\s*display: grid;\s*grid-template-rows: 1fr;\s*transition: grid-template-rows var\(--dur-base\) var\(--ease-out\);/);
    expect(css).toMatch(/\.collapse-grid\[data-collapsed\] \{\s*grid-template-rows: 0fr;/);
    expect(css).toMatch(/\.collapse-grid:is\(\[data-collapsed\], \[data-moving\]\) > \* \{\s*overflow: hidden;/);
    expect(css).toMatch(/\.page-enter \.collapse-grid:has\(\.table-fill\) \{\s*flex: 1 1 0%;/);
  });

  it('AC-ALL-06.36: Card collapsible bọc thân trong .collapse-grid, ẩn hẳn (hidden) sau chuyển động; hook bỏ pha chuyển động khi giảm chuyển động', () => {
    const card = read('ui/Card.tsx');
    expect(card).toContain('<div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>');
    expect(card).toContain('hidden={!open && !moving}');
    expect(card).toContain('const moving = useCollapseMotion(open);');
    const hook = read('ui/useCollapseMotion.ts');
    expect(hook).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    expect(hook).toContain('setMoving(!prefersReducedMotion())');
    expect(hook).toMatch(/const MOTION_MS = 260;/);
  });
});

describe('UI-1 Tabs có thanh chỉ báo trượt (AC-ALL-06.37)', () => {
  const tabs = read('ui/Tabs.tsx');
  it('AC-ALL-06.37: thanh chỉ báo aria-hidden, đặt bằng transform/width/height từ offsetLeft/offsetTop/offsetWidth/offsetHeight; đo lại khi đổi cỡ và sau khi font tải', () => {
    expect(tabs).toMatch(/<span\s+aria-hidden="true"\s+data-tab-indicator/);
    expect(tabs).toContain('x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight');
    expect(tabs).toContain('transform: `translate(${box.x}px, ${box.y}px)`');
    expect(tabs).toContain('new ResizeObserver(() => measure())');
    expect(tabs).toContain('document.fonts?.ready.then(');
    expect(tabs).toContain('data-ready={ready || undefined}');
  });

  it('AC-ALL-06.37: giữ nguyên ARIA, roving tabindex, phím ← → Home End và ariaLabel của từng tab', () => {
    for (const s of ['role="tablist"', 'role="tab"', 'role="tabpanel"', 'aria-label={label}', 'aria-selected={selected}', 'aria-label={tab.ariaLabel}', 'aria-controls={panelDomId(idPrefix, tab.id)}', 'tabIndex={selected ? 0 : -1}', 'nextTabIndex(e.key,', 'refs.current[target]?.focus()']) {
      expect(tabs, s).toContain(s);
    }
    // Thanh không bắt chuột, không vào thứ tự Tab: là <span> trang trí, không role.
    expect(tabs).toContain('pointer-events-none');
  });
});

describe('UI-1 PageHeader, Card, SectionTitle, nền trang (AC-ALL-06.38, D1, D2)', () => {
  it('AC-ALL-06.38: PageHeader không vạch trái; mô tả một dòng (truncate) kèm title khi là chuỗi; nhánh gọn toàn màn hình giữ nguyên', () => {
    const header = read('layout/PageHeader.tsx');
    expect(header).not.toMatch(/border-l-4|border-primary|pl-3/);
    expect(header).toContain('<p className="truncate text-sm text-fg-muted" title={typeof subtitle === \'string\' ? subtitle : undefined}>');
    expect(header).toContain('<h1 className="text-base font-bold">{title}</h1>');
    expect(header).toContain('fsExit.claim()');
  });

  it('AC-ALL-06.38: Card giữ `band` mặc định tắt (dải đầu nền xanh chỉ khi màn bật)', () => {
    expect(read('ui/Card.tsx')).toContain('band = false,');
  });

  it('AC-ALL-07.14 (D1): SectionTitle chữ thường đậm, màu fg, không ký hiệu trang trí', () => {
    const t = stripComments(read('layout/SectionTitle.tsx'));
    expect(t).toContain('className={`min-w-0 text-sm font-bold text-fg ${className}`}');
    expect(t).not.toMatch(/uppercase|<span/);
  });

  it('AC-ALL-06.27 (D2): khung app không còn bg-page-glow, brand.css không còn --page-glow', () => {
    expect(read('layout/AppLayout.tsx')).not.toContain('page-glow');
    expect(stripComments(read('theme/brand.css'))).not.toContain('page-glow');
  });
});
