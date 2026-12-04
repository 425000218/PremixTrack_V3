// Cụm chủ đề, ngôn ngữ ở chân thanh bên (AC-ALL-07.27, thay hai nút của AC-LAY-06.2) và nút toàn màn hình ở thanh trên (chủ dự án duyệt 21/11/2026, như bản FE).
// Đọc mã nguồn dạng văn bản: CI server không cài thư viện client (react), nên không import module có JSX. Đo trình duyệt thật: mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const lang = strip(read('i18n/LanguageSwitch.tsx'));
const theme = strip(read('theme/ThemeToggle.tsx'));
const cluster = strip(read('layout/UtilityCluster.tsx'));
const layout = strip(read('layout/AppLayout.tsx'));
const styles = read('ui/styles.ts');
const classes = (name: string) => styles.match(new RegExp(`export const ${name} =\\s*'([^']+)'`))![1].split(' ');

// Sửa 03/12/2026 (chủ dự án duyệt mẫu B): một hàng mảnh gồm hai công tắc nhiều nấc, thay hai nút cùng cỡ của AC-LAY-06.2.
describe('AC-ALL-07.27: chân thanh là hai công tắc nhiều nấc', () => {
  it('mỗi công tắc: role="group" có aria-label, mỗi nấc là button có aria-pressed theo giá trị đang chọn', () => {
    expect(theme).toContain('<div role="group" aria-label={t.layout.theme.group} className={SEGMENT_GROUP}>');
    expect(lang).toContain('<div role="group" aria-label={t.common.language.group} className={SEGMENT_GROUP}>');
    expect(theme).toContain('aria-pressed={value === choice}');
    expect(lang).toContain('aria-pressed={value === language}');
    for (const src of [theme, lang]) expect(src).toContain('type="button"');
  });
  it('giao diện đủ ba nấc Sáng | Tối | Theo máy (app đã hỗ trợ theo máy), nấc biểu tượng có aria-label và title', () => {
    expect(theme).toContain("SEGMENTS: readonly ThemeChoice[] = ['light', 'dark', 'system']");
    expect(theme).toContain('aria-label={t.layout.theme[value]}');
    expect(theme).toContain('title={t.layout.theme[value]}');
    expect(theme).toContain('system: Monitor, light: Sun, dark: Moon');
    expect(lang).toContain('{value.toUpperCase()}');
    expect(lang).toContain('title={t.common.language[value]}');
  });
  it('dải biểu tượng: một nút 30px mỗi loại, hiện giá trị hiện tại, bấm đổi sang giá trị kế tiếp, có tooltip; xếp dọc', () => {
    expect(theme).toContain('THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length]');
    expect(lang).toContain('LANGUAGES[(LANGUAGES.indexOf(language) + 1) % LANGUAGES.length]');
    for (const src of [theme, lang]) {
      expect(src).toContain('<button type="button" aria-label={label} title={label}');
      expect(src).toContain('className={SEGMENT_COMPACT}');
      expect(src).not.toMatch(/\b(?:slate|sky|gray)-\d|text-white/);
    }
    expect(classes('SEGMENT_COMPACT')).toContain('size-[30px]');
    expect(cluster).toContain('<ThemeToggle compact={vertical} />');
    expect(cluster).toContain('<LanguageSwitch compact={vertical} />');
    expect(cluster).toContain("vertical ? 'inline-flex flex-col items-center gap-1.5' : 'flex w-full items-center justify-between gap-2'");
  });
  it('nấc cao 26px, nền xám nhạt, nấc chọn nền trắng chữ primary vòng 1px, không viền đậm; dưới 768px vùng chạm 44px', () => {
    expect(classes('SEGMENT_GROUP')).toEqual(expect.arrayContaining(['bg-surface-muted', 'shrink-0']));
    for (const cls of ['h-[26px]', 'aria-pressed:bg-surface', 'aria-pressed:text-primary', 'aria-pressed:ring-1', 'max-md:min-w-11', 'max-md:after:-inset-y-[9px]', 'focus-visible:outline-2']) {
      expect(classes('SEGMENT'), cls).toContain(cls);
    }
    for (const name of ['SEGMENT_GROUP', 'SEGMENT', 'SEGMENT_COMPACT']) expect(classes(name).join(' '), name).not.toMatch(/border/);
  });
  it('chuỗi VI và EN đủ: switchTo (ngôn ngữ, chủ đề), fullscreen.enter/exit', () => {
    const common = read('i18n/messages/common.ts');
    const lay = read('i18n/messages/layout.ts');
    expect(common.match(/switchTo: \(current: string, next: string\)/g)?.length).toBe(2);
    expect(lay.match(/switchTo: \(current: string, next: string\)/g)?.length).toBe(2);
    for (const s of ["enter: 'Toàn màn hình'", "exit: 'Thoát toàn màn hình (Esc)'", "enter: 'Full screen'", "exit: 'Exit full screen (Esc)'"]) {
      expect(lay).toContain(s);
    }
  });
  it('thanh bên và ngăn kéo dùng cụm, chân chừa cùng rãnh thanh cuộn với danh sách', () => {
    const sidebar = read('layout/Sidebar.tsx');
    expect(sidebar).toContain("<UtilityCluster vertical={mode !== 'full'} middle={mode === 'full' ? <ToggleAllButton");
    expect(sidebar).toContain('<UtilityCluster />');
    expect(sidebar).toContain("FOOTER_GUTTER = 'overflow-hidden [scrollbar-gutter:stable] [scrollbar-width:thin]'");
    expect(sidebar.match(/\$\{[^}]*FOOTER_GUTTER[^}]*\}/g)).toHaveLength(2);
  });
});

