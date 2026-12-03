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
const button = read('ui/styles.ts').match(/export const UTILITY_BUTTON =\s*'([^']+)'/)![1].split(' ');

// Sửa 02/12/2026 (chủ dự án yêu cầu): nút chủ đề chỉ biểu tượng, nút ngôn ngữ chỉ mã VI/EN, hai nút cùng một cỡ cố định.
describe('AC-LAY-06.2: hai nút gọn cùng cỡ thay hai nhóm nút phân đoạn', () => {
  it('nút ngôn ngữ: button, quả địa cầu, chỉ mã "VI"/"EN", bấm đổi sang ngôn ngữ còn lại, aria-label và title nêu đầy đủ', () => {
    expect(lang).toContain('<button');
    expect(lang).toContain('type="button"');
    expect(lang).toContain('Globe');
    expect(lang).toContain('<span>{language.toUpperCase()}</span>');
    expect(lang).not.toMatch(/Tiếng Việt|English|NATIVE_NAME|compact/);
    expect(lang).toContain('setLanguage(next)');
    expect(lang).toContain('t.common.language.switchTo(');
    expect(lang).toContain('aria-label={label}');
    expect(lang).toContain('title={label}');
    expect(lang).not.toContain('aria-pressed');
    expect(lang).not.toContain('role="group"');
  });
  it('nút chủ đề: vòng Theo máy → Sáng → Tối (giữ đủ ba chế độ), chỉ biểu tượng; tên chế độ ở aria-label và title', () => {
    expect(theme).toContain('THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length]');
    expect(theme).toContain('setChoice(next)');
    expect(theme).toContain('system: Monitor, light: Sun, dark: Moon');
    expect(theme).toContain('t.layout.theme.switchTo(t.layout.theme[choice], t.layout.theme[next])');
    expect(theme).toContain('aria-label={label}');
    expect(theme).toContain('title={label}');
    expect(theme).not.toMatch(/<span|compact/);
    expect(theme).not.toContain('aria-pressed');
    expect(read('theme/themeStorage.ts')).toContain("THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark']");
  });
  it('hai nút dùng chung một cỡ cố định 56×40 (cao 36 từ 768px), vòng focus, chỉ token màu', () => {
    for (const cls of ['h-10', 'w-14', 'shrink-0', 'md:h-9', 'focus-visible:outline-2']) expect(button, cls).toContain(cls);
    expect(button.filter((c) => /(^|:)(min-w|max-w|px)-/.test(c))).toEqual([]); // không giãn theo chữ
    for (const src of [lang, theme]) {
      expect(src).toContain('className={UTILITY_BUTTON}');
      expect(src).not.toMatch(/\b(?:slate|sky|gray)-\d|text-white/);
    }
    expect(cluster).toContain('<ThemeToggle />');
    expect(cluster).toContain('<LanguageSwitch />');
    expect(cluster).toContain("vertical ? 'flex-col' : ''");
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

// Sửa 03/12/2026 (chủ dự án yêu cầu): ở thanh bên đầy đủ và ngăn kéo hai nút chia đều bề ngang, cao 40px, mép thẳng với mục menu.
describe('AC-LAY-06.2 (sửa 03/12/2026): hai nút chia đều dải chân', () => {
  const sidebar = read('layout/Sidebar.tsx');
  it('cụm `fill`: rộng hết khung, mỗi nút một nửa, cao 40px cả từ 768px, khoảng giữa 8px bằng lề mục menu', () => {
    expect(cluster).toContain("fill ? 'flex w-full gap-2 [&>button]:w-auto [&>button]:flex-1 md:[&>button]:h-10'");
    expect(sidebar).toContain("collapsed ? 'px-1' : 'px-2'"); // lề mục menu = p-2 của dải chân
  });
  it('thanh bên đầy đủ và ngăn kéo dùng fill, chừa cùng rãnh thanh cuộn với danh sách; dải biểu tượng vẫn xếp dọc', () => {
    expect(sidebar).toContain("<UtilityCluster vertical={mode !== 'full'} fill={mode === 'full'} />");
    expect(sidebar).toContain('<UtilityCluster fill />');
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
