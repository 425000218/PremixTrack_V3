// Bảng điều khiển vừa một màn hình (US-VIE-01 AC-VIE-01.10 → .15; chủ dự án duyệt 20/11/2026, UI-2 30/11/2026; sửa 02/12/2026: về bố cục trước UI-2, 2A).
// Phần React kiểm bằng quét mã nguồn (cùng thông lệ với dashboardTabSchedule.test.ts); số liệu do server tính, test đáp án tính tay ở dashboardUrgentPairs.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { en as dashEn, vi as dashVi } from '../../../client/src/i18n/messages/dashboard.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

describe('AC-VIE-01.10: thẻ "Cặp cần xử lý ngay" (bảng gọn của UI-2, cột giữa từ 02/12/2026)', () => {
  const card = read('dashboard/UrgentPairsCard.tsx');

  it('bảng mỗi cặp một hàng: chip mức (chỉ chữ), nhà máy, mã và tên nguyên liệu, DOI, cờ; hàng mở chi tiết cặp ở Vị thế bằng ?open=; cuối thẻ có liên kết sang Vị thế', () => {
    expect(card).toContain('<table');
    expect(card).toContain('<thead');
    for (const col of ['u.colLevel', 'u.colFactory', 'u.colMaterial', '{u.doi}']) expect(card, col).toContain(col);
    expect(card).toContain('positionOpenPath(snapshotDate, p.factoryId, p.materialId)');
    expect(card).not.toContain('LevelIcon'); // Sửa 03/12/2026 (chủ dự án bỏ icon mức, chỉ chữ + màu)
    expect(card).toContain('LEVEL_BADGE[p.level]');
    expect(card).toContain('p.factoryCode');
    expect(card).toContain('p.materialCode');
    expect(card).toContain('p.materialName');
    expect(card).toContain('doi(p.doi)');
    expect(card).toContain('flagLabel(t, f)');
    expect(card).toContain('u.viewAll');
    expect(card).toContain('to={viewAllTo}');
    expect(card).toContain('overflow-y-auto'); // cuộn trong thẻ
  });

  it('cả hàng bấm được (liên kết phủ hàng `relative`), hàng Nguy cấp / Cảnh báo tô nền như bảng Vị thế (LEVEL_ROW); ở màn hẹp chip mức vẫn hiện chữ', () => {
    expect(card).toMatch(/<tr[^>]*className=\{`relative /);
    expect(card).toContain("after:absolute after:inset-0 after:content-['']");
    expect(card).toContain('LEVEL_ROW[p.level]');
    expect(card).not.toContain('max-sm:sr-only'); // không còn icon thay chữ nên chữ phải luôn thấy
    expect(card).toContain('{levelLabel(t, p.level)}</span>');
    expect(card).toContain('aria-label={u.rowAria(');
  });

  it('G3: giao diện không lọc mức, không xếp, không cắt danh sách cặp và không tính số; không tự suy ngày hết hàng từ DOI', () => {
    expect(card).not.toMatch(/\.sort\(|\.reduce\(|\.toSorted\(|Math\./);
    expect(card).not.toMatch(/level\s*===|\.level\s*!==/);
    expect(card).not.toMatch(/addDays|stockout/i);
    expect(card).toContain('urgent.items.map(');
    expect(card).toContain('urgent.byLevel[level]');
    expect(card).toContain('urgent.total');
  });

  it('nhiều cờ không đè chữ: cờ nằm dưới tên nguyên liệu, chip cờ cắt bằng truncate kèm title đầy đủ, tối đa 2 chip rồi "+N"', () => {
    expect(card).toMatch(/title=\{flagLabel\(t, f\)\}[^>]*max-w-full truncate/s);
    expect(card).toContain('MAX_FLAG_CHIPS = 2');
    expect(card).toContain('+{hidden.length}');
    expect(card).toContain('table-fixed'); // cột cố định, cột nguyên liệu co giãn, không đẩy bảng tràn ngang
    expect(read('dashboard/DeliveryScheduleCard.tsx')).toContain('flex flex-wrap items-center gap-1'); // nút đổi ngày xuống dòng khi cột hẹp
  });

  it('thẻ nhận dữ liệu từ summary.urgentPairs, không tự suy từ ma trận', () => {
    const page = read('dashboard/DashboardPage.tsx');
    expect(page).toContain('<UrgentPairsCard urgent={data.urgentPairs}');
    expect(card).not.toContain('matrix');
  });
});

// Sửa 02/12/2026 (chủ dự án chọn về bố cục trước UI-2, 2A): dải tỷ lệ mức và dòng tín hiệu của UI-2 bỏ; khôi phục hàng 6 thẻ KPI, vòng "Cơ cấu mức cặp" và dải cuối.
// Sửa 03/12/2026 (chủ dự án bỏ icon mức, chỉ chữ + màu); hàng thẻ KPI cao (ô biểu tượng, số, "cặp") đổi sang dải thẻ đếm dùng chung với Vị thế.
describe('AC-VIE-01.13: dải 6 thẻ đếm dùng chung với Vị thế (sửa 03/12/2026)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const strip = read('ui/LevelStrip.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));

  it('Dashboard và Vị thế cùng dùng LevelStrip (một kiểu thẻ); không còn thẻ KPI riêng', () => {
    for (const f of ['dashboard/DashboardPage.tsx', 'position/PositionPage.tsx']) expect(read(f), f).toContain('<LevelStrip');
    expect(page).not.toMatch(/function Tile\(|function BlockedTile\(|lucide-react/);
    expect(strip.match(/\$\{LEVEL_TILE\[level\]\}/g), 'một chip cho cả nút lẫn liên kết').toHaveLength(1);
  });

  it('5 thẻ mức theo thứ tự LEVELS (nặng → nhẹ), mỗi thẻ là liên kết sang Vị thế lọc đúng mức (giữ bộ lọc trang)', () => {
    expect(read('ui/levelStyle.ts')).toContain("export const LEVELS = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'] as const;");
    expect(strip).toContain('LEVELS.map((level) =>');
    expect(strip).toMatch(/<Link key=\{level\} to=\{mode\.levelTo\(level\)\}[^>]*aria-label=\{mode\.levelAria\(level\)\}/);
    expect(overview).toContain('levelTo={(level) => `/position?${positionQuery(filters, snapshotDate, { level })}`}');
    expect(overview).toContain('levelAria={(level) => d.levelAria(levelLabel(t, level), data.summary.byLevel[level])}');
    expect(read('position/PositionPage.tsx')).toContain("params.get('level')");
  });

  it('thẻ "Tồn bị khóa" như ở Vị thế (kg), số cặp ở title; là liên kết /blocks chỉ khi có block.view; không tỷ lệ khóa (Q-017)', () => {
    expect(page).toContain("can(user, 'block.view')");
    expect(overview).toContain('value={`${kg(data.summary.blocked.kg)} kg`}');
    expect(overview).toContain('d.blocked.pairs(data.summary.blocked.pairs)');
    expect(overview).toContain("to={canViewBlocks ? '/blocks' : undefined}");
    expect(overview).not.toMatch(/blocked\.kg\s*\/|percent/);
  });

  it('dải 6 thẻ chia 2 / 3 / 6 cột theo bề rộng của chính dải; G3: số lấy nguyên từ summary của server', () => {
    expect(strip).toContain("const GRID_SIX = 'grid grid-cols-2 gap-2 @min-[480px]:grid-cols-3 @min-[940px]:grid-cols-[repeat(6,minmax(0,auto))]';");
    expect(overview).toContain('counts={data.summary.byLevel}');
    expect(overview).not.toMatch(/\.reduce\(|Math\./);
  });
});

describe('AC-VIE-01.11: thẻ "Cơ cấu mức cặp" (vòng tròn, khôi phục 2A 02/12/2026)', () => {
  const card = read('dashboard/LevelShareCard.tsx');

  it('vòng SVG role="img" kèm aria-label tóm tắt, tổng số cặp ở giữa; chú giải 5 mức chấm màu + chữ + số + %, bấm sang Vị thế lọc mức', () => {
    expect(card).toContain('<svg viewBox="0 0 40 40" role="img" aria-label={s.aria(');
    expect(card).toContain('{fmt.int(total)}');
    expect(card).toContain('LEVEL_DOT[x.level]'); // Sửa 03/12/2026 (chủ dự án bỏ icon mức, chỉ chữ + màu)
    expect(card).not.toContain('LevelIcon');
    expect(card).toContain('fmt.int(x.count)');
    expect(card).toContain('{x.percent}%');
    expect(card).toContain('to={levelTo(x.level)}');
    expect(card).toContain('.filter((x) => x.percent > 0)'); // cung 0 % không vẽ
    expect(read('dashboard/DashboardPage.tsx')).toContain('<LevelShareCard shares={data.levelShares} total={data.summary.total}');
  });

  it('G3: % lấy nguyên từ server (levelShares), giao diện không chia, không đếm; độ dài cung = percent (chỉ trừ khe hở hình học)', () => {
    expect(card).not.toMatch(/\/\s*total|\.reduce\(|\* ?100/);
    expect(card).toContain('shares.map(');
    expect(card).toContain('Math.max(x.percent - gap, 0.01)');
  });

  it('màu cung qua LEVEL_ARC của ui/levelStyle.ts (một nơi), không mã màu; không import Recharts (AC-RPT-00.11)', () => {
    expect(card).toContain('${LEVEL_ARC[a.level]}');
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|stroke-level-/);
    for (const f of ['DashboardPage.tsx', 'UrgentPairsCard.tsx', 'LevelShareCard.tsx', 'DeliveryScheduleCard.tsx']) expect(read(`dashboard/${f}`), f).not.toMatch(/from ['"]recharts/);
    expect(existsSync(path.join(client, 'dashboard/LevelBand.tsx')), 'dải tỷ lệ UI-2 đã bỏ').toBe(false);
  });
});

describe('AC-VIE-01.17: rê chuột / focus ở vòng "Cơ cấu mức cặp" (03/12/2026)', () => {
  const card = read('dashboard/LevelShareCard.tsx');

  it('cung: rê chuột đặt mức đang trỏ (kèm vị trí), bấm mở Vị thế đúng mức; cung đang trỏ dày hơn, cung khác mờ', () => {
    expect(card).toContain('onMouseMove={(e) => point(a.level, e)}');
    expect(card).toContain('onMouseLeave={() => setHover(null)}');
    expect(card).toContain('onClick={() => navigate(levelTo(a.level))}');
    expect(card).toContain('strokeWidth={hover?.level === a.level ? 7 : 5}');
    expect(card).toContain("hover && hover.level !== a.level ? 'opacity-40' : ''");
  });

  it('chú giải: chuột và bàn phím (focus / blur) cho cùng hiệu ứng, mục đang trỏ được tô nền, có vòng focus', () => {
    for (const h of ['onMouseEnter', 'onFocus']) expect(card).toContain(`${h}={() => setHover({ level: x.level })}`);
    expect(card).toContain('onBlur={() => setHover(null)}');
    expect(card).toContain("hover?.level === x.level ? 'bg-primary-tint' : ''");
    expect(card).toContain('FOCUS_RING');
  });

  it('nhãn nổi: tên mức, số cặp và % của server; không chặn chuột; chuyển động ngắn bằng token và tắt khi giảm chuyển động', () => {
    const tip = card.slice(card.indexOf('data-testid="share-tooltip"'), card.indexOf('<ul '));
    for (const part of ['levelLabel(t, tip.level)', 'fmt.int(tip.count)', '{tip.percent}%', 'LEVEL_DOT[tip.level]']) expect(tip, part).toContain(part);
    expect(card).toContain('pointer-events-none absolute');
    expect(card).toContain('motion-safe:transition-[stroke-width,opacity] motion-safe:duration-(--dur-fast)');
  });

  it('chấm chú giải cùng token màu với cung (LEVEL_DOT khớp LEVEL_ARC)', async () => {
    const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(client, 'ui/levelStyle.ts')).href)) as { LEVELS: string[]; LEVEL_ARC: Record<string, string>; LEVEL_DOT: Record<string, string> };
    for (const l of m.LEVELS) expect(m.LEVEL_DOT[l], l).toBe(m.LEVEL_ARC[l].replace(/^stroke-/, 'bg-'));
  });
});

describe('AC-VIE-01.18: căn số trên Bảng điều khiển (03/12/2026)', () => {
  const strip = read('ui/LevelStrip.tsx');

  it('thẻ đếm: cùng hàng số sát phải, không đủ chỗ thì số xuống dưới thẳng mép chip (flex-wrap + justify-between), tabular-nums', () => {
    const tile = strip.match(/const LINK_TILE = '([^']*)'/)![1].split(' ');
    expect(tile).toEqual(expect.arrayContaining(['flex', 'flex-wrap', 'items-center', 'content-center', 'justify-between']));
    expect(strip).toMatch(/const LINK_VALUE = '[^']*whitespace-nowrap[^']*tabular-nums'/);
    expect(strip.match(/className=\{LINK_VALUE\}/g), 'thẻ mức và thẻ Tồn bị khóa').toHaveLength(2);
  });

  it('bảng cặp: hàng căn theo đường chữ, DOI căn phải', () => {
    const card = read('dashboard/UrgentPairsCard.tsx');
    expect(card).toContain('align-baseline');
    expect(card).toContain('text-right font-semibold tabular-nums">{doi(p.doi)}');
  });

  it('lịch giao: số tấn của NCC và của từng dòng cùng một cột phải (cùng đệm ngang px-2)', () => {
    const card = read('dashboard/DeliveryScheduleCard.tsx');
    expect(card).toContain('grid-cols-[minmax(0,1fr)_auto]');
    expect(card.match(/whitespace-nowrap(?: shrink-0)? text-right[^"]*tabular-nums/g), 'số tấn của NCC và của dòng không xuống dòng').toHaveLength(2);
    expect(card).toContain('block truncate text-xs'); // cột hẹp thì cắt tên nguyên liệu
    expect(card).toContain('border-b border-line px-2 pb-1');
    expect(card).not.toMatch(/order-[123]|sm:w-24/);
  });

  it('chú giải cơ cấu: hai cột số rộng cố định, căn phải, tabular-nums', () => {
    const card = read('dashboard/LevelShareCard.tsx');
    expect(card).toContain('w-10 text-right font-semibold tabular-nums');
    expect(card).toContain('w-12 text-right tabular-nums');
  });
});

describe('AC-VIE-01.15: dải cuối "Cờ dữ liệu" + "Lần nạp gần nhất" (2A, 02/12/2026)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));
  const footer = overview.slice(overview.indexOf('dashboard-footer'));

  it('một thẻ ở cuối gom cờ dữ liệu (chip bấm sang Vị thế lọc cờ) và lần nạp gần nhất; không còn dòng tín hiệu UI-2', () => {
    expect(footer).toContain('dashboard-flags');
    expect(footer).toContain('dashboard-imports');
    expect(footer).toContain('positionQuery(filters, snapshotDate, { flag })');
    expect(page).not.toMatch(/dashboard-signals|const SIGNAL\b/);
  });

  it('chi tiết lần nạp mở lên trên (dải nằm cuối trang), không tràn mép trái ở màn hẹp', () => {
    expect(footer).toContain('absolute bottom-full z-20 mb-2 grid');
    expect(footer).toContain('max-sm:left-0 sm:right-0');
  });
});

describe('AC-VIE-01.12: bố cục một màn hình (2A, 02/12/2026)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));

  it('thứ tự: 6 thẻ KPI → ba cột Lịch NCC giao | Cặp cần xử lý ngay | Cơ cấu mức cặp → dải cờ + lần nạp; chiều cao ba cột theo màn hình', () => {
    const kpis = overview.indexOf('dashboard-kpis');
    const schedule = overview.indexOf('<DeliveryScheduleCard');
    const urgent = overview.indexOf('<UrgentPairsCard');
    const share = overview.indexOf('<LevelShareCard');
    const footer = overview.indexOf('dashboard-footer');
    expect(kpis).toBeGreaterThan(-1);
    expect(kpis).toBeLessThan(schedule);
    expect(schedule).toBeLessThan(urgent);
    expect(urgent).toBeLessThan(share);
    expect(share).toBeLessThan(footer);
    expect(overview).toContain('lg:h-[clamp(');
    expect(overview).toContain("'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,0.85fr)]'");
    expect(overview).toContain("'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]'"); // không có quyền lịch: hai cột
  });

  it('ma trận không ở tab Tổng quan (giữ tab "Ma trận"); thẻ lịch chỉ gắn khi có quyền; bộ lọc không vạch trái (giữ từ UI-2)', () => {
    expect(overview).not.toContain('dashboard-matrix');
    expect(overview).not.toContain('d.matrix.');
    expect(page).toContain('{canViewSchedule && <DeliveryScheduleCard');
    const filter = page.slice(page.indexOf('const filterBar'), page.indexOf('<Field'));
    expect(filter).not.toMatch(/border-l-4|border-l-primary/);
  });

  it('lần tải đầu dùng khung xương .skeleton (UI-1), chữ "đang tải" vẫn cho trình đọc màn hình', () => {
    expect(page).toContain('data-testid="dashboard-loading"');
    expect(page).toContain('className="skeleton');
    expect(page).toContain('<span className="sr-only">{t.common.loading}</span>');
  });

  it('VI và EN có đủ chữ cho thẻ KPI, bảng cặp, vòng cơ cấu và tồn bị khóa', () => {
    expect(Object.keys(dashVi.urgent)).toEqual(Object.keys(dashEn.urgent));
    expect(Object.keys(dashVi.share)).toEqual(Object.keys(dashEn.share));
    expect(Object.keys(dashVi.blocked)).toEqual(Object.keys(dashEn.blocked));
    expect(dashVi.urgent.title).toBe('Cặp cần xử lý ngay');
    expect(dashVi.share.title).toBe('Cơ cấu mức cặp');
    expect(dashEn.share.title).toBe('Level mix');
    expect(dashEn.share.pairs(72)).toBe('pairs');
  });
});
