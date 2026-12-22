// Bảng Vị thế (AC-POS-01.39 → AC-POS-01.47: sắp lại cột theo FE, 22/11/2026; AC-POS-01.48 → AC-POS-01.56: gộp gọn 13 cột, tiêu đề hai dòng,
// menu ▾, 22/11/2026, bản xem thử thứ 4). client/src/position/positionColumns.ts là hàm thuần (không React) nên nạp được ở đây; phần giao diện
// (PositionPage.tsx, positionUi.tsx, DataTable.tsx, SortMenu.tsx) kiểm bằng đọc mã nguồn, vì CI server không cài deps client.
// Kiểm trình duyệt thật (Gọn / Đầy đủ, sáng / tối, 375 px, toàn màn hình, menu ▾): xem mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { POSITION_SORT_COLUMNS } from '../../src/modules/position/services/position-query.js';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
interface Spec {
  key: string;
  pin?: number;
  locked?: boolean;
  minor?: boolean;
  defaultHidden?: boolean;
}
interface Mod {
  snapshotMonths(d: string | null | undefined): { month: number; year: number; day: number; prevMonth: number; prevYear: number } | null;
  boldDailySource(daily: number, actual: number, std: number | null): 'actual' | 'plan' | null;
  levelStripeClass(level: string): string;
}
interface Prefs {
  order: string[];
  hidden: string[];
  compact?: string[];
}
interface PrefsMod {
  defaultPrefs(specs: Spec[]): Prefs;
  presetPrefs(prefs: Prefs, specs: Spec[], preset: 'full' | 'compact'): Prefs;
  readPrefs(store: { getItem(k: string): string | null; setItem(): void; removeItem(): void }, key: string, specs: Spec[]): Prefs;
  applyPrefs<C extends Spec>(columns: C[], prefs: Prefs): C[];
}
const m = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'position/positionColumns.ts')).href)) as Mod;
const prefs = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'ui/columns/columnPrefs.ts')).href)) as PrefsMod;
const page = read('position/PositionPage.tsx');
const ui = read('position/positionUi.tsx');
const msg = read('i18n/messages/position.ts');
const allowed = POSITION_SORT_COLUMNS as readonly string[];

