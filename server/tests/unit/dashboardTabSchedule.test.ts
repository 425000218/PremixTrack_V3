// Bảng điều khiển: tab "Ma trận" và thẻ "Lịch NCC giao" (US-VIE-01 AC-VIE-01.6 → .9, chủ dự án duyệt 16/11/2026).
// Cùng thông lệ với positionPlanLinks.test.ts: hàm thuần import thẳng từ client/src; phần React kiểm bằng quét mã nguồn
// (hợp đồng với URL, quyền, i18n). Vòng đi thử bằng trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DASHBOARD_TABS, parseDashboardTab, withDashboardTab } from '../../../client/src/dashboard/dashboardTab.js';
import { groupBySupplier, nearestTripDay, scheduleOfDay, tripsOfDay } from '../../../client/src/dashboard/deliverySchedule.js';
import type { PlanLine, PlanWeek } from '../../../client/src/delivery-plans/deliveryPlanApi.js';
import { addDays, mondayOf, mondayOrEmpty, parseWeekLink, weekdayIndex, weekLinkPath } from '../../../client/src/delivery-plans/weekLink.js';
import { en as dashEn, vi as dashVi } from '../../../client/src/i18n/messages/dashboard.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

/** Tuần Thứ 2 16/11/2026 → CN 22/11/2026. */
const DAYS = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'];
const TODAY = '2026-11-18'; // Thứ 4

function line(p: Partial<PlanLine> & Pick<PlanLine, 'factoryId' | 'factoryCode' | 'materialCode' | 'supplierCode' | 'supplierName'>, planned: (number | null)[], received: number[] = []): PlanLine {
  return {
    materialId: 1,
    materialName: `Tên ${p.materialCode}`,
    supplierId: 1,
    poNumber: null,
    note: null,
    planned: [...planned, ...Array(7).fill(null)].slice(0, 7),
    received: [...received, ...Array(7).fill(0)].slice(0, 7),
    short: Array(7).fill(0),
    plannedTotal: 0,
    receivedTotal: 0,
    shortTotal: 0,
    ...p,
  };
}

const WEEK: PlanWeek = {
  weekStart: '2026-11-16',
  days: DAYS,
  lastUpdatedAt: null,
  lines: [
    // 0: Thứ 2 4 tấn, nhận đủ 4 → đủ; Thứ 4 (hôm nay) 3 tấn → kế hoạch
    line({ factoryId: 1, factoryCode: 'F1', materialCode: 'MAT-B', supplierCode: 'S01', supplierName: 'Alpha', poNumber: 'PO-1' }, [4, null, 3], [4]),
    // 1: Thứ 2 2,5 tấn, nhận 1 → một phần
    line({ factoryId: 2, factoryCode: 'F2', materialCode: 'MAT-A', supplierCode: 'S01', supplierName: 'Alpha' }, [2.5], [1]),
    // 2: Thứ 2 1,25 tấn, nhận 0 → trễ
    line({ factoryId: 1, factoryCode: 'F1', materialCode: 'MAT-C', supplierCode: 'S02', supplierName: 'Beta', poNumber: 'PO-2' }, [1.25]),
    // 3, 4: Thứ 5 (tương lai) 0,1 + 0,2 cùng NCC S03 → tổng 0,3 (làm tròn 3 số lẻ, không ra 0,30000000000000004)
    line({ factoryId: 3, factoryCode: 'F3', materialCode: 'MAT-D', supplierCode: 'S03', supplierName: 'Gamma' }, [null, null, null, 0.1]),
    line({ factoryId: 3, factoryCode: 'F3', materialCode: 'MAT-E', supplierCode: 'S03', supplierName: 'Gamma' }, [null, null, null, 0.2]),
    // 5: ô 0 tấn không phải chuyến
    line({ factoryId: 3, factoryCode: 'F3', materialCode: 'MAT-Z', supplierCode: 'S09', supplierName: 'Zeta' }, [0, 0]),
  ],
};

