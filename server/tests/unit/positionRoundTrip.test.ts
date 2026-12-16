// Đi hai chiều giữa chi tiết cặp và Kế hoạch giao, Điều chuyển (US-POS-01, AC-POS-01.107 → .116, plan TASK-lien-ket-hai-chieu).
// Cùng thông lệ với positionTransferLink.test.ts: hàm thuần import thẳng từ client/src (đáp án tính tay); phần React kiểm bằng quét mã nguồn.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deliveryPlanDayPath,
  jumpOrNull,
  originParamsOf,
  parseDeliveryPlanLink,
  positionOpenPath,
  transferDetailFromPairPath,
  transfersFromPairPath,
  withoutJump,
} from '../../../client/src/position/pairLinks.js';
import { PLAN_DAY_LIMIT, plannedDates, plannedDayOf } from '../../../client/src/position/projectionChartData.js';
import { requestFiltersFromUrl } from '../../../client/src/transfers/transferRequestLogic.js';
import { en, vi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const q = (query: string) => new URLSearchParams(query);
const pair = { factoryId: 1, materialId: 5 };
const query = (url: string) => q(url.slice(url.indexOf('?') + 1));

describe('AC-POS-01.107, .108: đi sang Kế hoạch giao đúng cặp và tuần', () => {
  it('05/12/2026 (thứ 7) → tuần bắt đầu thứ 2 30/11, không có add=1', () => {
    const url = deliveryPlanDayPath(pair, '2026-12-05', '2026-11-28');
    expect(url).toBe('/delivery-plans?weekStart=2026-11-30&factoryId=1&materialId=5&from=position&snapshotDate=2026-11-28&jump=projection');
    const link = parseDeliveryPlanLink(query(url));
    expect(link).toMatchObject({ factoryId: '1', materialId: '5', fromPosition: true, snapshotDate: '2026-11-28', jump: 'projection', add: false, po: '' });
  });

  it('AC-POS-01.107: chỉ ngày server trả plannedKg ≠ 0 mới bấm được', () => {
    const rows = [
      { date: '2026-12-04', plannedKg: 0 },
      { date: '2026-12-05', plannedKg: 800 },
    ];
    expect(plannedDayOf(rows, '2026-12-05')).toBe('2026-12-05');
    expect(plannedDayOf(rows, '2026-12-04')).toBeNull();
    expect(plannedDayOf(rows, '2026-12-06')).toBeNull();
    expect(plannedDayOf(rows, undefined)).toBeNull();
  });

  it('AC-POS-01.108: bảng dự phóng có liên kết thật (<Link>) chỉ ở dòng có lịch giao; quyền delivery-plan.view', () => {
    expect(read('position/ProjectionSection.tsx')).toContain('{planHref && d.plannedKg !== 0 && (');
    expect(read('position/PositionDetailBody.tsx')).toContain("p && can(user, 'delivery-plan.view') ?");
    expect([vi.projection.planLink, en.projection.planLink]).toEqual(['Lịch giao', 'Delivery plan']);
    expect(vi.projection.chart.openPlanHint('30/11')).toBe('Bấm để mở lịch giao tuần 30/11');
    expect(en.projection.chart.openPlanHint('30/11')).toContain('30/11');
  });
});

describe('AC-POS-01.109: số TO → trang chi tiết TO, "Xem tất cả TO" → danh sách đã lọc', () => {
  it('AC-POS-01.109: số TO có dấu / được mã hóa trong đường dẫn; mang cặp và mục chứa TO', () => {
    const url = transferDetailFromPairPath('HQ/TO/99000003', pair, '2026-11-28', 'pending');
    expect(url).toBe('/transfers/HQ%2FTO%2F99000003?factoryId=1&materialId=5&from=position&snapshotDate=2026-11-28&jump=pending');
    expect(parseDeliveryPlanLink(query(url))).toMatchObject({ fromPosition: true, factoryId: '1', materialId: '5', jump: 'pending' });
  });

  it('AC-POS-01.109: "Xem tất cả TO" vẫn tới Danh sách TO, jump=transfer', () => {
    expect(transfersFromPairPath('2300401', pair, '2026-11-28')).toBe('/transfers?search=2300401&factoryId=1&materialId=5&from=position&snapshotDate=2026-11-28&jump=transfer');
    expect(read('position/PositionDetailBody.tsx')).toContain('to={transfersFromPairPath(p.materialCode, p, detail.snapshotDate)}');
  });

  it('AC-POS-01.109: thiếu transfer.view thì số TO là chữ thường (cả hai nơi)', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain("toHref={showTransferLink ? (no) => toHref(no, 'pending') : undefined}");
    expect(body).toContain('{showTransferLink ? (');
    expect(read('position/PairTransferSections.tsx')).toContain('{toHref ? (');
  });

  it('AC-POS-01.111: trang chi tiết TO và Danh sách TO dùng chung một nút quay lại; chi tiết TO giữ liên kết về danh sách', () => {
    const detail = read('transfers/TransferDetailPage.tsx');
    expect(detail).toContain('<BackToPosition params={params} />');
    expect(detail).toContain('<Link to="/transfers"');
    expect(read('transfers/TransferListPage.tsx')).toContain('<BackToPosition params={params} />');
    expect(read('transfers/BackToPosition.tsx')).toContain('positionOpenPath(link.snapshotDate, link.factoryId, link.materialId, link.jump)');
    expect(read('transfers/BackToPosition.tsx')).toContain('if (!pairId || pair?.id !== pairId) return null;');
  });
});

