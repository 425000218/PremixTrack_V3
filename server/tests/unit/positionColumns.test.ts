// Bảng Vị thế sắp lại cột theo FE (AC-POS-01.39 → AC-POS-01.47; chủ dự án duyệt 22/11/2026, bản xem thử). client/src/position/positionColumns.ts là hàm thuần
// (không React) nên nạp được ở đây; phần giao diện (PositionPage.tsx, positionUi.tsx) kiểm bằng đọc mã nguồn, vì CI server không cài deps client.
// Kiểm trình duyệt thật (Gọn / Đầy đủ, sáng / tối, 375 px, toàn màn hình): xem mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { POSITION_SORT_COLUMNS } from '../../src/modules/position/services/position-query.js';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
interface Mod {
  snapshotMonths(d: string | null | undefined): { month: number; year: number; day: number; prevMonth: number; prevYear: number } | null;
  boldDailySource(daily: number, actual: number, std: number | null): 'actual' | 'plan' | null;
  levelStripeClass(level: string): string;
}
const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'position/positionColumns.ts')).href)) as Mod;
const page = read('position/PositionPage.tsx');
const ui = read('position/positionUi.tsx');
const msg = read('i18n/messages/position.ts');
const allowed = POSITION_SORT_COLUMNS as readonly string[];

