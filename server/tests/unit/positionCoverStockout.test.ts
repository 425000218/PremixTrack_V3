// AC-POS-01.75 (chủ dự án yêu cầu 30/11/2026): "Hết hàng (tính cả PO)" = ngày chốt + phần nguyên của số ngày được bảo vệ (BR-16a),
// cùng quy tắc với ngày hết hàng của DOI. Đáp án tính tay (G4). Chỉ hiển thị: không đổi mức, không đổi cờ REORDER_NEEDED (BR-50).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { calculatePosition, daysToDate, NO_SUPPLY, type PositionInput } from '../../src/modules/position/domain/calculatePosition.js';
import { buildPositionSheet, DEFAULT_EXPORT_COLUMNS } from '../../src/modules/position/domain/positionExport.js';

const config: SystemConfig = {
  standardMonthDays: 28,
  criticalDays: 7,
  warningDays: 15,
  overstockDays: 75,
  overstockDaysLowUsage: 90,
  lowUsageKgPerMonth: 1000,
  minActiveDays: 3,
  actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT' as const, deliveryDays: 7, bulkDeliveryKg: 30000,
};

const po = (remainingKg: number) => ({ poNumber: 'PO', remainingKg, createdDate: '2026-11-01' });
const input = (over: Partial<PositionInput> = {}): PositionInput => ({
  snapshotDate: '2026-11-28',
  today: '2026-11-30',
  sohKg: 5925,
  forecastMonthKg: 361.04 * 28, // 361,04 kg/ngày
  forecastVersionDate: null,
  demandOverride: null,
  usage: { mtdUsageKg: 0, activeDays: 0 },
  config,
  override: null,
  supply: { ...NO_SUPPLY, purchaseOrders: [po(32000)] },
  ...over,
});

describe('AC-POS-01.75: Hết hàng (tính cả PO) do domain tính', () => {
  it('AC-POS-01.75.1: HG 3302060, C 28/11/2026, khả dụng 5.925, PO 32.000, 361,04 kg/ngày → 105,0 ngày → 13/03/2027', () => {
    const r = calculatePosition(input());
    // (5.925 + 0 + 32.000) ÷ 361,04 = 105,04 → 105,0; 28/11 + 105 ngày: 30/11 (2) → 31/12 (33) → 31/01 (64) → 28/02 (92) → 13/03 (105)
    expect(r).toMatchObject({ dailyKg: 361.04, coverDoi: 105, coverStockoutDate: '2027-03-13' });
    // DOI cùng quy tắc: 5.925 ÷ 361,04 = 16,41 → 28/11 + 16 = 14/12/2026
    expect(r).toMatchObject({ doi: 16.4, stockoutDate: '2026-12-14' });
  });

  it('AC-POS-01.75.2: lấy phần nguyên của số chưa làm tròn, gom 12 chữ số như ngày hết hàng của DOI (1.250 ÷ 5000/28 = 6,999… → 7)', () => {
    const r = calculatePosition(input({ snapshotDate: '2026-10-10', sohKg: 250, forecastMonthKg: 5000, supply: { ...NO_SUPPLY, purchaseOrders: [po(1000)] } }));
    expect(r).toMatchObject({ coverDoi: 7, coverStockoutDate: '2026-10-17' });
    // 34,96 ngày làm tròn hiển thị 35,0 nhưng ngày vẫn theo phần nguyên 34 (như DOI)
    expect(daysToDate('2026-10-10', 34.96)).toBe('2026-11-13');
  });

  it('AC-POS-01.75.3: không nhu cầu (BR-41 / NO_DEMAND) → trống; quá 100 năm → trống như DOI', () => {
    const none = calculatePosition(input({ forecastMonthKg: null }));
    expect(none).toMatchObject({ level: 'NO_DEMAND', coverDoi: null, coverStockoutDate: null, stockoutDate: null });
    const huge = calculatePosition(input({ sohKg: 0, forecastMonthKg: 28, supply: { ...NO_SUPPLY, purchaseOrders: [po(40000)] } })); // 40.000 ngày
    expect(huge.coverDoi).toBe(40000);
    expect(huge.coverStockoutDate).toBeNull();
  });

  it('AC-POS-01.75.4: lịch giao 7 ngày không cộng vào; mức không đổi theo PO (chỉ hiển thị, BR-16a)', () => {
    const base = calculatePosition(input());
    const withPlan = calculatePosition(
      input({ supply: { ...NO_SUPPLY, purchaseOrders: [po(32000)], deliveryPlans: [{ planDate: '2026-11-30', poNumber: 'PO', supplierId: null, plannedKg: 20000 }] } }),
    );
    expect(withPlan.delivery7dKg).toBe(20000);
    expect(withPlan.coverStockoutDate).toBe(base.coverStockoutDate);
    const noPo = calculatePosition(input({ supply: NO_SUPPLY }));
    expect(noPo.level).toBe(base.level);
    expect(noPo.coverStockoutDate).toBe(noPo.stockoutDate); // không đi đường, không PO → trùng ngày hết hàng của DOI
  });

  it('AC-POS-01.75.5: file Excel có cột "Hết hàng (tính cả PO)" là ô ngày, ngay sau "Ngày được bảo vệ"', () => {
    const i = DEFAULT_EXPORT_COLUMNS.indexOf('coverStockoutDate');
    expect(DEFAULT_EXPORT_COLUMNS[i - 1]).toBe('coverDoi');
    const r = calculatePosition(input());
    const row = { ...r, factoryCode: 'HG', materialCode: '3302060', materialName: 'NL', category: 'C', materialGroup: 'G', usageDeviation: null };
    const sheet = buildPositionSheet({ rows: [row], columns: ['coverDoi', 'coverStockoutDate'], lang: 'vi', snapshotDate: '2026-11-28', exportedAtText: '30/11/2026 08:00' });
    expect(sheet.header).toEqual(['Ngày được bảo vệ', 'Hết hàng (tính cả PO)']);
    expect(sheet.body[0]).toEqual([{ kind: 'number', value: 105 }, { kind: 'date', value: '2027-03-13' }]);
  });
});

