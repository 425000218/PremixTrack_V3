// AC-ALL-07.24 (chủ dự án yêu cầu 01/12/2026): gập/mở hàng tổng Σ của DataTable. Phần nhớ trạng thái (summaryState.ts, .ts thuần) chạy
// thật; phần giao diện kiểm tĩnh trên mã nguồn (CI server không cài thư viện client nên không import .tsx).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface SummaryStateModule {
  summaryKey(tableId: string): string;
  readSummaryCollapsed(store: Store | null, tableId: string): boolean;
  writeSummaryCollapsed(store: Store | null, tableId: string, collapsed: boolean): boolean;
}

function memoryStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}
const blocked: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('AC-ALL-07.24: nhớ trạng thái hàng tổng theo từng bảng', () => {
  let state: SummaryStateModule;
  beforeAll(async () => {
    state = await import(pathToFileURL(path.join(clientSrc, 'ui/summary/summaryState.ts')).href);
  });

  it('AC-ALL-07.24: mặc định mở (chưa lưu, không có kho, giá trị lạ)', () => {
    const store = memoryStore();
    expect(state.readSummaryCollapsed(store, 'position')).toBe(false);
    expect(state.readSummaryCollapsed(null, 'position')).toBe(false);
    store.data.set('premixtrack_summary:position', 'true');
    expect(state.readSummaryCollapsed(store, 'position')).toBe(false);
  });

  it('AC-ALL-07.24: thu gọn ghi "1", mở ghi "0"; mỗi bảng một khóa, không ảnh hưởng nhau', () => {
    const store = memoryStore();
    expect(state.writeSummaryCollapsed(store, 'position', true)).toBe(true);
    expect([...store.data]).toEqual([['premixtrack_summary:position', '1']]);
    expect(state.readSummaryCollapsed(store, 'position')).toBe(true);
    expect(state.readSummaryCollapsed(store, 'reports-forecast-changes')).toBe(false);
    state.writeSummaryCollapsed(store, 'position', false);
    expect(store.data.get(state.summaryKey('position'))).toBe('0');
    expect(state.readSummaryCollapsed(store, 'position')).toBe(false);
  });

  it('AC-ALL-07.24: kho ném lỗi hoặc không có → không lỗi, mặc định mở', () => {
    expect(state.readSummaryCollapsed(blocked, 'position')).toBe(false);
    expect(state.writeSummaryCollapsed(blocked, 'position', true)).toBe(false);
    expect(state.writeSummaryCollapsed(null, 'position', true)).toBe(false);
  });
});

