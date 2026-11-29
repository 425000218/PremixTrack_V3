// Giao diện tab "Biến động dự báo" (R4, M15 bước B6; US-RPT-04, làm lại 25/11/2026, Q-131): hình học đường biến động (AC-RPT-04.4), tab chỉ vẽ,
// không tính (AC-RPT-00.10), màu và biểu tượng, không còn biểu đồ nhà máy, không còn ô chọn tháng. Test nạp thẳng file thuần và quét mã nguồn như reportsUi.test.ts;
// đo trình duyệt (375 / 768 / 1536 px) ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (p: string) => readFileSync(path.join(clientSrc, p), 'utf8');
const noComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

interface Spark {
  segments: { x: number; y: number; last: boolean }[][];
  path: string;
  points: { x: number; y: number; last: boolean }[];
}
interface SparkModule {
  sparkGeometry(cells: readonly (number | null)[], width: number, height: number, pad?: number): Spark | null;
}
const { sparkGeometry } = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'reports/forecastSparkline.ts')).href)) as SparkModule;

describe('AC-RPT-04.4: đường biến động (hình học)', () => {
  // Cột mới nhất trước: [08/11, 01/11, 15/10, 01/10] = BD·X [945, 900, 1200, 1000] → vẽ cũ → mới: 1000, 1200, 900, 945.
  const bdx = sparkGeometry([945, 900, 1200, 1000], 120, 30)!;

  it('vẽ từ cũ (trái) sang mới (phải): bốn điểm, x tăng dần, điểm đầu là bản cũ nhất (1000)', () => {
    expect(bdx.points).toHaveLength(4);
    const xs = bdx.points.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs[0]).toBe(4);
    expect(xs[3]).toBe(116);
  });

  it('chiều cao theo min–max của dòng: 1200 (lớn nhất) ở trên cùng, 900 (nhỏ nhất) ở dưới cùng; chấm cuối là bản mới nhất', () => {
    const ys = bdx.points.map((p) => p.y);
    expect(ys[1]).toBe(4); // 1200
    expect(ys[2]).toBe(26); // 900
    expect(ys[0]).toBeGreaterThan(ys[1]);
    expect(ys[0]).toBeLessThan(ys[2]);
    expect(bdx.points.map((p) => p.last)).toEqual([false, false, false, true]);
    expect(bdx.path).toMatch(/^M4\.0 \d+\.\d L/);
  });

  it('bản không có dòng thì không có điểm và đường đứt chỗ đó, không nội suy (BR-79): [—, 500, —, 480] → hai đoạn một điểm, không có path', () => {
    const g = sparkGeometry([480, null, 500, null], 120, 30)!;
    expect(g.points).toHaveLength(2);
    expect(g.segments.map((s) => s.length)).toEqual([1, 1]);
    expect(g.path).toBe('');
    // Điểm ở vị trí cột thứ 2 (cũ → mới: —, 500, —, 480) → x = 4 + 1 × 37.33 và x = 116.
    expect(g.points.map((p) => p.x)).toEqual([4 + (112 / 3) * 1, 116]);
  });

  it('một ô trống giữa hai đoạn dài: path gồm hai đoạn M…L tách nhau', () => {
    const g = sparkGeometry([5, 4, null, 2, 1], 120, 30)!; // cũ → mới: 1, 2, —, 4, 5
    expect(g.segments.map((s) => s.length)).toEqual([2, 2]);
    expect((g.path.match(/M/g) ?? []).length).toBe(2);
  });

  it('mọi điểm bằng nhau → đường nằm giữa; không có số nào → null (hiện "—")', () => {
    const flat = sparkGeometry([300, 300], 120, 30)!;
    expect(flat.points.map((p) => p.y)).toEqual([15, 15]);
    expect(sparkGeometry([null, null], 120, 30)).toBeNull();
    expect(sparkGeometry([], 120, 30)).toBeNull();
  });

  it('chấm nổi bật là bản mới nhất CÓ số khi bản mới nhất trống', () => {
    const g = sparkGeometry([null, 10, 20], 120, 30)!;
    expect(g.points.map((p) => p.last)).toEqual([false, true]);
  });
});