// Kiểm tĩnh giao diện (như uiComponents.test.ts): ô chỉ hiển thị số server trả, không tự cộng ngày (G3).
const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');

describe('AC-POS-01.75, AC-POS-01.76: giao diện bảng Vị thế', () => {
  it('AC-POS-01.75.6: cột Ngày được bảo vệ có dòng phụ coverStockoutDate từ API, hàng tổng cùng kiểu cột DOI, xuất Excel thêm cột', () => {
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('render: (r) => <CoverCell coverDays={r.coverDoi} coverStockoutDate={r.coverStockoutDate} />');
    expect(page).toContain('summary: S ? <OrderByCell orderBy={doi(S.coverDoi)} needBy={date(S.coverStockoutDate)} />');
    const ui = read('position/positionUi.tsx');
    const cover = ui.slice(ui.indexOf('export function CoverCell'), ui.indexOf('export function Delivery7dCell'));
    expect(cover).toContain('date(coverStockoutDate)');
    expect(cover, 'không tự cộng ngày ở giao diện').not.toMatch(/addDays|setDate|getTime|\+ ?coverDays/);
    expect(read('position/positionApi.ts')).toContain("coverDoi: ['coverDoi', 'coverStockoutDate']");
    const msg = read('i18n/messages/position.ts');
    expect(msg).toContain("cover: { h1: 'Ngày được bảo vệ', h2: 'Hết hàng (tính cả PO)' }");
    expect(msg).toContain("cover: { h1: 'Days covered', h2: 'Stockout incl. PO' }");
  });

  it('AC-POS-01.76: Giao 7 ngày khác 0 là chip token info (có cả sáng và tối), có title; tiêu đề ghi "chỉ xem" và có title', () => {
    const ui = read('position/positionUi.tsx');
    const cell = ui.slice(ui.indexOf('export function Delivery7dCell'));
    expect(cell).toContain("className={zeroTone('delivery7d', deliveryKg)}"); // chip xanh dương khi khác 0 (lớp chọn ở zeroTone)
    expect(cell).toContain('title={t.position.page.col.delivery7dHint}');
    expect(read('position/zeroTone.ts')).toMatch(/DELIVERY_PLANNED =\s+'[^']*bg-info-soft[^']*text-info-soft-fg'/);
    expect(cell, 'không mã màu mới').not.toMatch(/#[0-9a-f]{3,6}|text-(green|emerald)-/i);
    const brand = read('theme/brand.css');
    expect(brand.match(/--info-soft-fg: #/g)?.length, 'token info có ở chế độ sáng và tối').toBeGreaterThanOrEqual(2);
    const page = read('position/PositionPage.tsx');
    expect(page).toMatch(/key: 'delivery7dKg',[\s\S]{0,120}headTitle: p\.col\.delivery7dHint/);
    expect(page).toContain('summary: S ? <Delivery7dCell deliveryKg={S.delivery7dKg} />');
    expect(read('ui/DataTable.tsx')).toContain('title={c.headTitle}');
    const msg = read('i18n/messages/position.ts');
    expect(msg).toContain("delivery7dHint: 'Chỉ để xem lịch giao, không cộng vào DOI hay số ngày được bảo vệ (BR-16a)'");
    expect(msg).toContain("delivery7d: { h1: '7-day deliv.', h2: '(kg, view only)' }");
  });
});
