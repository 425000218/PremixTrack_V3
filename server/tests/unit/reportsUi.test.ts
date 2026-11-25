// Giao diện trang Báo cáo (F10, Gói M15 bước B1): khung tab (AC-RPT-00.1), trạng thái rỗng khi chưa có báo cáo, quyền ở RouteGuard
// (AC-RPT-00.2), tải riêng bằng React.lazy (AC-RPT-00.11), Recharts chỉ trong charts/, không phép tính số liệu (AC-RPT-00.10),
// màu biểu đồ chỉ từ biến --chart-* (AC-RPT-00.8), biểu đồ có role="img" + aria-label (AC-RPT-00.9). Test quét mã nguồn như uiShellMenu.test.ts;
// đo trình duyệt (375/768/1536 px, VI/EN, sáng/tối) ghi ở mô tả PR.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const reportsDir = path.join(clientSrc, 'reports');
const read = (p: string) => readFileSync(path.join(clientSrc, p), 'utf8');
const noComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}
const relSrc = (f: string) => path.relative(clientSrc, f).split(path.sep).join('/');

interface TabsModule {
  REPORT_TAB_KEYS: readonly string[];
  availableTabs(present: readonly string[]): string[];
  resolveReportTab(requested: string | null, available: readonly string[]): string | null;
}
interface ChartDataModule {
  toChartRows(chart: { periods: { key: string; label: string; partial: boolean }[]; series: { key: string }[]; points: { period: string; series: string; value: number }[] }): Record<string, unknown>[];
  hasChartData(chart: { points: unknown[] } | null | undefined): boolean;
}
interface ColorsModule {
  seriesColor(index: number, key?: string): string;
  OTHER_SERIES_KEY: string;
}
const load = async <T>(rel: string) => (await import(/* @vite-ignore */ pathToFileURL(path.join(reportsDir, rel)).href)) as T;
const tabs = await load<TabsModule>('reportTabs.ts');
const chartData = await load<ChartDataModule>('charts/chartData.ts');
const colors = await load<ColorsModule>('charts/chartColors.ts');