describe('AC-VIE-01.6: hai tab "Tổng quan" và "Ma trận", giữ trên URL', () => {
  it('?tab=matrix → ma trận; thiếu hoặc giá trị lạ → tổng quan (mặc định)', () => {
    expect(DASHBOARD_TABS).toEqual(['overview', 'matrix']);
    expect(parseDashboardTab(new URLSearchParams('tab=matrix'))).toBe('matrix');
    for (const q of ['', 'tab=overview', 'tab=', 'tab=MATRIX', 'tab=admin', 'x=matrix']) expect(parseDashboardTab(new URLSearchParams(q))).toBe('overview');
  });

  it('chọn tab: ghi ?tab=matrix, về tổng quan thì gỡ tab, tham số khác giữ nguyên', () => {
    expect(withDashboardTab(new URLSearchParams(''), 'matrix').toString()).toBe('tab=matrix');
    expect(withDashboardTab(new URLSearchParams('tab=matrix&x=1'), 'overview').toString()).toBe('x=1');
    expect(withDashboardTab(new URLSearchParams('x=1'), 'matrix').toString()).toBe('x=1&tab=matrix');
  });

  it('mã nguồn: khối ma trận chỉ nằm trong tab "matrix", thẻ lịch và các khối khác trong tab "overview"; bộ lọc nằm trên cả hai tab', () => {
    const page = read('dashboard/DashboardPage.tsx');
    const tabs = page.indexOf('<Tabs');
    expect(page.indexOf('{filterBar}')).toBeGreaterThan(-1);
    expect(page.indexOf('{filterBar}')).toBeLessThan(page.indexOf("tab === 'overview'")); // Tab nằm ở đầu trang (PageHeader), bộ lọc ngay dưới
    const overview = page.indexOf("tab === 'overview'");
    const matrix = page.indexOf("tab === 'matrix'");
    expect(tabs).toBeLessThan(overview);
    expect(overview).toBeLessThan(matrix);
    for (const marker of ['dashboard-blocked', 'dashboard-flags', 'dashboard-imports', '<DeliveryScheduleCard']) {
      const at = page.indexOf(marker);
      expect(at, marker).toBeGreaterThan(overview);
      expect(at, marker).toBeLessThan(matrix);
    }
    for (const marker of ['d.matrix.title', 'dashboard-matrix', 'positionOpenPath(snapshotDate, c.factoryId, c.materialId)']) expect(page.indexOf(marker), marker).toBeGreaterThan(matrix);
    expect(page).toContain('setSearchParams(withDashboardTab(searchParams, next)');
  });

  it('VI và EN có đủ chữ cho tab và thẻ lịch', () => {
    expect(Object.keys(dashVi.tabs)).toEqual(Object.keys(dashEn.tabs));
    expect(Object.keys(dashVi.schedule)).toEqual(Object.keys(dashEn.schedule));
    expect(Object.keys(dashVi.schedule.status)).toEqual(Object.keys(dashEn.schedule.status));
    expect(dashVi.tabs.overview).toBe('Tổng quan');
    expect(dashVi.tabs.matrix).toBe('Ma trận');
    expect(dashVi.schedule.empty).toBe('Không có chuyến trong ngày này');
    expect(dashVi.schedule.noPo).toBe('Không PO');
  });
});

