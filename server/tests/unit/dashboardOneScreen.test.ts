// Bảng điều khiển vừa một màn hình, bố cục ba cột (US-VIE-01 AC-VIE-01.10 → .12, chủ dự án duyệt 20/11/2026). Phần React kiểm bằng quét mã nguồn
// (cùng thông lệ với dashboardTabSchedule.test.ts); số liệu của hai thẻ mới do server tính, test đáp án tính tay ở dashboardUrgentPairs.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en as dashEn, vi as dashVi } from '../../../client/src/i18n/messages/dashboard.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

describe('AC-VIE-01.10: thẻ "Cặp cần xử lý ngay"', () => {
  const card = read('dashboard/UrgentPairsCard.tsx');

  it('mỗi dòng mở chi tiết cặp ở Vị thế bằng ?open=, có biểu tượng mức, nhà máy, mã và tên nguyên liệu, DOI, cờ; cuối thẻ có liên kết sang Vị thế', () => {
    expect(card).toContain('positionOpenPath(snapshotDate, p.factoryId, p.materialId)');
    expect(card).toContain('<LevelIcon level={p.level}');
    expect(card).toContain('p.factoryCode');
    expect(card).toContain('p.materialCode');
    expect(card).toContain('p.materialName');
    expect(card).toContain('doi(p.doi)');
    expect(card).toContain('flagLabel(t, f)');
    expect(card).toContain('u.viewAll');
    expect(card).toContain('to={viewAllTo}');
    expect(card).toContain('overflow-y-auto'); // cuộn trong thẻ
  });

  it('G3: giao diện không lọc mức, không xếp, không cắt danh sách cặp và không tính số; thứ tự và đếm do server trả', () => {
    expect(card).not.toMatch(/\.sort\(|\.reduce\(|\.toSorted\(|Math\./);
    expect(card).not.toMatch(/level\s*===|\.level\s*!==/);
    expect(card).toContain('urgent.items.map(');
    expect(card).toContain('urgent.byLevel[level]');
    expect(card).toContain('urgent.total');
  });

  it('nhiều cờ không đè chữ: dòng là lưới 4 cột, cờ nằm hàng dưới cột mã + tên NL, chip cờ cắt bằng truncate kèm title đầy đủ, hàng không ép bề rộng cố định', () => {
    expect(card).toContain('grid-cols-[2rem_auto_minmax(0,1fr)_auto]');
    expect(card).toContain('col-start-3 col-end-5');
    expect(card).toMatch(/title=\{flagLabel\(t, f\)\}[^>]*max-w-full truncate/s);
    expect(card).not.toMatch(/whitespace-nowrap rounded-chip px-1\.5 text-xs \$\{flagChipClass/); // chip cờ không được nowrap (đè chữ ở bản EN dài)
    expect(card).not.toMatch(/sm:flex-nowrap|max-sm:order-last/);
    expect(read('dashboard/DeliveryScheduleCard.tsx')).toContain('flex flex-wrap items-center gap-1'); // nút đổi ngày xuống dòng khi cột hẹp, không đè thẻ bên cạnh
  });

  it('thẻ nhận dữ liệu từ summary.urgentPairs, không tự suy từ ma trận', () => {
    const page = read('dashboard/DashboardPage.tsx');
    expect(page).toContain('<UrgentPairsCard urgent={data.urgentPairs}');
    expect(card).not.toContain('matrix');
  });
});

describe('AC-VIE-01.11: thẻ "Cơ cấu mức cặp"', () => {
  const card = read('dashboard/LevelShareCard.tsx');

  it('vẽ bằng SVG, không Recharts; có role="img" kèm aria-label tóm tắt; tổng số cặp ở giữa; chú giải mỗi mức kèm số và %', () => {
    expect(card).toContain('<svg');
    expect(card).toContain('role="img"');
    expect(card).toContain('aria-label={s.aria(');
    expect(card).not.toMatch(/from ['"]recharts/);
    expect(card).toContain('fmt.int(total)');
    expect(card).toContain('fmt.int(x.count)');
    expect(card).toContain('{x.percent}%');
    expect(card).toContain('<LevelIcon'); // mức không chỉ phân biệt bằng màu
  });

  it('G3: % lấy nguyên từ server (levelShares), giao diện không chia; màu nét là biến level-* của brand.css, không mã màu cố định', () => {
    expect(card).not.toMatch(/\/\s*total|\.reduce\(|Math\./);
    expect(card).toContain('shares.map(');
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
    for (const cls of ['stroke-level-critical', 'stroke-level-warning', 'stroke-level-balanced', 'stroke-level-overstock-border']) expect(card).toContain(cls);
    expect(read('dashboard/DashboardPage.tsx')).toContain('<LevelShareCard shares={data.levelShares} total={data.summary.total}');
  });

  it('không file nào của Bảng điều khiển import Recharts (chỉ trang Báo cáo, AC-RPT-00.11)', () => {
    for (const f of ['DashboardPage.tsx', 'UrgentPairsCard.tsx', 'LevelShareCard.tsx', 'DeliveryScheduleCard.tsx']) expect(read(`dashboard/${f}`), f).not.toMatch(/from ['"]recharts/);
  });
});

describe('AC-VIE-01.12: bố cục một màn hình', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));

  it('hàng 6 ô (5 mức + tồn bị khóa kèm kg), ba cột Lịch NCC giao | Cặp cần xử lý ngay | Cơ cấu mức cặp, dòng cuối cờ dữ liệu và lần nạp gần nhất', () => {
    expect(overview).toContain('lg:grid-cols-6');
    expect(overview).toContain('<BlockedTile');
    expect(overview).toContain('d.blocked.hint(kg(data.summary.blocked.kg))');
    const schedule = overview.indexOf('<DeliveryScheduleCard');
    const urgent = overview.indexOf('<UrgentPairsCard');
    const share = overview.indexOf('<LevelShareCard');
    expect(schedule).toBeGreaterThan(-1);
    expect(schedule).toBeLessThan(urgent);
    expect(urgent).toBeLessThan(share);
    expect(overview).toContain('dashboard-flags');
    expect(overview).toContain('dashboard-imports');
    expect(overview).toContain('lg:h-[clamp(');
  });

  it('ô mức bấm được sang Vị thế lọc đúng mức (Vị thế đã đọc ?level=)', () => {
    expect(overview).toContain('positionQuery(filters, snapshotDate, { level })');
    expect(read('position/PositionPage.tsx')).toContain("params.get('level')");
  });

  it('ma trận không còn ở tab Tổng quan (giữ ở tab "Ma trận"); thẻ lịch vẫn chỉ gắn khi có quyền', () => {
    expect(overview).not.toContain('dashboard-matrix');
    expect(overview).not.toContain('d.matrix.');
    expect(page).toContain('{canViewSchedule && <DeliveryScheduleCard');
  });

  it('VI và EN có đủ chữ cho hai thẻ mới và ô tồn bị khóa', () => {
    expect(Object.keys(dashVi.urgent)).toEqual(Object.keys(dashEn.urgent));
    expect(Object.keys(dashVi.share)).toEqual(Object.keys(dashEn.share));
    expect(Object.keys(dashVi.blocked)).toEqual(Object.keys(dashEn.blocked));
    expect(dashVi.urgent.title).toBe('Cặp cần xử lý ngay');
    expect(dashVi.urgent.viewAll).toBe('Xem tất cả ở Vị thế →');
    expect(dashVi.share.title).toBe('Cơ cấu mức cặp');
  });
});
