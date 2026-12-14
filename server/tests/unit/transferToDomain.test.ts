// Domain của "Đồng ý tạo TO" (F09, US-SUP-14; BR-25a, BR-60, BR-69, Q-110, Q-111, Q-117). Đáp án tính tay theo AC-SUP-14.16 → .20, .30 (G4).
// Số liệu mẫu: C = 20/11/2026, tiêu hao đều 100 kg/ngày, L = 2. Nhà máy cho D tồn 5.000, Cảnh báo 15 ngày. Nhà máy nhận R tồn 500. TO 600 kg, xuất 23/11, nhận 25/11.
import { describe, expect, it } from 'vitest';
import { plannedTransferFlows, plannedTransferTotalKg, projectStock, tier1Arrivals, type PlannedTransferLine, type ProjectionInput } from '../../src/modules/position/domain/projectStock.js';
import { suggestDeliveries } from '../../src/modules/position/domain/suggestDeliveries.js';
import { suggestPurchaseQty, type SuggestPurchaseInput } from '../../src/modules/position/domain/suggestPurchaseQty.js';
import { buildPosition } from '../../src/modules/position/services/position-row.js';
import { toSnapshot } from '../../src/modules/position/repositories/sql-position.repository.js';
import { defaultPlannedShipDate, orderMatchesRequest, parseApproveBody, parseErpTransferOrder, plannedReceiveDateOf, type ErpTransferOrder } from '../../src/modules/transfer-request/domain/erpTransfer.js';
import { buildTimeline, classifyAutoIssue, formatLocalDateTime, type TimelineAuditRow } from '../../src/modules/transfer-request/domain/timeline.js';
import { donorSurplusKg, suggestTransfers, type DonorFacts } from '../../src/modules/transfer-request/domain/transferSuggestion.js';
import { FAKE_C, FAKE_CONFIG, FakePositionRepository, fixturePairs } from '../support/positionFakes.js';

const C = '2026-11-20';
const line = (direction: 'OUT' | 'IN', plannedShipDate = '2026-11-23', qtyKg = 600, leadDays = 2): PlannedTransferLine => ({ transferNumber: 'HQ/TO/99000001', direction, plannedShipDate, qtyKg, leadDays });
const input = (availableKg: number, plannedTransfers: PlannedTransferLine[]): ProjectionInput => ({
  snapshotDate: C,
  availableKg,
  dailyKg: 100,
  inTransitKg: 0,
  purchaseOrders: [],
  deliveryPlans: [],
  plannedTransfers,
  safetyDays: 0,
  unit: { unitKg: 700, source: 'DEFAULT_DAYS', days: 7 },
  leadTimeDays: null,
});
const stockOn = (availableKg: number, lines: PlannedTransferLine[]) => {
  const r = projectStock(input(availableKg, lines))!;
  return (date: string) => r.days.find((d) => d.date === date)!.stock1Kg;
};