describe('AC-VIE-01.7: lịch NCC giao của một ngày, gom theo nhà cung cấp', () => {
  it('Thứ 2 (đã qua): 2 NCC, 3 chuyến, tổng 7,75 tấn; trạng thái đủ / một phần / trễ; sắp theo mã NCC rồi mã NL', () => {
    const s = scheduleOfDay(WEEK, '2026-11-16', TODAY);
    expect(s.trips).toBe(3);
    expect(s.tons).toBe(7.75);
    expect(s.groups.map((g) => [g.supplierCode, g.tons, g.trips.map((t) => [t.materialCode, t.factoryCode, t.poNumber, t.tons, t.received, t.status])])).toEqual([
      [
        'S01',
        6.5,
        [
          ['MAT-A', 'F2', null, 2.5, 1, 'partial'],
          ['MAT-B', 'F1', 'PO-1', 4, 4, 'done'],
        ],
      ],
      ['S02', 1.25, [['MAT-C', 'F1', 'PO-2', 1.25, 0, 'late']]],
    ]);
  });

  it('hôm nay và tương lai là "kế hoạch" dù có số nhận; tổng 0,1 + 0,2 = 0,3 (làm tròn 3 số lẻ)', () => {
    const today = scheduleOfDay(WEEK, TODAY, TODAY);
    expect(today.trips).toBe(1);
    expect(today.groups[0].trips[0]).toMatchObject({ materialCode: 'MAT-B', tons: 3, status: 'planned' });
    const thu = scheduleOfDay(WEEK, '2026-11-19', TODAY);
    expect(thu.groups.map((g) => [g.supplierCode, g.tons])).toEqual([['S03', 0.3]]);
    expect(thu.tons).toBe(0.3);
    expect(thu.groups[0].trips.every((t) => t.status === 'planned')).toBe(true);
  });

  it('ngày không có chuyến, ô 0 tấn, ngày ngoài tuần → rỗng', () => {
    for (const day of ['2026-11-17', '2026-11-21', '2026-11-15', '2026-11-23', 'rác']) {
      expect(scheduleOfDay(WEEK, day, TODAY)).toEqual({ groups: [], trips: 0, tons: 0 });
    }
    expect(tripsOfDay(WEEK, '2026-11-16', TODAY).some((t) => t.materialCode === 'MAT-Z')).toBe(false);
  });

  it('cùng một NCC mà khác mã thì không gộp; trong NCC: mã NL, nhà máy, không PO đứng trước', () => {
    const mk = (materialCode: string, factoryCode: string, poNumber: string | null) =>
      ({ ...tripsOfDay(WEEK, '2026-11-16', TODAY)[0], supplierCode: 'S01', supplierName: 'Alpha', materialCode, factoryCode, poNumber, lineKey: `${materialCode}${factoryCode}${poNumber}` });
    const groups = groupBySupplier([mk('M2', 'F1', 'P1'), mk('M1', 'F2', null), mk('M1', 'F1', 'P9'), mk('M1', 'F1', null)]);
    expect(groups).toHaveLength(1);
    expect(groups[0].trips.map((t) => `${t.materialCode}/${t.factoryCode}/${t.poNumber}`)).toEqual(['M1/F1/null', 'M1/F1/P9', 'M1/F2/null', 'M2/F1/P1']);
  });

  it('đổi ngày: qua ranh giới tuần và tháng, thứ trong tuần', () => {
    expect(addDays('2026-11-22', 1)).toBe('2026-11-23'); // CN → Thứ 2 tuần sau
    expect(addDays('2026-11-16', -1)).toBe('2026-11-15');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(mondayOf('2026-11-22')).toBe('2026-11-16');
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
    expect(mondayOf('2026-11-15')).toBe('2026-11-09');
    expect([weekdayIndex('2026-11-16'), weekdayIndex('2026-11-22')]).toEqual([0, 6]);
  });

  it('mã nguồn: thẻ có nút ngày trước, sau, Hôm nay (vô hiệu ở hôm nay), nhãn ngày cố định, đổi tuần thì tải tuần đó, lỗi có thử lại', () => {
    const card = read('dashboard/DeliveryScheduleCard.tsx');
    expect(card).toContain('s.prevDay');
    expect(card).toContain('s.nextDay');
    expect(card).toContain('disabled={day === todayIso}');
    expect(card).toMatch(/w-20[^"]*@\[15\.75rem\]:w-36[^"]*@\[20rem\]:w-\[10\.5rem\]/);
    expect(card).toContain('getWeek({ weekStart, factoryId: factoryId || undefined }');
    expect(card).toContain('[weekStart, factoryId, reloadKey]');
    expect(card).toContain('setReloadKey');
    expect(card).toContain('s.empty');
    expect(card).toContain('s.noPo');
    expect(read('dashboard/DashboardPage.tsx')).toContain('<DeliveryScheduleCard factoryId={filters.factoryId} todayIso={todayIso} />');
    expect(read('dashboard/DashboardPage.tsx')).toContain("todayIn(user?.timeZone ?? 'UTC')");
  });
});