describe('AC-POS-01.110 → .112: quay về đúng mục', () => {
  it('đường về mang jump; không có jump thì như cũ', () => {
    expect(positionOpenPath('2026-11-28', 1, 5, 'pending')).toBe('/position?snapshotDate=2026-11-28&open=1-5&jump=pending');
    expect(positionOpenPath('2026-11-28', 1, 5, null)).toBe('/position?snapshotDate=2026-11-28&open=1-5');
  });

  it('AC-POS-01.111: đổi tab giữ ngữ cảnh quay về, không giữ search; vào từ menu thì không thêm gì', () => {
    expect(originParamsOf(query(transferDetailFromPairPath('X', pair, '2026-11-28', 'transit')))).toEqual({
      from: 'position',
      factoryId: '1',
      materialId: '5',
      snapshotDate: '2026-11-28',
      jump: 'transit',
    });
    expect(originParamsOf(q('search=X'))).toEqual({});
    expect(originParamsOf(q('from=position&factoryId=1'))).toEqual({});
  });

  it('AC-POS-01.111: ngữ cảnh quay về không biến thành bộ lọc của tab Đề nghị; liên kết "đang gửi" (không from) vẫn lọc như cũ', () => {
    expect(requestFiltersFromUrl(q('tab=requests&from=position&factoryId=1&materialId=5'))).toEqual({ status: '', factoryId: '', materialId: '' });
    expect(requestFiltersFromUrl(q('tab=requests&status=SENT&factoryId=1&materialId=5'))).toEqual({ status: 'SENT', factoryId: '1', materialId: '5' });
  });

  it('AC-POS-01.112: jump dùng một lần, gỡ xong giữ open và snapshotDate', () => {
    expect(withoutJump(q('snapshotDate=2026-11-28&open=1-5&jump=po'))?.toString()).toBe('snapshotDate=2026-11-28&open=1-5');
    expect(withoutJump(q('open=1-5'))).toBeNull();
    expect(read('position/PositionPage.tsx')).toContain('if (next) setParams(next, { replace: true });');
  });
});