describe('AC-LAY-06.3: màn Đăng nhập dùng cùng cụm', () => {
  it('LoginPage render UtilityCluster', () => {
    expect(read('auth/LoginPage.tsx')).toContain('<UtilityCluster />');
  });
});

describe('AC-LAY-06.4: nút toàn màn hình (chỉ biểu tượng) ở thanh trên', () => {
  it('nút Maximize2 có aria-label và title, đặt trong thanh trên; chế độ bố cục trong trang, không Fullscreen API', () => {
    const header = layout.slice(layout.indexOf('<header'), layout.indexOf('</header>'));
    expect(header).toContain('onClick={() => setFullscreen(true)}');
    expect(header).toContain('aria-label={t.layout.fullscreen.enter}');
    expect(header).toContain('title={t.layout.fullscreen.enter}');
    expect(header).toContain('<Icon name="maximize" />');
    expect(layout).not.toContain('requestFullscreen');
    expect(layout).not.toContain('fullscreenchange');
    const icons = read('layout/navIcons.tsx');
    expect(icons).toContain('maximize: Maximize2');
    expect(icons).toContain('minimize: Minimize2');
  });
  it('bật thì ẩn thanh bên và thanh trên, có nút thoát biểu tượng Minimize2 kèm chữ "Thoát toàn màn hình (Esc)"', () => {
    expect(layout).toContain('{isMd && !fullscreen && <Sidebar');
    expect(layout).toMatch(/\{!fullscreen && \(\s*<header/);
    expect(layout).toContain('<Icon name="minimize" className="size-4" />');
    expect(layout).toContain('{t.layout.fullscreen.exit}');
    expect(layout).toContain('onClick={() => setFullscreen(false)}');
  });
});

describe('AC-LAY-06.5: thoát toàn màn hình', () => {
  it('Esc thoát (nhường hộp thoại), đổi pathname tự thoát, không lưu vào kho của trình duyệt', () => {
    expect(layout).toContain("e.key === 'Escape'");
    expect(layout).toContain("document.querySelector('[role=\"dialog\"]')");
    expect(layout).toContain('useEffect(() => setFullscreen(false), [pathname])');
    expect(layout).toContain("removeEventListener('keydown', onKey)");
    const block = layout.slice(layout.indexOf('const [fullscreen'), layout.indexOf('if (!user) return null'));
    expect(block).not.toMatch(/localStorage|sessionStorage/);
  });
});

describe('AC-LAY-06.6: không phá thanh trên', () => {
  it('nút dùng ICON_BUTTON (size-10), Ctrl K, nút ngăn kéo và breadcrumb vẫn còn', () => {
    expect(layout).toContain('const ICON_BUTTON = `flex size-10');
    expect(layout).toContain('<QuickSearch');
    expect(layout).toContain('<Breadcrumb />');
    expect(layout).toContain('aria-controls={DRAWER_ID}');
  });
});
