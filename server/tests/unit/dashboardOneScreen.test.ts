// Bảng điều khiển vừa một màn hình (US-VIE-01 AC-VIE-01.10 → .12, chủ dự án duyệt 20/11/2026; UI-2 sửa .10 → .12, thêm .13, .15, chủ dự án duyệt 30/11/2026).
// Phần React kiểm bằng quét mã nguồn (cùng thông lệ với dashboardTabSchedule.test.ts); số liệu do server tính, test đáp án tính tay ở dashboardUrgentPairs.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en as dashEn, vi as dashVi } from '../../../client/src/i18n/messages/dashboard.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

describe('AC-VIE-01.10: thẻ "Cặp cần xử lý ngay" (UI-2: bảng gọn)', () => {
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

  it('cả hàng bấm được (liên kết phủ hàng `relative`), hàng Nguy cấp / Cảnh báo tô nền và vạch như bảng Vị thế (LEVEL_ROW); ở màn hẹp chip mức chỉ còn biểu tượng, chữ cho trình đọc màn hình', () => {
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

describe('AC-VIE-01.13: dải tỷ lệ mức thay 5 ô mức và vòng "Cơ cấu mức cặp" (UI-2)', () => {
  const band = read('dashboard/LevelBand.tsx');
  const page = read('dashboard/DashboardPage.tsx');

  it('một thanh ngang chia theo % server trả (flex-grow = percent), đoạn 0 % không vẽ; thanh có role="img" kèm aria-label tóm tắt', () => {
    expect(band).toContain('role="img"');
    expect(band).toContain('aria-label={b.aria(');
    expect(band).toContain('style={{ flex: `${x.percent} 1 0%` }}');
    expect(band).toContain('.filter((x) => x.percent > 0)');
  });

  it('chú giải đủ 5 mức: biểu tượng + chữ + số cặp + %, mỗi mục là liên kết sang Vị thế lọc đúng mức (như ô mức cũ)', () => {
    expect(band).toContain('<LevelIcon level={x.level}');
    expect(band).toContain('fmt.int(x.count)');
    expect(band).toContain('{x.percent}%');
    expect(band).toContain('to={levelTo(x.level)}');
    expect(band).toContain('aria-label={d.levelAria(');
    expect(page).toContain('<LevelBand shares={data.levelShares} total={data.summary.total} levelTo={(level) => `/position?${positionQuery(filters, snapshotDate, { level })}`} />');
    expect(read('position/PositionPage.tsx')).toContain("params.get('level')");
  });

  it('G3: số cặp và % lấy nguyên từ levelShares của server, giao diện không chia, không đếm', () => {
    expect(band).not.toMatch(/\/\s*total|\.reduce\(|Math\.|\* ?100/);
    expect(band).toContain('shares.map(');
  });

  it('màu đoạn là token có sẵn của brand.css, năm màu khác nhau, không mã màu cố định', () => {
    const classes = ['bg-mr-critical-stripe', 'bg-mr-warning-stripe', 'bg-success', 'bg-mt-overstock-fg', 'bg-line-strong'];
    for (const cls of classes) expect(band, cls).toContain(`'${cls}'`);
    expect(new Set(classes).size).toBe(5);
    expect(band).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });

  it('không còn 5 ô mức, ô "Tồn bị khóa" dạng thẻ hay vòng SVG; không file nào của Bảng điều khiển import Recharts', () => {
    expect(page).not.toMatch(/function Tile\b|function BlockedTile\b|lg:grid-cols-6/);
    expect(existsSync(path.join(client, 'dashboard/LevelShareCard.tsx'))).toBe(false);
    expect(band).not.toContain('<svg');
    for (const f of ['DashboardPage.tsx', 'UrgentPairsCard.tsx', 'LevelBand.tsx', 'DeliveryScheduleCard.tsx']) expect(read(`dashboard/${f}`), f).not.toMatch(/from ['"]recharts/);
  });
});

describe('AC-VIE-01.15: dòng tín hiệu (UI-2)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));
  const signals = overview.slice(overview.indexOf('dashboard-signals'), overview.indexOf('<UrgentPairsCard'));

  it('một dòng gom tồn bị khóa (số cặp + kg), cờ dữ liệu, lần nạp gần nhất; mục ngăn bằng vạch mảnh, không thẻ riêng', () => {
    for (const marker of ['dashboard-blocked', 'dashboard-flags', 'dashboard-imports']) expect(signals, marker).toContain(marker);
    expect(signals).toContain('fmt.int(data.summary.blocked.pairs)');
    expect(signals).toContain('kg(data.summary.blocked.kg)');
    expect(page).toContain("const SIGNAL = 'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-line sm:border-l");
    expect(signals).toContain('role="group"');
  });

  it('tồn bị khóa chỉ là liên kết sang /blocks khi có block.view; không có tỷ lệ khóa (Q-017)', () => {
    expect(page).toContain("can(user, 'block.view')");
    expect(signals).toMatch(/canViewBlocks \? \(\s*<Link\s+to="\/blocks"/);
    expect(signals).not.toMatch(/blocked\.kg\s*\/|percent/);
  });

  it('chi tiết lần nạp mở xuống dưới (dòng tín hiệu nằm trên), không tràn mép trái ở màn hẹp', () => {
    expect(signals).toContain('absolute top-full z-20 mt-2 grid max-sm:left-0 sm:right-0');
  });
});

describe('AC-VIE-01.12: bố cục một màn hình (UI-2)', () => {
  const page = read('dashboard/DashboardPage.tsx');
  const overview = page.slice(page.indexOf("tab === 'overview'"), page.indexOf("tab === 'matrix'"));

  it('thứ tự: dải mức → dòng tín hiệu → hai cột "Cặp cần xử lý ngay" | "Lịch NCC giao"; chiều cao hai cột theo màn hình', () => {
    const band = overview.indexOf('<LevelBand');
    const signals = overview.indexOf('dashboard-signals');
    const urgent = overview.indexOf('<UrgentPairsCard');
    const schedule = overview.indexOf('<DeliveryScheduleCard');
    expect(band).toBeGreaterThan(-1);
    expect(band).toBeLessThan(signals);
    expect(signals).toBeLessThan(urgent);
    expect(urgent).toBeLessThan(schedule);
    expect(overview).toContain('lg:h-[clamp(');
    expect(overview).toContain("lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]");
  });

  it('ma trận không còn ở tab Tổng quan (giữ ở tab "Ma trận"); thẻ lịch vẫn chỉ gắn khi có quyền; bộ lọc bỏ vạch trái', () => {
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

  it('VI và EN có đủ chữ cho dải mức, bảng cặp, tồn bị khóa và dòng tín hiệu', () => {
    expect(Object.keys(dashVi.urgent)).toEqual(Object.keys(dashEn.urgent));
    expect(Object.keys(dashVi.band)).toEqual(Object.keys(dashEn.band));
    expect(Object.keys(dashVi.blocked)).toEqual(Object.keys(dashEn.blocked));
    expect(dashVi.urgent.title).toBe('Cặp cần xử lý ngay');
    expect(dashVi.urgent.viewAll).toBe('Xem tất cả ở Vị thế →');
    expect(dashVi.band.title('72', 72)).toBe('72 cặp đang theo dõi');
    expect(dashEn.band.title('72', 72)).toBe('72 pairs tracked');
    expect(dashVi.signals).toBe('Tín hiệu dữ liệu');
  });
});