describe('tab Biến động dự báo chỉ vẽ, không tính (AC-RPT-00.10, AC-RPT-04.3, G3)', () => {
  const tab = noComments(read('reports/ForecastChangesTab.tsx'));
  const api = noComments(read('reports/forecastApi.ts'));

  it('không cộng, trừ, chia số liệu và không làm tròn trong tab, API client và hình học', () => {
    for (const code of [tab, api]) {
      expect(code).not.toMatch(/\.reduce\(|Math\.round|Math\.abs|\.toFixed\(|\/ *100|\* *100/);
      expect(code).not.toMatch(/diffKg\s*[-+*/]|\.pct\s*[-+*/]|Kg\s*-\s*\w*Kg/);
    }
  });

  it('chênh, %, chip "Mới", tổng và hướng đến từ API: tab chỉ đọc compare.isNew, pct, direction, diffKg và total', () => {
    expect(tab).toContain('c.isNew');
    expect(tab).toContain("c.direction === 'UP'");
    expect(tab).toContain("c.direction === 'DOWN'");
    expect(tab).toContain('data.total');
  });

  it('AC-RPT-04.4: dòng giảm nền đỏ nhạt (token mc-critical) kèm ▼, dòng tăng ▲ xanh (token success); chữ, dấu và mũi tên, không chỉ màu', () => {
    expect(tab).toContain('mc-critical-bg');
    expect(tab).toContain('text-mc-critical-fg');
    expect(tab).toContain('text-success');
    expect(tab).toContain('▲');
    expect(tab).toContain('▼');
    expect(tab).toContain('m.up');
    expect(tab).toContain('m.down');
    expect(tab).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/); // màu chỉ từ token của brand.css
  });

  it('AC-RPT-04.4: hai cột ngày đang so, cột "So sánh" và "Chênh" tô đậm ở tiêu đề (headClassName của DataTable)', () => {
    expect(tab).toMatch(/headClassName: compared\.has\(date\)/);
    expect(read('ui/DataTable.tsx')).toMatch(/\$\{c\.headClassName \?\? ''\}/);
  });

  it('Q-131: bỏ ô chọn tháng, bỏ biểu đồ đường theo nhà máy và nhãn "đang dùng"', () => {
    expect(tab).not.toMatch(/periodMonth:|getForecastMonths|TrendLineChart|inUse/);
    expect(api).not.toMatch(/getForecastMonths|ReportChartData|inUse/);
    const i18n = read('i18n/messages/reportsForecast.ts');
    expect(i18n).not.toMatch(/inUse|chartTitle|đang dùng/);
  });

  it('AC-RPT-04.1, .2: gọi một API duy nhất; các lần nạp, bản mới, bản trước gửi qua `versions`, `newVersion`, `oldVersion`; luôn giữ ít nhất 2 lần nạp', () => {
    expect(api).toContain('/reports/forecast-changes?');
    expect(tab).toMatch(/versions: chosen\?\.join\(','\)/);
    expect(tab).toMatch(/if \(next\.length < 2\) return;/);
    expect(tab).toContain('m.versions.latest6');
    expect(tab).toContain('m.versions.all');
  });

  it('AC-RPT-04.5: bộ lọc nhà máy, nhóm, loại, "chỉ dòng có thay đổi", "chỉ dòng giảm"; phân trang, sắp xếp, tìm do DataTable và API', () => {
    for (const key of ['factoryId', 'materialGroup', 'category', 'changedOnly', 'decreasedOnly']) expect(tab).toContain(key);
    expect(tab).toContain('<DataTable');
    expect(tab).toContain('sortKey: `date:${date}`');
    expect(tab).toContain("sortKey: 'comparePct'");
  });
});

describe('AC-RPT-04.1, .2, .4 (25/11/2026): cột ngày cũ → mới và chú thích chấm', () => {
  const tab = noComments(read('reports/ForecastChangesTab.tsx'));

  it('AC-RPT-04.4: mỗi chấm mang chỉ số cột của API (mới nhất trước) để gắn ngày nạp: [945, 900, 1200, 1000] → chấm đầu vẽ (cũ nhất) có index 3, chấm cuối index 0', () => {
    const g = sparkGeometry([945, 900, 1200, 1000], 120, 30)!;
    expect(g.points.map((p) => p.index)).toEqual([3, 2, 1, 0]);
    const gap = sparkGeometry([480, null, 500, null], 120, 30)!;
    expect(gap.points.map((p) => p.index)).toEqual([2, 0]); // ô trống không có chấm, không có chú thích
  });

  it('AC-RPT-04.4: chú thích mỗi chấm là <title> trong SVG "ngày · dự báo Tn: kg kg"; không thêm thư viện', () => {
    expect(tab).toContain('<title>{describe(p.index, cells[p.index] as number)}</title>');
    expect(tab).toMatch(/fmt\.date\(selected\[index\], TIME_ZONE\)\} · \$\{m\.versions\.monthTag\(monthOf\(selected\[index\]\)\)\}: \$\{fmt\.kg\(kg\)\} kg/);
  });

  it('AC-RPT-04.1: cột ngày xếp cũ → mới (đảo `selected` khi hiển thị, `cells` giữ nguyên chỉ số) nên bản mới nhất sát cột "Biến động"', () => {
    expect(tab).toMatch(/const columnDates = selected\.map\(\(date, i\) => \(\{ date, i \}\)\)\.reverse\(\);/);
    expect(tab).toContain('...columnDates.map<Column<ForecastCompareRow>>(({ date, i }) => ({');
    expect(tab).toContain('render: (r) => cell(r.cells[i]),');
    expect(tab).toContain("headClassName: compared.has(date)"); // tiêu đề hai cột đang so vẫn theo ngày, không theo vị trí
  });

  it('AC-RPT-04.2: hàng chip và hai ô chọn cũng cũ → mới; "Bản trước" bên trái, "Bản mới" bên phải', () => {
    expect(tab).toContain('const versionsOldFirst = [...versions].reverse();');
    expect(tab).toContain('versionsOldFirst.map((v) =>');
    expect((tab.match(/versionsOldFirst\.map\(versionOption\)/g) ?? []).length).toBe(2);
    expect(tab).toMatch(/order-2 flex flex-col gap-1 text-xs text-fg-muted">\s*\{m\.compare\.oldVersion\}/);
    expect(tab).toMatch(/order-4 flex flex-col gap-1 text-xs text-fg-muted">\s*\{m\.compare\.newVersion\}/);
  });
});

describe('AC-RPT-04.8: hàng tổng dính trên tiêu đề (kiểm tĩnh)', () => {
  const tab = noComments(read('reports/ForecastChangesTab.tsx'));

  it('AC-RPT-04.8: không còn dòng tổng trong thân bảng; thân bảng chỉ là các dòng của trang', () => {
    expect(tab).not.toMatch(/'TOTAL'|TableRow|r\.kind/);
    expect(tab).toContain('rows={data?.rows ?? []}');
    expect(tab).toContain('rowKey={(r) => `${r.factoryId}|${r.materialId}`}');
    expect(read('i18n/messages/reportsForecast.ts')).not.toMatch(/Tổng đang lọc ·|Filtered total/);
  });

  it('AC-RPT-04.8: bật hàng tổng của DataTable (vẽ trước tiêu đề, dính mép trên) khi có dòng', () => {
    expect(tab).toContain('const total = data && data.rows.length > 0 ? data.total : null;');
    expect(tab).toContain('summaryLabel={total ? m.summary.label : undefined}');
  });

  it('AC-RPT-04.8: ô tổng lấy từ data.total: số dòng + đang lọc/tất cả, cột lần nạp, đường biến động, So sánh, Chênh; Nhóm và Nhà máy trống', () => {
    expect(tab).toContain('m.summary.rows(fmt.int(total.rowCount))');
    expect(tab).toContain('{filtered ? m.summary.filtered : m.summary.all}');
    expect(tab).toContain("const filtered = query.search.trim() !== '' || activeFilters > 0;");
    expect(tab).toContain('summary: total && cell(total.cells[i]),');
    expect(tab).toContain('summary: total && sparkline(total.cells),');
    expect(tab).toContain('summary: total && compareCell(total.compare),');
    expect(tab).toContain('summary: total && diffCell(total.compare),');
    expect((tab.match(/summary: total &&/g) ?? []).length, 'đúng năm khai báo: Mã NL, cột lần nạp, Biến động, So sánh, Chênh').toBe(5);
  });
});
