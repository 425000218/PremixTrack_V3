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
  isGroupOpen(group: string, collapsed: readonly string[]): boolean;
  groupBadges(items: { to: string }[], counts: Record<string, number | null> | null): Badge[];
  groupBadgeTotal(badges: readonly Badge[]): { count: number; text: string; critical: boolean } | null;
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
    expect(read('delivery-plans/PlanToolbar.tsx')).toContain('<FilterCard'); // điện thoại
    expect(read('delivery-plans/PlanToolbar.tsx')).toContain('`filter-bar relative flex flex-nowrap'); // từ 640px: thanh một hàng cùng chiều cao điều khiển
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
    const button = read('ui/styles.ts').match(/export const UTILITY_BUTTON =\s*'([^']+)'/)![1];
    for (const cls of ['text-xs', 'h-10', 'md:h-9']) expect(button.split(' '), cls).toContain(cls);
    for (const f of ['theme/ThemeToggle.tsx', 'i18n/LanguageSwitch.tsx']) expect(read(f), f).toContain('className={UTILITY_BUTTON}');
  });

  it('trang có bảng: đáy <main> cách 0.5rem, bằng khoảng p-2 quanh hai nút chân thanh bên', () => {
    expect(css).toMatch(/main\[data-app-scroll\]:has\(\.table-fill\) \{\n {4}padding-bottom: 0\.5rem;/);
    expect(sidebar).toContain("border-t border-line p-2 ${mode === 'full' ? FOOTER_GUTTER : 'flex justify-center'}`}>\n          <UtilityCluster"); // p-2 giữ nguyên nên đáy vẫn thẳng hàng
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

  // Sửa 02/12/2026 (chủ dự án yêu cầu): mọi nhóm gập được, kể cả nhóm của trang đang mở (trước đó bị ép mở).
  it('bấm đổi qua lại; mở hay gập chỉ theo lựa chọn đã bấm, không xét trang đang mở; chưa có lựa chọn thì mở', () => {
    expect(m.toggleGroup([], 'data')).toEqual(['data']);
    expect(m.toggleGroup(['data', 'admin'], 'data')).toEqual(['admin']);
    expect(m.isGroupOpen('data', ['data'])).toBe(false);
    expect(m.isGroupOpen('data', [])).toBe(true);
    expect(m.isGroupOpen('monitor', ['monitor', 'planning', 'report', 'data', 'admin'])).toBe(false); // gập hết được
    expect(m.isGroupOpen.length).toBe(2); // không còn tham số "nhóm đang mở trang"
    expect(sidebar).not.toMatch(/locked|aria-disabled=\{/);
    expect(sidebar).toContain('open={isGroupOpen(s.group, groups.collapsedGroups)}');
    // Trạng thái chỉ đổi khi người dùng bấm: một chỗ ghi duy nhất, không theo đường dẫn.
    expect(sidebar.match(/writeCollapsedGroups\(/g)).toHaveLength(1);
  });

  it('chip tiêu đề nhóm gập: cộng số server đã đếm để hiển thị, quá 99 là "99+", có số Nguy cấp thì tô đỏ', () => {
    const b = (key: string, count: number) => ({ key, count, text: String(count) });
    expect(m.groupBadgeTotal([])).toBeNull();
    expect(m.groupBadgeTotal([b('positionCritical', 9)])).toEqual({ count: 9, text: '9', critical: true });
    expect(m.groupBadgeTotal([b('purchaseRequestsSent', 3), b('transfersSent', 2)])).toEqual({ count: 5, text: '5', critical: false });
    expect(m.groupBadgeTotal([b('purchaseRequestsSent', 60), b('transfersSent', 40)])).toEqual({ count: 100, text: '99+', critical: false });
  });

  it('nhóm gập vẫn biết số đếm của mục bên trong; số 0, null hoặc chưa tải thì không có gì', () => {
    const items = [{ to: '/delivery-plans' }, { to: '/purchase-requests' }, { to: '/transfers' }];
    expect(m.groupBadges(items, { positionCritical: 9, purchaseRequestsSent: 4, transfersSent: 0 }).map((b) => [b.key, b.text])).toEqual([['purchaseRequestsSent', '4']]);
    expect(m.groupBadges(items, { positionCritical: 9, purchaseRequestsSent: null, transfersSent: 0 })).toEqual([]);
    expect(m.groupBadges(items, null)).toEqual([]);
  });

  it('tiêu đề là button có aria-expanded, aria-controls, mũi tên, luôn bấm được', () => {
    expect(sidebar).toMatch(/<button\n {8}type="button"\n {8}aria-expanded=\{open\}\n {8}aria-controls=\{panelId\}/);
    expect(sidebar).toContain('onClick={onToggle}');
    expect(sidebar).toContain('<ChevronDown aria-hidden="true"');
    expect(sidebar).toContain('motion-reduce:transition-none');
  });

  it('nhóm của trang đang mở mà gập: tiêu đề chữ primary + chấm, aria-current và câu "đang ở nhóm này"; số đếm là chip tổng kèm câu đầy đủ', () => {
    expect(sidebar).toContain('const here = !open && current;');
    expect(sidebar).toContain("aria-current={here ? 'true' : undefined}");
    expect(sidebar).toContain("here ? 'text-primary' : 'text-fg-muted'");
    expect(sidebar).toMatch(/data-nav-group-current aria-hidden="true"[^\n]*bg-primary[\s\S]*?<span className="sr-only">\{t\.layout\.sidebar\.groupCurrent\}<\/span>/);
    expect(sidebar).toContain('current={s.items.some((m) => isActivePath(m.to, pathname))}');
    expect(sidebar).toContain('const total = open ? null : groupBadgeTotal(badges);');
    expect(sidebar).toMatch(/data-nav-group-count title=\{summary\}[\s\S]*?<span className="sr-only">\{summary\}<\/span>/);
    const lay = read('i18n/messages/layout.ts');
    expect(lay).toContain("groupCurrent: 'đang ở nhóm này'");
    expect(lay).toContain("groupCurrent: 'current page is in this group'");
    expect(lay).not.toContain('groupLocked');
  });

  it('AC-ALL-07.7 (sửa 02/12/2026): mục đang chọn không còn chấm vàng', () => {
    expect(sidebar).not.toContain('{active && !collapsed && <span');
    expect(sidebar).not.toContain('text-highlight-fg');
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

describe('AC-ALL-07.25: thanh cuộn của danh sách mục không làm đổi bề rộng', () => {
  it('khung cuộn thanh bên và ngăn kéo: thanh cuộn mảnh, giữ sẵn chỗ; dải biểu tượng giữ chỗ hai bên để biểu tượng ở giữa', () => {
    expect(sidebar).toContain("const SCROLL_AREA = 'min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]';");
    expect(sidebar).toContain("<div className={`${SCROLL_AREA} ${mode === 'full' ? '[scrollbar-gutter:stable]' : '[scrollbar-gutter:stable_both-edges]'}`}>");
    expect(sidebar).toContain('<div className={`${SCROLL_AREA} [scrollbar-gutter:stable]`}>');
  });

  it('aside dùng overflow-clip nên bấm vào mục không làm khung trượt ngang theo tiêu điểm', () => {
    expect(sidebar).toContain('self-start overflow-clip bg-surface');
  });

  it('bề rộng thanh bên cố định 256px (đầy đủ) và 80px (biểu tượng)', () => {
    expect(sidebar).toContain("const width = mode === 'full' ? 'w-64' : mode === 'rail' ? 'w-20' : 'w-0';");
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