describe('AC-ALL-07.24: giao diện (kiểm tĩnh)', () => {
  it('AC-ALL-07.24: DataTable đặt nút ở ô đầu của hàng tổng, context chỉ bao hàng tổng, khóa theo columnsId', () => {
    const table = read('ui/DataTable.tsx');
    expect(table).toContain("const summary = useSummaryCollapse(props.columnsId ?? 'table');");
    expect(table).toContain('<SummaryToggle collapsed={summary.collapsed} onToggle={summary.toggle} />');
    const open = table.indexOf('<SummaryRowContext.Provider value={summary}>');
    const close = table.indexOf('</SummaryRowContext.Provider>');
    expect(open).toBeGreaterThan(0);
    expect(table.slice(open, close)).toContain('data-summary-row');
    expect(table.slice(open, close), 'hàng tiêu đề và thân bảng nằm ngoài context').not.toMatch(/aria-sort|<tbody/);
    expect(table, 'tiêu đề vẫn dính ngay dưới hàng tổng theo chiều cao đo được').toContain('style={hasSummary ? { ...pin.style, top: sumRowH } : pin.style}');
  });

  it('AC-ALL-07.24: nút có aria-expanded, nhãn theo ngôn ngữ, vòng focus, 40px ở màn hẹp', () => {
    const ui = read('ui/summary/SummaryRow.tsx');
    expect(ui).toContain('aria-expanded={!collapsed}');
    expect(ui).toContain('aria-label={label}');
    expect(ui).toContain('collapsed ? t.common.table.summaryExpand : t.common.table.summaryCollapse');
    expect(ui).toContain('max-md:size-10');
    expect(ui).toContain('${FOCUS_RING}');
    const dict = read('i18n/messages/common.ts');
    for (const text of ["summaryExpand: 'Mở rộng hàng tổng'", "summaryCollapse: 'Thu gọn hàng tổng'", "summaryExpand: 'Expand totals row'", "summaryCollapse: 'Collapse totals row'"]) {
      expect(dict).toContain(text);
    }
  });

  it('AC-ALL-07.24: dòng phụ co bằng .collapse-grid (token chuyển động, giảm chuyển động tắt chung), thu gọn thì ẩn khỏi trợ năng mà giữ bề rộng', () => {
    const ui = read('ui/summary/SummaryRow.tsx');
    expect(ui).toContain('if (!row) return <>{children}</>;');
    expect(ui).toContain('className="collapse-grid summary-sub" data-collapsed={row.collapsed || undefined} data-moving={row.moving || undefined}');
    expect(ui).toContain("row.collapsed && !row.moving ? 'invisible' : ''");
    expect(ui).toContain('useCollapseMotion(!collapsed)');
    expect(read('index.css')).toContain('.collapse-grid.summary-sub {\n  grid-template-columns: auto;\n}');
    // `overflow: hidden` làm bề rộng tối thiểu bằng 0 nên bảng chật bóp cột khi thu gọn (đo thấy cột SOH hẹp đi 12px).
    expect(read('index.css')).toContain('.collapse-grid.summary-sub:is([data-collapsed], [data-moving]) > * {\n  overflow: clip;\n}');
    expect(read('ui/DataTable.tsx'), 'tiêu đề dính cập nhật cùng khung hình trong lúc hàng tổng đang co/giãn').toContain('const measure = () => flushSync(update);');
  });

  it('AC-ALL-07.24: dòng phụ của ô SOH, Ngưỡng %, ô hai dòng và dòng "tất cả" được bọc SummarySub', () => {
    const cells = read('position/positionUi.tsx');
    expect(cells).toMatch(/\{showChips && \(\s*<SummarySub>/);
    expect(cells).toMatch(/\{progress !== undefined && \(\s*<SummarySub>/);
    expect(cells).toMatch(/<SummarySub>\s*<span className="text-xs text-fg-muted">\{sub\}<\/span>\s*<\/SummarySub>/);
    expect(read('position/PositionPage.tsx')).toMatch(/<SummarySub>\s*<span[^>]*>\{narrowed \? p\.summary\.filtered : p\.summary\.all\}<\/span>\s*<\/SummarySub>/);
    expect(read('reports/ForecastChangesTab.tsx')).toMatch(/<SummarySub>\s*<span[^>]*>\{filtered \? m\.summary\.filtered : m\.summary\.all\}<\/span>\s*<\/SummarySub>/);
  });

  it('AC-ALL-07.24: hàng tổng thu gọn thì đường biến động ở Báo cáo thấp bằng một dòng', () => {
    expect(read('reports/ForecastChangesTab.tsx')).toContain('data-sparkline');
    expect(read('index.css')).toContain("tr[data-summary-row]:has([data-summary-toggle][aria-expanded='false']) svg[data-sparkline] {\n  height: 1.25rem;\n}");
  });

  it('AC-ALL-07.24: mọi bảng bật hàng tổng đều có columnsId nên nhớ riêng từng bảng', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : full.endsWith('.tsx') ? [full] : [];
      });
    const users = walk(clientSrc).filter((f) => /<DataTable[\s\S]*summaryLabel=/.test(readFileSync(f, 'utf8')));
    const ids = users.map((f) => /columnsId="([^"]+)"/.exec(readFileSync(f, 'utf8'))?.[1]);
    expect(users.map((f) => path.basename(f)).sort()).toEqual(['ForecastChangesTab.tsx', 'PositionPage.tsx']);
    expect([...ids].sort()).toEqual(['position', 'reports-forecast-changes']);
  });
});
