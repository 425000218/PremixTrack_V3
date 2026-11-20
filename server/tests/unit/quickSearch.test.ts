// Tìm nhanh màn hình Ctrl K (US-LAY-07, M13): danh sách theo quyền, khớp VI + EN không dấu, bàn phím, không kho trình duyệt.
// client/src/layout/quickSearchLogic.ts là hàm thuần nên chạy được ở đây (như uiShellMenu.test.ts).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Item {
  to: string;
  label: string;
  permission: string | null;
  group: string;
  icon: string;
}
interface Entry extends Item {
  haystack: string;
}
const layoutDir = path.resolve(__dirname, '../../../client/src/layout');
const load = (f: string) => import(/* @vite-ignore */ pathToFileURL(path.join(layoutDir, f)).href);
const qs = (await load('quickSearchLogic.ts')) as {
  buildQuickEntries(items: Item[], vi: unknown, en: unknown): Entry[];
  filterQuickEntries(e: Entry[], q: string): Entry[];
  foldText(s: string): string;
  isQuickSearchKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean;
  stepActive(a: number, s: 1 | -1, n: number): number;
};
const { MENU, visibleMenu } = (await load('menu.ts')) as { MENU: Item[]; visibleMenu(i: Item[], can: (p: string) => boolean): Item[] };
const { MESSAGES } = (await import(/* @vite-ignore */ pathToFileURL(path.resolve(layoutDir, '../i18n/dictionary.ts')).href)) as { MESSAGES: { vi: unknown; en: unknown } };

const all = qs.buildQuickEntries(MENU, MESSAGES.vi, MESSAGES.en);
const names = (q: string) => qs.filterQuickEntries(all, q).map((e) => e.to);

describe('AC-LAY-07.3: chỉ liệt kê màn có quyền, cùng nguồn visibleMenu', () => {
  it('VIEWER (chỉ *.view đọc) không thấy màn quản trị', () => {
    const allowed = visibleMenu(MENU, (p) => ['dashboard.view', 'position.view', 'delivery-plan.view'].includes(p));
    const e = qs.buildQuickEntries(allowed, MESSAGES.vi, MESSAGES.en);
    const to = qs.filterQuickEntries(e, '').map((x) => x.to);
    expect(to).toContain('/delivery-plans');
    expect(to).not.toContain('/users');
    expect(to).not.toContain('/roles');
    expect(to).toContain('/home'); // mục không cần quyền
  });
  it('AC-LAY-02.9: "tai khoan" và "account" vẫn ra Tài khoản của tôi dù mục đã rời thanh bên', () => {
    expect(names('tai khoan')).toContain('/home'); // cũng ra /users ("Tài khoản")
    expect(names('account')).toContain('/home');
    expect(names('my account')).toEqual(['/home']);
  });
  it('không có mục Tài liệu API (trang ngoài, không thuộc MENU)', () => {
    expect(qs.filterQuickEntries(all, '').some((e) => e.to.startsWith('/api'))).toBe(false);
  });
});

describe('AC-LAY-07.4: khớp tên VI và EN, không phân biệt hoa thường và dấu', () => {
  it('ô trống: tất cả mục theo thứ tự menu', () => {
    expect(names('')).toEqual(MENU.map((m) => m.to));
    expect(names('   ')).toEqual(MENU.map((m) => m.to));
  });
  it('"giao" (VI) và "delivery" (EN) đều ra Kế hoạch giao, bất kể ngôn ngữ đang chọn', () => {
    expect(names('giao')).toContain('/delivery-plans');
    expect(names('delivery')).toContain('/delivery-plans');
    expect(names('DELIVERY PLANS')).toEqual(['/delivery-plans']);
  });
  it('"vi the" ra Vị thế; "đ" = "d"', () => {
    expect(names('vi the')).toEqual(['/position']);
    expect(names('Vị thế')).toEqual(['/position']);
    expect(qs.foldText('Điều chuyển')).toBe('dieu chuyen');
    expect(names('dieu chuyen')).toEqual(['/transfers']);
  });
  it('khớp theo tên nhóm; không kết quả thì rỗng', () => {
    expect(names('quan tri')).toEqual(expect.arrayContaining(['/users', '/roles', '/audit']));
    expect(names('administration')).toEqual(expect.arrayContaining(['/users']));
    expect(names('zzzz')).toEqual([]);
  });
});

describe('AC-LAY-07.2, .5: phím tắt và di chuyển mục đang chọn', () => {
  const key = (k: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...o });
  it('Ctrl K và ⌘K mở (không phân biệt hoa thường); K trơn hoặc Alt+Ctrl+K thì không', () => {
    expect(qs.isQuickSearchKey(key('k', { ctrlKey: true }))).toBe(true);
    expect(qs.isQuickSearchKey(key('K', { metaKey: true }))).toBe(true);
    expect(qs.isQuickSearchKey(key('k'))).toBe(false);
    expect(qs.isQuickSearchKey(key('k', { ctrlKey: true, altKey: true }))).toBe(false);
    expect(qs.isQuickSearchKey(key('j', { ctrlKey: true }))).toBe(false);
  });
  it('↓ ↑ không vượt đầu và cuối; danh sách rỗng → -1', () => {
    expect(qs.stepActive(0, -1, 5)).toBe(0);
    expect(qs.stepActive(4, 1, 5)).toBe(4);
    expect(qs.stepActive(1, 1, 5)).toBe(2);
    expect(qs.stepActive(0, 1, 0)).toBe(-1);
  });
});

describe('AC-LAY-07.8: không API, không kho trình duyệt; AC-LAY-07.7: màu qua token', () => {
  const files = ['quickSearchLogic.ts', 'QuickSearch.tsx'].filter((f) => existsSync(path.join(layoutDir, f)));
  it('có đủ hai file', () => expect(files).toEqual(['quickSearchLogic.ts', 'QuickSearch.tsx']));
  it('không gọi API, không localStorage/sessionStorage/cookie', () => {
    for (const f of files) {
      const s = readFileSync(path.join(layoutDir, f), 'utf8');
      expect(s, f).not.toMatch(/localStorage|sessionStorage|document\.cookie|apiGet|apiRequest|fetch\(/);
    }
  });
  it('không mã màu cố định (chỉ brand.css có)', () => {
    for (const f of files) expect(readFileSync(path.join(layoutDir, f), 'utf8'), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });
  it('AC-LAY-07.5: mẫu ARIA combobox đầy đủ', () => {
    const s = readFileSync(path.join(layoutDir, 'QuickSearch.tsx'), 'utf8');
    for (const a of ['role="combobox"', 'aria-expanded', 'aria-controls', 'aria-activedescendant', 'role="listbox"', 'role="option"', 'aria-selected', 'aria-live="polite"']) expect(s, a).toContain(a);
  });
});