describe('AC-VIE-01.8: bấm chuyến mở Kế hoạch giao đúng nhà máy và tuần', () => {
  it('đường dẫn chuyến: factoryId + thứ 2 của tuần chứa ngày giao (kể cả Chủ nhật)', () => {
    expect(weekLinkPath(2, '2026-11-18')).toBe('/delivery-plans?factoryId=2&weekStart=2026-11-16');
    expect(weekLinkPath(7, '2026-11-22')).toBe('/delivery-plans?factoryId=7&weekStart=2026-11-16');
    expect(weekLinkPath(7, '2026-11-23')).toBe('/delivery-plans?factoryId=7&weekStart=2026-11-23');
  });

  it('weekStart hợp lệ (đúng thứ 2) được nhận; sai định dạng, ngày không có thật, không phải thứ 2 → bỏ qua', () => {
    expect(parseWeekLink(new URLSearchParams('factoryId=3&weekStart=2026-11-16'))).toEqual({ factoryId: '3', weekStart: '2026-11-16' });
    expect(mondayOrEmpty('2026-11-09')).toBe('2026-11-09');
    for (const bad of ['2026-11-17', '2026-11-22', '2026-02-30', '2026-13-01', '16/11/2026', '2026-11-16x', '2026-1-16', '', ' 2026-11-16', null, undefined]) {
      expect(mondayOrEmpty(bad as string | null | undefined), String(bad)).toBe('');
    }
    expect(parseWeekLink(new URLSearchParams('factoryId=3&weekStart=2026-11-17')).weekStart).toBe('');
  });

  it('factoryId sai định dạng bị bỏ riêng, không kéo theo weekStart', () => {
    expect(parseWeekLink(new URLSearchParams('factoryId=abc&weekStart=2026-11-16'))).toEqual({ factoryId: '', weekStart: '2026-11-16' });
    for (const bad of ['0', '-1', '3.5', '3 ', '']) expect(parseWeekLink(new URLSearchParams(`factoryId=${bad}`)).factoryId, bad).toBe('');
    expect(parseWeekLink(new URLSearchParams(''))).toEqual({ factoryId: '', weekStart: '' });
  });

  it('mã nguồn: trang Kế hoạch giao đọc weekStart và factoryId một lần lúc mở, kiểm nhà máy thuộc phạm vi trước khi tải lưới', () => {
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(page).toContain('parseWeekLink(searchParams)');
    expect(page).toContain('useState(weekLink.weekStart)');
    expect(page).toContain('hasWeekFactory');
    expect(page).toMatch(/fs\.some\(\(f\) => String\(f\.factoryId\) === weekLink\.factoryId\)\) setFactoryId\(weekLink\.factoryId\)/);
  });
});

