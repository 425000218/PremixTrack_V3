// UI-10 (chủ dự án duyệt 01/12/2026): AC-ALL-07.22 (gợi ý tự ẩn), .23 (nhớ trạng thái mở), AC-RPT-04.9 (thẻ "Ngày nạp hiển thị" gọn).
// client/src/ui/help/helpState.ts là hàm thuần nên nạp lúc chạy; phần giao diện kiểm tĩnh bằng đọc mã (CI server không cài thư viện client).
// Đo kích thước và hành vi trên trình duyệt: xem mô tả PR và docs/playwright-mcp/ui10-*.png.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface Mod {
  helpKey(topic: string): string;
  readHelpOpen(store: Store | null, topic: string): boolean;
  writeHelpOpen(store: Store | null, topic: string, open: boolean): boolean;
  helpLines(text: string): string[];
}
const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const m = (await import(pathToFileURL(path.join(clientSrc, 'ui/help/helpState.ts')).href)) as Mod;
const component = read('ui/help/HelpToggle.tsx');
const css = read('index.css');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return name.endsWith('.tsx') ? [full] : [];
  });
}

function fakeStore(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}
const throwing: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('AC-ALL-07.23: nhớ khối gợi ý đang mở theo từng khối', () => {
  it('mặc định đóng; mở rồi đọc lại là mở; đóng rồi đọc lại là đóng; khối khác không lẫn', () => {
    const store = fakeStore();
    expect(m.readHelpOpen(store, 'purchase.suggestions')).toBe(false);
    expect(m.writeHelpOpen(store, 'purchase.suggestions', true)).toBe(true);
    expect(store.data).toEqual({ 'premixtrack_help:purchase.suggestions': '1' });
    expect(m.readHelpOpen(store, 'purchase.suggestions')).toBe(true);
    expect(m.readHelpOpen(store, 'purchase.needs')).toBe(false);
    m.writeHelpOpen(store, 'purchase.suggestions', false);
    expect(m.readHelpOpen(store, 'purchase.suggestions')).toBe(false);
  });

  it('kho bị chặn, không có kho hoặc giá trị lạ → đóng, không ném lỗi', () => {
    expect(m.readHelpOpen(null, 'x')).toBe(false);
    expect(m.writeHelpOpen(null, 'x', true)).toBe(false);
    expect(m.readHelpOpen(throwing, 'x')).toBe(false);
    expect(m.writeHelpOpen(throwing, 'x', true)).toBe(false);
    expect(m.readHelpOpen(fakeStore({ [m.helpKey('x')]: 'true' }), 'x')).toBe(false);
  });

  it('mỗi nơi dùng đặt một tên khối riêng', () => {
    const topics = tsxFiles(clientSrc).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:useHelp\(|<HelpToggle topic=)['"]([^'"]+)['"]/g)].map((x) => x[1]));
    expect(topics.length).toBeGreaterThanOrEqual(16);
    expect(new Set(topics).size).toBe(topics.length);
  });
});