/** Cột của bảng đọc từ mã nguồn: khóa, cờ pin / locked / minor / defaultHidden của từng khối `{ key: ... }`. */
function specsOfPage(): Spec[] {
  const start = page.indexOf('const columns: Column<PositionRow>[] = [');
  const body = page.slice(start, page.indexOf('const all = t.common.table.all;'));
  return body
    .split(/\n {4}(?=\{)/)
    .filter((b) => /key: '\w+'/.test(b))
    .map((b) => ({
      key: /key: '(\w+)'/.exec(b)![1],
      pin: /pin: /.test(b) ? 248 : undefined,
      locked: /locked: true/.test(b) || undefined,
      minor: /minor: true/.test(b) || undefined,
      defaultHidden: /defaultHidden: true/.test(b) || undefined,
    }));
}
const KEYS13 = ['materialCode', 'sohKg', 'prevMonthUsageKg', 'mtdUsageKg', 'forecastMonthKg', 'dailyKg', 'doi', 'inTransitKg', 'delivery7dKg', 'poPendingKg', 'coverDoi', 'orderByDate', 'level'];

describe('AC-POS-01.39, AC-POS-01.53: 13 cột; cột 1 cố định; Mức · Cờ ở cuối, khóa; thứ tự hàng bù 8 → 12', () => {
  it('thứ tự khai báo, cột đầu ghim MaterialCell, cột cuối locked', () => {
    expect(specsOfPage().map((s) => s.key)).toEqual(KEYS13);
    expect(page).toMatch(/key: 'materialCode',[\s\S]{0,700}pin: MATERIAL_CELL_WIDTH/);
    expect(page).toMatch(/key: 'level',[\s\S]{0,400}locked: true/);
    expect(page).toContain('<LevelFlagsCell level={r.level}');
  });
  it('Đi đường → Giao 7 ngày → PO chưa giao → Ngày được bảo vệ → Đặt muộn nhất (nhãn VI: "Lịch giao 7N" đổi thành "Giao 7 ngày")', () => {
    const order = specsOfPage().map((s) => s.key);
    expect(order.slice(7, 12)).toEqual(['inTransitKg', 'delivery7dKg', 'poPendingKg', 'coverDoi', 'orderByDate']);
    // AC-POS-01.76 (30/11/2026): dòng 2 ghi "chỉ xem" để ý nghĩa của chữ xanh không chỉ nằm ở màu.
    expect(msg).toContain("delivery7d: { h1: 'Giao 7 ngày', h2: '(kg, chỉ xem)' }");
  });
});

describe('AC-POS-01.40: dòng Nguy cấp, Cảnh báo tô nền, không vạch mép trái', () => {
  it('chỉ hai mức đầu có nền dòng, không viền trái; mức khác không lớp', () => {
    // Sửa 01/12/2026 (chủ dự án duyệt bỏ vạch): mức đọc bằng nền dòng (token mr-*, xem levelColorsFe.test.ts), nhãn chữ và biểu tượng.
    expect(m.levelStripeClass('CRITICAL')).toContain('[&>td]:bg-mr-critical-bg');
    expect(m.levelStripeClass('WARNING')).toContain('[&>td]:bg-mr-warning-bg');
    for (const l of ['CRITICAL', 'WARNING']) expect(m.levelStripeClass(l), l).not.toMatch(/border-l|stripe/);
    for (const l of ['OVERSTOCK', 'BALANCED', 'NO_DEMAND']) expect(m.levelStripeClass(l), l).toBe('');
    expect(page).toContain('rowClassName={(r) => levelStripeClass(r.level)}');
  });
});

describe('AC-POS-01.41, AC-POS-01.49: tháng của ngày chốt trên tiêu đề hai dòng; tiêu hao tháng trước khác MTD', () => {
  it('ngày chốt 25/11/2026 → tháng trước 10/2026, tháng 11; tháng 1 lùi về tháng 12 năm trước; ngày sai → null', () => {
    expect(m.snapshotMonths('2026-11-25')).toEqual({ month: 11, year: 2026, day: 25, prevMonth: 10, prevYear: 2026 });
    expect(m.snapshotMonths('2026-01-05')).toEqual({ month: 1, year: 2026, day: 5, prevMonth: 12, prevYear: 2025 });
    for (const bad of [null, undefined, '', '2026-13-01', '25/11/2026']) expect(m.snapshotMonths(bad), String(bad)).toBeNull();
  });
  it('nhãn: "Tiêu hao / T10.2026 (kg)" (tháng trước), "MTD / T11.2026 (kg)", "Dự báo / T11.2026 (kg)"; EN "Oct 2026"; MTD giữ "n ngày chạy máy"', () => {
    expect(msg).toContain('monthTag: (m: number, y: number) => `T${m}.${y}`');
    expect(msg).toContain('monthTag: (m: number, y: number) => `${MONTH_EN[m - 1]} ${y}`');
    expect(page).toMatch(/key: 'prevMonthUsageKg', label: h\.prevMonth\.h1, label2: kgOf\(mo\?\.prevMonth, mo\?\.prevYear\)/);
    expect(page).toMatch(/key: 'mtdUsageKg',\s+label: h\.mtd\.h1,\s+label2: kgOf\(mo\?\.month, mo\?\.year\)/);
    expect(page).toMatch(/key: 'forecastMonthKg',\s+label: h\.forecast\.h1,\s+label2: kgOf\(mo\?\.month, mo\?\.year\)/);
    expect(msg).toContain('activeDaysLine: (n: string) => `${n} ngày chạy máy`');
    expect(page).toMatch(/key: 'mtdUsageKg',[\s\S]{0,400}altSorts: \[\{ sortKey: 'activeDays'/);
    expect(page).toContain('<MtdCell mtdKg={r.mtdUsageKg} activeDays={r.activeDays}');
  });
  it('mọi cột có tiêu đề hai dòng (label + label2)', () => {
    const blocks = page.slice(page.indexOf('const columns: Column<PositionRow>[] = ['), page.indexOf('const all = t.common.table.all;')).split(/\n {4}(?=\{)/).filter((b) => /key: '\w+'/.test(b));
    expect(blocks).toHaveLength(13);
    for (const b of blocks) expect(b, b.slice(0, 40)).toContain('label2:');
  });
});

describe('AC-POS-01.42: DOI · Ngày hết hàng một ô, không thêm số "còn n ngày"', () => {
  it('DOI đậm, ngày hết hàng ở dòng phụ, sắp xếp phụ theo stockoutDate', () => {
    expect(ui).toContain('<strong className="font-semibold">{doi(doiDays)}</strong>');
    expect(ui).toContain('let sub: ReactNode = shown;'); // mức khác: ngày chữ thường (AC-POS-01.66 chỉ đổi Nguy cấp, Cảnh báo)
    expect(page).toMatch(/key: 'doi',[\s\S]{0,400}altSorts: \[\{ sortKey: 'stockoutDate'/);
    expect(page).not.toMatch(/key: 'stockoutDate'/);
    const cell = ui.slice(ui.indexOf('export function DoiCell'), ui.indexOf('export function FlagSummary'));
    expect(cell).not.toMatch(/còn|left/i); // không chip "Còn n ngày" (G3)
  });
});

describe('AC-POS-01.43, AC-POS-01.56: Tiêu hao/ngày gộp TT · KH có tooltip, đậm số đang dùng', () => {
  it('đậm số bằng dailyKg; bằng nhau hoặc dailyKg = 0 hoặc không khớp thì không đậm', () => {
    expect(m.boldDailySource(120, 120, 80)).toBe('actual');
    expect(m.boldDailySource(100, 60, 100)).toBe('plan');
    expect(m.boldDailySource(100, 100, 100)).toBeNull();
    expect(m.boldDailySource(0, 0, 0)).toBeNull();
    expect(m.boldDailySource(0, 0, 50)).toBeNull();
    expect(m.boldDailySource(90, 60, 70)).toBeNull();
    expect(m.boldDailySource(60, 60, null)).toBe('actual');
  });
  it('viết tắt TT / KH (EN Act / Plan) có tooltip giải nghĩa và quy tắc BR-08; sắp xếp phụ actualDailyKg, stdDailyKg', () => {
    expect(page).toMatch(/key: 'dailyKg',[\s\S]{0,500}sortKey: 'actualDailyKg'[\s\S]{0,100}sortKey: 'stdDailyKg'/);
    expect(msg).toContain("dailyHint: 'TT = Thực tế, KH = Kế hoạch. Dùng để tính = số lớn hơn (BR-08)'");
    expect(msg).toContain("dailyActualShort: 'TT'");
    expect(msg).toContain("dailyPlanShort: 'KH'");
    expect(ui).toContain('title={c.dailyHint}');
    expect(ui).toContain('<abbr title={c.dailyActual}');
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

describe('AC-POS-01.48, AC-POS-01.57, AC-POS-01.58: ô SOH: một dòng khi không khóa; hai chip khóa / khả dụng khi khóa > 0', () => {
  const cell = ui.slice(ui.indexOf('export function SohCell'), ui.indexOf('export function OrderByCell'));
  it('chip chỉ hiện khi blockedKg > 0 (không tự trừ, G3); không còn dòng chữ "Khả dụng" khi không khóa; sắp xếp phụ blockedKg, availableKg; không còn cột Khả dụng riêng', () => {
    expect(cell).toContain('const showChips = blocked !== null && blocked > 0;');
    expect(cell).toContain('{showChips && (');
    expect(cell).not.toMatch(/(soh|available|blocked) - (blocked|available)/); // giao diện không tự trừ
    expect(cell).not.toContain('availableLabel'); // bản cũ: dòng "Khả dụng y" luôn hiện
    expect(page).toContain('<SohCell soh={r.sohKg} blocked={r.blockedKg} available={r.availableKg} />');
    expect(page).toMatch(/key: 'sohKg',[\s\S]{0,300}sortKey: 'blockedKg'[\s\S]{0,120}sortKey: 'availableKg'/);
    expect(page).not.toMatch(/key: 'availableKg'/);
  });
  it('chip khóa: ổ khóa, màu hổ phách; chip khả dụng: hộp dấu tích, màu xanh lá; màu theo token theme (không màu cứng)', () => {
    expect(ui).toContain("import { Lock, PackageCheck } from 'lucide-react';");
    expect(cell).toContain('<Lock aria-hidden="true"');
    expect(cell).toContain('<PackageCheck aria-hidden="true"');
    expect(cell).toContain('border-warning/40 bg-warning-soft text-warning-soft-fg');
    expect(cell).toContain('border-success/40 bg-success-soft text-success-soft-fg');
    expect(cell).not.toMatch(/#[0-9a-fA-F]{3,6}|rgb\(|amber-|emerald-|green-/);
  });
  it('mỗi chip có title và chữ sr-only đầy đủ ("Khóa … kg", "Khả dụng … kg"; EN "Blocked … kg", "Available … kg"), số hiện thấy aria-hidden', () => {
    expect(cell.match(/title=\{(blockedText|availableText)\}/g)).toHaveLength(2);
    expect(cell.match(/<span className="sr-only">\{(blockedText|availableText)\}<\/span>/g)).toHaveLength(2);
    expect(msg).toContain('blockedKgLabel: (v: string) => `Khóa ${v} kg`');
    expect(msg).toContain('availableKgLabel: (v: string) => `Khả dụng ${v} kg`');
    expect(msg).toContain('blockedKgLabel: (v: string) => `Blocked ${v} kg`');
    expect(msg).toContain('availableKgLabel: (v: string) => `Available ${v} kg`');
    // sr-only định vị tuyệt đối: chip phải `relative` để không tràn ra ngoài khung cuộn (bài học AC-POS-01.44).
    expect(ui).toContain("const SOH_CHIP = 'relative inline-flex");
  });
  it('chip cao không quá một dòng chữ (không đệm dọc, leading 14 px, biểu tượng 12 px)', () => {
    expect(ui).toMatch(/const SOH_CHIP = '[^']*leading-\[14px\]'/);
    expect(ui).not.toMatch(/const SOH_CHIP = '[^']*\bpy-/);
  });
});

describe('AC-POS-01.59, AC-POS-01.60: mỗi dòng cao đúng hai dòng chữ; nhãn mức và chip cờ thu nhỏ trong bảng Vị thế', () => {
  it('LevelBadge có chế độ compact (không đệm dọc, chữ 14 px, không icon từ 03/12/2026), bản thường giữ nguyên; bảng Vị thế dùng compact', () => {
    const badge = read('ui/LevelBadge.tsx');
    expect(badge).toContain('compact = false');
    expect(badge).toContain("compact ? 'px-1.5 py-0 leading-[14px]' : 'px-2 py-0.5'");
    expect(ui).toContain("<LevelBadge level={level} compact strong={level === 'CRITICAL'} />");
    expect(read('position/PositionDetailBody.tsx')).toContain('<LevelBadge level={p.level} />');
  });
  it('chip cờ "⚠ n" leading 14 px; nội dung (số cờ, title, sr-only) giữ nguyên', () => {
    expect(ui).toContain('rounded-chip px-1.5 text-xs leading-[14px] ${flagChipClass(');
    expect(ui).toContain('<span className="sr-only">{c.flagsTitle(list)}</span>');
  });
});

describe('AC-POS-01.61: phần giữ nguyên: thứ tự cột, menu ▾, xuất Excel, bộ Gọn; màn khác dùng BlockedKg', () => {
  it('13 cột cùng thứ tự; SOH vẫn có menu ▾ (SOH / Khóa / Khả dụng); xuất SOH + Khóa + Khả dụng', () => {
    expect(specsOfPage().map((s) => s.key)).toEqual(KEYS13);
    expect(msg).toContain("soh: { h1: 'SOH (kg)', h2: 'Khóa · Khả dụng' }");
    expect(read('position/positionApi.ts')).toContain("sohKg: ['sohKg', 'blockedKg', 'availableKg']");
  });
  it('BlockedKg vẫn là thành phần riêng, chi tiết cặp (Tồn bị khóa) dùng như cũ', () => {
    expect(ui).toContain('export function BlockedKg');
    expect(read('position/PositionDetailBody.tsx')).toContain('<BlockedKg value={b.blockedKg} />');
    expect(read('position/PositionDetailBody.tsx')).toContain('<BlockedKg value={p.blockedKg} />');
  });
});

describe('AC-POS-01.50: nhóm khóa sắp xếp phụ vào menu ▾ dùng được bằng bàn phím (đổi chung ở DataTable)', () => {
  const menu = read('ui/SortMenu.tsx');
  const table = read('ui/DataTable.tsx');
  it('SortMenu có aria đầy đủ, Esc đóng và trả focus, phím mũi tên, portal ra body', () => {
    for (const s of ['aria-haspopup="menu"', 'aria-expanded={open}', 'role="menu"', 'role="menuitemradio"', 'aria-checked={on}', "e.key === 'Escape'", "e.key === 'ArrowDown'", "e.key === 'ArrowUp'", "e.key === 'Home'", "e.key === 'End'", 'createPortal(', 'close(true)']) {
      expect(menu, s).toContain(s);
    }
    expect(menu).toContain('buttonRef.current?.focus()');
  });
  it('DataTable: khóa chính là nút riêng, chỉ cột có altSorts mới có ▾; không còn dãy nút "/ khóa phụ"', () => {
    expect(table).toContain("import { SortMenu } from './SortMenu';");
    expect(table).toContain('(c.altSorts ?? []).length > 0 && (');
    expect(table).toContain('toggleSort(c.sortKey as string)');
    expect(table).not.toContain("{i > 0 && '/ '}");
    expect(table).toContain('onSelect={toggleSort}');
  });
  it('tiêu đề hai dòng: HeaderText ngắt sau label, không nowrap cả cụm; bộ chọn cột ghi "label label2"', () => {
    const table2 = read('ui/DataTable.tsx');
    expect(table2).toContain('label2?: string;');
    expect(table2).toContain('<HeaderText label={c.label} label2={c.label2} />');
    expect(table2).toContain('label: `${c.label} ${c.label2}`');
  });
  it('mọi bảng dùng altSorts chỉ khai báo trong cột có sortKey (menu lấy khóa chính từ sortKey)', () => {
    const files = ['blocks/BlocksPage.tsx', 'position/PositionPage.tsx', 'purchase-requests/NeedListTab.tsx', 'purchase-requests/SuggestionsTab.tsx', 'reports/ForecastChangesTab.tsx', 'reports/MaterialConsumptionTab.tsx', 'reports/po/PoTrackingTab.tsx', 'reports/SupplierReceiptsTab.tsx', 'transfers/TransferListPage.tsx', 'transfers/TransferRequestsTab.tsx'];
    for (const f of files) {
      const src = read(f);
      const alts = src.split(/\n/).filter((l) => l.includes('altSorts'));
      expect(alts.length, f).toBeGreaterThan(0);
      expect(src, f).toMatch(/sortKey: '/);
    }
  });
});

describe('AC-POS-01.51: Dự báo gộp "Ngưỡng x%"; không còn cột Ngưỡng % riêng', () => {
  it('dòng phụ Ngưỡng từ usageProgressPct ("—" khi rỗng), giữ chú thích nguồn file; sắp xếp phụ usageProgressPct', () => {
    expect(page).toMatch(/key: 'forecastMonthKg',[\s\S]{0,500}altSorts: \[\{ sortKey: 'usageProgressPct'/);
    expect(page).toContain('r.usageProgressPct === null ? t.position.dash');
    expect(page).toContain('progress={p.col.progressLine(');
    expect(page).not.toMatch(/key: 'usageProgressPct'/);
    expect(ui).toContain("source === 'SELECTED' && <span className=\"text-xs text-fg-muted\">{t.position.page.col.forecastSelectedTag}</span>");
    expect(msg).toContain('progressLine: (v: string) => `Ngưỡng ${v}`');
  });
});

describe('AC-POS-01.52: Đặt muộn nhất gộp Hàng về trước', () => {
  it('orderByDate đậm ở trên (tooltip orderByMissing), needByDate dòng phụ; sắp xếp chính orderByDate, phụ needByDate', () => {
    expect(ui).toContain('<TwoLine main={<strong className="font-semibold">{orderBy}</strong>} sub={needBy} title={missingTitle} />');
    expect(page).toMatch(/key: 'orderByDate',[\s\S]{0,300}sortKey: 'orderByDate',\s+altSorts: \[\{ sortKey: 'needByDate'/);
    expect(page).toContain('missingTitle={r.orderByMissing ? t.position.projection.missing[r.orderByMissing] : undefined}');
    expect(page).not.toMatch(/key: 'needByDate'/);
  });
});

describe('AC-POS-01.45, AC-POS-01.54: khóa sắp xếp phụ được server cho phép; xuất Excel từng trường riêng', () => {
  it('server cho phép activeDays, actualDailyKg, stdDailyKg, blockedKg, availableKg, usageProgressPct, needByDate', () => {
    for (const k of ['activeDays', 'actualDailyKg', 'stdDailyKg', 'stockoutDate', 'blockedKg', 'availableKg', 'usageProgressPct', 'needByDate', 'orderByDate']) expect(allowed, k).toContain(k);
  });
  it('mọi khóa sắp xếp của cột trong bảng đều nằm trong danh sách cho phép', () => {
    const keys = [...page.matchAll(/sortKey: '(\w+)'/g)].map((x) => x[1]);
    for (const k of new Set(keys)) expect(allowed, k).toContain(k);
  });
  it('cột gộp xuất từng trường: SOH + Khóa + Khả dụng, Dự báo + Ngưỡng %, Đặt muộn nhất + Cần hàng về trước, DOI + Ngày hết hàng, Mức + Cờ', () => {
    const api = read('position/positionApi.ts');
    expect(api).toContain("sohKg: ['sohKg', 'blockedKg', 'availableKg']");
    expect(api).toContain("forecastMonthKg: ['forecastMonthKg', 'demandMonthKg', 'usageProgressPct']"); // AC-POS-01.125 thêm demandMonthKg
    expect(api).toContain("orderByDate: ['orderByDate', 'needByDate']");
    expect(api).toContain("doi: ['doi', 'stockoutDate']");
    expect(api).toContain("level: ['level', 'dataWarnings']");
  });
});

describe('AC-POS-01.47, AC-POS-01.55: bộ Gọn mặc định ẩn Tiêu hao T-1, MTD, Dự báo; lựa chọn đã lưu không bị làm phiền', () => {
  it('Gọn ẩn đúng 3 cột; mọi cột còn lại thuộc Gọn', () => {
    const specs = specsOfPage();
    const hiddenInCompact = prefs.presetPrefs(prefs.defaultPrefs(specs), specs, 'compact').hidden.sort();
    expect(hiddenInCompact).toEqual(['forecastMonthKg', 'mtdUsageKg', 'prevMonthUsageKg']);
    expect(prefs.applyPrefs(specs, prefs.presetPrefs(prefs.defaultPrefs(specs), specs, 'compact')).map((c) => c.key)).toEqual(['materialCode', 'sohKg', 'dailyKg', 'doi', 'inTransitKg', 'delivery7dKg', 'poPendingKg', 'coverDoi', 'orderByDate', 'level']);
    expect(specs.some((s) => s.minor)).toBe(false);
  });
  it('lựa chọn v2 đã lưu từ bản 16 cột: mã cột đã bỏ (availableKg, usageProgressPct, needByDate) bị bỏ, phần còn lại giữ nguyên, VERSION không đổi', () => {
    const specs = specsOfPage();
    const saved = JSON.stringify({ v: 2, order: ['availableKg', 'doi', 'needByDate', 'sohKg', 'usageProgressPct', 'level'], hidden: ['availableKg', 'doi', 'usageProgressPct'] });
    const store = { getItem: () => saved, setItem: () => undefined, removeItem: () => undefined };
    const p = prefs.readPrefs(store, 'k', specs);
    expect(p.order.slice(0, 3)).toEqual(['doi', 'sohKg', 'level']);
    expect(p.order).not.toContain('availableKg');
    expect(p.order).not.toContain('needByDate');
    expect(p.hidden).toContain('doi');
    expect(p.hidden).not.toContain('availableKg');
    expect(readFileSync(path.join(clientSrc, 'ui/columns/columnPrefs.ts'), 'utf8')).toMatch(/const VERSION = 2;/);
  });
});

describe('AC-POS-01.66: ngày hết hàng cùng màu nhãn mức ở dòng Nguy cấp, Cảnh báo', () => {
  const cell = ui.slice(ui.indexOf('export function DoiCell'), ui.indexOf('export function FlagSummary'));
  it('chỉ dựa vào `level` do server trả: Nguy cấp chữ đậm, Cảnh báo bán đậm, mức khác ngày thường; không tính "còn n ngày", không so ngày (G3)', () => {
    expect(cell).toContain("const tone = level === 'CRITICAL' ? 'font-bold' : level === 'WARNING' ? 'font-semibold' : null;");
    expect(cell).toContain('if (tone !== null && stockoutDate !== null)');
    expect(cell).toContain('let sub: ReactNode = shown;');
    expect(cell).not.toMatch(/Date\.parse|new Date|daysBetween|snapshotDate/);
    expect(page).toContain('<DoiCell doiDays={r.doi} stockoutDate={r.stockoutDate} level={r.level} afterShip={r.pendingTransfer?.afterShip} />');
  });
  it('chip dùng đúng token của nhãn mức (LEVEL_BADGE: mc-*), cao một dòng chữ (không đệm dọc, leading 14 px), `relative` cho sr-only', () => {
    expect(cell).toContain('${LEVEL_BADGE[level]}');
    expect(cell).toMatch(/rounded-chip border px-1 text-xs leading-\[14px\]/);
    expect(cell).not.toMatch(/\bpy-/);
    expect(cell).toContain('relative inline-flex');
    expect(cell).not.toMatch(/#[0-9a-fA-F]{3,6}|rose-|amber-/);
  });
  it('không chỉ dựa vào màu: title và chữ sr-only "Ngày hết hàng … (Nguy cấp)" (EN "Stockout date … (Critical)"), ngày hiện thấy aria-hidden', () => {
    expect(cell).toContain('title={full}');
    expect(cell).toContain('<span className="sr-only">{full}</span>');
    expect(cell).toContain('<span aria-hidden="true">{shown}</span>');
    expect(cell).toContain('levelLabel(t, level)');
    expect(msg).toContain('stockoutLevelLabel: (date: string, level: string) => `Ngày hết hàng ${date} (${level})`');
    expect(msg).toContain('stockoutLevelLabel: (date: string, level: string) => `Stockout date ${date} (${level})`');
  });
  it('màn khác (chi tiết cặp, Đề xuất mua, Bảng điều khiển) không dùng DoiCell nên không đổi', () => {
    for (const f of ['position/PositionDetailBody.tsx', 'purchase-requests/SuggestionsTab.tsx', 'purchase-requests/DetailPanels.tsx', 'dashboard/DashboardPage.tsx']) expect(read(f), f).not.toContain('DoiCell');
  });
});