describe('AC-RPT-00.1: tab của trang Báo cáo', () => {
  it('AC-RPT-00.1: năm tab theo thứ tự Biến động dự báo, Lịch nhập, Nhập theo NCC, Tiêu hao, Theo dõi PO (khóa URL ?tab=; Q-131 đưa Biến động dự báo lên đầu)', () => {
    expect(tabs.REPORT_TAB_KEYS).toEqual(['forecast', 'inbound', 'receipts', 'consumption', 'po']);
  });

  it('AC-RPT-00.1: chỉ hiện tab đã có, theo thứ tự chuẩn; tab lạ, thiếu → tab đầu ("Biến động dự báo" khi có; /reports không ?tab= vào tab này); chưa có tab nào → null (trạng thái rỗng)', () => {
    expect(tabs.availableTabs(['po', 'inbound', 'la'])).toEqual(['inbound', 'po']);
    expect(tabs.availableTabs(['po', 'inbound', 'forecast'])).toEqual(['forecast', 'inbound', 'po']);
    expect(tabs.resolveReportTab(null, ['forecast', 'inbound', 'po'])).toBe('forecast'); // /reports không có ?tab=
    expect(tabs.resolveReportTab('la', ['forecast', 'inbound', 'po'])).toBe('forecast');
    expect(tabs.resolveReportTab('po', ['inbound', 'po'])).toBe('po');
    expect(tabs.resolveReportTab('la', ['inbound', 'po'])).toBe('inbound');
    expect(tabs.resolveReportTab(null, ['inbound', 'po'])).toBe('inbound');
    expect(tabs.resolveReportTab('consumption', ['inbound', 'po'])).toBe('inbound'); // tab chưa có (bị cắt) không mở được
    expect(tabs.resolveReportTab('inbound', [])).toBeNull();
  });

  it('M15: trang chỉ đăng ký tab của báo cáo đã có (B2: Lịch nhập, B3: Nhập theo NCC); chưa có tab nào thì hiện trạng thái rỗng, không có tab rỗng', () => {
    const page = noComments(read('reports/ReportsPage.tsx'));
    expect(page).toMatch(/REPORT_TAB_CONTENT: Partial<Record<ReportTabKey, \(ctx: TabContext\) => ReactNode>> = \{/);
    expect(page).toMatch(/inbound: \(ctx\) => <InboundScheduleTab/);
    expect(page).toMatch(/receipts: \(\) => <SupplierReceiptsTab/);
    expect(page).toMatch(/consumption: \(\) => <MaterialConsumptionTab/);
    expect(page).toContain('t.reports.page.emptyTitle');
  });
});

describe('AC-RPT-00.2, .11: quyền và tải riêng', () => {
  const app = noComments(read('App.tsx'));

  it('AC-RPT-00.2: đường dẫn /reports bọc RequirePermission report.view (không quyền → trang "không có quyền", không tải trang)', () => {
    expect(app).toMatch(/path="reports"\s*element=\{\s*<RequirePermission permission="report\.view">\s*<Suspense/);
  });

  it('AC-RPT-00.11: ReportsPage nạp bằng React.lazy (import động), không import tĩnh; ngoài reports/ không file nào import recharts', () => {
    expect(app).toContain("lazy(() => import('./reports/ReportsPage'))");
    expect(app).not.toMatch(/import\s+\{?[^;]*\}?\s*from '\.\/reports\//);
    const outside = listFiles(clientSrc).filter((f) => !relSrc(f).startsWith('reports/'));
    for (const f of outside) expect(noComments(readFileSync(f, 'utf8')), relSrc(f)).not.toMatch(/from ['"]recharts['"]/);
  });

  it('AC-RPT-00.11: trong reports/, Recharts chỉ được import ở charts/ (rollback một chỗ, danh sách công nghệ dòng 23)', () => {
    const users = listFiles(reportsDir).filter((f) => /from ['"]recharts['"]/.test(readFileSync(f, 'utf8'))).map(relSrc);
    expect(users.length).toBeGreaterThan(0);
    for (const f of users) expect(f.startsWith('reports/charts/'), f).toBe(true);
  });
});

describe('AC-RPT-00.8 → .10: biểu đồ dùng chung', () => {
  it('AC-RPT-00.10: mã giao diện báo cáo không cộng dồn hay làm tròn số liệu (không .reduce(, Math.*); tổng, %, "Khác" đến từ API', () => {
    for (const f of listFiles(reportsDir)) {
      const code = noComments(readFileSync(f, 'utf8'));
      expect(code, relSrc(f)).not.toMatch(/\.reduce\(|\bMath\.\w+/);
    }
  });

  it('AC-RPT-00.10: toChartRows chỉ đổi dạng: mỗi kỳ một hàng theo thứ tự API, ô thiếu để trống (không nội suy), điểm lạ bị bỏ', () => {
    const rows = chartData.toChartRows({
      periods: [
        { key: '2026-11-16', label: '16/11 – 22/11/2026', shortLabel: '16/11', partial: true },
        { key: '2026-11-23', label: '23/11 – 29/11/2026', shortLabel: '23/11', partial: false },
      ],
      series: [{ key: 'S01' }, { key: '__other__' }],
      points: [
        { period: '2026-11-16', series: 'S01', value: 9_500 },
        { period: '2026-11-23', series: '__other__', value: 4_000 },
        { period: '2026-12-01', series: 'S01', value: 1 },
        { period: '2026-11-16', series: 'S99', value: 1 },
      ],
    });
    expect(rows).toEqual([
      { period: '2026-11-16', label: '16/11 – 22/11/2026', short: '16/11', partial: true, s0: 9_500 },
      { period: '2026-11-23', label: '23/11 – 29/11/2026', short: '23/11', partial: false, s1: 4_000 },
    ]);
    expect(chartData.hasChartData({ points: [] })).toBe(false); // AC-RPT-00.6: không vẽ khung biểu đồ trống
    expect(chartData.hasChartData(null)).toBe(false);
  });

  it('AC-RPT-00.8, Q-126: màu chuỗi chỉ là var(--chart-1 … --chart-8), chuỗi "Khác" luôn xám --chart-9', () => {
    expect([0, 1, 7, 8].map((i) => colors.seriesColor(i))).toEqual(['var(--chart-1)', 'var(--chart-2)', 'var(--chart-8)', 'var(--chart-1)']);
    expect(colors.seriesColor(3, colors.OTHER_SERIES_KEY)).toBe('var(--chart-9)');
    for (const f of listFiles(path.join(reportsDir, 'charts'))) {
      const code = noComments(readFileSync(f, 'utf8'));
      expect(code, relSrc(f)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    }
  });

  it('AC-RPT-00.9: khung biểu đồ có role="img" + aria-label từ chart.summary, tiêu đề, chú giải; Recharts bật accessibilityLayer', () => {
    const frame = noComments(read('reports/charts/ChartFrame.tsx'));
    expect(frame).toContain('role="img"');
    expect(frame).toContain('aria-label={alt}');
    expect(frame).toContain('chart.summary.maxValue');
    expect(frame).toContain('<figcaption');
    const charts = noComments(read('reports/charts/ReportCharts.tsx'));
    expect(charts.match(/accessibilityLayer/g)).toHaveLength(2);
    expect(charts.match(/<Legend /g)).toHaveLength(2);
  });
});