describe('AC-ALL-07.22: mỗi ý một dòng, không đổi chữ', () => {
  it('tách theo câu: "Gợi ý = …. Bằng 0 thì không hiện." thành 2 dòng; ";" và số thập phân không tách', () => {
    expect(m.helpLines('Gợi ý = số ngày (DOI < 10 ngày). Bằng 0 thì không hiện.')).toEqual(['Gợi ý = số ngày (DOI < 10 ngày).', 'Bằng 0 thì không hiện.']);
    expect(m.helpLines('Mốc 1.5 t. của PO; PO đã hết thì là số chẵn chuyến. "Đã chuyển" chỉ là nhãn.')).toEqual(['Mốc 1.5 t. của PO; PO đã hết thì là số chẵn chuyến.', '"Đã chuyển" chỉ là nhãn.']);
    expect(m.helpLines('  Một câu  ')).toEqual(['Một câu']);
    expect(m.helpLines('')).toEqual([]);
  });

  it('nối các dòng bằng dấu cách ra đúng câu gốc', () => {
    const text = 'Cặp thiếu nguồn ghi từ nút "Đưa vào danh sách cần mua" ở Kế hoạch giao. Lượng thiếu tính tới hết 28 ngày. "Đã chuyển" chỉ là nhãn.';
    expect(m.helpLines(text).join(' ')).toBe(text);
  });

  it('nút có aria-expanded, aria-controls trỏ khung; khung đóng thì hidden; trượt bằng .collapse-grid, tắt khi giảm chuyển động', () => {
    expect(component).toContain('aria-expanded={help.open}');
    expect(component).toContain('aria-controls={help.panelId}');
    expect(component).toContain('id={help.panelId}');
    expect(component).toContain('className={`collapse-grid help-panel ${className}`}');
    expect(component).toContain('hidden={!help.open && !moving}');
    expect(component).toContain('useCollapseMotion(help.open)');
    expect(component).toContain('max-md:min-h-10'); // vùng chạm 40px (AC-ALL-07.15)
    expect(component).not.toMatch(/role="dialog"|\bfixed\b|\babsolute\b/); // không popup che bảng
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\n {2}@starting-style \{\n {4}\.help-panel:not\(\[data-collapsed\]\) \{\n {6}grid-template-rows: 0fr;/);
  });

  it('nhãn nút theo ngữ cảnh có đủ VI và EN', () => {
    const common = read('i18n/messages/common.ts');
    expect(common).toContain("help: { calc: 'Cách tính', explain: 'Giải thích', usage: 'Cách dùng' }");
    expect(common).toContain("help: { calc: 'Calculation', explain: 'Explanation', usage: 'How to use' }");
  });

  // [file, chuỗi giải thích đã chuyển vào khung ẩn]
  const MOVED: [string, string[]][] = [
    ['purchase-requests/SuggestionsTab.tsx', ['sg.help', 'sg.shortageHelp']],
    ['purchase-requests/NeedListTab.tsx', ['pr.needs.help']],
    ['catalog/ThresholdsTab.tsx', ['h.intro']],
    ['dashboard/DashboardPage.tsx', ['d.matrix.help']],
    ['delivery-plans/WeekView.tsx', ['c.dragHint']],
    ['delivery-plans/PlanStatusStrip.tsx', ['sp.note']], // chuyển từ DeliveryPlanPage khi khung thiếu nguồn thành bảng nổi (AC-DEL-03.26)
    ['delivery-plans/SnapshotDialog.tsx', ['s.intro']],
    ['imports/DailySetTab.tsx', ['d.introTail', 'd.previewNote']],
    ['imports/ErpPullCard.tsx', ['e.hint(host)']],
    ['imports/FolderPullCard.tsx', ['f.hint']],
    ['imports/ForecastVersionsPanel.tsx', ['v.intro']],
    ['imports/ImportFileViewer.tsx', ['f.rawNote']],
    ['position/ProjectionSection.tsx', ['pj.note(kg(projection.safetyKg))']],
    ['reports/ForecastChangesTab.tsx', ['m.compare.hint']],
  ];

  it.each(MOVED)('%s: câu giải thích chỉ nằm trong khung ẩn, không còn là đoạn luôn hiện', (file, keys) => {
    const src = noComments(read(file));
    for (const key of keys) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(src, key).toMatch(new RegExp(`lines=\\{\\[[^\\]]*\\b${escaped}`));
      expect(src, key).not.toMatch(new RegExp(`<(p|span)[^>]*>\\s*\\{${escaped}\\}`));
    }
  });

  it('Forecast và Master Data: đoạn hướng dẫn chọn file nằm trong khung ẩn', () => {
    for (const file of ['imports/ForecastTab.tsx', 'imports/MasterDataTab.tsx']) {
      const src = read(file);
      expect(src, file).toContain('<HelpPanel');
      expect(src, file).not.toMatch(/<p [^>]*>\s*\{[fm]\.introBefore\}/);
    }
  });

  it('giữ luôn hiện: chế độ chỉ xem, cảnh báo nạp bù, lỗi cả bộ, không có nhà máy nhận, ngày chốt, ghi chú phiếu nhận và tuổi PO', () => {
    expect(read('delivery-plans/WeekView.tsx')).toContain('<p className="text-xs text-fg-muted">{c.readOnlyHint}</p>');
    const daily = read('imports/DailySetTab.tsx');
    expect(daily).toContain('{d.backfillBody(');
    expect(daily).toContain('{d.rejected(num(errors.length))}</p>');
    expect(read('imports/ForecastVersionsPanel.tsx')).toContain('<p className={ALERT_INFO}>{v.noPermission}</p>');
    expect(read('transfers/ManualTransferDialog.tsx')).toMatch(/block\?\.kind === 'NO_PARTNER' \? <p [^>]*>\{trackingBody\}<\/p> : <HelpToggle/);
    expect(read('purchase-requests/SuggestionsTab.tsx')).toMatch(/<span className="text-xs text-fg-muted">\{sg\.snapshotNote\(/);
    expect(read('reports/inbound/InboundScheduleTab.tsx')).toContain('tr.note(date(report.snapshotDate)) : tr.noteNoSnapshot}</p>');
    expect(read('reports/po/PoTrackingTab.tsx')).toContain('{m.note(date(detail.data.snapshotDate), date(detail.data.refDate))}</p>');
  });
});

describe('AC-RPT-04.9: thẻ "Ngày nạp hiển thị" gọn', () => {
  const tab = read('reports/ForecastChangesTab.tsx');

  it('thẻ ngày một hàng, tự cuộn ngang trong khung, không xuống hàng; thẻ đang chọn tô đậm', () => {
    const strip = tab.slice(tab.indexOf('<div ref={versionStrip}'), tab.indexOf('{versionsOldFirst.map((v) => {'));
    expect(strip).toContain('className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]"');
    expect(strip).not.toContain('flex-wrap');
    expect(tab).toContain('flex shrink-0 flex-col items-start whitespace-nowrap');
    expect(tab).toContain("on ? 'border-primary bg-primary font-semibold text-primary-fg'");
  });

  it('mỗi lần mở thẻ cuộn tới ngày mới nhất', () => {
    expect(tab).toContain('if (hidden && !nowHidden) el.scrollLeft = el.scrollWidth;');
    expect(tab).toContain('return () => observer.disconnect();');
  });

  it('nút chọn nhanh, hai ô so sánh và "Cách tính" cùng một hàng điều khiển; không còn ở đầu thẻ', () => {
    const row = tab.slice(tab.indexOf('<div className="filter-bar flex flex-wrap items-end gap-x-1.5 gap-y-2">'), tab.indexOf('<DataTable'));
    for (const part of ['{m.versions.latest6}', '{m.versions.all}', '{m.compare.oldVersion}', '{m.compare.newVersion}', '<HelpButton help={help} kind="calc"', 'lines={[m.compare.hint]}']) expect(row, part).toContain(part);
    expect(tab).not.toContain('actions={<span');
  });

  it('AC-RPT-04.10: luôn gập khi vào trang (không nhớ), bấm tiêu đề hoặc ▾ để mở, tóm tắt lấy từ state sẵn có', () => {
    expect(tab).toMatch(/<Card\n {10}collapsible\n {10}defaultOpen=\{false\}\n {10}titleToggles\n {10}summary=\{versionsSummary\}/);
    expect(tab).not.toMatch(/localStorage|sessionStorage/);
    expect(tab).toContain('chosen === null ? m.versions.summaryLatest(picked) : selected.length === versions.length ? m.versions.summaryAll(picked) : m.versions.summaryChosen(picked)');
    expect(tab).toContain('m.versions.summaryCompare(fmt.date(data.compare.oldVersion, TIME_ZONE), fmt.date(data.compare.newVersion, TIME_ZONE))');
    const card = read('ui/Card.tsx');
    expect(card).toContain('useCollapsibleOpen(defaultOpen)');
    expect(card).toContain('defaultOpen = true,');
    expect(card).toContain('titleToggles = false,');
    expect(card).toContain('collapsible && titleToggles ? { onClick: toggle');
    expect(card).toContain('aria-expanded={open}');
    expect(card).toContain('FOCUS_RING');
    const msg = read('i18n/messages/reportsForecast.ts');
    for (const s of ['lần gần nhất', 'So sánh ${oldDate} → ${newDate}', 'Latest ${n}', 'Compare ${oldDate} → ${newDate}']) expect(msg, s).toContain(s);
  });

  it('giữ hành vi cũ: tối thiểu 2 lần nạp, mặc định so sánh do API', () => {
    expect(tab).toContain('if (next.length < 2) return;');
    expect(tab).toContain("const shownNew = newVersion || data?.compare?.newVersion || '';");
    expect(tab).toContain("const shownOld = oldVersion || data?.compare?.oldVersion || '';");
  });
});