describe('BR-69: dự phóng theo TO Created có ngày xuất dự kiến', () => {
  it('AC-SUP-14.16: nhà máy cho D trừ ở ngày xuất: 21/11 = 4.900, 22/11 = 4.800, 23/11 = 4.100 (4.800 − 100 − 600), 24/11 = 4.000', () => {
    const at = stockOn(5000, [line('OUT')]);
    expect(['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'].map(at)).toEqual([4900, 4800, 4100, 4000]);
  });

  it('AC-SUP-14.17: nhà máy nhận R cộng ở 25/11 (23/11 + 2): 400, 300, 200, 100, 600, 500; mốc hết hàng tầng 1 đổi từ 25/11 thành 01/12', () => {
    const at = stockOn(500, [line('IN')]);
    expect(['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26'].map(at)).toEqual([400, 300, 200, 100, 600, 500]);
    expect(projectStock(input(500, []))!.tier1.stockoutDate).toBe('2026-11-25');
    expect(projectStock(input(500, [line('IN')]))!.tier1.stockoutDate).toBe('2026-12-01');
  });

  it('AC-SUP-14.18 (a): P = 18/11 đã qua: D trừ ở C+1 (tồn 4.300), R cộng ở C+1 (tồn 1.000)', () => {
    expect(stockOn(5000, [line('OUT', '2026-11-18')])('2026-11-21')).toBe(4300);
    expect(stockOn(500, [line('IN', '2026-11-18')])('2026-11-21')).toBe(1000);
  });

  it('AC-SUP-14.18 (b): P = 20/11: D trừ ở 21/11, R cộng ở 22/11 (tồn 900)', () => {
    expect(stockOn(5000, [line('OUT', '2026-11-20')])('2026-11-21')).toBe(4300);
    expect(stockOn(500, [line('IN', '2026-11-20')])('2026-11-21')).toBe(400);
    expect(stockOn(500, [line('IN', '2026-11-20')])('2026-11-22')).toBe(900);
  });

  it('AC-SUP-14.18 (c): P = 16/12: R cộng ở 18/12 = C+28, còn trong khung', () => {
    expect(plannedTransferFlows(C, [line('IN', '2026-12-16')])).toEqual([{ date: '2026-12-18', kg: 600 }]);
  });

  it('AC-SUP-14.18 (d): P = 17/12: D trừ ở 17/12; R về 19/12 ngoài khung nên bỏ qua', () => {
    expect(plannedTransferFlows(C, [line('OUT', '2026-12-17')])).toEqual([{ date: '2026-12-17', kg: -600 }]);
    expect(plannedTransferFlows(C, [line('IN', '2026-12-17')])).toEqual([]);
  });

  it('AC-SUP-14.18: L đổi sau khi Đồng ý thì ngày về theo giá trị mới (Q-117 c)', () => {
    expect(plannedTransferFlows(C, [line('IN', '2026-11-23', 600, 5)])).toEqual([{ date: '2026-11-28', kg: 600 }]);
  });

  it('Q-111, G3: tier1Arrivals gồm luồng BR-69 nên dự phóng, lưới Kế hoạch giao và nút Đề xuất cùng một dãy', () => {
    expect(tier1Arrivals(C, [], 0, [line('OUT')])).toEqual([{ date: '2026-11-23', kg: -600 }]);
    expect(tier1Arrivals(C, [], 0)).toEqual([]);
  });

  it('Rủi ro plan mục 10: kg âm trong suggestDeliveries làm mốc sớm hơn, đáp án tính tay', () => {
    // A = 2.000, d = 100, L = 500; xuất 600 ở C+3 → tồn(t) = 1.400 − 100t; t = 10 là 400 < 500 → M = C+9 (29/11, Chủ nhật) → G = 28/11.
    const r = suggestDeliveries({
      snapshotDate: C,
      earliestDate: '2026-11-21',
      horizonDate: '2026-12-18',
      dailyKg: 100,
      availableKg: 2000,
      scheduled: [{ date: '2026-11-23', kg: -600 }],
      safetyDays: 5,
      unit: { unitKg: 1000, source: 'DEFAULT_DAYS', days: 7 },
      purchaseOrders: [{ poNumber: 'P1', remainingKg: 5000, createdDate: '2026-11-01' }],
      deliveryPlans: [],
    });
    expect(r.deliveries[0]).toMatchObject({ date: '2026-11-28', milestoneDate: '2026-11-29', stockBeforeKg: 700, needKg: 100, kg: 1000 });
  });

  it('AC-SUP-14.20: TO Created không đổi tồn khả dụng, DOI, mức, đi đường của cặp', async () => {
    const snapshot = await new FakePositionRepository().loadSnapshot(FAKE_C, { onlyUserId: null });
    const pair = fixturePairs()[0];
    const before = buildPosition(FAKE_C, FAKE_C, snapshot, pair, true).row;
    const after = buildPosition(FAKE_C, FAKE_C, snapshot, { ...pair, plannedTransfers: [line('IN')] }, true).row;
    // AC-POS-01.96: chỉ thêm trường tham khảo pendingTransfer (BR-81); mọi số còn lại giữ nguyên.
    expect(after.pendingTransfer).toEqual({ outKg: 0, outCount: 0, inKg: 600, inCount: 1, afterShip: null });
    expect({ ...after, pendingTransfer: null }).toEqual(before);
    expect(FAKE_CONFIG.criticalDays).toBeGreaterThan(0);
  });

  it('AC-SUP-14.16: tập 17 gắn một TO vào cả cặp nhà máy cho (OUT) và cặp nhà máy nhận (IN); L lấy từ cấu hình', () => {
    const pair = (id: number) => ({ FactoryID: id, FactoryCode: `F${id}`, FactoryName: null, MaterialID: 9, MaterialCode: 'M', MaterialName: 'M', Category: 'C', MaterialGroup: 'G', BagKg: null, SohQtyKg: 1, HasThreshold: 0 });
    const sets: Record<string, unknown>[][] = Array.from({ length: 17 }, () => []);
    sets[0] = [{ StandardMonthDays: 26 }];
    sets[1] = [pair(1), pair(2)];
    sets[16] = [{ TransferNumber: 'HQ/TO/99000001', FromFactoryID: 1, ToFactoryID: 2, MaterialID: 9, TransferQtyKg: 600, PlannedShipDate: new Date('2026-11-23T00:00:00Z') }];
    // AC-POS-01.103: dòng tập 17 kèm mã nhà máy bên kia (cho danh sách ở chi tiết cặp).
    const [d, r] = toSnapshot(sets, C, 2, new Map([[1, 'F1'], [2, 'F2']])).pairs;
    expect(d.plannedTransfers).toEqual([{ ...line('OUT'), otherFactoryCode: 'F2' }]);
    expect(r.plannedTransfers).toEqual([{ ...line('IN'), otherFactoryCode: 'F1' }]);
    expect(plannedTransferTotalKg(d.plannedTransfers, 'OUT')).toBe(600);
    expect(plannedTransferTotalKg(d.plannedTransfers, 'IN')).toBe(0);
  });
});