describe('AC-POS-01.39: 16 cột theo thứ tự của FE; cột 1 cố định; Mức · Cờ ở cuối, khóa', () => {
  it('thứ tự khai báo, cột đầu ghim MaterialCell, cột cuối locked', () => {
    const keys = [...page.matchAll(/^ {4,6}(?:\{ )?key: '(\w+)'/gm)].map((x) => x[1]);
    expect(keys).toEqual(['materialCode', 'sohKg', 'availableKg', 'prevMonthUsageKg', 'mtdUsageKg', 'forecastMonthKg', 'usageProgressPct', 'dailyKg', 'doi', 'inTransitKg', 'delivery7dKg', 'poPendingKg', 'coverDoi', 'needByDate', 'orderByDate', 'level']);
    expect(page).toMatch(/key: 'materialCode',[\s\S]{0,500}pin: MATERIAL_CELL_WIDTH/);
    expect(page).toMatch(/key: 'level',[\s\S]{0,400}locked: true/);
    expect(page).toContain('<LevelFlagsCell level={r.level}');
  });
});

describe('AC-POS-01.40: vạch màu mép trái dòng Nguy cấp, Cảnh báo', () => {
  it('chỉ hai mức đầu có vạch; mức khác không', () => {
    expect(m.levelStripeClass('CRITICAL')).toContain('border-l-level-critical');
    expect(m.levelStripeClass('WARNING')).toContain('border-l-level-warning');
    for (const l of ['OVERSTOCK', 'BALANCED', 'NO_DEMAND']) expect(m.levelStripeClass(l), l).toBe('');
    expect(page).toContain('rowClassName={(r) => levelStripeClass(r.level)}');
  });
});

describe('AC-POS-01.41: tiêu đề ghi tháng theo ngày chốt; Tiêu hao MTD gộp "n ngày chạy máy"', () => {
  it('ngày chốt 25/10/2026 → tháng trước 9/2026, tháng 10, đến ngày 25; tháng 1 lùi về tháng 12 năm trước; ngày sai → null', () => {
    expect(m.snapshotMonths('2026-10-25')).toEqual({ month: 10, year: 2026, day: 25, prevMonth: 9, prevYear: 2026 });
    expect(m.snapshotMonths('2026-01-05')).toEqual({ month: 1, year: 2026, day: 5, prevMonth: 12, prevYear: 2025 });
    for (const bad of [null, undefined, '', '2026-13-01', '25/10/2026']) expect(m.snapshotMonths(bad), String(bad)).toBeNull();
  });
  it('chữ VI/EN và cột gộp sắp xếp phụ theo activeDays', () => {
    expect(msg).toContain('prevMonthAt: (m: number, y: number) => `Tháng ${m}/${y} (kg)`');
    expect(msg).toContain('`${MONTH_EN[m - 1]} ${y} (kg)`');
    expect(msg).toContain('Tháng ${m} đến ${String(day)');
    expect(msg).toContain('activeDaysLine: (n: string) => `${n} ngày chạy máy`');
    expect(page).toMatch(/key: 'mtdUsageKg',[\s\S]{0,300}altSorts: \[\{ sortKey: 'activeDays'/);
    expect(page).toContain('<MtdCell mtdKg={r.mtdUsageKg} activeDays={r.activeDays}');
  });
});

describe('AC-POS-01.42: DOI · Ngày hết hàng một ô, không thêm số "còn n ngày"', () => {
  it('DOI đậm, ngày hết hàng ở dòng phụ, sắp xếp phụ theo stockoutDate', () => {
    expect(ui).toContain('<strong className="font-semibold">{doi(doiDays)}</strong>');
    expect(ui).toContain('sub={date(stockoutDate)}');
    expect(page).toMatch(/key: 'doi',[\s\S]{0,300}altSorts: \[\{ sortKey: 'stockoutDate'/);
    expect(page).not.toMatch(/key: 'stockoutDate'/);
    const cell = ui.slice(ui.indexOf('export function DoiCell'), ui.indexOf('export function FlagSummary'));
    expect(cell).not.toMatch(/còn|left/i); // không chip "Còn n ngày" (G3)
  });
});

describe('AC-POS-01.43: Tiêu hao/ngày gộp Thực tế · Kế hoạch, đậm số đang dùng', () => {
  it('đậm số bằng dailyKg; bằng nhau hoặc dailyKg = 0 hoặc không khớp thì không đậm', () => {
    expect(m.boldDailySource(120, 120, 80)).toBe('actual');
    expect(m.boldDailySource(100, 60, 100)).toBe('plan');
    expect(m.boldDailySource(100, 100, 100)).toBeNull();
    expect(m.boldDailySource(0, 0, 0)).toBeNull();
    expect(m.boldDailySource(0, 0, 50)).toBeNull();
    expect(m.boldDailySource(90, 60, 70)).toBeNull();
    expect(m.boldDailySource(60, 60, null)).toBe('actual');
  });
  it('sắp xếp phụ actualDailyKg, stdDailyKg; tooltip BR-08', () => {
    expect(page).toMatch(/key: 'dailyKg',[\s\S]{0,400}sortKey: 'actualDailyKg'[\s\S]{0,100}sortKey: 'stdDailyKg'/);
    expect(msg).toContain("dailyHint: 'Dùng để tính = số lớn hơn (BR-08)'");
    expect(ui).toContain('title={c.dailyHint}');
  });
});

describe('AC-POS-01.44: Mức · Cờ dữ liệu, chip cờ thu gọn "⚠ n" đủ thông tin cho trình đọc màn hình', () => {
  it('chip có title liệt kê cờ và chữ sr-only đầy đủ', () => {
    expect(ui).toContain('data-testid="flag-summary"');
    expect(ui).toContain('title={c.flagsTitle(list)}');
    expect(ui).toMatch(/<span className="sr-only">\{c\.flagsTitle\(list\)\}<\/span>/);
    expect(ui).toContain('if (flags.length === 0) return null;');
    // Lỗi tìm thấy khi chụp màn: chữ sr-only định vị tuyệt đối, nếu cha không `relative` thì tràn ra ngoài khung cuộn và làm trang cuộn ngang (+78 px ở 1536 px).
    expect(ui).toContain('relative inline-flex w-fit');
  });
});

describe('AC-POS-01.45: khóa sắp xếp phụ được server cho phép; xuất Excel từng trường riêng', () => {
  it('server cho phép activeDays, actualDailyKg, stdDailyKg (và đã có stockoutDate)', () => {
    for (const k of ['activeDays', 'actualDailyKg', 'stdDailyKg', 'stockoutDate', 'mtdUsageKg', 'dailyKg', 'doi']) expect(allowed, k).toContain(k);
  });
  it('mọi khóa sắp xếp của cột trong bảng đều nằm trong danh sách cho phép', () => {
    const keys = [...page.matchAll(/sortKey: '(\w+)'/g)].map((x) => x[1]);
    for (const k of new Set(keys)) expect(allowed, k).toContain(k);
  });
  it('cột gộp xuất từng trường: DOI + ngày hết hàng, Mức + cờ, SOH + khóa', () => {
    const api = read('position/positionApi.ts');
    expect(api).toContain("doi: ['doi', 'stockoutDate']");
    expect(api).toContain("level: ['level', 'dataWarnings']");
    expect(api).toContain("sohKg: ['sohKg', 'blockedKg']");
  });
});

describe('AC-POS-01.47: bộ Gọn mặc định của bảng Vị thế', () => {
  it('Gọn ẩn đúng 7 cột: SOH, Tiêu hao tháng trước, MTD, Dự báo, Ngưỡng %, Cần hàng về trước, Đặt muộn nhất', () => {
    const blocks = page.split(/\n {4}(?=\{|\/\/)/).filter((b) => /key: '\w+'/.test(b));
    const hidden = blocks
      .filter((b) => /minor: true|defaultHidden: true/.test(b))
      .map((b) => /key: '(\w+)'/.exec(b)![1])
      .sort();
    expect(hidden).toEqual(['forecastMonthKg', 'mtdUsageKg', 'needByDate', 'orderByDate', 'prevMonthUsageKg', 'sohKg', 'usageProgressPct']);
  });
});
