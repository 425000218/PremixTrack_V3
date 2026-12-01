// UI-9 (chủ dự án duyệt 01/12/2026): AC-ALL-07.18 (thanh lọc thẳng hàng), .19 (hàng đáy), .20 (gập nhóm thanh bên), .21 (bỏ vạch trái ghi chú).
// client/src/layout/sidebar/sidebarGroups.ts là hàm thuần nên nạp lúc chạy; phần giao diện kiểm tĩnh bằng đọc mã (CI server không cài thư viện client).
// Đo kích thước thật trên trình duyệt: xem mô tả PR và docs/playwright-mcp/ui9-*.png.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface Badge {
  key: string;
  count: number;
  text: string;
}
interface Mod {
  sidebarGroupsKey(userId: number | null): string;
  readCollapsedGroups(store: Store | null, userId: number | null): string[];
  writeCollapsedGroups(store: Store | null, userId: number | null, collapsed: readonly string[]): boolean;
  toggleGroup(collapsed: readonly string[], group: string): string[];
  isGroupOpen(group: string, collapsed: readonly string[], hasActiveItem: boolean): boolean;
  groupBadges(items: { to: string }[], counts: Record<string, number | null> | null): Badge[];
}
const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const m = (await import(pathToFileURL(path.join(clientSrc, 'layout/sidebar/sidebarGroups.ts')).href)) as Mod;
const css = read('index.css');
const sidebar = read('layout/Sidebar.tsx');