const donor = (over: Partial<DonorFacts>): DonorFacts => ({
  factoryId: 2,
  factoryCode: 'D',
  factoryName: null,
  hasStock: true,
  level: 'OVERSTOCK',
  availableKg: 5000,
  dailyKgExact: 100,
  warningDays: 15,
  sentOutKg: 0,
  plannedOutKg: 0,
  ...over,
});
const receiver = (over: Partial<SuggestPurchaseInput>) =>
  suggestPurchaseQty({ doiExact: 5, dailyKg: 100, criticalDays: 7, warningDays: 15, poPendingKg: 0, sentKg: 0, transferInboundKg: 0, plannedTransferInKg: 0, inTransitKg: 0, ...over }).suggestedKg;

describe('BR-60, BR-25a sửa bởi BR-69, Q-110: 600 kg chỉ bị trừ một lần ở mỗi giai đoạn', () => {
  it('AC-SUP-14.19: trước khi tạo dư 3.500, gợi ý 1.000; SENT dư 2.900, gợi ý 400; MATCHED vẫn 2.900 và 400', () => {
    expect([donorSurplusKg(donor({})), receiver({})]).toEqual([3500, 1000]);
    expect([donorSurplusKg(donor({ sentOutKg: 600 })), receiver({ transferInboundKg: 600 })]).toEqual([2900, 400]);
    expect([donorSurplusKg(donor({ plannedOutKg: 600 })), receiver({ plannedTransferInKg: 600 })]).toEqual([2900, 400]);
  });

  it('AC-SUP-14.30 (a): TO Created, C = 20/11: gợi ý 400, dư 2.900, đề xuất 400', () => {
    const shortageKg = receiver({ doiExact: 5, plannedTransferInKg: 600 });
    const d = donor({ plannedOutKg: 600 });
    expect([shortageKg, donorSurplusKg(d)]).toEqual([400, 2900]);
    expect(suggestTransfers({ receiverFactoryId: 1, shortageKg, donors: [d] })[0].suggestedKg).toBe(400);
  });

  it('AC-SUP-14.30 (b): đã xuất, C = 23/11: đi đường 600 → gợi ý 400; D tồn 4.100 → dư 2.600; đề xuất 400', () => {
    const shortageKg = receiver({ doiExact: 2, inTransitKg: 600 });
    const d = donor({ availableKg: 4100 });
    expect([shortageKg, donorSurplusKg(d)]).toEqual([400, 2600]);
    expect(suggestTransfers({ receiverFactoryId: 1, shortageKg, donors: [d] })[0].suggestedKg).toBe(400);
  });

  it('AC-SUP-14.30 (c): đã nhận, C = 25/11: gợi ý 1.000; D tồn 3.900 → dư 2.400; đề xuất 1.000', () => {
    const shortageKg = receiver({ doiExact: 6 });
    const d = donor({ availableKg: 3900 });
    expect([shortageKg, donorSurplusKg(d)]).toEqual([1000, 2400]);
    expect(suggestTransfers({ receiverFactoryId: 1, shortageKg, donors: [d] })[0].suggestedKg).toBe(1000);
  });

  it('AC-SUP-14.30: biến thể (b) có PO 500 kg: max(0, 1.000 − 500 − 600) = 0, không âm', () => {
    expect(receiver({ doiExact: 2, inTransitKg: 600, poPendingKg: 500 })).toBe(0);
  });
});