describe('AC-VIE-01.9: thiếu delivery-plan.view thì không thấy thẻ và không gọi API; trạng thái dùng lại tripStatus', () => {
  it('thẻ chỉ được gắn khi có quyền xem; không file nào khác của Bảng điều khiển gọi API kế hoạch giao', () => {
    const page = read('dashboard/DashboardPage.tsx');
    expect(page).toContain("can(user, 'delivery-plan.view')");
    expect(page).toContain('{canViewSchedule && <DeliveryScheduleCard');
    expect(page).not.toContain('getWeek');
    expect(page).not.toContain('deliveryPlanApi');
    expect(read('dashboard/DeliveryScheduleCard.tsx')).toContain('getWeek(');
    // Chỉ thẻ gọi API; hàm thuần không đụng mạng.
    expect(read('dashboard/deliverySchedule.ts')).not.toMatch(/apiGet|apiRequest|getWeek\(|fetch\(/);
  });

  it('không viết lại trạng thái chuyến và không tính số mới: dùng tripsFromSaved / sumTons', () => {
    const domain = read('dashboard/deliverySchedule.ts');
    expect(domain).toContain('tripsFromSaved(');
    expect(domain).not.toMatch(/received\s*>=|receivedTons\s*>=/);
    expect(domain).not.toMatch(/new Date\(\)|Date\.now\(\)/);
    expect(read('dashboard/DeliveryScheduleCard.tsx')).not.toMatch(/\.reduce\(|\bMath\./);
  });
});

// UI-2 (chủ dự án duyệt 30/11/2026): ngày trống nói chuyến gần nhất thay cho một câu chung chung. Đáp án tính tay trên WEEK:
// Thứ 2 có 3 chuyến (dòng 0, 1, 2), Thứ 3 không (dòng 5 là ô 0 tấn), Thứ 4 có 1 (dòng 0), Thứ 5 có 2 (dòng 3, 4), Thứ 6 → CN không.
describe('AC-VIE-01.14: lịch NCC giao ngày trống chỉ chuyến gần nhất trong tuần đã tải', () => {
  it('ưu tiên ngày SAU gần nhất có chuyến: Thứ 3 17/11 → Thứ 4 18/11, 1 chuyến (bỏ qua Thứ 2 phía trước)', () => {
    expect(nearestTripDay(WEEK, '2026-11-17', TODAY)).toEqual({ day: '2026-11-18', trips: 1 });
  });

  it('không còn ngày sau có chuyến thì lùi về ngày TRƯỚC gần nhất: Thứ 6 20/11 và CN 22/11 → Thứ 5 19/11, 2 chuyến', () => {
    expect(nearestTripDay(WEEK, '2026-11-20', TODAY)).toEqual({ day: '2026-11-19', trips: 2 });
    expect(nearestTripDay(WEEK, '2026-11-22', TODAY)).toEqual({ day: '2026-11-19', trips: 2 });
  });

  it('số chuyến cùng cách đếm với scheduleOfDay; ô 0 tấn không phải chuyến', () => {
    const near = nearestTripDay(WEEK, '2026-11-17', TODAY)!;
    expect(near.trips).toBe(scheduleOfDay(WEEK, near.day, TODAY).trips);
    expect(scheduleOfDay(WEEK, '2026-11-17', TODAY).trips).toBe(0);
  });

  it('cả tuần không có chuyến, hoặc ngày không thuộc tuần → null (không gọi thêm API tuần khác)', () => {
    expect(nearestTripDay({ ...WEEK, lines: [WEEK.lines[5]] }, '2026-11-18', TODAY)).toBeNull();
    expect(nearestTripDay(WEEK, '2026-11-23', TODAY)).toBeNull();
  });

  it('mã nguồn: thẻ hiện câu chuyến gần nhất kèm nút nhảy tới ngày đó, tuần trống thì nói tuần trống; VI và EN đủ chữ', () => {
    const card = read('dashboard/DeliveryScheduleCard.tsx');
    expect(card).toContain('nearestTripDay(week, day, todayIso)');
    expect(card).toContain('s.nearest(');
    expect(card).toContain('onClick={() => setDay(nearest.day)}');
    expect(card).toContain('s.weekEmpty');
    expect(card).not.toMatch(/getWeek\([^)]*addDays/); // không tải thêm tuần để tìm chuyến
    expect(dashVi.schedule.nearest('Thứ 5', '03/12/2026', 3)).toBe('Chuyến gần nhất trong tuần: Thứ 5 03/12/2026, 3 chuyến.');
    expect(dashEn.schedule.nearest('Thursday', '03/12/2026', 1)).toBe('Nearest delivery this week: Thursday 03/12/2026, 1 delivery.');
  });
});

// Chủ dự án yêu cầu 04/12/2026: hàng đổi ngày bị tràn ở 1920 px khi thanh bên mở.
describe('AC-VIE-01.19: hàng đổi ngày của thẻ Lịch NCC giao không xuống dòng, không tràn', () => {
  const card = read('dashboard/DeliveryScheduleCard.tsx');

  it('một hàng không wrap, khe 4px, đo theo bề rộng chỗ được nhận (container query)', () => {
    expect(card).toContain('<div data-testid="schedule-nav" className="flex flex-nowrap items-center justify-end gap-1 max-md:px-1.5">');
    expect(card).toContain('@container min-w-[min(100%,15.75rem)] flex-1');
    expect(card).not.toContain('flex flex-wrap items-center gap-1">');
  });

  it('‹ › vuông 28px; "Hôm nay" thấp 28px, đệm px-2, chữ xs; dưới 768px vùng chạm nới thành 40px', () => {
    expect(card).toContain("NAV_BUTTON = 'relative h-7 shrink-0 py-0!");
    expect(card).toContain('max-md:after:-inset-1.5');
    expect(card).toContain('NAV_ARROW = `${NAV_BUTTON} w-7 px-0!`');
    expect(card).toContain('NAV_TODAY = `${NAV_BUTTON} w-7 px-0! text-xs! @[20rem]:w-auto @[20rem]:px-2!`');
  });

  it('nhãn ngày không xuống dòng, rộng cố định theo từng nấc; hẹp nhất bỏ thứ nhưng trình đọc màn hình vẫn đọc', () => {
    expect(card).toContain('w-20 shrink-0 whitespace-nowrap');
    expect(card).toContain('@[15.75rem]:w-36 @[20rem]:w-[10.5rem]');
    expect(card).toContain('<span className="sr-only @[15.75rem]:not-sr-only">');
  });

  it('hẹp thì "Hôm nay" chỉ còn biểu tượng, vẫn có aria-label và title; hành vi nút giữ nguyên', () => {
    expect(card).toContain('<CalendarCheck aria-hidden="true" focusable="false" className="size-4 shrink-0 @[20rem]:hidden" />');
    expect(card).toContain('<span className="hidden whitespace-nowrap @[20rem]:inline">{s.today}</span>');
    expect(card).toContain('aria-label={s.today} title={s.today} disabled={day === todayIso} onClick={() => setDay(todayIso)}');
    expect(card).toContain('onClick={() => setDay(addDays(day, -1))}');
    expect(card).toContain('onClick={() => setDay(addDays(day, 1))}');
  });
});
