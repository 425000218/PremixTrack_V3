// Hai nút gọn ở chân thanh bên (chủ đề, ngôn ngữ) và nút toàn màn hình ở thanh trên (chủ dự án duyệt 21/11/2026, như bản FE).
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

describe('AC-LAY-06.2: hai nút gọn thay hai nhóm nút phân đoạn', () => {
  it('nút ngôn ngữ: button, quả địa cầu, "VI (Tiếng Việt)"/"EN (English)", bấm đổi sang ngôn ngữ còn lại, aria-label có giá trị hiện tại và kế tiếp', () => {
    expect(lang).toContain('<button');
    expect(lang).toContain('type="button"');
    expect(lang).toContain('Globe');
    expect(lang).toContain("vi: 'Tiếng Việt'");
    expect(lang).toContain("en: 'English'");
    expect(lang).toContain('setLanguage(next)');
    expect(lang).toContain('t.common.language.switchTo(');
    expect(lang).not.toContain('aria-pressed');
    expect(lang).not.toContain('role="group"');
  });
  it('nút chủ đề: vòng Theo máy → Sáng → Tối (giữ đủ ba chế độ), biểu tượng và tên chế độ hiện tại', () => {
    expect(theme).toContain('THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length]');
    expect(theme).toContain('setChoice(next)');
    expect(theme).toContain('system: Monitor, light: Sun, dark: Moon');
    expect(theme).toContain('t.layout.theme.switchTo(');
    expect(theme).not.toContain('aria-pressed');
    expect(read('theme/themeStorage.ts')).toContain("THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark']");
  });
  it('vùng chạm ≥ 40px, vòng focus, chỉ token màu; dải biểu tượng chỉ còn biểu tượng (compact)', () => {
    for (const src of [lang, theme]) {
      expect(src).toContain('min-h-10 min-w-10');
      expect(src).toContain('focus-visible:outline-2');
      expect(src).not.toMatch(/\b(?:slate|sky|gray)-\d|text-white/);
    }
    expect(theme).toContain('{!compact && <span>');
    expect(lang).toContain('compact ? language.toUpperCase()');
    expect(cluster).toContain('<ThemeToggle compact={vertical} />');
    expect(cluster).toContain('<LanguageSwitch compact={vertical} />');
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