describe('Ngày xuất dự kiến (BR-67, Q-112, Q-117)', () => {
  const today = '2026-11-21';
  it('AC-SUP-14.4: trước hôm nay, sai dạng, bỏ trống → lỗi theo trường; đúng hôm nay được nhận', () => {
    for (const plannedShipDate of ['2026-11-20', '21/11/2026', '2026-02-31', '', null, undefined, 20261121]) {
      expect(parseApproveBody({ plannedShipDate }, today)).toMatchObject({ errors: [{ field: 'plannedShipDate' }] });
    }
    expect(parseApproveBody({ plannedShipDate: today }, today)).toEqual({ plannedShipDate: today });
  });

  it('AC-SUP-14.4: trường lạ bị từ chối', () => {
    expect(parseApproveBody({ plannedShipDate: today, transferNumber: 'X' }, today)).toMatchObject({ errors: [{ field: 'transferNumber' }] });
  });

  it('AC-SUP-14.3: ngày điền sẵn: cần 25/11 → 23/11; cần 22/11 → 21/11 (không trước hôm nay)', () => {
    expect(defaultPlannedShipDate(today, '2026-11-25', 2)).toBe('2026-11-23');
    expect(defaultPlannedShipDate(today, '2026-11-22', 2)).toBe('2026-11-21');
  });

  it('AC-SUP-14.27: ngày nhận dự kiến = ngày xuất + TransferLeadDays', () => {
    expect(plannedReceiveDateOf('2026-11-23', 2)).toBe('2026-11-25');
  });
});

