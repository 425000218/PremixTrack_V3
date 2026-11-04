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

describe('lớp màu thô (AC-ALL-06.4)', () => {
  it('AC-ALL-06.4: tự kiểm bộ lọc, bắt lớp thô (kể cả tiền tố biến thể, độ trong) và bỏ qua tên vai trò', () => {
    expect(rawCount('className="bg-slate-100 dark:text-sky-400 hover:bg-red-600/40 text-white border-black"')).toBe(5);
    expect(rawCount('className="bg-primary text-fg border-line hover:bg-primary-tint text-danger-soft-fg bg-level-none"')).toBe(0);
    expect(rawCount('// bg-slate-100 trong chú thích\nconst a = "text-fg"; /* text-white */')).toBe(0);
  });

  // Danh sách miễn trừ: số lớp màu thô ĐO sau M3 (04/11/2026); M4a (nhóm vị thế, kèm blocks và transfers) đã về 0 và bị xóa khỏi danh sách, còn khối M4b.
  // Test đòi khớp ĐÚNG số hiện có: dọn trang xong phải giảm danh sách (chỉ giảm, về 0 ở cuối M4, rồi xóa khối).
  type Exempt = Record<string, number>;
  const EXEMPT: { block: string; reason: string; files: Exempt }[] = [
    {
      block: 'M4b trang nhóm quản trị và phần còn lại (catalog, imports, users, roles, audit, App, RouteGuards)',
      reason: 'Trang dọn ở M4b (feat/b28-ui-trang-quan-tri); M4b cũng xóa ghi đè thang sky/slate ở brand.css; 321 lớp đo sau M3, còn 270 sau khi M4a chuyển blocks và transfers',
      files: {
        'src/App.tsx': 2,
        'src/audit/AuditDetail.tsx': 21,
        'src/audit/AuditPage.tsx': 15,
        'src/catalog/CatalogDialogs.tsx': 18,
        'src/catalog/CatalogPage.tsx': 23,
        'src/catalog/ConfigTab.tsx': 7,
        'src/catalog/ThresholdsTab.tsx': 5,
        'src/imports/DailySetTab.tsx': 34,
        'src/imports/ForecastTab.tsx': 24,
        'src/imports/HistoryTab.tsx': 4,
        'src/imports/ImportPage.tsx': 11,
        'src/imports/importUi.tsx': 5,
        'src/imports/MasterDataTab.tsx': 26,
        'src/layout/RouteGuards.tsx': 4,
        'src/roles/RoleDialogs.tsx': 12,
        'src/roles/RolesPage.tsx': 32,
        'src/users/UserDialogs.tsx': 13,
        'src/users/UsersPage.tsx': 16,
      },
    },
  ];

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
    expect(s.CARD).not.toMatch(/shadow|rounded-(?:lg|xl|2xl|3xl|full)/);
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
    expect(table).toContain('bg-primary-tint text-primary');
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

  it('AC-ALL-06.14: Dialog có nút đóng × (aria-label t.common.close, ≥ 40px dưới 768px), khóa cuộn có gỡ trong cleanup, KHÔNG đóng khi bấm lớp phủ', () => {
    const dialog = read('ui/Dialog.tsx');
    expect(dialog).toContain('aria-label={t.common.close}');
    expect(dialog).toContain('max-md:size-10');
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
    expect(login).toContain('<Field label={t.auth.login.password} error={error} noteId={LOGIN_ERROR_ID}>');
    expect(login).not.toMatch(/shadow|bg-white|text-white/);
  });

  it('AC-ALL-06.10: ô Không nhu cầu có viền line-strong (nền xám nhạt gần trùng nền trang)', async () => {
    const m = await load<{ LEVEL_STYLE: Record<string, string> }>('ui/levelStyle.ts');
    expect(m.LEVEL_STYLE.NO_DEMAND).toContain('border-line-strong');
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

  it('AC-ALL-06.10: đủ đúng năm mức, mỗi mức một cặp nền/chữ theo vai level-* (không màu thô, không màu ngữ nghĩa)', async () => {
    const m = await load<Mod>('ui/levelStyle.ts');
    expect([...m.LEVELS]).toEqual(FIVE);
    for (const l of FIVE) {
      const cls = m.LEVEL_STYLE[l];
      expect(cls, l).toMatch(/\bbg-level-/);
      expect(cls, l).toMatch(/\btext-level-[a-z]+-fg\b/);
      expect(rawCount(cls), l).toBe(0);
      expect(cls, l).not.toMatch(/(?:bg|text|border)-(?:danger|success|info)|(?:bg|text|border)-warning(?:-|)/);
      expect(m.LEVEL_SURFACE[l], l).toBe(`border ${cls}`);
    }
    expect(m.LEVEL_STYLE.OVERSTOCK).toContain('border-level-overstock-border'); // kiểu viền
    expect(new Set(FIVE.map((l) => m.LEVEL_STYLE[l])).size).toBe(5);
  });

  it('AC-ALL-06.10: mỗi mức có biểu tượng SVG riêng (hình khác nhau), không chỉ phân biệt bằng màu', async () => {
    const m = await load<Mod>('ui/levelStyle.ts');
    const shapes = FIVE.map((l) => m.LEVEL_ICON[l].join('|'));
    for (const l of FIVE) expect(m.LEVEL_ICON[l].length, l).toBeGreaterThan(0);
    expect(new Set(shapes).size).toBe(5);
  });

  it('AC-ALL-06.10: LevelBadge luôn vẽ biểu tượng aria-hidden VÀ nhãn chữ theo ngôn ngữ (t.position.level), bo 4px, không viên thuốc; vị thế và Bảng điều khiển dùng chung', () => {
    const badge = read('ui/LevelBadge.tsx');
    expect(badge).toContain('<LevelIcon level={level} />');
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
    expect(read('i18n/LanguageSwitch.tsx')).toContain('focus-visible:outline');
    expect(read('theme/ThemeToggle.tsx')).toContain('focus-visible:outline');
  });

  it('AC-ALL-07.14: /home dùng Card phẳng (không rounded-lg, không shadow) và SectionTitle cho mọi thẻ (tài khoản, trạng thái hệ thống)', () => {
    for (const f of ['home/HomePage.tsx', 'health/HealthCard.tsx']) {
      const src = strip(read(f));
      expect(src, f).toContain('<Card');
      expect(src, f).not.toMatch(/shadow|rounded-lg/);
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
      expect(text, `${f}: bo góc lớn / bóng`).not.toMatch(/\brounded-(?:lg|xl|2xl|3xl|full)\b|\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b|\bdrop-shadow|gradient/);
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

  it('AC-ALL-06.16: đầu trang dùng PageHeader (vạch xanh bên trái), mỗi thẻ chính dùng Card có SectionTitle', () => {
    const header = read('layout/PageHeader.tsx');
    expect(header).toContain('border-l-4 border-primary');
    expect(header).toContain('<h1');
    for (const f of ['dashboard/DashboardPage.tsx', 'position/PositionPage.tsx', 'blocks/BlocksPage.tsx', 'delivery-plans/DeliveryPlanPage.tsx', 'purchase-requests/PurchaseRequestsPage.tsx', 'transfers/TransferListPage.tsx', 'transfers/TransferDetailPage.tsx']) {
      expect(read(f), f).toContain('<PageHeader');
    }
    expect(read('dashboard/DashboardPage.tsx')).toMatch(/<Card title=\{d\.matrix\.title\} band/);
    expect(read('position/PositionDetailPage.tsx')).toMatch(/<Card title=\{title\} band/);
    expect(read('position/ProjectionSection.tsx')).toMatch(/<Card title=\{title\} band/);
    expect(read('position/DemandOverrideSection.tsx')).toMatch(/<Card title=\{dd\.title\} band/);
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toMatch(/<Card title=\{dp\.grid\.title\} band/);
    expect(read('transfers/TransferDetailPage.tsx')).toMatch(/<Card title=\{t\.transfers\.detail\.lines\} band/);
  });

  it('AC-ALL-06.17: ô tổng quan, ô bản đồ nhiệt và chú giải của Dashboard có biểu tượng riêng của mức (cùng bộ với LevelBadge), nối với màu bảng mapping đã duyệt', async () => {
    const dash = read('dashboard/DashboardPage.tsx');
    expect(dash).toContain("import { LevelIcon } from '../ui/LevelBadge'");
    expect(dash.match(/<LevelIcon level=\{/g)?.length, 'ô tổng quan, ô bản đồ nhiệt, chú giải').toBe(3);
    expect(dash).toContain('LEVEL_CLASS[level]'); // ô tổng quan
    expect(dash).toContain('LEVEL_CLASS[c.level]'); // ô bản đồ nhiệt
    expect(dash).toContain('LEVEL_CLASS[l]'); // chú giải
    expect(dash).not.toMatch(/opacity-80/);
    expect(read('position/positionUi.tsx')).toContain('export const LEVEL_CLASS: Record<AlertLevel, string> = LEVEL_SURFACE;');
    const { LEVELS, LEVEL_ICON, LEVEL_SURFACE } = await load<{ LEVELS: readonly string[]; LEVEL_ICON: Record<string, readonly string[]>; LEVEL_SURFACE: Record<string, string> }>('ui/levelStyle.ts');
    expect(LEVELS).toEqual(['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND']);
    expect(new Set(LEVELS.map((l) => LEVEL_ICON[l].join('|'))).size, 'năm hình khác nhau').toBe(5);
    expect(LEVEL_SURFACE.CRITICAL).toContain('bg-level-critical'); // đỏ thương hiệu đặc
    expect(LEVEL_SURFACE.WARNING).toContain('text-level-warning-fg'); // vàng, chữ #1E2A3F
    expect(LEVEL_SURFACE.BALANCED).toContain('bg-level-balanced'); // xanh đặc
    expect(LEVEL_SURFACE.OVERSTOCK).toContain('border-level-overstock-border'); // viền xanh
    expect(LEVEL_SURFACE.NO_DEMAND).toContain('bg-level-none'); // xám
  });

  it('AC-ALL-06.17: chip cờ vấn đề dùng vai warning, cờ chỉ để biết dùng vai info; chip "nháp" của lưới kế hoạch dùng vai nhấn highlight kèm highlight-fg', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain("'border border-info/40 bg-info-soft text-info-soft-fg'");
    expect(ui).toContain("'border border-warning/40 bg-warning-soft text-warning-soft-fg'");
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toMatch(/bg-highlight px-1\.5 py-0\.5 text-xs font-semibold text-highlight-fg/);
  });

  it('AC-ALL-07.15: tab, chip, ô bản đồ nhiệt, hộp chọn dòng đạt vùng chạm ≥ 40px ở màn dưới 768px; bảng cuộn ngang trong khung', () => {
    expect(read('purchase-requests/PurchaseRequestsPage.tsx')).toMatch(/role="tab"[\s\S]*max-md:min-h-10/);
    const dash = read('dashboard/DashboardPage.tsx');
    expect(dash.match(/max-md:min-h-10/g)?.length, 'chip cờ + ô bản đồ nhiệt').toBe(2);
    for (const f of ['purchase-requests/RequestListTab.tsx', 'purchase-requests/SuggestionsTab.tsx']) expect(read(f), f).toContain('max-md:size-10');
    expect(read('transfers/TransferListPage.tsx')).toContain('max-md:min-h-10');
    expect(read('ui/DataTable.tsx')).toContain('overflow-x-auto');
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('overflow-x-auto');
    for (const f of ['position/PositionDetailPage.tsx', 'transfers/TransferDetailPage.tsx']) expect(read(f), f).toMatch(/max-md:min-h-10/);
    // liên kết trong ô bảng: vùng chạm 40px bằng min-h-10 + lề âm để hàng bảng vẫn gọn
    for (const f of ['position/PositionPage.tsx', 'transfers/TransferListPage.tsx', 'position/PositionDetailPage.tsx']) expect(read(f), f).toContain('max-md:-my-2.5 max-md:min-h-10');
  });

  it('AC-ALL-06.14: thanh tiêu đề của Dialog dính ở mép trên (sticky) để nút × luôn thấy; LoginPage gắn aria-invalid cho ô tên đăng nhập khi trống', () => {
    expect(read('ui/Dialog.tsx')).toMatch(/sticky top-0 z-10[^"]*bg-primary-soft/);
    const login = read('auth/LoginPage.tsx');
    expect(login).toContain('missingUsername');
    expect(login).toMatch(/aria-describedby=\{missingUsername \? LOGIN_ERROR_ID : undefined\}/);
    expect(login).toMatch(/<Field label=\{t\.auth\.login\.password\} error=\{error\} noteId=\{LOGIN_ERROR_ID\}>/);
    expect(read('ui/Field.tsx')).toContain('fixedNoteId ?? `${id}-note`');
    expect(login).toMatch(/aria-invalid=\{missingUsername \? true : undefined\}/);
  });
});
