// Biểu đồ dự phóng tồn 28 ngày của chi tiết cặp (AC-POS-01.67, AC-POS-01.68). Hàm chuẩn bị dữ liệu là hàm thuần nên nạp được ở đây;
// phần giao diện (reports/charts/ProjectionChart.tsx, ProjectionSection.tsx) kiểm bằng đọc mã nguồn vì CI server không cài deps client.
// Kiểm trình duyệt thật (sáng / tối, 1536 và 375 px, trang và ngăn kéo): ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');

type State = 'OK' | 'BELOW_SAFETY' | 'NEGATIVE';
interface Day {
  date: string;
  plannedKg: number;
  inTransitKg: number;
  suggestedKg: number;
  stock1Kg: number;
  stock2Kg: number;
  state1: State;
  state2: State;
}
interface Row {
  date: string;
  short: string;
  stock1: number;
  stock2: number;
  state1: State;
  state2: State;
  plannedKg: number;
  inTransitKg: number;
  suggestedKg: number;
}
interface Mod {
  shortDate(iso: string): string;
  toProjectionChartRows(days: Day[]): Row[];
  safetyLineValue(v: number | null | undefined): number | null;
  riskRuns(rows: Row[], tier: 1 | 2): { from: string; to: string; state: State }[];
  hasEvent(r: Row): boolean;
  projectionChartStats(rows: Row[]): { days: number; negative1: number; below1: number; negative2: number; below2: number; lowest1: { date: string; kg: number } | null };
}
const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'position/projectionChartData.ts')).href)) as Mod;
const vi = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/messages/position.ts')).href)) as { default?: unknown; posVi?: unknown };

const day = (date: string, s1: number, s2: number, state1: State = 'OK', state2: State = 'OK', ev: Partial<Day> = {}): Day => ({
  date,
  plannedKg: 0,
  inTransitKg: 0,
  suggestedKg: 0,
  stock1Kg: s1,
  stock2Kg: s2,
  state1,
  state2,
  ...ev,
});
// Đáp án tính tay: ngày 1 đủ; ngày 2 → 3 dưới an toàn (tầng 1); ngày 4 → 5 âm (tầng 1); ngày 6 đủ lại; tầng 2 chỉ ngày 4 dưới an toàn.
const DAYS: Day[] = [
  day('2026-11-25', 900, 900),
  day('2026-11-26', 400, 400, 'BELOW_SAFETY'),
  day('2026-11-27', 100, 100, 'BELOW_SAFETY', 'OK', { plannedKg: 0 }),
  day('2026-11-28', -50, 450, 'NEGATIVE', 'BELOW_SAFETY', { suggestedKg: 500 }),
  day('2026-11-29', -300, 200, 'NEGATIVE', 'OK', { inTransitKg: 1000 }),
  day('2026-11-30', 700, 700),
];