describe('AC-POS-01.113, .114: tham số là dữ liệu không tin cậy', () => {
  it('jump ngoài danh sách bị bỏ riêng', () => {
    for (const v of ['stock', 'demand', 'projection', 'po', 'block', 'transfer', 'pending', 'transit']) expect(jumpOrNull(v)).toBe(v);
    for (const v of ['orders', 'blocks', 'PO', '"]', '', null, undefined]) expect(jumpOrNull(v)).toBeNull();
    expect(parseDeliveryPlanLink(q('factoryId=1&materialId=5&from=position&jump=x'))).toMatchObject({ fromPosition: true, jump: null });
  });

  it('jump chỉ có nghĩa khi from=position và cặp hợp lệ', () => {
    expect(parseDeliveryPlanLink(q('factoryId=1&materialId=5&jump=po')).jump).toBeNull();
    expect(parseDeliveryPlanLink(q('factoryId=a&materialId=5&from=position&jump=po'))).toMatchObject({ fromPosition: false, jump: null });
  });
});

describe('AC-POS-01.115, .116: chỉ chi tiết cặp truyền hàm bấm; không số mới', () => {
  it('trang Báo cáo không truyền onDayClick', () => {
    expect(read('reports/charts/ProjectionChart.tsx')).toContain('onDayClick?: (date: string) => void');
    expect(read('reports/charts/ReportCharts.tsx')).not.toContain('onDayClick');
  });
});

describe('AC-POS-01.117: dấu ▲ ở ngày có lịch giao', () => {
  const chart = read('reports/charts/ProjectionChart.tsx');

  it('AC-POS-01.117: chỉ ngày plannedKg ≠ 0, theo thứ tự ngày (đáp án tính tay)', () => {
    const days = [
      { date: '2026-12-01', plannedKg: 0 },
      { date: '2026-12-02', plannedKg: 800 },
      { date: '2026-12-05', plannedKg: 2000 },
    ];
    expect(plannedDates(days)).toEqual(['2026-12-02', '2026-12-05']);
    expect(plannedDates(days.slice(0, 1))).toEqual([]);
  });

  it('AC-POS-01.117: chỉ khi có onDayClick; nằm trên chấm đang rê; tô theo mức; con trỏ bàn tay; chú thích chỉ khi có dấu', () => {
    expect(chart).toContain('const markers = onDayClick ? rows.filter((r) => r.plannedKg !== 0) : [];');
    expect(chart).toContain('zIndex={1300}');
    expect(chart).toContain('BELOW_SAFETY: COLOR_BELOW, NEGATIVE: COLOR_NEGATIVE');
    expect(chart).toContain("style={{ cursor: 'pointer' }}");
    expect(chart).toContain('{markers.length > 0 && (');
    expect([vi.projection.chart.planMarker, en.projection.chart.planMarker]).toEqual(['có lịch giao, bấm để mở', 'delivery planned, click to open']);
  });
});

describe('AC-POS-01.118, .119: dòng "Lịch giao: …" cùng hàng nút bảng', () => {
  const section = read('position/ProjectionSection.tsx');

  it('AC-POS-01.118: tối đa 5 ngày, còn lại "+N" mở bảng; thiếu quyền (không có planHref) thì không có dòng', () => {
    expect(PLAN_DAY_LIMIT).toBe(5);
    expect(section).toContain('const planDays = planHref ? plannedDates(projection.days) : [];');
    expect(section).toContain('{planHref && planDays.length > 0 && (');
    expect(section).toContain('planDays.slice(0, PLAN_DAY_LIMIT)');
    expect(section).toContain('onClick={() => setTableOpen(true)}');
    expect(section).toContain('max-md:min-h-10 max-md:min-w-10');
    expect([vi.projection.planDays, en.projection.planDays]).toEqual(['Lịch giao', 'Deliveries']);
  });

  it('AC-POS-01.119: cùng khối flex-wrap với nút "Xem bảng dự phóng" (không thêm hàng khi đủ chỗ)', () => {
    const row = section.slice(section.indexOf('<div className="flex flex-wrap items-center gap-2">'), section.indexOf('<HelpPanel'));
    expect(row).toContain('pj.openTable');
    expect(row).toContain('pj.planDays');
  });
});
