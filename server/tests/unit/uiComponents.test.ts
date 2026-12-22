// Chốt chặn tĩnh cho component dùng chung của giao diện thương hiệu LHU (US-ALL-06, Gói module M13, mốc M3).
// Đọc mã client bằng node:fs; các hàm thuần (styles.ts, levelStyle.ts, dialogKeys.ts) nạp lúc chạy như themeStorage.test.ts.
// Kiểm bằng trình duyệt thật (focus ring, Esc, tương phản getComputedStyle, 5 mức × Sáng/Tối): ảnh ở docs/playwright-mcp/ui-m3-*.
// Đặt RAW_COLOR_COUNTS=1 để in số lớp màu thô hiện có theo file (dùng khi cập nhật danh sách miễn trừ sau khi dọn trang).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
const load = <T>(rel: string): Promise<T> => import(pathToFileURL(path.join(clientSrc, rel)).href) as Promise<T>;

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}
const rel = (file: string) => 'src/' + path.relative(clientSrc, file).split(path.sep).join('/');
/** Bỏ chú thích khối và dòng (giữ "://" trong URL). */
const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

// Lớp màu thô của Tailwind (AC-ALL-06.4): thang màu có số bậc, hoặc trắng/đen thuần, kể cả có tiền tố biến thể (dark:, hover:…) và độ trong (/40).
const RAW_SCALE = 'slate|gray|zinc|neutral|stone|sky|blue|indigo|violet|purple|fuchsia|pink|rose|red|orange|amber|yellow|lime|green|emerald|teal|cyan';
const RAW_PROP = 'bg|text|border|ring|ring-offset|divide|outline|fill|stroke|placeholder|from|via|to|decoration|accent|caret|shadow';
const RAW = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*(?:(?:${RAW_PROP})-(?:${RAW_SCALE})-\\d{2,3}|(?:bg|text|border|ring|outline|fill|stroke|divide)-(?:white|black))(?:/\\d+)?(?![\\w-])`,
  'g',
);
const rawCount = (text: string) => (strip(text).match(RAW) ?? []).length;

// Sửa 18/11/2026 (chủ dự án duyệt áp giao diện bản mẫu, AC-ALL-06.27): hai bóng nhẹ theo token `shadow-card` và `shadow-lift` được phép; tên thuộc tính `box-shadow` trong danh sách chuyển động (TRANSITION) cũng được bỏ qua; mọi bóng khác (shadow, shadow-md…) vẫn cấm.
const withoutShadowTokens = (text: string) => text.replace(/shadow-(?:card|lift|stuck)(?![w-])|box-shadow/g, '');

describe('lớp màu thô (AC-ALL-06.4)', () => {
  it('AC-ALL-06.4: tự kiểm bộ lọc, bắt lớp thô (kể cả tiền tố biến thể, độ trong) và bỏ qua tên vai trò', () => {
    expect(rawCount('className="bg-slate-100 dark:text-sky-400 hover:bg-red-600/40 text-white border-black"')).toBe(5);
    expect(rawCount('className="bg-primary text-fg border-line hover:bg-primary-tint text-danger-soft-fg bg-level-none"')).toBe(0);
    expect(rawCount('// bg-slate-100 trong chú thích\nconst a = "text-fg"; /* text-white */')).toBe(0);
  });

  // Danh sách miễn trừ: RỖNG từ M4b (05/11/2026). M4a (nhóm vị thế) và M4b (nhóm quản trị, App, RouteGuards) đã về 0 và bị xóa khỏi danh sách (AC-ALL-06.21).
  // Muốn miễn trừ mới phải thêm khối có lý do; test đòi khớp ĐÚNG số hiện có.
  type Exempt = Record<string, number>;
  const EXEMPT: { block: string; reason: string; files: Exempt }[] = [];

  it('AC-ALL-06.4: số lớp màu thô ở từng file khớp danh sách miễn trừ (chỉ được giảm, về 0 ở cuối M4)', () => {
    const allowed: Exempt = {};
    for (const b of EXEMPT) Object.assign(allowed, b.files);
    const actual: Exempt = {};
    for (const file of listFiles(clientSrc)) {
      const n = rawCount(readFileSync(file, 'utf8'));
      if (n > 0) actual[rel(file)] = n;
    }
    if (process.env.RAW_COLOR_COUNTS) console.log(JSON.stringify(actual, null, 2));
    expect(actual).toEqual(allowed);
  });

  it('AC-ALL-06.4: mỗi khối miễn trừ có lý do và không có file nào của M3 (component dùng chung) trong danh sách', () => {
    for (const b of EXEMPT) expect(b.reason.length, b.block).toBeGreaterThan(10);
    const m3 = /^src\/(ui\/|auth\/(?:ChangePasswordDialog|LoginPage)|i18n\/LanguageSwitch|theme\/ThemeToggle|layout\/(?!RouteGuards)|home\/|health\/)/;
    for (const b of EXEMPT) for (const f of Object.keys(b.files)) expect(m3.test(f), `${f} thuộc phạm vi M3, phải về 0`).toBe(false);
  });

  it('AC-ALL-06.4: các chỗ tương phản M1 đã bàn giao được sửa (opacity-80 ở ô tổng quan, amber-600 ở chú giải dự phóng, slate-500 không có dark:)', () => {
    expect(read('dashboard/DashboardPage.tsx')).not.toMatch(/opacity-80/);
    expect(read('position/ProjectionSection.tsx')).not.toMatch(/text-amber-600/);
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).not.toMatch(/text-slate-500/);
    expect(read('transfers/TransferDetailPage.tsx')).not.toMatch(/text-slate-500/);
  });
});

describe('Button, Input, Card, thông báo (AC-ALL-06.10, .15)', () => {
  type Styles = Record<'BUTTON' | 'BUTTON_PRIMARY' | 'BUTTON_GHOST' | 'BUTTON_DANGER' | 'INPUT' | 'CARD' | 'ALERT_ERROR' | 'ALERT_WARN' | 'ALERT_OK' | 'FOCUS_RING', string>;

  it('AC-ALL-06.10: không nút nào tô nền bằng đỏ thương hiệu (accent) hay vàng (highlight); nút chính là xanh đặc, nút nguy hiểm dùng màu ngữ nghĩa danger', async () => {
    const s = await load<Styles>('ui/styles.ts');
    for (const k of ['BUTTON', 'BUTTON_PRIMARY', 'BUTTON_GHOST', 'BUTTON_DANGER'] as const) {
      expect(s[k], k).not.toMatch(/\b(?:bg|border)-(?:accent|highlight|level-)/);
      expect(s[k], k).toContain('disabled:opacity-50');
      expect(s[k], k).toContain(s.FOCUS_RING);
      expect(s[k], `${k}: vùng chạm ≥ 40px ở màn hẹp`).toContain('max-md:min-h-10');
    }
    expect(s.BUTTON_PRIMARY).toMatch(/\bbg-primary\b/);
    expect(s.BUTTON_PRIMARY).toMatch(/\btext-primary-fg\b/);
    expect(s.BUTTON).toMatch(/\bborder-primary\b/);
    expect(s.BUTTON_DANGER).toMatch(/\bbg-danger\b/);
    expect(s.BUTTON_DANGER).toMatch(/\btext-danger-fg\b/);
  });

  it('AC-ALL-06.15: ô nhập dùng viền line-strong, focus xanh, trạng thái lỗi/vô hiệu; thẻ phẳng (viền line, không bóng); thông báo dùng màu ngữ nghĩa', async () => {
    const s = await load<Styles>('ui/styles.ts');
    expect(s.INPUT).toContain('border-line-strong');
    expect(s.INPUT).toContain('focus:border-primary');
    expect(s.INPUT).toContain('focus:ring-primary');
    expect(s.INPUT).toContain('aria-invalid:border-danger');
    expect(s.INPUT).toContain('disabled:');
    expect(s.CARD).toMatch(/\bborder-line\b/);
    expect(withoutShadowTokens(s.CARD)).not.toMatch(/shadow|rounded-(?:lg|xl|2xl|3xl|full)/);
    expect(s.ALERT_ERROR).toMatch(/bg-danger-soft/);
    expect(s.ALERT_WARN).toMatch(/bg-warning-soft/);
    expect(s.ALERT_OK).toMatch(/bg-success-soft/);
  });

  it('AC-ALL-06.15: Button có bốn kiểu và trạng thái loading (khóa nút, aria-busy); Field gắn nhãn và lỗi bằng aria; Card dùng SectionTitle', () => {
    const button = read('ui/Button.tsx');
    for (const v of ['primary', 'secondary', 'ghost', 'danger']) expect(button).toContain(`${v}:`);
    expect(button).toMatch(/disabled=\{disabled \|\| loading\}/);
    expect(button).toContain('aria-busy');
    const field = read('ui/Field.tsx');
    expect(field).toContain('htmlFor={id}');
    expect(field).toContain("'aria-describedby'");
    expect(field).toContain("'aria-invalid'");
    for (const c of ['Input', 'Select', 'Textarea']) expect(field).toContain(`export function ${c}`);
    const card = read('ui/Card.tsx');
    expect(card).toContain('<SectionTitle');
    expect(card).toContain('bg-primary-soft');
  });
});

describe('DataTable (AC-ALL-06.15)', () => {
  const table = read('ui/DataTable.tsx');
  it('AC-ALL-06.15: header nền xanh nhạt chữ xanh, hàng chẵn nền nhạt, hàng rê chuột rõ; viền line', () => {
    expect(table).toContain('bg-primary-tint');
    expect(table).toContain('text-primary');
    expect(table).toContain('even:bg-primary-soft');
    expect(table).toContain('hover:bg-primary-tint');
    expect(table).toContain('border-line');
  });
  it('AC-ALL-06.15: vẫn đủ phân trang Tất cả/50/20/10, sắp xếp (aria-sort), tìm kiếm, bộ lọc riêng', () => {
    expect(table).toMatch(/PAGE_SIZES = \['all', '50', '20', '10'\] as const/);
    expect(table).toContain('aria-sort');
    expect(table).toContain('toggleSort');
    expect(table).toContain('type="search"');
    expect(table).toContain('props.filters');
  });
});

describe('Dialog (AC-ALL-06.14)', () => {
  it('AC-ALL-06.14: Esc là phím đóng, các phím khác thì không', async () => {
    const { isCloseKey } = await load<{ isCloseKey(k: string): boolean }>('ui/dialogKeys.ts');
    expect(isCloseKey('Escape')).toBe(true);
    for (const k of ['Enter', 'Tab', ' ', 'Esc', 'q']) expect(isCloseKey(k), k).toBe(false);
  });

  it('AC-ALL-06.14: giữ Tab trong hộp thoại (xoay vòng ở hai đầu, kéo focus vào khi đang ở ngoài, để trình duyệt tự chuyển ở giữa)', async () => {
    const { trapTarget } = await load<{ trapTarget(count: number, active: number, shift: boolean): number | null }>('ui/dialogKeys.ts');
    expect(trapTarget(3, 2, false)).toBe(0); // Tab ở phần tử cuối → về đầu
    expect(trapTarget(3, 0, true)).toBe(2); // Shift+Tab ở phần tử đầu → xuống cuối
    expect(trapTarget(3, 1, false)).toBeNull();
    expect(trapTarget(3, 1, true)).toBeNull();
    expect(trapTarget(3, -1, false)).toBe(0); // focus đang ở ngoài
    expect(trapTarget(3, -1, true)).toBe(2);
    expect(trapTarget(1, 0, false)).toBe(0); // một phần tử: Tab ở lại đó
    expect(trapTarget(0, -1, false)).toBeNull();
  });

  it('AC-ALL-06.14: ngăn xếp hộp thoại: chỉ hộp trên cùng nhận Esc/Tab; khóa cuộn nền bật ở hộp đầu và chỉ gỡ khi hộp cuối đóng', async () => {
    const { createDialogStack } = await load<{ createDialogStack(): { push(id: symbol): 'lock' | null; remove(id: symbol): 'unlock' | null; isTop(id: symbol): boolean; size(): number } }>('ui/dialogKeys.ts');
    const st = createDialogStack();
    const a = Symbol('a');
    const b = Symbol('b');
    expect(st.isTop(a)).toBe(false);
    expect(st.push(a)).toBe('lock');
    expect(st.push(b)).toBeNull(); // hộp lồng: không khóa lần hai
    expect(st.isTop(b)).toBe(true);
    expect(st.isTop(a)).toBe(false); // Esc không đóng hộp dưới
    expect(st.remove(b)).toBeNull(); // đóng hộp trên: chưa gỡ khóa
    expect(st.isTop(a)).toBe(true);
    expect(st.remove(a)).toBe('unlock');
    expect(st.remove(a)).toBeNull(); // gỡ hai lần không sao
    expect(st.size()).toBe(0);
    // đóng hộp dưới trước hộp trên (hiếm): khóa chỉ gỡ khi hết hộp
    expect(st.push(a)).toBe('lock');
    expect(st.push(b)).toBeNull();
    expect(st.remove(a)).toBeNull();
    expect(st.isTop(b)).toBe(true);
    expect(st.remove(b)).toBe('unlock');
  });

  it('AC-ALL-06.14: Dialog có nút đóng × (aria-label t.common.close, 40×40 ở mọi độ rộng), khóa cuộn có gỡ trong cleanup, KHÔNG đóng khi bấm lớp phủ', () => {
    const dialog = read('ui/Dialog.tsx');
    expect(dialog).toContain('aria-label={t.common.close}');
    expect(dialog).toContain('flex size-10 shrink-0');
    expect(dialog).not.toContain('size-8');
    expect(dialog).toContain("document.body.style.overflow = 'hidden'");
    expect(dialog).toContain("stack.remove(self) === 'unlock'");
    expect(dialog).toContain('stack.isTop(self)');
    const overlay = dialog.slice(dialog.indexOf('<div role="dialog"'), dialog.indexOf('<div role="dialog"') + 220);
    expect(overlay).not.toMatch(/onClick|onMouseDown|onPointerDown/);
  });

  it('AC-ALL-06.14: LoginPage dùng Card/Field/Input/Button, lỗi gắn ô mật khẩu, không lớp màu thô', () => {
    const login = read('auth/LoginPage.tsx');
    expect(rawCount(login)).toBe(0);
    for (const c of ['<Card', '<Field', '<Input', '<Button']) expect(login).toContain(c);
    expect(login).toMatch(/<Field\s+label=\{t\.auth\.login\.password\}\s+error=\{error\}\s+noteId=\{LOGIN_ERROR_ID\}\s/);
    expect(withoutShadowTokens(login)).not.toMatch(/shadow|bg-white|text-white/);
  });

  // Sửa 02/12/2026 (tối đa 3 màu): Không nhu cầu dùng chung ô trung tính với Cân đối, Tồn dư; viền mảnh level-neutral-line để ô xám nhạt vẫn thấy ranh giới.
  it('AC-ALL-06.10: ô trung tính (Cân đối, Tồn dư, Không nhu cầu) có viền level-neutral-line (nền xám nhạt gần trùng nền trang)', async () => {
    const m = await load<{ LEVEL_STYLE: Record<string, string> }>('ui/levelStyle.ts');
    for (const l of ['BALANCED', 'OVERSTOCK', 'NO_DEMAND']) expect(m.LEVEL_STYLE[l], l).toContain('border-level-neutral-line');
  });

  it('AC-ALL-06.14: Dialog nghe Esc và Tab bằng hàm thuần, trả focus về nút đã mở; ChangePasswordDialog dùng Dialog nên đóng được bằng Esc', () => {
    const dialog = read('ui/Dialog.tsx');
    expect(dialog).toContain('isCloseKey(e.key)');
    expect(dialog).toContain('trapTarget(');
    expect(dialog).toContain('opener.focus()');
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain('<SectionTitle');
    const change = read('auth/ChangePasswordDialog.tsx');
    expect(change).toContain('<Dialog ');
    expect(change).not.toContain('role="dialog"');
  });
});

describe('badge mức cảnh báo (AC-ALL-06.10)', () => {
  type Mod = { LEVELS: readonly string[]; LEVEL_STYLE: Record<string, string>; LEVEL_SURFACE: Record<string, string>; LEVEL_ICON: Record<string, readonly string[]> };
  const FIVE = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'];

  // Sửa 02/12/2026 (chủ dự án yêu cầu tối đa 3 màu): chỉ Nguy cấp (đỏ) và Cảnh báo (vàng) có màu riêng; ba mức còn lại cùng một lớp trung tính.
  it('AC-ALL-06.10: đủ đúng năm mức, mỗi mức một cặp nền/chữ theo vai level-* (không màu thô, không màu ngữ nghĩa); chỉ 2 mức có màu, 3 mức trung tính', async () => {
    const m = await load<Mod & { LEVEL_NEUTRAL: string; COLORED_LEVELS: readonly string[] }>('ui/levelStyle.ts');
    expect([...m.LEVELS]).toEqual(FIVE);
    for (const l of FIVE) {
      const cls = m.LEVEL_STYLE[l];
      expect(cls, l).toMatch(/\bbg-level-/);
      expect(cls, l).toMatch(/\btext-level-[a-z]+-fg\b/);
      expect(rawCount(cls), l).toBe(0);
      expect(cls, l).not.toMatch(/(?:bg|text|border)-(?:danger|success|info)\b|(?:bg|text|border)-warning(?:-|\b)/);
      expect(m.LEVEL_SURFACE[l], l).toBe(`border ${cls}`);
    }
    expect([...m.COLORED_LEVELS]).toEqual(['CRITICAL', 'WARNING']);
    expect(m.LEVEL_STYLE.CRITICAL).toContain('bg-level-critical');
    expect(m.LEVEL_STYLE.WARNING).toContain('bg-level-warning');
    expect(m.LEVEL_NEUTRAL).toBe('border-level-neutral-line bg-level-neutral text-level-neutral-fg');
    for (const l of ['BALANCED', 'OVERSTOCK', 'NO_DEMAND']) expect(m.LEVEL_STYLE[l], l).toBe(m.LEVEL_NEUTRAL);
    expect(new Set(FIVE.map((l) => m.LEVEL_STYLE[l])).size, 'đỏ, vàng, trung tính').toBe(3);
  });

  it('AC-ALL-06.10: ô ma trận (không có chữ mức) có biểu tượng riêng mỗi mức (hình khác nhau)', async () => {
    const m = await load<Mod>('ui/levelStyle.ts');
    const shapes = FIVE.map((l) => m.LEVEL_ICON[l].join('|'));
    for (const l of FIVE) expect(m.LEVEL_ICON[l].length, l).toBeGreaterThan(0);
    expect(new Set(shapes).size).toBe(5);
  });

  it('AC-ALL-06.10: LevelBadge chỉ vẽ nhãn chữ (không icon, sửa 03/12/2026) theo ngôn ngữ (t.position.level), bo 4px, không viên thuốc; vị thế và Bảng điều khiển dùng chung', () => {
    const badge = read('ui/LevelBadge.tsx');
    expect(badge.slice(badge.indexOf('export function LevelBadge'))).not.toMatch(/<LevelIcon|<svg/);
    expect(badge).toContain('{t.position.level[level]}');
    expect(badge).toContain('aria-hidden="true"');
    expect(badge).not.toMatch(/rounded-full/);
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain('export { LevelBadge }');
    expect(ui).toContain('LEVEL_SURFACE');
    expect(ui).toContain('= LEVEL_SURFACE');
  });
});

describe('cụm tiện ích và trang /home (AC-ALL-06.4, AC-ALL-07.14)', () => {
  it('AC-ALL-06.4: LanguageSwitch, ThemeToggle, UtilityCluster, AppLayout không còn slate-/sky-/text-white thô', () => {
    for (const f of ['i18n/LanguageSwitch.tsx', 'theme/ThemeToggle.tsx', 'layout/UtilityCluster.tsx', 'layout/AppLayout.tsx']) {
      expect(rawCount(read(f)), f).toBe(0);
      expect(strip(read(f)), f).not.toMatch(/border-slate|bg-sky|text-white/);
    }
    // Sửa 03/12/2026: vòng focus của công tắc nằm ở hằng dùng chung ui/styles.ts (AC-ALL-07.27).
    for (const name of ['SEGMENT', 'SEGMENT_COMPACT']) expect(read('ui/styles.ts')).toMatch(new RegExp(`${name} =\\s*'[^']*focus-visible:outline`));
    for (const f of ['i18n/LanguageSwitch.tsx', 'theme/ThemeToggle.tsx']) expect(read(f), f).toContain('className={SEGMENT}');
  });

  it('AC-ALL-07.14: /home dùng Card phẳng (không rounded-lg, không shadow) và SectionTitle cho mọi thẻ (tài khoản, trạng thái hệ thống)', () => {
    for (const f of ['home/HomePage.tsx', 'health/HealthCard.tsx']) {
      const src = strip(read(f));
      expect(src, f).toContain('<Card');
      expect(withoutShadowTokens(src), f).not.toMatch(/shadow|rounded-lg/);
      expect(src, f).not.toMatch(/<h2/);
    }
  });
});

// Nhóm trang vị thế (M4a, feat/b27-ui-trang-vi-the): chuyển sang token và component dùng chung của M1-M3 (AC-ALL-06.16, .17, AC-ALL-07.15).
describe('nhóm trang vị thế (AC-ALL-06.16, AC-ALL-06.17, AC-ALL-07.15)', () => {
  const M4A = [
    'dashboard/DashboardPage.tsx',
    'position/PositionPage.tsx',
    'position/PositionDetailPage.tsx',
    'position/PositionDetailBody.tsx',
    'position/DemandOverrideSection.tsx',
    'position/ProjectionSection.tsx',
    'position/positionUi.tsx',
    'blocks/BlocksPage.tsx',
    'blocks/BlockDialogs.tsx',
    'delivery-plans/DeliveryPlanPage.tsx',
    'delivery-plans/AddLineDialog.tsx',
    'purchase-requests/PurchaseRequestsPage.tsx',
    'purchase-requests/SuggestionsTab.tsx',
    'purchase-requests/RequestListTab.tsx',
    'purchase-requests/NeedListTab.tsx',
    'purchase-requests/RequestDialogs.tsx',
    'transfers/TransferListPage.tsx',
    'transfers/TransferDetailPage.tsx',
  ];
  const source = (f: string) => strip(read(f));

  it('AC-ALL-06.16: không file nào của nhóm còn lớp màu thô, mã màu, bo góc lớn, bóng hay gradient', () => {
    for (const f of M4A) {
      const text = source(f);
      expect(rawCount(text), `${f}: lớp màu thô`).toBe(0);
      expect(text, `${f}: mã màu`).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
      expect(withoutShadowTokens(text), `${f}: bo góc lớn / bóng`).not.toMatch(/\brounded-(?:lg|xl|2xl|3xl|full)\b|\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b|\bdrop-shadow|gradient/);
    }
  });

  it('AC-ALL-06.16: bộ lọc và hộp thoại dùng Field/Input/Select/Textarea, nút dùng Button (không thẻ thô, không lớp tự viết)', () => {
    for (const f of M4A) {
      const text = source(f);
      expect(text, `${f}: <select> thô`).not.toMatch(/<select\b/);
      expect(text, `${f}: <textarea> thô`).not.toMatch(/<textarea\b/);
      expect(text, `${f}: <button> thô`).not.toMatch(/<button\b(?![\s\S]{0,160}role="tab")/); // chỉ tab (role="tab") được dùng thẻ thô
      expect(text, `${f}: nhãn tự viết`).not.toMatch(/<label className="flex flex-col gap-1/);
      for (const m of text.matchAll(/<input\b[^>]*>/g)) expect(m[0], `${f}: <input> thô`).toMatch(/type="(?:checkbox|radio)"/);
    }
  });

  it('AC-ALL-06.16: đầu trang dùng PageHeader (không còn vạch xanh bên trái, AC-ALL-06.38), mỗi thẻ chính dùng Card có SectionTitle', () => {
    const header = read('layout/PageHeader.tsx');
    expect(header).not.toMatch(/border-l-4|border-primary/);
    expect(header).toContain('<h1');
    for (const f of ['dashboard/DashboardPage.tsx', 'position/PositionPage.tsx', 'blocks/BlocksPage.tsx', 'delivery-plans/DeliveryPlanPage.tsx', 'purchase-requests/PurchaseRequestsPage.tsx', 'transfers/TransferListPage.tsx', 'transfers/TransferDetailPage.tsx']) {
      expect(read(f), f).toContain('<PageHeader');
    }
    expect(read('dashboard/DashboardPage.tsx')).toMatch(/<Card title=\{d\.matrix\.title\} band/);
    // Chi tiết cặp: từ UI-5 mỗi mục là một khối gập/mở (FoldBlock, AC-POS-01.80) thay thẻ có dải tiêu đề.
    expect(read('position/PositionDetailBody.tsx')).toContain('return <FoldBlock compact={compact} {...props} />;');
    expect(read('position/ProjectionSection.tsx')).toContain('<FoldBlock title={title} compact={compact} open={open} onToggle={onToggle}>');
    expect(read('position/DemandOverrideSection.tsx')).toMatch(/<FoldBlock\s+title=\{dd\.title\}/);
    for (const f of ['position/PositionDetailBody.tsx', 'position/ProjectionSection.tsx', 'position/DemandOverrideSection.tsx', 'position/PairTransferSections.tsx']) expect(read(f), f).not.toMatch(/<Card\b/);
    // Kế hoạch giao: không còn thẻ bọc có dải tiêu đề (AC-DEL-03.21, chủ dự án duyệt 30/11/2026, UI-3); lưới Bảng chỉ giữ khung CARD.
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).not.toMatch(/<Card\b/);
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('<div className={`${CARD} overflow-hidden`}>');
    expect(read('transfers/TransferDetailPage.tsx')).toMatch(/<Card title=\{t\.transfers\.detail\.lines\} band/);
  });

  it('AC-ALL-06.17: thẻ đếm và vòng cơ cấu dùng chữ (không icon); ô bản đồ nhiệt và chú giải ma trận có biểu tượng riêng của mức, nối với màu bảng mapping đã duyệt', async () => {
    const dash = read('dashboard/DashboardPage.tsx');
    expect(dash).toContain("import { LevelIcon } from '../ui/LevelBadge'");
    // Sửa 03/12/2026 (chủ dự án bỏ icon mức, chỉ chữ + màu): thẻ đếm = LevelStrip dùng chung (chữ), vòng cơ cấu dùng chấm màu; icon chỉ còn ở ma trận (ô chỉ có số DOI) và chú giải của nó.
    expect(dash.match(/<LevelIcon level={/g)?.length, 'ô bản đồ nhiệt, chú giải ma trận').toBe(2);
    const share = read('dashboard/LevelShareCard.tsx');
    expect(share).not.toContain('LevelIcon');
    expect(share).toContain('LEVEL_DOT[x.level]');
    expect(share).toContain('LEVEL_ARC[a.level]');
    expect(dash).toContain('<LevelShareCard ');
    expect(dash).toContain('<LevelStrip');
    expect(dash).toContain('LEVEL_CLASS[c.level]'); // ô bản đồ nhiệt
    expect(dash).toContain('LEVEL_CLASS[l]'); // chú giải
    expect(dash).not.toMatch(/opacity-80/);
    expect(read('position/positionUi.tsx')).toContain('export const LEVEL_CLASS: Record<AlertLevel, string> = LEVEL_SURFACE;');
    const { LEVELS, LEVEL_ICON, LEVEL_SURFACE } = await load<{ LEVELS: readonly string[]; LEVEL_ICON: Record<string, readonly string[]>; LEVEL_SURFACE: Record<string, string> }>('ui/levelStyle.ts');
    expect(LEVELS).toEqual(['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND']);
    expect(new Set(LEVELS.map((l) => LEVEL_ICON[l].join('|'))).size, 'năm hình khác nhau').toBe(5);
    expect(LEVEL_SURFACE.CRITICAL).toContain('bg-level-critical'); // đỏ thương hiệu đặc
    expect(LEVEL_SURFACE.WARNING).toContain('text-level-warning-fg'); // vàng, chữ #1E2A3F
    for (const l of ['BALANCED', 'OVERSTOCK', 'NO_DEMAND'] as const) expect(LEVEL_SURFACE[l], l).toContain('bg-level-neutral'); // trung tính xám (02/12/2026)
  });

  it('AC-ALL-06.17: chip cờ vấn đề dùng vai warning, cờ chỉ để biết dùng vai info; chip "nháp" của lưới kế hoạch dùng vai nhấn highlight kèm highlight-fg', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain("'border border-info/40 bg-info-soft text-info-soft-fg'");
    expect(ui).toContain("'border border-warning/40 bg-warning-soft text-warning-soft-fg'");
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toMatch(/bg-highlight px-1\.5 py-0\.5 text-xs font-semibold text-highlight-fg/);
  });

  it('AC-ALL-07.15: tab, chip, ô bản đồ nhiệt, hộp chọn dòng đạt vùng chạm ≥ 40px ở màn dưới 768px; bảng cuộn ngang trong khung', () => {
    expect(read('ui/Tabs.tsx')).toMatch(/role="tab"[^]*max-md:min-h-10/); // tab của Đề nghị mua dùng ui/Tabs từ M4b
    const dash = read('dashboard/DashboardPage.tsx');
    // 2A (02/12/2026): Tồn bị khóa lại là thẻ KPI (cả thẻ là vùng chạm), nên còn chip cờ + tóm tắt lần nạp + ô bản đồ nhiệt.
    expect(dash.match(/max-md:min-h-10/g)?.length, 'chip cờ + tóm tắt lần nạp + ô bản đồ nhiệt').toBe(3);
    for (const f of ['dashboard/UrgentPairsCard.tsx', 'dashboard/LevelShareCard.tsx', 'dashboard/DeliveryScheduleCard.tsx']) expect(read(f), f).toContain('max-md:min-h-10');
    for (const f of ['purchase-requests/RequestListTab.tsx', 'purchase-requests/SuggestionsTab.tsx']) expect(read(f), f).toContain('max-md:size-10');
    expect(read('transfers/TransferListPage.tsx')).toContain('max-md:min-h-10');
    expect(read('ui/DataTable.tsx') + read('ui/StickyTableFrame.tsx')).toContain('overflow-x-auto');
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('overflow-x-auto');
    for (const f of ['position/PositionDetailPage.tsx', 'transfers/TransferDetailPage.tsx']) expect(read(f), f).toMatch(/max-md:min-h-10/);
    // liên kết trong ô bảng: vùng chạm 40px bằng min-h-10 + lề âm để hàng bảng vẫn gọn
    for (const f of ['position/PositionPage.tsx', 'transfers/TransferListPage.tsx', 'position/PositionDetailBody.tsx']) expect(read(f), f).toContain('max-md:-my-2.5 max-md:min-h-10');
  });

  it('AC-ALL-06.14: thanh tiêu đề của Dialog dính ở mép trên (sticky) để nút × luôn thấy; LoginPage gắn aria-invalid cho ô tên đăng nhập khi trống', () => {
    expect(read('ui/Dialog.tsx')).toMatch(/sticky -top-5 z-10[^"]*bg-primary-soft/);
    const login = read('auth/LoginPage.tsx');
    expect(login).toContain('missingUsername');
    expect(login).toMatch(/aria-describedby=\{missingUsername \? LOGIN_ERROR_ID : undefined\}/);
    expect(login).toMatch(/<Field\s+label=\{t\.auth\.login\.password\}\s+error=\{error\}\s+noteId=\{LOGIN_ERROR_ID\}\s/); // \s: thêm leadingIcon/trailing xuống dòng (AC-ALL-01.5)
    expect(read('ui/Field.tsx')).toContain('fixedNoteId ?? `${id}-note`');
    expect(login).toMatch(/aria-invalid=\{missingUsername \? true : undefined\}/);
  });
});

// Nhóm trang quản trị (M4b, feat/b28-ui-trang-quan-tri): Tài khoản, Phân quyền, Nhật ký, Danh mục, Nạp dữ liệu, Tài khoản của tôi, 403/404.
describe('nhóm trang quản trị (AC-ALL-06.18, AC-ALL-06.19, AC-ALL-06.20, AC-ALL-06.21, AC-ALL-07.16)', () => {
  const M4B = [
    'users/UsersPage.tsx',
    'users/UserDialogs.tsx',
    'roles/RolesPage.tsx',
    'roles/RoleDialogs.tsx',
    'audit/AuditPage.tsx',
    'audit/AuditDetail.tsx',
    'catalog/CatalogPage.tsx',
    'catalog/CatalogDialogs.tsx',
    'catalog/ConfigTab.tsx',
    'catalog/ThresholdsTab.tsx',
    'imports/ImportPage.tsx',
    'imports/DailySetTab.tsx',
    'imports/ForecastTab.tsx',
    'imports/MasterDataTab.tsx',
    'imports/HistoryTab.tsx',
    'imports/IssueTable.tsx',
    'imports/importUi.tsx',
    'home/HomePage.tsx',
    'layout/RouteGuards.tsx',
    'App.tsx',
  ];
  const source = (f: string) => strip(read(f));

  it('AC-ALL-06.18: không file nào của nhóm còn lớp màu thô, mã màu, bo góc lớn, bóng hay gradient', () => {
    for (const f of M4B) {
      const text = source(f);
      expect(rawCount(text), `${f}: lớp màu thô`).toBe(0);
      expect(text, `${f}: dark: ghép tay`).not.toMatch(/\bdark:/);
      expect(text, `${f}: mã màu`).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
      expect(withoutShadowTokens(text), `${f}: bo góc lớn / bóng`).not.toMatch(/\brounded-(?:lg|xl|2xl|3xl|full)\b|\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b|\bdrop-shadow|gradient/);
    }
  });

  it('AC-ALL-06.18: bộ lọc và hộp thoại dùng Field, nút dùng Button (không thẻ thô, không nhãn tự viết); ngoại lệ ghi rõ lý do', () => {
    // Ngoại lệ <button> thô: nút chữ "chọn/bỏ cả nhóm" trong legend của bộ chọn quyền (RoleDialogs) và liên kết số lỗi trong ô bảng (HistoryTab); cả hai có vùng chạm 40px riêng.
    const RAW_BUTTON_OK: Record<string, number> = { 'roles/RoleDialogs.tsx': 1, 'imports/HistoryTab.tsx': 1 };
    for (const f of M4B) {
      const text = source(f);
      expect(text, `${f}: <select> thô`).not.toMatch(/<select\b/);
      expect(text, `${f}: <textarea> thô`).not.toMatch(/<textarea\b/);
      expect(text.match(/<button\b/g)?.length ?? 0, `${f}: <button> thô`).toBe(RAW_BUTTON_OK[f] ?? 0);
      expect(text, `${f}: nhãn tự viết`).not.toMatch(/<label className="flex flex-col gap-1/);
      for (const m of text.matchAll(/<input\b[^>]*>/g)) expect(m[0], `${f}: <input> thô`).toMatch(/type="(?:checkbox|radio|file)"|\{\.\.\.c\}/);
    }
  });

  it('AC-ALL-06.18: đầu trang dùng PageHeader, mỗi khối chính dùng Card có SectionTitle (band xanh nhạt)', () => {
    for (const f of ['users/UsersPage.tsx', 'roles/RolesPage.tsx', 'audit/AuditPage.tsx', 'catalog/CatalogPage.tsx', 'imports/ImportPage.tsx', 'home/HomePage.tsx', 'layout/RouteGuards.tsx']) {
      expect(read(f), f).toContain('<PageHeader');
    }
    expect(read('users/UsersPage.tsx')).toMatch(/<Card title=\{t\.users\.section\} band/);
    expect(read('audit/AuditPage.tsx')).toMatch(/<Card title=\{t\.audit\.section\} band/);
    expect(read('roles/RolesPage.tsx')).toMatch(/<Card title=\{tab === 'roles'/);
    expect(read('catalog/CatalogPage.tsx')).toMatch(/<Card title=\{t\.catalog\.page\.tab\[tab\]\} band/);
    expect(read('home/HomePage.tsx')).toMatch(/<Card title=\{t\.home\.details\} band/);
    for (const f of ['imports/DailySetTab.tsx', 'imports/ForecastTab.tsx', 'imports/MasterDataTab.tsx']) expect(read(f), f).toMatch(/<Card title=/);
    for (const f of M4B) expect(source(f), `${f}: <h2 thô`).not.toMatch(/<h2\b/);
  });

  it('AC-ALL-06.19: Danh mục, Nạp dữ liệu, Đề nghị mua, Phân quyền cùng dùng ui/Tabs (một kiểu tab); không còn tablist viết tay', () => {
    for (const f of ['catalog/CatalogPage.tsx', 'imports/ImportPage.tsx', 'purchase-requests/PurchaseRequestsPage.tsx', 'roles/RolesPage.tsx']) {
      const text = source(f);
      expect(text, f).toMatch(/<Tabs\b/);
      expect(text, `${f}: tablist viết tay`).not.toMatch(/role="tablist"/);
      expect(text, f).toContain('<TabPanel');
    }
  });

  it('AC-ALL-06.19: Tabs có role tablist/tab/tabpanel, roving tabindex, mũi tên/Home/End, vùng chạm 40px; nextTabIndex đúng đáp án tính tay', async () => {
    const tabs = read('ui/Tabs.tsx');
    expect(tabs).toContain('role="tablist"');
    expect(tabs).toContain('role="tab"');
    expect(tabs).toContain('role="tabpanel"');
    expect(tabs).toMatch(/tabIndex=\{selected \? 0 : -1\}/);
    expect(tabs).toContain('aria-selected={selected}');
    expect(tabs).toContain('aria-controls=');
    expect(tabs).toContain('max-md:min-h-10');
    const { nextTabIndex } = await load<{ nextTabIndex(key: string, current: number, count: number): number | null }>('ui/tabKeys.ts');
    {
      // 4 tab, đang ở tab 0: → sang 1; ← quay vòng về 3; End = 3; Home = 0; phím khác = null
      expect(nextTabIndex('ArrowRight', 0, 4)).toBe(1);
      expect(nextTabIndex('ArrowLeft', 0, 4)).toBe(3);
      expect(nextTabIndex('ArrowRight', 3, 4)).toBe(0);
      expect(nextTabIndex('End', 1, 4)).toBe(3);
      expect(nextTabIndex('Home', 2, 4)).toBe(0);
      expect(nextTabIndex('a', 2, 4)).toBeNull();
      expect(nextTabIndex('ArrowRight', 0, 0)).toBeNull();
    }
  });

  it('AC-ALL-06.33: Tabs kiểu nút gộp: khung ôm nền nhạt, tab chọn nổi (nền bề mặt, bóng token, chữ đậm), không còn gạch chân; 7 màn dùng chung', () => {
    const tabs = read('ui/Tabs.tsx');
    expect(tabs).toContain('className="relative inline-flex w-fit max-w-full flex-wrap gap-1 rounded-control border border-line bg-surface-muted p-1"');
    // Khối nổi của tab chọn là thanh chỉ báo trượt (AC-ALL-06.37); chưa đo được thì nút tự tô khối nổi như cũ.
    expect(tabs).toContain("'border-line bg-surface'}`");
    expect(tabs).toContain("tone = 'soft'"); // mặc định giữ khối nổi nền bề mặt; `solid` chỉ Kế hoạch giao dùng
    expect(tabs).toContain("'border-transparent font-semibold text-primary'");
    expect(tabs).toContain("'border-line bg-surface font-semibold text-primary shadow-card'");
    expect(tabs).not.toMatch(/border-b-2|rounded-t-control/);
    for (const f of ['catalog/CatalogPage.tsx', 'dashboard/DashboardPage.tsx', 'imports/ImportPage.tsx', 'purchase-requests/PurchaseRequestsPage.tsx', 'reports/ReportsPage.tsx', 'roles/RolesPage.tsx', 'transfers/TransferListPage.tsx']) {
      expect(source(f), f).toMatch(/<Tabs\b/);
    }
  });

  it('AC-ALL-06.34: Card thu gọn được (nút aria-expanded, dòng tóm tắt), tự thu gọn khi toàn màn hình; 3 tab Báo cáo dùng', () => {
    const card = read('ui/Card.tsx');
    expect(card).toContain('aria-expanded={open}');
    expect(card).toContain('aria-controls={controls}');
    expect(card).toContain('hidden={!open && !moving}'); // ẩn hẳn sau 200ms chuyển động gập (AC-ALL-06.36)
    expect(card).toContain('{!open && summary &&');
    expect(card).toContain('useCollapsibleOpen(defaultOpen)');
    expect(card).toContain('defaultOpen = true,'); // các thẻ khác vẫn mặc định mở
    const ctx = read('layout/fullscreenContext.ts');
    // Sửa 02/12/2026 (AC-RPT-04.10): thêm defaultOpen (mặc định true) để một thẻ có thể mặc định gập; toàn màn hình vẫn gập.
    expect(ctx).toContain('export function useCollapsibleOpen(defaultOpen = true)');
    expect(ctx).toContain('useEffect(() => setOpen(defaultOpen && !fullscreen), [defaultOpen, fullscreen]);');
    expect(read('layout/AppLayout.tsx')).toMatch(/<FullscreenContext\.Provider value=\{fullscreen\}>[\s\S]*?<Outlet \/>[\s\S]*?<\/FullscreenContext\.Provider>/);
    // Sửa 02/12/2026 (AC-RPT-04.10): thẻ ngày nạp vẫn thu gọn được và có tóm tắt, thêm mặc định gập.
    expect(source('reports/ForecastChangesTab.tsx')).toMatch(/<Card\s+collapsible\s+defaultOpen=\{false\}\s+titleToggles\s+summary=/);
    expect((source('reports/po/PoTrackingTab.tsx').match(/<Card collapsible summary=/g) ?? []).length).toBe(2);
    const inbound = source('reports/inbound/InboundScheduleTab.tsx');
    expect(inbound).toContain('open={chartOpen}');
    expect(inbound).toContain('hidden={!chartOpen}');
  });

  it('AC-LAY-06.23: toàn màn hình nhường chiều cao cho bảng: PageHeader một dòng gọn có nút thoát cùng hàng, bỏ hàng nút thoát riêng, đệm và khoảng cách gọn', () => {
    const header = read('layout/PageHeader.tsx');
    expect(header).toContain('fsExit.claim()');
    expect(header).toContain('<h1 className="text-base font-bold">{title}</h1>');
    expect(header).toContain('<ExitButton onClick={fsExit.exit} />');
    expect(header).toContain('{t.layout.fullscreen.exit}');
    // Dòng mô tả chỉ ở nhánh thường (nhánh gọn đứng trước, không có subtitle)
    const compact = header.slice(header.indexOf('if (compact && fsExit)'), header.indexOf('<h1 className="text-xl font-bold">'));
    expect(compact).not.toContain('subtitle');
    const layout = read('layout/AppLayout.tsx');
    expect(layout).toContain('{fullscreen && exitClaims === 0 && (');
    expect(layout).toMatch(/<FullscreenExitContext\.Provider value=\{fullscreenExit\}>\s*<Outlet \/>/);
    expect(layout).toContain('className="group/app flex min-w-0 flex-1 flex-col md:min-h-0" data-fullscreen={fullscreen || undefined}');
    expect(layout).toMatch(/<main className="[^"]*gap-4 px-4 py-6[^"]*group-data-\[fullscreen\]\/app:gap-2 group-data-\[fullscreen\]\/app:py-2" data-app-scroll>/);
    expect(layout).toContain('className="page-enter flex min-w-0 flex-1 flex-col gap-4 group-data-[fullscreen]/app:gap-2"');
  });

  it('AC-ALL-06.19: StatusChip mỗi tông một biểu tượng riêng và luôn có nhãn chữ; màu chỉ qua vai ngữ nghĩa hoặc trung tính', async () => {
    const chip = read('ui/StatusChip.tsx');
    expect(chip).toContain('aria-hidden="true"');
    expect(rawCount(strip(chip))).toBe(0);
    for (const tone of ['success', 'danger', 'warning', 'info']) expect(chip).toContain(`border-${tone} bg-${tone}-soft text-${tone}-soft-fg`);
    expect(chip).toContain('border-line-strong bg-surface-muted text-fg');
    // Hình biểu tượng khác nhau từng tông (không phân biệt chỉ bằng màu)
    const icons = Array.from(chip.matchAll(/^  (success|danger|warning|info|neutral): \[(.+)\],$/gm)).map((m) => m[2]);
    expect(icons.length).toBe(5);
    expect(new Set(icons).size).toBe(5);
    // Mapping đã dùng ở các trang
    expect(source('users/UsersPage.tsx')).toMatch(/tone=\{u\.isActive \? 'success' : 'neutral'\}/);
    expect(source('users/UsersPage.tsx')).toMatch(/<StatusChip tone="warning">\{t\.users\.unassigned\}/);
    expect(source('audit/AuditPage.tsx')).toMatch(/tone=\{e\.result === 'SUCCESS' \? 'success' : 'danger'\}/);
    expect(source('catalog/CatalogPage.tsx')).toMatch(/tone=\{on \? 'success' : 'neutral'\}/);
    expect(source('roles/RolesPage.tsx')).toMatch(/<StatusChip tone="info"/);
  });

  it('AC-ALL-06.20: ma trận quyền: ô tick có biểu tượng (✓ / gạch ngang) cộng nhãn chữ đọc được (role="img" + aria-label, sửa 30/11/2026 AC-ADM-04.11), cuộn ngang trong khung có nhãn và focus được', () => {
    const text = source('roles/RolesPage.tsx');
    expect(text).toMatch(/role="img"\s+aria-label=\{text\}/);
    expect(text).toContain('m.granted');
    expect(text).toContain('m.notGranted');
    expect(text).toMatch(/M5 12\.5l4\.5 4\.5L19 7\.5/); // dấu tích
    // Khung cuộn ngang nay là StickyTableFrame (có overflow-x-auto bên trong), vẫn focus được và có vai trò vùng.
    expect(text).toMatch(/<StickyTableFrame[^>]*tabIndex=\{0\}[^>]*role="region"/);
    expect(read('ui/StickyTableFrame.tsx')).toContain('overflow-x-auto');
    expect(text).toContain('text-success-soft-fg');
  });

  it('AC-ALL-06.21: toàn client/src không còn lớp màu thô, hex ngoài brand.css, bo lớn hay bóng; lớp slate/sky không còn tồn tại', () => {
    for (const file of listFiles(clientSrc)) {
      const text = strip(readFileSync(file, 'utf8'));
      expect(rawCount(text), `${rel(file)}: lớp màu thô`).toBe(0);
      expect(text, `${rel(file)}: slate/sky`).not.toMatch(/\b(?:slate|sky)-\d/);
      expect(withoutShadowTokens(text), `${rel(file)}: bo lớn / bóng`).not.toMatch(/\brounded-(?:lg|xl|2xl|3xl|full)\b|\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b|\bdrop-shadow/);
    }
  });

  it('AC-ALL-07.16: nhóm quản trị ở 375px: nút hàng bảng dùng Button (min 40px), liên kết trong ô bảng, hộp chọn quyền và nhãn tick có vùng chạm 40px', () => {
    expect(read('ui/styles.ts')).toContain('max-md:min-h-10 max-md:min-w-10');
    expect(source('imports/HistoryTab.tsx')).toMatch(/max-md:min-h-10 max-md:min-w-10/);
    expect(source('roles/RoleDialogs.tsx')).toMatch(/max-md:min-h-10/);
    expect(source('users/UserDialogs.tsx')).toMatch(/max-md:min-h-10/);
    expect(source('layout/RouteGuards.tsx')).toMatch(/max-md:min-h-10/);
  });

  it('AC-ALL-06.22: BrandLogo đặt khung cao cố định bằng bản logo cao hơn, ảnh căn giữa object-contain; không còn h-auto trực tiếp trên khung', () => {
    const logo = read('layout/BrandLogo.tsx');
    expect(logo).toContain('Math.max(set.light.height, set.dark.height)');
    expect(logo).toContain('style={{ height: frameHeight }}');
    expect(logo).toContain('object-contain');
  });

  it('AC-ALL-06.23: bảng Tài khoản vừa 1280px không cuộn ngang: Thao tác là hàng nút biểu tượng không bọc dòng (sửa 30/11/2026, AC-ADM-01.5)', () => {
    const page = source('users/UsersPage.tsx');
    expect(page).toMatch(/flex flex-nowrap items-center gap-0\.5/);
    expect(page).not.toMatch(/flex max-w-48 flex-wrap/);
  });

  // Lưới Tài khoản gọn (yêu cầu chủ dự án 30/11/2026): ô người dùng gộp, chip vai trò/nhà máy, nút biểu tượng có nhãn; không đổi quyền, API.
  describe('AC-ADM-01.5: lưới Tài khoản gọn', () => {
    const page = () => source('users/UsersPage.tsx');

    it('AC-ADM-01.5: mọi nút thao tác trong hàng là nút biểu tượng có aria-label (kèm tên đăng nhập) và tooltip title; biểu tượng aria-hidden', () => {
      const text = page();
      expect(text).toMatch(/aria-label=\{full\} title=\{label\}/);
      expect(text).toMatch(/const full = t\.users\.actionAria\(label, u\.username\)/);
      expect(text).toMatch(/<Icon aria-hidden="true" className="size-4" \/>/);
      // Bốn thao tác đều đi qua iconAction, không còn nút chữ trong hàng
      for (const [label, icon] of [['edit', 'Pencil'], ['assignFactories', 'Factory'], ['resetPassword', 'KeyRound'], ['delete', 'Trash2']]) {
        expect(text, label).toMatch(new RegExp(`iconAction\\(u, t\\.users\\.action\\.${label}, ${icon},`));
      }
      expect(text).not.toMatch(/\{t\.users\.action\.(?:edit|assignFactories|resetPassword|delete)\}\s*<\/Button>/);
      expect(read('i18n/messages/users.ts').match(/actionAria: \(action: string, username: string\)/g)?.length, 'VI và EN').toBe(2);
    });

    it('AC-ADM-01.5: Đặt lại mật khẩu và Xóa dùng biến thể ghostDanger (màu cảnh báo, không nút đỏ đặc) và vẫn mở hộp xác nhận', () => {
      const text = page();
      expect(text).toMatch(/iconAction\(u, t\.users\.action\.resetPassword, KeyRound, \(\) => setDialog\(\{ kind: 'password', user: u \}\), true\)/);
      expect(text).toMatch(/iconAction\(u, t\.users\.action\.delete, Trash2, \(\) => setDialog\(\{ kind: 'delete', user: u \}\), true\)/);
      expect(text).toMatch(/variant=\{danger \? 'ghostDanger' : 'ghost'\}/);
      expect(text).not.toContain('variant="danger"');
      expect(read('ui/styles.ts')).toMatch(/BUTTON_GHOST_DANGER = `\$\{BUTTON_BASE\} border-transparent text-danger hover:bg-danger-soft/);
      // Hộp xác nhận giữ nguyên
      expect(text).toContain("dialog?.kind === 'password' && <ResetPasswordDialog");
      expect(text).toContain("dialog?.kind === 'delete' && (");
    });

    it('AC-ADM-01.5: quy tắc ẩn nút giữ nguyên: tài khoản của chính mình (vd. admin) không có Đặt lại mật khẩu, Xóa; A7 và mã quyền như cũ', () => {
      const text = page();
      expect(text).toMatch(/\{can\(me, 'user\.update'\) && canTouch\(u\) && \(/);
      expect(text).toMatch(/\{!isSelf\(u\) && iconAction\(u, t\.users\.action\.resetPassword/);
      expect(text).toMatch(/\{can\(me, 'user\.delete'\) && canTouch\(u\) && !isSelf\(u\) && iconAction\(u, t\.users\.action\.delete/);
      expect(text).toContain("const canTouch = (u: UserAccount) => actorIsAdmin || u.role !== 'ADMIN';");
    });

    it('AC-ADM-01.5: vẫn đủ tìm kiếm, ba bộ lọc, sắp xếp (tên đăng nhập, họ tên, vai trò, trạng thái), phân trang DataTable và nút Tạo tài khoản', () => {
      const text = page();
      expect(text).toContain('searchPlaceholder={t.users.searchPlaceholder}');
      for (const f of ['role', 'status', 'factory']) expect(text, f).toContain(`filterSelect(t.users.filter.${f},`);
      expect(text).toMatch(/sortKey: 'username',\s*altSorts: \[\{ sortKey: 'fullName'/);
      expect(text).toContain("sortKey: 'role'");
      expect(text).toContain("sortKey: 'isActive'");
      expect(text).toMatch(/<DataTable[\s\S]*meta=\{meta\}[\s\S]*onQueryChange=\{setQuery\}/);
      expect(read('ui/DataTable.tsx')).toContain("PAGE_SIZES = ['all', '50', '20', '10']");
      expect(text).toContain("can(me, 'user.create') ? <Button variant=\"primary\"");
    });

    it('AC-ADM-01.5: ô người dùng có avatar chữ cái (aria-hidden), vai trò và nhà máy là chip theo token, không mã màu mới', () => {
      const text = page();
      expect(text).toMatch(/aria-hidden="true"\s+className=\{`flex size-8 shrink-0 items-center justify-center rounded-pill /);
      expect(text).toContain('{initialOf(u)}');
      expect(text).toMatch(/<RoleChip roleCode=\{u\.role\} title=\{`\$\{u\.roleName\} \(\$\{u\.role\}\)`\}>/);
      expect(text).not.toContain('const ROLE_CHIP'); // bảng màu chung ở ui/RoleChip.tsx (AC-ADM-04.10)
      expect(text).toMatch(/rounded-chip border border-line-strong bg-surface-muted px-1\.5 text-xs font-medium/);
      expect(text).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
    });
  });

  // Màn Phân quyền cùng phong cách lưới Tài khoản (yêu cầu chủ dự án 30/11/2026); không đổi quyền, API.
  describe('AC-ADM-04.10: lưới Vai trò gọn', () => {
    const page = () => source('roles/RolesPage.tsx');

    it('AC-ADM-04.10: chip vai trò dùng chung một bảng màu (ui/RoleChip.tsx) cho cả Tài khoản và Phân quyền, chỉ token', () => {
      const chip = source('ui/RoleChip.tsx');
      expect(chip).toContain("ADMIN: 'border-primary bg-primary-tint text-primary'");
      expect(chip).toContain("export const ROLE_CHIP_OTHER = 'border-line-strong bg-surface-muted text-fg'");
      expect(rawCount(chip)).toBe(0);
      expect(chip).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      for (const f of ['users/UsersPage.tsx', 'roles/RolesPage.tsx']) expect(source(f), f).toContain("from '../ui/RoleChip'");
      expect(page()).toMatch(/<RoleChip roleCode=\{r\.roleCode\} title=\{r\.roleName\}>/);
    });

    it('AC-ADM-04.10: Phạm vi là chip có biểu tượng + chữ; Số quyền, Số người căn phải dạng số', () => {
      const text = page();
      expect(text).toMatch(/const Icon = scope === 'ALL' \? Globe : Factory;/);
      expect(text).toMatch(/<ScopeChip scope=\{r\.factoryScope\} label=\{t\.roles\.scope\[r\.factoryScope\]\} \/>/);
      expect(text).toMatch(/key: 'permissions', label: t\.roles\.col\.permissionCount, className: 'text-right tabular-nums'/);
      expect(text).toMatch(/key: 'userCount', label: t\.roles\.col\.userCount, sortKey: 'userCount', className: 'text-right tabular-nums'/);
    });

    it('AC-ADM-04.10: Thao tác là nút biểu tượng có aria-label kèm mã vai trò và title; Xóa ghostDanger mở hộp xác nhận; không còn nút đỏ đặc', () => {
      const text = page();
      expect(text).toMatch(/aria-label=\{t\.roles\.actionAria\(label, r\.roleCode\)\} title=\{label\}/);
      expect(text).toMatch(/<Icon aria-hidden="true" className="size-4" \/>/);
      expect(text).toMatch(/iconAction\(r, t\.roles\.delete, Trash2, \(\) => setDialog\(\{ kind: 'delete', role: r \}\), true\)/);
      expect(text).toMatch(/variant=\{danger \? 'ghostDanger' : 'ghost'\}/);
      expect(text).not.toContain('variant="danger"');
      expect(text).toContain("dialog?.kind === 'delete' && <DeleteRoleDialog");
      expect(read('i18n/messages/roles.ts').match(/actionAria: \(action: string, roleCode: string\)/g)?.length, 'VI và EN').toBe(2);
    });

    it('AC-ADM-04.10: quy tắc giữ nguyên: vai trò hệ thống (kể cả ADMIN) hoặc thiếu role.manage chỉ có nút Xem, không có Xóa', () => {
      const text = page();
      expect(text).toContain('const editable = (r: RoleView) => canManage && !r.isSystem;');
      expect(text).toMatch(/\{editable\(r\)\s*\? iconAction\(r, t\.roles\.edit, Pencil,[^\n]*\n\s*: iconAction\(r, t\.roles\.view, Eye,/);
      expect(text).toMatch(/\{editable\(r\) && iconAction\(r, t\.roles\.delete, Trash2/);
      expect(text).toContain("const canManage = can(me, 'role.manage');");
    });

    it('AC-ADM-04.10: vẫn đủ tìm kiếm, lọc Phạm vi, sắp xếp, phân trang DataTable, nút Tạo vai trò và ba thẻ số', () => {
      const text = page();
      expect(text).toContain('searchPlaceholder={t.roles.searchPlaceholder}');
      expect(text).toContain('<Field label={t.roles.scopeFilter}>');
      for (const k of ['roleCode', 'roleName', 'factoryScope', 'userCount']) expect(text, k).toContain(`sortKey: '${k}'`);
      expect(text).toMatch(/<DataTable[\s\S]*meta=\{meta\}[\s\S]*onQueryChange=\{setQuery\}/);
      expect(text).toContain('{t.roles.createAction}');
      expect(text.match(/<StatCard /g)?.length).toBe(3);
    });
  });

  describe('AC-ADM-04.11: ma trận quyền dễ đọc', () => {
    const page = () => source('roles/RolesPage.tsx');

    it('AC-ADM-04.11: tiêu đề cột vai trò có nền token (dính, không lộ dòng dưới), ô góc dính hai chiều trên ô tiêu đề và cột quyền', () => {
      const text = page();
      expect(text).toMatch(/<th key=\{r\.roleCode\} scope="col" className="bg-primary-tint /);
      expect(text).toMatch(/<th scope="col" className="sticky left-0 z-30 /);
      expect(text).toMatch(/<th scope="row" title=\{p\.code\} className="sticky left-0 z-10 /);
      expect(text).toMatch(/<StickyTableFrame[^>]*tabIndex=\{0\}[^>]*role="region"/);
    });

    it('AC-ADM-04.11: dòng tiêu đề nhóm đếm số quyền (nhãn dính trái); tiêu đề vai trò có chip mã và số quyền đang có / tổng', () => {
      const text = page();
      expect(text).toMatch(/<span className="sticky left-0 inline-flex items-center gap-2 px-3">/);
      expect(text).toContain('m.groupCount(fmt.int(props.permissions.length))');
      expect(text).toMatch(/<RoleChip roleCode=\{r\.roleCode\}>\{r\.roleCode\}<\/RoleChip>/);
      expect(text).toContain('t.roles.matrix.roleCount(');
      const msgs = read('i18n/messages/roles.ts');
      expect(msgs.match(/groupCount: \(n: string\)/g)?.length).toBe(2);
      expect(msgs.match(/roleCount: \(n: string, total: string\)/g)?.length).toBe(2);
    });

    it('AC-ADM-04.11: ô có/không có quyền: hình khác nhau (✓ / gạch), nhãn đọc được kèm vai trò + quyền ở aria-label và title, không chỉ bằng màu; mã quyền ở dòng phụ', () => {
      const text = page();
      expect(text).toContain("const text = `${r.roleCode} · ${p.label}: ${on ? m.granted : m.notGranted}`;");
      expect(text).toMatch(/role="img"\s+aria-label=\{text\}\s+title=\{text\}/);
      expect(text).toContain("d={on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 12h10'}");
      expect(text).toContain('<code className="block break-all text-xs text-fg-muted">{p.code}</code>');
    });
  });

  it('AC-ALL-06.24: nhãn cột/bộ lọc Category và Vendor Group của Danh mục đi qua i18n, không viết cứng trong CatalogPage', () => {
    const page = read('catalog/CatalogPage.tsx');
    expect(page).not.toMatch(/label[:=] ?['"{]+(Category|Vendor Group)/);
    expect(page).toContain('t.catalog.common.category');
    expect(page).toContain('t.catalog.suppliers.vendorGroup');
  });

  it('AC-ALL-06.25: thanh tiêu đề dính của Dialog dùng -top-5 (bù đệm p-5; sticky tính theo vùng nội dung) nên không đẩy xuống đè 4px lên ô đầu của form', () => {
    const dialog = read('ui/Dialog.tsx');
    expect(dialog).toMatch(/sticky -top-5 z-10 -mx-5 -mt-5/);
    expect(dialog).not.toContain('sticky top-0');
  });
});

// Panel chi tiết trượt (Drawer) và bảng bấm-dòng của màn Vị thế (đợt UI/UX 05/11/2026, nhánh feat/ui-vi-the-drawer).
// Hành vi thật (focus vào panel, trả focus về dòng, Esc, bấm ra ngoài, 1280px và 375px, Sáng/Tối) kiểm tay bằng trình duyệt: xem mô tả PR.
describe('Drawer và bảng bấm-dòng (AC-ALL-06.14, AC-POS-01.3)', () => {
  type Keys = {
    navStep(key: string, tag: string, editable?: boolean): -1 | 1 | null;
    drawerStep(key: string, alt: boolean): -1 | 1 | null;
    stepIndex(count: number, current: number, step: -1 | 1): number;
    isActivateKey(key: string): boolean;
  };

  it('AC-POS-01.3: mũi tên lên/xuống trên dòng bảng chuyển dòng, nhưng không cướp phím trong ô nhập', async () => {
    const { navStep } = await load<Keys>('ui/drawerKeys.ts');
    expect(navStep('ArrowUp', 'TR')).toBe(-1);
    expect(navStep('ArrowDown', 'TR')).toBe(1);
    for (const tag of ['INPUT', 'select', 'TEXTAREA']) expect(navStep('ArrowDown', tag), tag).toBeNull();
    expect(navStep('ArrowDown', 'DIV', true)).toBeNull(); // contenteditable
    for (const k of ['ArrowLeft', 'Enter', 'Tab', 'j']) expect(navStep(k, 'TR'), k).toBeNull();
  });

  it('AC-POS-01.3: trong panel chỉ Alt + mũi tên đổi dòng (mũi tên trơn để cuộn nội dung)', async () => {
    const { drawerStep } = await load<Keys>('ui/drawerKeys.ts');
    expect(drawerStep('ArrowUp', true)).toBe(-1);
    expect(drawerStep('ArrowDown', true)).toBe(1);
    expect(drawerStep('ArrowDown', false)).toBeNull();
    expect(drawerStep('Enter', true)).toBeNull();
  });

  it('AC-POS-01.3: đổi dòng đứng yên ở đầu/cuối, chưa chọn thì vào dòng đầu, danh sách rỗng không chọn gì', async () => {
    const { stepIndex } = await load<Keys>('ui/drawerKeys.ts');
    expect(stepIndex(5, 2, 1)).toBe(3);
    expect(stepIndex(5, 2, -1)).toBe(1);
    expect(stepIndex(5, 4, 1)).toBe(4);
    expect(stepIndex(5, 0, -1)).toBe(0);
    expect(stepIndex(5, -1, 1)).toBe(0);
    expect(stepIndex(0, -1, 1)).toBe(-1);
  });

  it('AC-POS-01.3: Enter và Space mở chi tiết khi dòng đang focus', async () => {
    const { isActivateKey } = await load<Keys>('ui/drawerKeys.ts');
    expect(isActivateKey('Enter')).toBe(true);
    expect(isActivateKey(' ')).toBe(true);
    for (const k of ['Escape', 'a', 'Tab']) expect(isActivateKey(k), k).toBe(false);
  });

  it('AC-ALL-06.14: Drawer là hộp thoại có tên (role dialog, aria-modal, aria-labelledby), nút × 40×40 có aria-label, vùng nội dung cuộn riêng, chân panel tùy chọn', () => {
    const d = read('ui/Drawer.tsx');
    expect(d).toContain('role="dialog" aria-modal="true" aria-labelledby={titleId}');
    expect(d).toContain('aria-label={t.common.close}');
    expect(d).toContain('flex size-10 shrink-0');
    expect(d).toContain('overflow-y-auto');
    expect(d).toMatch(/\{footer && </);
    expect(d).toContain('<SectionTitle id={titleId}>');
    expect(rawCount(d)).toBe(0);
    expect(withoutShadowTokens(d)).not.toMatch(/shadow|bg-white|text-white|rounded-(?:full|lg|xl)/);
  });

  it('AC-ALL-06.14: Drawer đóng bằng Esc, ×, bấm lớp phủ; focus vào panel khi mở và trả về dòng/nút đã mở khi đóng; giữ Tab trong panel', () => {
    const d = read('ui/Drawer.tsx');
    expect(d).toContain('isCloseKey(e.key)');
    expect(d).toContain('trapTarget(');
    expect(d).toContain('panel?.focus()');
    expect(d).toContain('live.current.restoreFocus?.() ?? opener');
    expect(d).toContain('back.focus()');
    expect(d).toMatch(/aria-hidden="true" onClick=\{onClose\} className="absolute inset-0 bg-overlay"/);
    expect(d).toContain('onClick={onClose}'); // nút ×
    // khóa cuộn nền có gỡ trong cleanup, dùng chung ngăn xếp với Dialog để hộp thoại mở từ trong panel nhận Esc trước
    expect(d).toContain("document.body.style.overflow = 'hidden'");
    expect(d).toContain("stack.remove(self) === 'unlock'");
    expect(d).toContain('stack.isTop(self)');
    expect(d).toContain("from './modalStack'");
    expect(read('ui/Dialog.tsx')).toContain("from './modalStack'");
  });

  it('AC-ALL-06.14: hiệu ứng trượt của Drawer chỉ khi không chọn giảm chuyển động và không dùng transform (hộp thoại fixed bên trong vẫn phủ cả màn hình)', () => {
    const css = read('index.css');
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    // Chỉ khối của Drawer (tới keyframes kế tiếp); transform ở chỗ khác do AC-ALL-06.35 (uiNenChung.test.ts) kiểm: chỉ thanh chỉ báo tab.
    const block = css.slice(css.indexOf('@keyframes drawer-in'), css.indexOf('@keyframes page-in'));
    expect(block).toContain('left: 2rem');
    expect(block).not.toMatch(/transform|forwards/);
    expect(read('ui/Drawer.tsx')).toContain('drawer-in');
  });

  it('AC-POS-01.3: DataTable bấm cả dòng (onRowClick), dòng focus được, aria-selected, link/nút trong dòng giữ việc riêng, mũi tên chuyển focus giữa dòng', () => {
    const t = read('ui/DataTable.tsx');
    expect(t).toContain('onRowClick?(row: T): void');
    expect(t).toContain('selectedKey');
    expect(t).toContain('aria-selected={onRowClick ? selected : undefined}');
    expect(t).toContain('tabIndex={onRowClick ? 0 : undefined}');
    expect(t).toContain("const INTERACTIVE = 'a,button,input,select,textarea,label,summary'");
    expect(t).toContain('closest(INTERACTIVE)');
    expect(t).toContain('e.target !== e.currentTarget'); // phím gõ trong phần tử con không mở dòng
    expect(t).toContain('isActivateKey(e.key)');
    expect(t).toContain('navStep(e.key');
    // bảng không truyền onRowClick (các màn khác) giữ nguyên giao diện: không con trỏ tay, không tabIndex
    expect(t).toContain('onRowClick ? `cursor-pointer');
    expect(t).toContain('bg-primary-tint outline-2 outline-primary');
  });

  it('AC-POS-01.3: PositionPage mở panel khi bấm dòng, trả focus về đúng dòng đang chọn, giữ link mã NL sang trang chi tiết và nút mở trang đầy đủ', () => {
    const p = read('position/PositionPage.tsx');
    expect(p).toContain('<Drawer');
    expect(p).toContain('onRowClick={(r: PositionRow) => setOpen(rowId(r))}');
    expect(p).toContain('selectedKey={selectedId}');
    expect(p).toContain('restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${selectedId}"]`)}');
    expect(p).toContain('onNavigate={moveSelection}');
    expect(p).toContain('to={detailLink(r)}'); // link mã NL còn
    expect(p).toContain('/position/detail?factoryId=${openPair.factoryId}&materialId=${openPair.materialId}'); // nút "Mở trang đầy đủ" (cặp lấy từ URL, AC-POS-01.22)
    expect(p).toContain('layout="drawer"');
    // lọc, sắp xếp, tìm, phân trang (skill.md mục 8) vẫn do DataTable + API
    for (const s of ['filters={filterControls}', 'onQueryChange={setQuery}', 'meta={meta}']) expect(p).toContain(s);
    // panel không gọi thêm API nào ngoài chi tiết cặp, không tính lại công thức (G3)
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('getPositionDetail(');
    expect(body).not.toMatch(/fetch\(|apiRequest\(|\/ ?30|\* ?30/);
  });

  it('AC-POS-01.3: bảng TO đang đi đường có ô chọn kho đi (Q-061 a), chỉ lọc dữ liệu đã tải, đủ chữ vi/en, không thêm API', () => {
    const b = read('position/PositionDetailBody.tsx');
    expect(b).toContain('<Field label={d.transit.filterFactory}');
    expect(b).toContain('new Set(transitAll.map((x) => x.fromFactoryCode))'); // chỉ liệt kê kho đi có trong dữ liệu trả về (G5)
    expect(b).toContain('transitAll.filter((x) => x.fromFactoryCode === transitSelected)');
    expect(b).toContain('d.transit.title(transitRows.length)');
    expect(b).toContain('transitRows.map((tr)');
    expect(b).not.toMatch(/fetch\(|apiRequest\(/);
    const msgs = read('i18n/messages/position.ts');
    const transitBlocks = msgs.match(/transit: \{[\s\S]*?\n {4}\},/g) ?? [];
    expect(transitBlocks.length, 'vi + en').toBe(2);
    for (const blk of transitBlocks) for (const k of ['filterFactory', 'filterAll', 'emptyFiltered']) expect(blk, k).toContain(`${k}:`);
  });

  it('AC-POS-01.3: PositionDetailBody gom khối thành nhóm có tên (Group), số chính ở trên cùng, dùng chung cho trang đầy đủ và panel', () => {
    const b = read('position/PositionDetailBody.tsx');
    expect(b).toContain('role="group"'); // nhóm luôn có tên: aria-labelledby (trang đầy đủ, có tiêu đề) hoặc aria-label (khung trượt, AC-POS-01.29)
    expect(b).toContain("{ 'aria-label': title } : { 'aria-labelledby': id }");
    for (const g of ['stockDemand', 'projection', 'orders', 'blocks']) expect(b, g).toContain(`d.group.${g}`);
    const key = b.indexOf('<Key label={d.stock.doi}');
    expect(key).toBeGreaterThan(0);
    expect(key, 'số chính nằm trước nhóm đầu tiên').toBeLessThan(b.indexOf('<Group title={d.group.stockDemand}>'));
    expect(read('position/PositionDetailPage.tsx')).toContain('layout="page"');
    expect(rawCount(b)).toBe(0);
  });

  it('AC-POS-01.3: "Tồn khả dụng" chỉ hiện một lần ở panel chi tiết (ô tóm tắt, kèm ghi chú SOH − khóa)', () => {
    const b = read('position/PositionDetailBody.tsx');
    expect(b.match(/label=\{d\.stock\.available\}/g)?.length).toBe(1);
    expect(b).toContain('<Key label={d.stock.available} value={kg(p.availableKg)} hint={d.stock.availableHint} />');
  });

  it('AC-POS-01.6: không còn ẩn cột tự động theo độ rộng màn hình (HIDE_BELOW); bảng cuộn ngang trong khung, cột đầu dính', () => {
    for (const f of ['ui/DataTable.tsx', 'position/PositionPage.tsx', 'purchase-requests/SuggestionsTab.tsx']) {
      expect(strip(read(f)), f).not.toMatch(/HIDE_BELOW|max-\[\d+px\]:hidden/);
    }
    const table = read('ui/DataTable.tsx');
    expect(table).toContain("props.wrap ? '' : 'min-w-max'");
    expect(table + read('ui/StickyTableFrame.tsx'), 'khung bảng cuộn ngang').toContain('overflow-x-auto');
    expect(table, 'cột cố định dính khi cuộn').toMatch(/sticky overflow-hidden \$\{head \? `z-25 \$\{headBg\}` : 'z-10 bg-inherit'\}/);
    // AC-ALL-06.15 (lỗi production e85e91b): ô cố định cắt tại vạch cột, gắn title khi bị cắt; cột Số TO đủ rộng cho HQ/TO/00091246 (113 px + 24 px đệm = 137 px)
    expect(table).toMatch(/scrollWidth > el\.clientWidth/);
    expect(table).toMatch(/onMouseEnter=\{pin\.style \? titleIfClipped : undefined\}/);
    expect(Number(/const TO_CELL_WIDTH = (\d+);/.exec(read('transfers/TransferListPage.tsx'))?.[1])).toBeGreaterThanOrEqual(137);
    const pos = read('position/PositionPage.tsx');
    expect(pos).toMatch(/key: 'materialCode',[\s\S]{0,400}pin: (\d+|MATERIAL_CELL_WIDTH)/);
    expect(pos).toMatch(/key: 'level',[\s\S]{0,400}locked: true/);
    expect(pos).toContain('columnsId="position"');
    // AC-POS-01.47 (bản 13 cột, AC-POS-01.55): chỉ Tiêu hao T-1, MTD, Dự báo ẩn khi Gọn; không còn cột `minor`.
    expect(pos, 'không còn cột minor').not.toMatch(/minor: true/);
    expect(pos, 'Tiêu hao/ngày và Cờ dữ liệu không là cột phụ').not.toMatch(/key: '(dailyKg|dataWarnings)'[^\n]*minor/);
    const sg = read('purchase-requests/SuggestionsTab.tsx');
    expect(sg).toContain('columnsId="purchase-suggestions"');
    for (const k of ['doi', 'dailyKg', 'poPendingKg', 'sentKg']) expect(sg, k).toMatch(new RegExp(`key: '${k}'[^\\n]*minor: true`));
    expect(sg, 'ô chọn dòng cố định đầu bảng').toMatch(/key: 'pick',\s+pin: \d+/);
    expect((sg.match(/locked: true/g) ?? []).length).toBeGreaterThanOrEqual(4);
    for (const [name, text] of [['Vị thế', pos], ['Gợi ý', sg]] as const) {
      expect(text, name + ': Mức không xuống dòng').toMatch(/key: 'level'[\s\S]{0,500}whitespace-nowrap/);
    }
  });

  it('AC-POS-01.7: Mã NL gộp tên NL một ô ở cả hai bảng; không còn cột Tên riêng; sắp xếp theo mã hoặc tên', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain('export const MATERIAL_CELL_WIDTH = 248');
    expect(ui).toMatch(/line-clamp-1 text-xs text-fg-muted/);
    expect(ui).toContain('title={name}');
    for (const [name, text] of [['Vị thế', read('position/PositionPage.tsx')], ['Gợi ý', read('purchase-requests/SuggestionsTab.tsx')]] as const) {
      expect(text, name).toContain('<MaterialCell');
      expect(text, name).toMatch(/key: 'materialCode'[\s\S]{0,300}altSorts: \[\s*\{ sortKey: 'materialName'/);
      expect(text, name + ': không còn cột materialName riêng').not.toMatch(/key: 'materialName'/);
      expect(text, name).toMatch(/pin: MATERIAL_CELL_WIDTH/);
    }
    expect(read('ui/DataTable.tsx')).toContain('altSorts?: { sortKey: string; label: string }[]');
  });

  it('AC-POS-01.10: mã nhà máy là chip trong ô Mã NL ở cả hai bảng; không còn cột Nhà máy riêng; vẫn sắp xếp được theo nhà máy', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toMatch(/<span title=\{`\$\{factoryLabel\}: \$\{factory\}`\}[^>]*>\s*\{factory\}\s*<\/span>\s*\{code\}/);
    for (const [name, text] of [['Vị thế', read('position/PositionPage.tsx')], ['Gợi ý', read('purchase-requests/SuggestionsTab.tsx')]] as const) {
      expect(text, name + ': không còn cột factoryCode riêng').not.toMatch(/key: 'factoryCode'/);
      expect(text, name).toMatch(/altSorts: \[[^\]]*\{ sortKey: 'factoryCode'/);
      expect(text, name).toMatch(/<MaterialCell[\s\S]{0,200}factory=\{r\.factoryCode\}/);
    }
  });

  it('AC-POS-01.10: lựa chọn cột cũ có mã factoryCode được bỏ qua, cột Mã NL vẫn cố định đầu bảng', async () => {
    const { sanitizePrefs } = await load<{ sanitizePrefs(raw: unknown, specs: { key: string; pin?: number; locked?: boolean }[]): { order: string[]; hidden: string[] } }>('ui/columns/columnPrefs.ts');
    const specs = [{ key: 'materialCode', pin: 248 }, { key: 'level', locked: true }, { key: 'doi' }];
    const p = sanitizePrefs({ order: ['doi', 'factoryCode', 'blockedKg', 'level'], hidden: ['factoryCode', 'blockedKg', 'doi'] }, specs); // blockedKg: AC-POS-01.11
    expect(p.order).toEqual(['doi', 'level']); // cột cố định luôn đứng đầu, không nằm trong order
    expect(p.hidden).toEqual(['doi']);
  });

  it('AC-POS-01.7: lựa chọn cột cũ có mã materialName được bỏ qua, không lỗi', async () => {
    const { sanitizePrefs } = await load<{ sanitizePrefs(raw: unknown, specs: { key: string; pin?: number; locked?: boolean }[]): { order: string[]; hidden: string[] } }>('ui/columns/columnPrefs.ts');
    const specs = [{ key: 'factoryCode', pin: 72 }, { key: 'materialCode', pin: 232 }, { key: 'level', locked: true }, { key: 'doi' }];
    const p = sanitizePrefs({ order: ['materialName', 'doi', 'level'], hidden: ['materialName', 'doi'] }, specs);
    expect(p.order).toEqual(['doi', 'level']);
    expect(p.hidden).toEqual(['doi']);
  });

  it('AC-POS-01.8: ô Cờ dữ liệu tối đa 2 dòng, phần thừa gom thành chip "+N" có title liệt kê', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain('export const FLAG_MAX_LINES = 2');
    expect(ui).toContain('offsetTop');
    expect(ui).toContain('data-testid="flag-more"');
    expect(ui).toContain('title={hidden.join(');
    expect(ui).toMatch(/whitespace-nowrap rounded-chip px-1.5 py-0 text-xs \$\{flagChipClass/);
  });

  it('AC-POS-01.9, AC-POS-01.11: Khóa gộp trong ô SOH (dòng dưới), không còn cột riêng; > 0 chữ đậm màu cảnh báo, = 0 ẩn dòng dưới', () => {
    const pos = read('position/PositionPage.tsx');
    expect(pos).not.toMatch(/key: 'blockedKg'/);
    expect(pos).toMatch(/key: 'sohKg',[\s\S]{0,300}altSorts: \[\s*\{ sortKey: 'blockedKg'[\s\S]{0,120}sortKey: 'availableKg'/);
    expect(pos).toContain('<SohCell soh={r.sohKg} blocked={r.blockedKg} available={r.availableKg}');
    expect(pos, 'Khả dụng không còn cột riêng (AC-POS-01.48)').not.toMatch(/key: 'availableKg'/);
    const keys = [...pos.matchAll(/^ {4,6}(?:\{ )?key: '(\w+)'/gm)].map((m) => m[1]);
    // AC-POS-01.39: thứ tự của FE; Mức · Cờ chuyển xuống cuối.
    expect(keys).toEqual(['materialCode', 'sohKg', 'prevMonthUsageKg', 'mtdUsageKg', 'forecastMonthKg', 'dailyKg', 'doi', 'inTransitKg', 'delivery7dKg', 'poPendingKg', 'coverDoi', 'orderByDate', 'level']);
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain('const showChips = blocked !== null && blocked > 0;');
    expect(ui).toContain('value > 0 ? <strong className="font-bold text-danger">');
    const detail = read('position/PositionDetailBody.tsx');
    expect(detail).toContain('<BlockedKg value={p.blockedKg} />');
    expect(detail).toContain('<BlockedKg value={b.blockedKg} />');
  });

  it('AC-POS-01.17: cột tham khảo mới của Vị thế: 3 cột bảo vệ/mốc ngày hiện mặc định (minor), 3 cột tiêu hao/dự báo tắt mặc định (defaultHidden), đều sắp xếp được', () => {
    const pos = read('position/PositionPage.tsx');
    // AC-POS-01.55: Ngày được bảo vệ, Đặt muộn nhất thuộc bộ Gọn (không minor, không defaultHidden).
    expect(pos.slice(pos.indexOf("key: 'orderByDate'"), pos.indexOf("key: 'level'")), 'orderByDate không minor').not.toMatch(/minor|defaultHidden/);
    expect(pos, 'coverDoi').not.toMatch(/key: 'coverDoi'[^\n]*(minor|defaultHidden)/);
    // AC-POS-01.124 (22/12/2026): cột Dự báo giữ mã forecastMonthKg nhưng khóa sắp xếp chính là nhu cầu đang dùng.
    for (const key of ['prevMonthUsageKg', 'mtdUsageKg', 'forecastMonthKg']) {
      expect(pos, key).toMatch(new RegExp(`key: '${key}',[\\s\\S]{0,500}sortKey: '${key === 'forecastMonthKg' ? 'demandMonthKg' : key}'[\\s\\S]{0,500}defaultHidden: true`));
    }
    const msg = read('i18n/messages/position.ts');
    for (const label of ["cover: 'Ngày được bảo vệ'", "needBy: 'Cần hàng về trước'", "orderBy: 'Đặt muộn nhất'", "prevMonth: 'Tiêu hao tháng trước (kg)'", "mtd: 'Tiêu hao MTD (kg)'", "forecast: 'Dự báo tháng (kg)'", "cover: 'Days covered'", "needBy: 'Needed by'", "forecast: 'Monthly forecast (kg)'"]) {
      expect(msg).toContain(label);
    }
  });

  it('AC-POS-01.18, AC-POS-01.19: Ngưỡng % và Lịch giao 7N tắt mặc định, sắp xếp được, rỗng hiện "—", nhãn VI/EN', () => {
    const pos = read('position/PositionPage.tsx');
    // Ngưỡng % vẫn tắt mặc định; Lịch giao 7N nay thuộc bộ Gọn (AC-POS-01.47) nên hiện mặc định.
    expect(pos).toMatch(/key: 'forecastMonthKg',[\s\S]{0,400}altSorts: \[\{ sortKey: 'usageProgressPct'/);
    expect(pos).toMatch(/key: 'delivery7dKg',[\s\S]{0,200}sortKey: 'delivery7dKg'/); // AC-POS-01.76: khai báo cột nhiều dòng
    expect(pos).not.toMatch(/key: 'delivery7dKg',[^}]*defaultHidden/);
    expect(pos).toContain('r.usageProgressPct === null ? t.position.dash');
    const msg = read('i18n/messages/position.ts');
    for (const label of ["progress: 'Ngưỡng %'", "delivery7d: 'Lịch giao 7N (kg)'", "progress: 'Usage %'", "delivery7d: '7-day deliveries (kg)'"]) expect(msg).toContain(label);
  });

  it('AC-POS-01.6: chỉ bảng bật columnsId mới có nút "Cột"; bảng khác giữ nguyên, không đọc/ghi localStorage', () => {
    const table = read('ui/DataTable.tsx');
    expect(table).toContain('{props.columnsId && !props.toolbarCard && <ColumnPicker');
    expect(table).toContain('useColumnPrefs(props.columnsId, props.columns)');
    const hook = read('ui/columns/useColumnPrefs.ts');
    expect(hook, 'không có tableId thì trả đủ cột đúng thứ tự khai báo').toContain('tableId ? applyPrefs(columns, prefs) : [...columns]');
    expect(hook).toContain('if (key) writePrefs(');
    const users = listFiles(clientSrc).filter((f) => read(path.relative(clientSrc, f)).includes('columnsId') && !/ui[\\/](columns|DataTable)/.test(f));
    expect(users.map(rel).sort()).toEqual(['src/blocks/BlocksPage.tsx', 'src/position/PositionPage.tsx', 'src/purchase-requests/NeedListTab.tsx', 'src/purchase-requests/SuggestionsTab.tsx', 'src/reports/ForecastChangesTab.tsx', 'src/reports/MaterialConsumptionTab.tsx', 'src/reports/SupplierReceiptsTab.tsx', 'src/reports/inbound/InboundScheduleTab.tsx', 'src/reports/po/PoTrackingTab.tsx', 'src/transfers/TransferListPage.tsx', 'src/transfers/TransferRequestsTab.tsx']);
  });

  it('AC-POS-01.6: bộ chọn cột có aria đầy đủ, kéo-thả HTML5 thuần, nút ↑ ↓ cho bàn phím, Esc đóng, tấm sát đáy ở màn hẹp, không thêm thư viện', () => {
    const picker = read('ui/columns/ColumnPicker.tsx');
    for (const needle of ['aria-haspopup="dialog"', 'aria-expanded={open}', 'role="dialog"', 'aria-label={c.moveUp(', 'aria-label={c.moveDown(', 'aria-pressed=', 'aria-live="polite"', 'draggable', 'onDragStart', 'onDrop', "e.key === 'Escape'", 'max-sm:fixed']) {
      expect(picker, needle).toContain(needle);
    }
    expect(picker, 'thư viện kéo-thả không được thêm').not.toMatch(/from '(react-dnd|@dnd-kit|react-beautiful-dnd|sortablejs)/);
    const deps = JSON.parse(readFileSync(path.resolve(clientSrc, '../package.json'), 'utf8')).dependencies as Record<string, string>;
    // xlsx: bản đã duyệt, chỉ nạp khi xuất Excel (US-DEL-01, PR xuất Excel 14/11/2026); recharts + react-is: danh sách công nghệ dòng 23 (F10, M15 bước B1), chỉ ở trang Báo cáo.
    expect(Object.keys(deps).sort()).toEqual(['lucide-react', 'react', 'react-dom', 'react-is', 'react-router-dom', 'recharts', 'xlsx']);
    expect(deps.recharts).toBe('3.10.1'); // ghim đúng bản đã xin duyệt
  });

  it('AC-POS-01.12: vùng nội dung chính giãn hết bề ngang cạnh thanh bên, bảng không bị bọc giới hạn; trang chữ giữ giới hạn đọc cục bộ', () => {
    const main = /<main className="([^"]*)"/.exec(read('layout/AppLayout.tsx'))?.[1] ?? '';
    expect(main).toContain('min-w-0');
    expect(main).toContain('flex-1');
    expect(main).toContain('lg:px-6');
    expect(main, 'không còn khối căn giữa giới hạn bề ngang').not.toMatch(/max-w-|mx-auto/);
    expect(read('layout/RouteGuards.tsx')).toContain('flex max-w-3xl flex-col gap-4');
    expect(read('home/HomePage.tsx')).toContain('flex max-w-xl flex-col gap-4');
    expect(read('ui/DataTable.tsx'), 'khối cuộn ngang của DataTable không có max-w').toContain('<StickyTableFrame fill className="rounded-card border border-line bg-surface shadow-card">');
  });

  it('AC-POS-01.13: thanh lọc nằm trong một thẻ FilterCard (ô tìm co giãn, wrap, xếp dọc ở màn hẹp); Vị thế và Đề nghị mua bật, bảng khác giữ hàng trần', () => {
    const card = read('ui/FilterCard.tsx');
    expect(card).toContain('sm:flex-row sm:flex-wrap');
    expect(card).toContain('flex-col');
    const table = read('ui/DataTable.tsx');
    expect(table).toContain('toolbarCard?: boolean');
    expect(table).toContain('<FilterCard search={searchBox}');
    expect(table).toContain('<div className="flex flex-wrap items-end gap-2">{toolbar}</div>');
    expect(table).toContain("props.toolbarCard ? 'min-w-40' : 'min-w-48'");
    expect(table, 'nút Cột của bảng toolbarCard nằm ở thanh dưới, panel mở lên').toContain('{props.columnsId && props.toolbarCard && <ColumnPicker {...pickerProps} />}');
    expect(read('ui/columns/ColumnPicker.tsx')).toContain("'bottom-full mb-1'");
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('toolbarCard');
    expect(page, 'bộ lọc Mức, Cờ vẫn còn (Mức chọn nhiều, AC-POS-01.72)').toContain("onChange={(next) => setUrlFilter('level', next.join(','))}");
    expect(page).toContain("setFilter('flag', e.target.value)");
    const users = listFiles(clientSrc).filter((f) => /.tsx$/.test(f) && readFileSync(f, 'utf8').includes('toolbarCard')).map(rel);
    expect(users.sort(), 'Vị thế, Đề nghị mua (AC-SUP-07.7), Tồn bị khóa, Điều chuyển bật thanh lọc dạng thẻ').toEqual(['src/blocks/BlocksPage.tsx', 'src/position/PositionPage.tsx', 'src/purchase-requests/NeedListTab.tsx', 'src/purchase-requests/RequestListTab.tsx', 'src/purchase-requests/SuggestionsTab.tsx', 'src/reports/ForecastChangesTab.tsx', 'src/reports/MaterialConsumptionTab.tsx', 'src/reports/SupplierReceiptsTab.tsx', 'src/reports/inbound/InboundScheduleTab.tsx', 'src/reports/po/PoTrackingTab.tsx', 'src/transfers/TransferListPage.tsx', 'src/transfers/TransferRequestsTab.tsx', 'src/ui/DataTable.tsx', 'src/ui/FilterCard.tsx']);
  });

  it('AC-POS-01.14 (sửa bởi AC-POS-01.72, .73): dải thẻ mức — 5 thẻ theo thứ tự mức, aria-pressed, số lấy từ API (không tính lại), thẻ Nhịp chuẩn không nhấp', async () => {
    const { LEVELS, toggleLevel } = await load<{ LEVELS: readonly string[]; toggleLevel: (cur: readonly string[], level: string) => string[] }>('ui/levelStyle.ts');
    expect(LEVELS).toEqual(['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND']);
    expect(toggleLevel([], 'CRITICAL'), 'bấm thẻ khi chưa lọc → lọc mức đó').toEqual(['CRITICAL']);
    expect(toggleLevel(['CRITICAL'], 'WARNING'), 'bấm thẻ khác → thêm mức (chủ dự án duyệt 28/11/2026, trước là đổi mức)').toEqual(['CRITICAL', 'WARNING']);
    expect(toggleLevel(['WARNING'], 'WARNING'), 'bấm lại → bỏ mức đó').toEqual([]);
    const strip = read('ui/LevelStrip.tsx');
    expect(strip).toContain('aria-pressed={pressed}');
    expect(strip).toContain('mode.onChange(toggleLevel(mode.active, level))'); // 03/12/2026: dải dùng chung, hành vi theo prop
    expect(strip).toContain('LEVEL_TILE[level]');
    expect(strip).toContain('grid-cols-2');
    expect(strip, 'StripStat là div, không phải nút').toMatch(/<div data-strip-stat/);
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('getDashboardSummary(summaryQuery');
    expect(page).toContain('counts={summary?.byLevel ?? null}');
    expect(page).toContain("onChange={(next) => setUrlFilter('level', next.join(','))}");
    expect(page).toContain('active={levels}');
    expect(page, 'số thẻ không đếm lại từ các dòng của bảng').not.toMatch(/rows\.filter\(|rows\.reduce\(/);
    const vi = read('i18n/messages/position.ts');
    expect(vi.match(/levelStrip: \{/g)?.length, 'có chữ cho cả vi và en').toBe(2);
  });

  it('AC-POS-01.15: dưới 640px khối lọc thu gọn được (Tìm kiếm + nút "Bộ lọc (n)", aria-expanded/aria-controls, mặc định đóng); từ 640px mở sẵn một hàng', async () => {
    const card = read('ui/FilterCard.tsx');
    expect(card).toContain('useState(false)');
    expect(card).toContain('aria-expanded={open}');
    expect(card).toContain('aria-controls={panelId}');
    expect(card, 'nút chỉ có ở màn hẹp').toContain('sm:hidden');
    expect(card, 'từ sm các ô lọc luôn hiện, bất kể trạng thái mở').toContain("${open ? 'flex flex-col gap-2' : 'hidden'} sm:contents");
    expect(read('ui/DataTable.tsx')).toContain('t.common.table.filters(fmt.int(props.activeFilterCount ?? 0))');
    expect(read('position/PositionPage.tsx')).toContain("activeFilterCount={countActiveFilters(filters, ['snapshotDate'])}");
    const { countActiveFilters } = await load<{ countActiveFilters: (f: object, ignore?: readonly string[]) => number }>('ui/filterCount.ts');
    const none = { snapshotDate: '', factoryId: '', category: '', materialGroup: '', level: '', flag: '' };
    expect(countActiveFilters(none, ['snapshotDate'])).toBe(0);
    expect(countActiveFilters({ ...none, level: 'CRITICAL', factoryId: '2' }, ['snapshotDate'])).toBe(2);
    expect(countActiveFilters({ ...none, snapshotDate: '2026-10-28' }, ['snapshotDate']), 'ngày chốt không tính').toBe(0);
    expect(countActiveFilters({ ...none, snapshotDate: '2026-10-28' })).toBe(1);
    expect(read('ui/LevelStrip.tsx'), 'nhãn thẻ khóa không bị cắt (…)').not.toMatch(/truncate/);
    expect(read('i18n/messages/common.ts').match(/filters: \(n: string\)/g)?.length, 'có chữ vi và en').toBe(2);
  });

  it('AC-ALL-06.26: Tồn bị khóa và Điều chuyển dùng thanh lọc thẻ, bộ chọn cột, ô NL gộp, dòng không xuống dòng thừa', () => {
    const cell = read('ui/MaterialCell.tsx');
    expect(cell, 'tên NL một dòng + tooltip đủ tên').toContain('line-clamp-1');
    expect(cell).toContain('title={name}');
    const blocks = read('blocks/BlocksPage.tsx');
    expect(blocks).toContain('toolbarCard');
    expect(blocks).toContain('columnsId="blocks"');
    expect(blocks).toContain('<MaterialCell');
    expect(blocks, 'giữ đủ khóa sắp xếp cũ trong ô gộp').toContain("sortKey: 'materialName'");
    expect(blocks).toContain("sortKey: 'factoryCode'");
    expect(blocks, 'hành động Mở khóa giữ nguyên').toContain('setReleasing(r)');
    expect(blocks).toContain("activeFilterCount={countActiveFilters({ factoryId, status: statusFilterForCount(status) })}");
    const list = read('transfers/TransferListPage.tsx');
    expect(list).toContain('toolbarCard');
    expect(list).toContain('columnsId="transfers"');
    expect(list).toContain('<MaterialCell');
    expect(list, 'ô "Chỉ đang đi đường": bỏ tick (false) không đếm, tick thì đếm 1 (AC-LOC-04.5)').toContain("inTransitOnly: filters.inTransitOnly ? 'true' : ''");
    for (const k of ['transferNumber', 'materialCode', 'fromFactoryCode', 'toFactoryCode', 'shippedDate', 'receivedDate', 'shippedQtyKg', 'receivedQtyKg']) expect(list, k).toContain("sortKey: '" + k + "'");
    expect(read('transfers/TransferDetailPage.tsx')).toContain('<MaterialCell');
    for (const f of ['i18n/messages/blocks.ts', 'i18n/messages/transfers.ts']) expect(read(f).match(/route:|materialNameShort:/g)?.length, f + ' có chữ vi và en').toBeGreaterThanOrEqual(2);
  });

  it('AC-LOC-04.5: tab Danh sách TO mở ra tick sẵn "Chỉ đang đi đường"; mở kèm từ khóa trên URL thì không tick; tick vẫn đếm là 1 bộ lọc', async () => {
    const { defaultInTransitOnly } = await load<{ defaultInTransitOnly: (s: string) => boolean }>('transfers/transferRequestLogic.ts');
    expect(defaultInTransitOnly(''), 'mở bình thường → tick').toBe(true);
    expect(defaultInTransitOnly('   '), 'chỉ khoảng trắng coi như không có từ khóa').toBe(true);
    expect(defaultInTransitOnly('2300138'), 'từ "Xem tất cả TO" ở chi tiết cặp → không tick').toBe(false);
    expect(defaultInTransitOnly('HQ/TO/00096624'), 'tìm số TO → không tick').toBe(false);
    const list = read('transfers/TransferListPage.tsx');
    expect(list, 'bộ lọc khởi tạo lấy ô đi đường từ từ khóa URL').toContain('useState<Filters>(() => ({ ...NO_FILTERS, inTransitOnly: defaultInTransitOnly(initialSearch) }))');
    expect(list, 'tab dựng lại khi từ khóa URL đổi nên giá trị khởi tạo luôn đúng').toContain('<TransferOrdersTab key={urlSearch} initialSearch={urlSearch} />');
    const { countActiveFilters } = await load<{ countActiveFilters: (f: object) => number }>('ui/filterCount.ts');
    const none = { status: '', fromFactoryId: '', toFactoryId: '', shippedFrom: '', shippedTo: '' };
    expect(countActiveFilters({ ...none, inTransitOnly: 'true' }), 'mặc định tick → "Bộ lọc (1)", màn hẹp vẫn biết danh sách đang bị giới hạn').toBe(1);
    expect(countActiveFilters({ ...none, inTransitOnly: '' }), 'bỏ tick → 0').toBe(0);
    expect(list, 'bảng rỗng khi đang tick báo "không khớp bộ lọc", không báo chưa nạp dữ liệu').toContain("Object.values(filters).some((v) => v !== '' && v !== false)");
  });

  it('AC-SUP-06.8: Kế hoạch giao dùng FilterCard (tuần luôn hiện, nút hành động luôn hiện, lọc gập ở màn hẹp), ô NL hiện đủ tên (2 dòng + tooltip), hành vi Q-062 giữ nguyên', () => {
    const card = read('ui/FilterCard.tsx');
    expect(card, 'nút hành động nằm ngoài khối gập, luôn hiện').toContain('{actions && <div className="flex flex-wrap items-end gap-2 sm:ml-auto">{actions}</div>}');
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    // AC-DEL-03.31 (03/12/2026): từ 640px trang có thanh một hàng riêng; điện thoại vẫn là FilterCard.
    const toolbar = read('delivery-plans/PlanToolbar.tsx');
    expect(toolbar).toContain('<FilterCard');
    expect(page).toContain('className="z-30 md:sticky md:top-(--sticky-top)"');
    expect(toolbar, 'đếm lọc gồm nhà máy, NL, NCC, trạng thái giao (AC-DEL-03.28), tìm').toContain('countActiveFilters({ ...filters, search: p.search })');
    expect(page, 'tên NL hai dòng, tooltip mã + tên').toContain('line-clamp-2');
    expect(page).toContain('title={`${line.materialCode} — ${line.materialName}`}');
    expect(page, 'tên NL không còn bị truncate một dòng').not.toMatch(/truncate`} title={line.materialName}/);
    expect(page, 'lọc NCC và tìm vẫn chỉ ẩn dòng, Lưu gửi cả nháp (Q-062)').toContain('buildSaveLines(draft)');
  });

  it('AC-SUP-07.7: Đề nghị mua dùng khung mới — thẻ lọc gọn + "Bộ lọc (n)", bảng không khung bọc, cột gộp ô, cột phụ ẩn mặc định, nhãn VI/EN', () => {
    const tabs: Record<string, string> = {
      'SuggestionsTab.tsx': 'factoryId, level, snapshotDate',
      'NeedListTab.tsx': 'status, factoryId',
      'RequestListTab.tsx': 'status, factoryId, dateFrom, dateTo',
    };
    for (const [f, keys] of Object.entries(tabs)) {
      const src = read('purchase-requests/' + f);
      expect(src, f + ' bật thẻ lọc').toContain('toolbarCard');
      expect(src, f + ' đếm bộ lọc bằng countActiveFilters, tìm kiếm không tính').toContain("activeFilterCount={countActiveFilters({ search: query.search.trim(), " + keys + " }, ['search'])}");
      expect(src, f + ' bỏ khung CARD bọc ngoài bảng').not.toContain('${CARD}');
    }
    const sug = read('purchase-requests/SuggestionsTab.tsx');
    for (const k of ['doi', 'dailyKg', 'poPendingKg', 'sentKg']) {
      expect(sug, 'cột phụ ' + k + ' ẩn mặc định (hiện lại qua bộ chọn cột)').toMatch(new RegExp("key: '" + k + "'[^\r\n]*defaultHidden: true"));
    }
    expect(sug, 'số ngày bao phủ nằm dòng nhỏ dưới lượng BR-25, không tính lại ở UI').toContain('sg.col.coverCell(r.coverDays)');
    const needs = read('purchase-requests/NeedListTab.tsx');
    expect(needs, 'Danh sách cần mua gộp nhà máy + mã + tên vào một ô').toContain('<MaterialCell');
    expect(needs).toContain('columnsId="purchase-needs"');
    expect(needs).not.toContain("key: 'materialName'");
    const msg = read('i18n/messages/purchaseRequests.ts');
    expect(msg.split('coverCell: (days: number)').length - 1, 'coverCell có vi và en').toBe(2);
    expect(read('ui/DataTable.tsx'), 'khối cuộn ngang giữ nguyên').toContain('<StickyTableFrame fill className="rounded-card border border-line bg-surface shadow-card">');
  });
});

describe('Panel chi tiết ở Đề nghị mua (AC-SUP-07.8, .9, .10)', () => {
  const tabs = ['SuggestionsTab.tsx', 'RequestListTab.tsx', 'NeedListTab.tsx'];

  it('AC-SUP-07.8: bấm dòng mở Drawer ở cả ba tab, dòng đang mở được tô, dữ liệu lấy từ dòng bảng', () => {
    for (const f of tabs) {
      const src = read('purchase-requests/' + f);
      expect(src, f).toContain('onRowClick={(r: ');
      expect(src, f).toContain('setDetail(r)');
      expect(src, f).toContain('selectedKey=');
      expect(src, f + ' dùng chung Drawer của Vị thế').toContain("import { Drawer } from '../ui/Drawer';");
      expect(src, f).toContain('{detail && (');
    }
    // bấm ô chọn, ô nhập lượng/NCC/ngày, nút, liên kết không mở dòng: DataTable bỏ qua phần tử tương tác
    const table = read('ui/DataTable.tsx');
    expect(table).toContain("const INTERACTIVE = 'a,button,input,select,textarea,label,summary';");
    expect(table).toContain('if (!(e.target as HTMLElement).closest(INTERACTIVE)) onRowClick(row);');
    // ô chọn nằm trong <label>, ô lượng/NCC/ngày là input/select
    const sug = read('purchase-requests/SuggestionsTab.tsx');
    expect(sug).toContain('<label className="flex size-6');
    expect(sug).toContain('<PairLink row={detail} />');
    expect(sug).toContain('<SuggestionDetail row={detail} />');
  });

  it('AC-SUP-07.8: panel Gợi ý chỉ gọi GET /position/detail sẵn có, không endpoint mới, không tính lại công thức (G3)', () => {
    const p = read('purchase-requests/DetailPanels.tsx');
    expect(p).toContain('getPositionDetail(');
    expect(p).not.toMatch(/fetch\(|apiRequest\(|apiGet\(|\/ ?30|\* ?30/);
    expect(p).toContain('/position/detail?factoryId=');
    for (const k of ['availableKg', 'orderByDate', 'matchedPoNumber', 'shortageKg']) expect(p, k).toContain(k);
  });

  it('AC-SUP-07.9: panel đóng bằng Esc, × hoặc nền mờ và trả focus về đúng dòng; trạng thái bảng (lọc, trang, chọn) nằm ở tab nên giữ nguyên', () => {
    const d = read('ui/Drawer.tsx');
    expect(d).toContain('isCloseKey(e.key)');
    expect(d).toContain('onClick={onClose}');
    for (const f of tabs) {
      const src = read('purchase-requests/' + f);
      expect(src, f).toContain('restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key=');
      expect(src, f).toContain('onClose={() => setDetail(null)}');
      expect(src, f).toContain('size="md"');
    }
    // mở/đóng panel chỉ đổi state `detail`, không đụng bộ chọn/lọc/trang
    const sug = read('purchase-requests/SuggestionsTab.tsx');
    expect(sug.match(/setDetail\([^)]*\)/g)?.length).toBeGreaterThan(0);
    expect(sug).not.toMatch(/setDetail\([^\n]*(setSelected|setQuery)/);
  });

  // Sửa 30/11/2026, UI-4 (chủ dự án duyệt): chip trạng thái trong panel thay nút "Đổi trạng thái" ở chân panel.
  it('AC-SUP-07.10: chip trạng thái trong panel chỉ bấm được khi có quyền và đúng trạng thái, dùng lại hộp thoại của bảng', () => {
    const list = read('purchase-requests/RequestListTab.tsx');
    expect(list).toContain('canChangeRequest(canStatus, detail.requestStatus) ? () => setChanging(detail) : undefined');
    const needs = read('purchase-requests/NeedListTab.tsx');
    expect(needs).toContain('canChangeNeed(canEdit, detail.needStatus) ? () => setChanging(detail) : undefined');
    for (const src of [list, needs]) expect(src).not.toMatch(/footer=|changeStatus\}/);
    // đổi xong thì đóng panel (số cũ) và tải lại bảng; hộp thoại vẽ sau Drawer nên nằm trên và nhận Esc trước (modalStack)
    for (const [name, src] of [['Đề nghị', list], ['Cần mua', needs]] as const) {
      expect(src, name).toContain('setDetail(null); //');
      expect(src, name).toContain('setReloadKey((k) => k + 1)');
      expect(src.indexOf('<Drawer'), name + ': hộp thoại sau Drawer').toBeLessThan(src.indexOf('{changing && ('));
    }
    // tab Gợi ý không có nút đổi trạng thái; không có đổi trạng thái hàng loạt (G6)
    expect(read('purchase-requests/SuggestionsTab.tsx')).not.toContain('setChanging');
    for (const f of tabs) expect(read('purchase-requests/' + f), f).not.toMatch(/bulk|hàng loạt|changeStatusMany/i);
  });

  it('AC-SUP-07.9: chữ panel có VI và EN, màu chỉ qua token, vùng bấm ≥ 40px', () => {
    const msg = read('i18n/messages/purchaseRequests.ts');
    for (const k of ['suggestionTitle:', 'requestTitle:', 'needTitle:', 'openPair:', 'available:', 'stockout:', 'orderBy:', 'extraError:']) {
      expect(msg.split(k).length - 1, k + ' có vi và en').toBe(2);
    }
    expect(rawCount(read('purchase-requests/DetailPanels.tsx'))).toBe(0);
    const d = read('ui/Drawer.tsx');
    expect(d).toContain('size-10'); // nút × 40×40
    expect(d).toContain('sm:max-w-xl'); // dưới 640px tràn chiều ngang
  });
});