describe('Đối chiếu phản hồi ERP (AC-SUP-14.10)', () => {
  const raw = { toNo: 'HQ/TO/99000001', status: 'Created', from: 'BD', to: 'DN', createdDate: '2026-11-20', plannedShipDate: '2026-11-23', plannedReceiveDate: '2026-11-25', lines: [{ itemCode: 'M1', qty: 600 }] };
  const expected = { fromFactoryCode: 'BD', toFactoryCode: 'DN', materialCode: 'M1', requestedQtyKg: 600 };
  const order = (over: Record<string, unknown> = {}) => parseErpTransferOrder({ ...raw, ...over }) as ErpTransferOrder;

  it('AC-SUP-14.10: phản hồi đúng được nhận', () => {
    expect(orderMatchesRequest(order(), expected)).toBe(true);
  });

  it('AC-SUP-14.10: thiếu số TO hoặc số TO sai dạng → không đọc được', () => {
    for (const toNo of [undefined, '', 'HQ/TO/12345678', 'HQ/TO/9900000', '../../admin', 99000001]) expect(parseErpTransferOrder({ ...raw, toNo })).toBeNull();
  });

  it('AC-SUP-14.10: ngày sai dạng, dòng sai kiểu, không phải object → không đọc được', () => {
    expect(parseErpTransferOrder({ ...raw, plannedShipDate: '23/11/2026' })).toBeNull();
    expect(parseErpTransferOrder({ ...raw, lines: [{ itemCode: 'M1', qty: '600' }] })).toBeNull();
    expect(parseErpTransferOrder([raw])).toBeNull();
    expect(parseErpTransferOrder(null)).toBeNull();
  });

  it('AC-SUP-14.10: khác nhà máy, nguyên liệu, số kg, nhiều dòng, hoặc TO đã hủy → không khớp', () => {
    expect(orderMatchesRequest(order({ from: 'VL2' }), expected)).toBe(false);
    expect(orderMatchesRequest(order({ to: 'HG' }), expected)).toBe(false);
    expect(orderMatchesRequest(order({ lines: [{ itemCode: 'M2', qty: 600 }] }), expected)).toBe(false);
    expect(orderMatchesRequest(order({ lines: [{ itemCode: 'M1', qty: 601 }] }), expected)).toBe(false);
    expect(orderMatchesRequest(order({ lines: [{ itemCode: 'M1', qty: 300 }, { itemCode: 'M1', qty: 300 }] }), expected)).toBe(false);
    expect(orderMatchesRequest(order({ status: 'Cancelled' }), expected)).toBe(false);
  });
});

