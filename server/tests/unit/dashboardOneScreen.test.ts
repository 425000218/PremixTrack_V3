// Bảng điều khiển vừa một màn hình (US-VIE-01 AC-VIE-01.10 → .15; chủ dự án duyệt 20/11/2026, UI-2 30/11/2026; sửa 02/12/2026: về bố cục trước UI-2, 2A).
// Phần React kiểm bằng quét mã nguồn (cùng thông lệ với dashboardTabSchedule.test.ts); số liệu do server tính, test đáp án tính tay ở dashboardUrgentPairs.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en as dashEn, vi as dashVi } from '../../../client/src/i18n/messages/dashboard.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

describe('AC-VIE-01.10: thẻ "Cặp cần xử lý ngay" (bảng gọn của UI-2, cột giữa từ 02/12/2026)', () => {
  const card = read('dashboard/UrgentPairsCard.tsx');

  it('bảng mỗi cặp một hàng: chip mức (biểu tượng + chữ), nhà máy, mã và tên nguyên liệu, DOI, cờ; hàng mở chi tiết cặp ở Vị thế bằng ?open=; cuối thẻ có liên kết sang Vị thế', () => {
    expect(card).toContain('<table');
    expect(card).toContain('<thead');
    for (const col of ['u.colLevel', 'u.colFactory', 'u.colMaterial', '{u.doi}']) expect(card, col).toContain(col);
    expect(card).toContain('positionOpenPath(snapshotDate, p.factoryId, p.materialId)');
    expect(card).toContain('<LevelIcon level={p.level}');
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

  it('cả hàng bấm được (liên kết phủ hàng `relative`), hàng Nguy cấp / Cảnh báo tô nền như bảng Vị thế (LEVEL_ROW); ở màn hẹp chip mức chỉ còn biểu tượng, chữ cho trình đọc màn hình', () => {
    expect(card).toMatch(/<tr[^>]*className=\{`relative /);
    expect(card).toContain("after:absolute after:inset-0 after:content-['']");
    expect(card).toContain('LEVEL_ROW[p.level]');
    expect(card).toContain('max-sm:sr-only');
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
describe('AC-VIE-01.13: hàng 6 thẻ KPI (5 mức + Tồn bị khóa) (2A, 02/12/2026)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));

  it('5 thẻ mức theo thứ tự nặng → nhẹ, mỗi thẻ là liên kết sang Vị thế lọc đúng mức (giữ bộ lọc trang); thẻ thứ 6 "Tồn bị khóa" kèm kg', () => {
    expect(page).toContain("const LEVELS_ORDER: readonly AlertLevel[] = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'];");
    expect(overview).toContain('LEVELS_ORDER.map((level) =>');
    expect(overview).toContain('to={`/position?${positionQuery(filters, snapshotDate, { level })}`}');
    expect(overview).toContain('aria-label={d.levelAria(levelLabel(t, level), data.summary.byLevel[level])}');
    expect(overview).toContain('<BlockedTile');
    expect(overview).toContain('d.blocked.hint(kg(data.summary.blocked.kg))');
    expect(read('position/PositionPage.tsx')).toContain("params.get('level')");
  });

  it('thẻ mức: ô biểu tượng qua LevelIcon tô theo LEVEL_CLASS (chỉ Nguy cấp đỏ, Cảnh báo vàng; ba mức kia trung tính); thẻ khóa không dùng màu mức', () => {
    const tile = page.slice(page.indexOf('function Tile('), page.indexOf('function BlockedTile('));
    expect(tile).toContain('${LEVEL_CLASS[level]}');
    expect(tile).toContain('<LevelIcon level={level} className="size-4" />');
    const blocked = page.slice(page.indexOf('function BlockedTile('), page.indexOf('export function DashboardPage'));
    expect(blocked).not.toMatch(/LEVEL_|LevelIcon|bg-primary|text-primary/);
    expect(blocked).toContain('border border-line bg-surface-muted text-fg');
  });

  it('tồn bị khóa chỉ là liên kết sang /blocks khi có block.view; không có tỷ lệ khóa (Q-017)', () => {
    expect(page).toContain("can(user, 'block.view')");
    expect(overview).toMatch(/canViewBlocks \? \(\s*<Link to="\/blocks"/);
    expect(overview).not.toMatch(/blocked\.kg\s*\/|percent/);
  });

  it('lưới 2 cột (hẹp) → 3 cột (sm) → 6 cột (lg); G3: số lấy nguyên từ summary của server', () => {
    expect(overview).toContain('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6');
    expect(overview).toContain('fmt.int(data.summary.byLevel[level])');
    expect(overview).not.toMatch(/\.reduce\(|Math\./);
  });
});

describe('AC-VIE-01.11: thẻ "Cơ cấu mức cặp" (vòng tròn, khôi phục 2A 02/12/2026)', () => {
  const card = read('dashboard/LevelShareCard.tsx');

  it('vòng SVG role="img" kèm aria-label tóm tắt, tổng số cặp ở giữa; chú giải 5 mức biểu tượng + chữ + số + %, bấm sang Vị thế lọc mức', () => {
    expect(card).toContain('<svg viewBox="0 0 40 40" role="img" aria-label={s.aria(');
    expect(card).toContain('{fmt.int(total)}');
    expect(card).toContain('<LevelIcon level={x.level}');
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
    expect(card).toContain('className={LEVEL_ARC[a.level]}');
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|stroke-level-/);
    for (const f of ['DashboardPage.tsx', 'UrgentPairsCard.tsx', 'LevelShareCard.tsx', 'DeliveryScheduleCard.tsx']) expect(read(`dashboard/${f}`), f).not.toMatch(/from ['"]recharts/);
    expect(existsSync(path.join(client, 'dashboard/LevelBand.tsx')), 'dải tỷ lệ UI-2 đã bỏ').toBe(false);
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
    expect(dashVi.blocked.hint('999,5')).toBe('999,5 kg đang khóa');
    expect(dashEn.pairsUnit(1)).toBe('pair');
    expect(dashEn.pairsUnit(8)).toBe('pairs');
    expect(dashEn.share.pairs(72)).toBe('pairs');
  });
});