function fakeStore(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}
const throwing: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('AC-ALL-07.18: thanh lọc một hàng nhãn, một chiều cao điều khiển', () => {
  it('chiều cao điều khiển 2.5rem ở màn hẹp, 2.25rem (36px) từ 768px, dùng cho ô nhập, ô chọn, nút, thanh tab', () => {
    expect(css).toMatch(/\.filter-bar,\n\.table-footer \{\n {2}--control-h: 2\.5rem;/);
    expect(css).toMatch(/@media \(min-width: 768px\) \{\n {2}\.filter-bar,\n {2}\.table-footer \{\n {4}--control-h: 2\.25rem;/);
    expect(css).toContain(".filter-bar :is(input:not([type='checkbox'], [type='radio']), select, button:not([role])):not([role='dialog'] *) {\n  height: var(--control-h);");
    expect(css).toMatch(/\.filter-bar \[role='tablist'\] \{\n {4}height: var\(--control-h\);/);
  });

  it('nhãn cao đúng một dòng, không xuống dòng; thẻ lọc có khoảng trong để nhãn không đè viền và canh đáy', () => {
    expect(css).toMatch(/\.filter-bar label:not\(\.filter-check, \[role='dialog'\] \*\) \{[^}]*line-height: 1rem;\n {2}white-space: nowrap;/);
    const card = read('ui/FilterCard.tsx');
    expect(card).toContain('`filter-bar ${CARD} flex flex-col gap-2 p-2 sm:flex-row sm:flex-wrap sm:items-end');
  });

  it('mọi thanh lọc dùng chung mẫu: Kế hoạch giao và DataTable qua FilterCard; hai hàng chọn ở Báo cáo gắn cùng lớp', () => {
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('<FilterCard');
    expect(read('ui/DataTable.tsx')).toContain('<FilterCard search={searchBox}');
    expect(read('reports/po/PoTrackingTab.tsx')).toContain('className="filter-bar flex flex-wrap items-end');
    expect(read('reports/ForecastChangesTab.tsx')).toContain('className="filter-bar flex flex-wrap items-end');
    for (const f of ['reports/po/PoTrackingTab.tsx', 'reports/ForecastChangesTab.tsx']) expect(read(f).match(/filter-check/g), f).toHaveLength(2);
  });
});

describe('AC-ALL-07.19: thanh phân trang và chân thanh bên chung chiều cao, mép đáy, cỡ chữ', () => {
  it('thanh đáy bảng dùng .table-footer: cùng --control-h, chữ 0.75rem như text-xs của hai nút chân thanh bên', () => {
    expect(read('ui/DataTable.tsx')).toContain('className="table-footer flex shrink-0');
    expect(css).toMatch(/\.table-footer :is\(button, select\):not\(\[role='dialog'\] \*\) \{\n {2}height: var\(--control-h\);\n {2}font-size: 0\.75rem;/);
    for (const f of ['theme/ThemeToggle.tsx', 'i18n/LanguageSwitch.tsx']) {
      const t = read(f);
      expect(t, f).toContain('text-xs');
      expect(t, f).toContain('min-h-10');
      expect(t, f).toContain('md:min-h-9');
    }
  });

  it('trang có bảng: đáy <main> cách 0.5rem, bằng khoảng p-2 quanh hai nút chân thanh bên', () => {
    expect(css).toMatch(/main\[data-app-scroll\]:has\(\.table-fill\) \{\n {4}padding-bottom: 0\.5rem;/);
    expect(sidebar).toContain('border-t border-line p-2">\n          <UtilityCluster');
  });
});

describe('AC-ALL-07.20: gập/mở nhóm ở thanh bên', () => {
  it('khóa theo người dùng, cùng họ khóa thanh bên; ghi rồi đọc lại; hai người dùng không lẫn', () => {
    const s = fakeStore();
    expect(m.sidebarGroupsKey(7)).toBe('premixtrack_sidebar:u7:groups');
    expect(m.writeCollapsedGroups(s, 7, ['monitor', 'data'])).toBe(true);
    expect(m.readCollapsedGroups(s, 7)).toEqual(['monitor', 'data']);
    expect(m.readCollapsedGroups(s, 8)).toEqual([]);
    expect(Object.keys(s.data)).toEqual(['premixtrack_sidebar:u7:groups']);
  });

  it('kho không có, ném lỗi hoặc giá trị hỏng → mọi nhóm mở, không văng lỗi', () => {
    expect(m.readCollapsedGroups(null, 1)).toEqual([]);
    expect(m.readCollapsedGroups(throwing, 1)).toEqual([]);
    expect(m.writeCollapsedGroups(null, 1, ['data'])).toBe(false);
    expect(m.writeCollapsedGroups(throwing, 1, ['data'])).toBe(false);
    for (const bad of ['không phải JSON', '"data"', '{"a":1}', 'null']) expect(m.readCollapsedGroups(fakeStore({ 'premixtrack_sidebar:u1:groups': bad }), 1), bad).toEqual([]);
    expect(m.readCollapsedGroups(fakeStore({ 'premixtrack_sidebar:u1:groups': '["data",3,null]' }), 1)).toEqual(['data']);
  });

  it('bấm đổi qua lại; nhóm chứa trang đang mở luôn mở dù đã nhớ là gập', () => {
    expect(m.toggleGroup([], 'data')).toEqual(['data']);
    expect(m.toggleGroup(['data', 'admin'], 'data')).toEqual(['admin']);
    expect(m.isGroupOpen('data', ['data'], false)).toBe(false);
    expect(m.isGroupOpen('data', ['data'], true)).toBe(true);
    expect(m.isGroupOpen('data', [], false)).toBe(true);
  });

  it('nhóm gập vẫn biết số đếm của mục bên trong; số 0, null hoặc chưa tải thì không có gì', () => {
    const items = [{ to: '/delivery-plans' }, { to: '/purchase-requests' }, { to: '/transfers' }];
    expect(m.groupBadges(items, { positionCritical: 9, purchaseRequestsSent: 4, transfersSent: 0 }).map((b) => [b.key, b.text])).toEqual([['purchaseRequestsSent', '4']]);
    expect(m.groupBadges(items, { positionCritical: 9, purchaseRequestsSent: null, transfersSent: 0 })).toEqual([]);
    expect(m.groupBadges(items, null)).toEqual([]);
  });

  it('tiêu đề là button có aria-expanded, aria-controls, mũi tên; khóa ở nhóm đang mở trang; chấm kèm câu cho trình đọc màn hình', () => {
    expect(sidebar).toMatch(/<button\n {8}type="button"\n {8}aria-expanded=\{open\}\n {8}aria-controls=\{panelId\}\n {8}aria-disabled=\{locked \|\| undefined\}/);
    expect(sidebar).toContain('onClick={locked ? undefined : onToggle}');
    expect(sidebar).toContain('<ChevronDown aria-hidden="true"');
    expect(sidebar).toContain('motion-reduce:transition-none');
    expect(sidebar).toMatch(/data-nav-group-dot[\s\S]*?<span className="sr-only">\{summary\}<\/span>/);
  });

  it('trượt bằng .collapse-grid + useCollapseMotion (UI-1); đóng hẳn thì hidden', () => {
    expect(sidebar).toContain('const moving = useCollapseMotion(open);');
    expect(sidebar).toContain('<div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>');
    expect(sidebar).toContain('<div id={panelId} hidden={closed}>');
  });

  it('chỉ thanh bên mở đầy đủ mới gập: dải biểu tượng và ngăn kéo di động luôn hiện đủ mục', () => {
    expect(sidebar).toContain('if (!collapsed && groups) {');
    expect(sidebar).toContain("<NavList items={items} collapsed={mode !== 'full'} counts={counts} groups={groups} />");
    expect(sidebar).toContain('<NavList items={items} collapsed={false} counts={counts} />'); // ngăn kéo: không truyền groups
  });
});

describe('AC-ALL-07.21: ghi chú và dòng mức không còn vạch trái', () => {
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return sources(full);
      return /\.tsx?$/.test(name) ? [full] : [];
    });
  }

  it('bốn hằng ALERT_* giữ nền nhạt và màu chữ, không viền trái', () => {
    const styles = read('ui/styles.ts');
    for (const [name, tone] of [['ERROR', 'danger'], ['WARN', 'warning'], ['INFO', 'info'], ['OK', 'success']]) {
      expect(styles).toContain(`export const ALERT_${name} = 'rounded-control bg-${tone}-soft px-3 py-2 text-sm text-${tone}-soft-fg';`);
    }
  });

  it('toàn client chỉ còn viền trái dày ở vạch nháp Kế hoạch giao, vạch NCC trong thẻ tuần và toast (không phải ghi chú)', () => {
    const found = sources(clientSrc)
      .filter((f) => /\bborder-l-(2|4|8|\[)/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(clientSrc, f).replace(/\\/g, '/'))
      .sort();
    expect(found).toEqual(['delivery-plans/DeliveryPlanPage.tsx', 'delivery-plans/WeekView.tsx', 'notifications/ToastHost.tsx']);
    expect(read('delivery-plans/MonthView.tsx')).toContain('`${ALERT_ERROR} flex flex-wrap');
  });
});