describe('AC-POS-01.67: chuẩn bị dữ liệu vẽ biểu đồ dự phóng (hàm thuần, không tính lại số của server, G3)', () => {
  it('mỗi ngày server trả thành đúng một dòng, giữ nguyên tồn, trạng thái và sự kiện; nhãn trục dd/MM', () => {
    const rows = m.toProjectionChartRows(DAYS);
    expect(rows).toHaveLength(6);
    expect(rows[3]).toEqual({
      date: '2026-11-28',
      short: '28/11',
      stock1: -50,
      stock2: 450,
      state1: 'NEGATIVE',
      state2: 'BELOW_SAFETY',
      plannedKg: 0,
      inTransitKg: 0,
      suggestedKg: 500,
    });
    expect(rows.map((r) => r.stock1)).toEqual(DAYS.map((d) => d.stock1Kg));
    expect(m.shortDate('2027-01-05')).toBe('05/01');
    expect(m.toProjectionChartRows([])).toEqual([]);
  });

  it('vạch mức an toàn chỉ khi server có số hữu hạn; không có thì không vẽ, không tự suy ra', () => {
    expect(m.safetyLineValue(500)).toBe(500);
    expect(m.safetyLineValue(0)).toBe(0);
    expect(m.safetyLineValue(null)).toBeNull();
    expect(m.safetyLineValue(undefined)).toBeNull();
    expect(m.safetyLineValue(Number.NaN)).toBeNull();
    expect(m.safetyLineValue(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('đoạn rủi ro: gom ngày liên tiếp cùng trạng thái server gán, theo từng tầng', () => {
    const rows = m.toProjectionChartRows(DAYS);
    expect(m.riskRuns(rows, 1)).toEqual([
      { from: '2026-11-26', to: '2026-11-27', state: 'BELOW_SAFETY' },
      { from: '2026-11-28', to: '2026-11-29', state: 'NEGATIVE' },
    ]);
    expect(m.riskRuns(rows, 2)).toEqual([{ from: '2026-11-28', to: '2026-11-28', state: 'BELOW_SAFETY' }]);
  });

  it('biên: cặp cân đối (mọi ngày OK) không có vùng rủi ro; hai đoạn cách nhau một ngày OK không bị nối', () => {
    const ok = m.toProjectionChartRows([day('2026-11-25', 900, 900), day('2026-11-26', 800, 800)]);
    expect(m.riskRuns(ok, 1)).toEqual([]);
    expect(m.riskRuns(ok, 2)).toEqual([]);
    const split = m.toProjectionChartRows([day('2026-11-25', 1, 1, 'BELOW_SAFETY'), day('2026-11-26', 9, 9), day('2026-11-27', 1, 1, 'BELOW_SAFETY')]);
    expect(m.riskRuns(split, 1)).toHaveLength(2);
    expect(m.riskRuns([], 1)).toEqual([]);
  });

  it('thống kê cho văn bản thay thế: số ngày theo trạng thái từng tầng và điểm thấp nhất của tầng 1', () => {
    const s = m.projectionChartStats(m.toProjectionChartRows(DAYS));
    expect(s).toEqual({ days: 6, negative1: 2, below1: 2, negative2: 0, below2: 1, lowest1: { date: '2026-11-29', kg: -300 } });
    expect(m.projectionChartStats([])).toEqual({ days: 0, negative1: 0, below1: 0, negative2: 0, below2: 0, lowest1: null });
  });

  it('mã nguồn: Recharts chỉ tải lười ở ProjectionSection, biểu đồ nằm ngoài nhánh bảng, cao 240 / 160 px, màu theo token, không công thức nghiệp vụ', () => {
    const section = read('position/ProjectionSection.tsx');
    const chart = read('reports/charts/ProjectionChart.tsx');
    expect(section).not.toMatch(/from ['"]recharts/);
    expect(section).toContain("lazy(() => import('../reports/charts/ProjectionChart'))");
    expect(section.indexOf('<ProjectionChart ')).toBeLessThan(section.indexOf('<table'));
    expect(chart).toContain('height: compact ? 160 : 240');
    expect(chart).toContain("'var(--chart-1)'");
    expect(chart).toContain("'var(--danger)'");
    expect(chart).toContain("'var(--warning)'");
    expect(chart).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); // không mã màu cứng
    expect(chart).not.toMatch(/\/ 30|\* 30|safetyKg \*|Math\.(min|max)\(.*stock/); // không tính lại tồn, ngưỡng (G3)
    expect(chart).toContain('safetyLineValue(projection.safetyKg)');
    expect(chart).toContain('safety !== null &&'); // không có ngưỡng thì không vẽ vạch
    expect(chart).toContain('strokeDasharray="6 4"'); // tầng 2 nét đứt, không chỉ khác màu
  });
});

describe('AC-POS-01.68: tooltip, bàn phím, văn bản thay thế, VI và EN', () => {
  const chart = read('reports/charts/ProjectionChart.tsx');
  const msg = read('i18n/messages/position.ts');

  it('ngày có sự kiện thì hiện từng loại; ngày không có thì không có danh sách sự kiện', () => {
    const rows = m.toProjectionChartRows(DAYS);
    expect(rows.filter((r) => m.hasEvent(r)).map((r) => r.date)).toEqual(['2026-11-28', '2026-11-29']);
    expect(chart).toContain('hasEvent(row) &&');
    expect(chart).toContain('c.eventPlanned(kg(row.plannedKg))');
    expect(chart).toContain('c.eventInTransit(kg(row.inTransitKg))');
    expect(chart).toContain('c.eventSuggested(kg(row.suggestedKg))');
  });

  it('tooltip ghi ngày và tồn từng tầng kèm chữ trạng thái; có phím mũi tên (accessibilityLayer); role="img" + aria-label', () => {
    expect(chart).toContain('date(row.date)');
    expect(chart).toContain('c.stockLine(kg(row.stock1), c.state[row.state1])');
    expect(chart).toContain('c.stockLine(kg(row.stock2), c.state[row.state2])');
    expect(chart).toContain('accessibilityLayer');
    expect(chart).toContain('role="img" aria-label={alt}');
  });

  it('chữ VI và EN đủ khóa; văn bản thay thế nêu số ngày, khoảng ngày, tồn âm / dưới mức an toàn, điểm thấp nhất, mức an toàn', async () => {
    const mod = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'i18n/messages/position.ts')).href)) as Record<string, { projection: { chart: Record<string, unknown> } }>;
    const exported = Object.values(mod).filter((v) => v && typeof v === 'object' && 'projection' in v);
    expect(exported.length).toBeGreaterThanOrEqual(2);
    for (const msgs of exported) {
      const c = msgs.projection.chart as {
        scheduled: string;
        suggested: string;
        safety(kg: string): string;
        state: Record<State, string>;
        stockLine(kg: string, s: string): string;
        eventPlanned(kg: string): string;
        alt(p: unknown): string;
      };
      expect(c.scheduled).toBeTruthy();
      expect(c.suggested).toBeTruthy();
      expect(c.state.NEGATIVE).toBeTruthy();
      expect(c.state.BELOW_SAFETY).toBeTruthy();
      expect(c.safety('500')).toContain('500');
      expect(c.stockLine('120', c.state.NEGATIVE)).toContain('120');
      const alt = c.alt({ days: 28, from: 'A', to: 'B', negative1: 3, below1: 2, negative2: 1, below2: 4, lowest: { date: 'D', kg: '-90' }, safety: '500' });
      for (const x of ['28', 'A', 'B', '3', '2', '1', '4', 'D', '-90', '500']) expect(alt).toContain(x);
      expect(c.alt({ days: 28, from: 'A', to: 'B', negative1: 0, below1: 0, negative2: 0, below2: 0, lowest: null, safety: null })).not.toContain('null');
    }
    expect(vi).toBeDefined();
    expect(msg).toContain('chart: {');
  });
});