describe('Dòng thời gian (AC-SUP-14.25, .26, Q-114)', () => {
  const row = (auditId: number, action: string, result: string, detail: unknown = null): TimelineAuditRow => ({
    auditId,
    occurredAt: `2026-11-21T01:00:0${auditId}.000Z`,
    username: 'planner',
    action: `transfer-request.${action}`,
    result,
    detail: detail === null ? null : JSON.stringify(detail),
  });
  const request = { requestStatus: 'MATCHED' as const, matchedTransferNumber: 'HQ/TO/99000001', createdByName: 'nguoi.tao', createdAt: '2026-11-20T17:30:00.000Z' };
  const success = row(6, 'erp-result', 'SUCCESS', { new: { matchedTransferNumber: 'HQ/TO/99000001' }, idempotentReplay: true });
  const failedThenRetried = [
    row(1, 'approve', 'SUCCESS'),
    row(2, 'erp-send', 'SUCCESS'),
    row(3, 'erp-result', 'FAILURE', { errorCode: 'ERP_TIMEOUT', erpErrorCode: null, url: 'http://noi-bo:4100', apiKey: 'bi-mat' }),
    row(4, 'approve', 'SUCCESS'),
    row(5, 'erp-send', 'SUCCESS'),
    success,
  ];
  const build = (over: Partial<Parameters<typeof buildTimeline>[0]> = {}) =>
    buildTimeline({ request, audit: failedThenRetried, transfer: { shippedDate: '2026-11-23', receivedDate: '2026-11-25' }, timeZone: 'Asia/Ho_Chi_Minh', ...over });

  it('AC-SUP-14.25: đủ bước theo thứ tự tạo → đồng ý → gửi ERP → nhận số TO → đã xuất → đã nhận; hai bước cuối ghi ERP và chỉ có ngày', () => {
    const steps = build();
    expect(steps.map((s) => s.step)).toEqual(['CREATED', 'APPROVED', 'ERP_SEND', 'ERP_SEND', 'TO_RECEIVED', 'SHIPPED', 'RECEIVED']);
    expect(steps[0]).toMatchObject({ actor: 'nguoi.tao', occurredAtLocal: '2026-11-21 00:30:00' });
    expect(steps.at(-2)).toMatchObject({ state: 'DONE', actor: 'ERP', date: '2026-11-23', occurredAt: null });
    expect(steps.at(-1)).toMatchObject({ state: 'DONE', actor: 'ERP', date: '2026-11-25', occurredAt: null });
  });

  it('AC-SUP-14.25: bước chưa tới là WAITING, không có ngày giả', () => {
    const steps = buildTimeline({ request: { ...request, requestStatus: 'SENT', matchedTransferNumber: null }, audit: [], transfer: null, timeZone: 'UTC' });
    expect(steps.map((s) => s.state)).toEqual(['DONE', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING']);
    for (const s of steps.slice(1)) expect([s.occurredAt, s.date, s.actor]).toEqual([null, null, null]);
  });

  it('AC-SUP-14.25: đề nghị đã hủy thì các bước còn lại là SKIPPED, không treo ở trạng thái chờ', () => {
    const steps = buildTimeline({ request: { ...request, requestStatus: 'CANCELLED', matchedTransferNumber: null }, audit: [], transfer: null, timeZone: 'UTC' });
    expect(steps.slice(1).every((s) => s.state === 'SKIPPED')).toBe(true);
  });

  it('AC-SUP-14.26: mỗi lần gửi một mục; lần lỗi có mã đã dịch VI/EN; lần sau thành công có cờ gửi lại', () => {
    const sends = build().filter((s) => s.step === 'ERP_SEND');
    expect(sends.map((s) => [s.attempt, s.state, s.errorCode])).toEqual([[1, 'FAILED', 'ERP_TIMEOUT'], [2, 'DONE', null]]);
    expect(sends[0].errorMessage?.vi).toContain('không trả lời kịp');
    expect(sends[0].errorMessage?.en).toContain('did not answer');
    expect(sends[1].idempotentReplay).toBe(true);
  });

  it('AC-SUP-14.26: Detail thô, URL, khóa không lọt ra kết quả; Detail hỏng không làm hỏng dòng thời gian', () => {
    const text = JSON.stringify(build());
    expect(text).not.toMatch(/noi-bo|bi-mat|apiKey|"detail"|ipAddress/i);
    const broken = { ...row(3, 'erp-result', 'FAILURE'), detail: '{hỏng' };
    const steps = build({ audit: [row(2, 'erp-send', 'SUCCESS'), broken] });
    expect(steps.find((s) => s.step === 'ERP_SEND')).toMatchObject({ state: 'FAILED', errorCode: 'ERP_BAD_RESPONSE' });
  });

  it('AC-SUP-14.26: mã lỗi sai dạng trong Detail bị bỏ, dùng mã chung', () => {
    const steps = build({ audit: [row(2, 'erp-send', 'SUCCESS'), row(3, 'erp-result', 'FAILURE', { errorCode: '<script>' })] });
    expect(steps.find((s) => s.step === 'ERP_SEND')?.errorCode).toBe('ERP_BAD_RESPONSE');
  });

  it('AC-SUP-14.25: cảnh báo của ERP chỉ trả loại đã phân loại, không trả nguyên văn có số tồn', () => {
    const issue = classifyAutoIssue('Không tự xuất được ngày 2026-11-23: thiếu tồn M1 tại BD (cần 600, còn 12)');
    expect(issue?.kind).toBe('AUTO_SHIP_BLOCKED');
    expect(JSON.stringify(issue)).not.toContain('còn 12');
    expect(classifyAutoIssue('Không tự nhận được ngày 2026-11-25: TO chưa xuất')?.kind).toBe('AUTO_RECEIVE_BLOCKED');
    expect(classifyAutoIssue(null)).toBeNull();
  });

  it('AC-SUP-14.25: thời gian theo APP_TIMEZONE; chuỗi ngày hỏng → null', () => {
    expect(formatLocalDateTime('2026-11-20T17:30:00.000Z', 'Asia/Ho_Chi_Minh')).toBe('2026-11-21 00:30:00');
    expect(formatLocalDateTime('khong-phai-ngay', 'UTC')).toBeNull();
  });
});
