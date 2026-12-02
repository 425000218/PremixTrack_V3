// Lịch giao và đề nghị mua ngay trong chi tiết cặp (chủ dự án duyệt 02/12/2026; AC-POS-01.88 → .92, AC-DEL-03.23, AC-SUP-07.38).
// Hàm thuần import thẳng từ client/src (.ts, không React); phần React kiểm bằng quét mã nguồn như positionPlanLinks.test.ts.
// Server: trường defaultSupplier của GET /position/detail (BR-27d, mức đầu) dùng repository giả.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { toAuthUser } from '../../src/modules/auth/ports.js';
import { GetPositionDetailService } from '../../src/modules/position/services/get-position-detail.service.js';
import { canShowCreatePurchase } from '../../../client/src/position/detailLogic.js';
import {
  defaultDeliveryDate,
  kgToTons,
  mergeIntoWeek,
  parseKgInput,
  planWeekPath,
  purchasePrefill,
  purchaseRequestCreatedPath,
  suggestedFill,
  weekOfDate,
  type ProjectionLike,
} from '../../../client/src/position/scheduleDraft.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';
import { en as dpEn, vi as dpVi } from '../../../client/src/i18n/messages/deliveryPlans.js';
import { fakeUser, FakeClock } from '../support/authFakes.js';
import { FAKE_C, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

// 2026-12-02 là Thứ 4; 2026-12-06 Chủ nhật; tuần 2026-11-30 → 2026-12-06.
const TODAY = '2026-12-02';
const line = (o: Partial<{ supplierId: number; poNumber: string | null; note: string | null; planned: (number | null)[] }> = {}) => ({
  factoryId: 3,
  materialId: 17,
  supplierId: o.supplierId ?? 9,
  poNumber: o.poNumber === undefined ? 'PO-1' : o.poNumber,
  note: o.note ?? null,
  planned: o.planned ?? [null, null, null, null, null, null, null],
});
const add = (o: Partial<{ supplierId: number; poNumber: string | null; note: string | null; date: string; tons: number }> = {}) => ({
  factoryId: 3,
  materialId: 17,
  supplierId: o.supplierId ?? 9,
  poNumber: o.poNumber === undefined ? 'PO-1' : o.poNumber,
  note: o.note ?? null,
  date: o.date ?? '2026-12-03',
  tons: o.tons ?? 12.5,
});

describe('AC-POS-01.88: hộp "Thêm lịch giao" tại chỗ — ngày giao mặc định', () => {
  it('mốc "Cần hàng về trước (đã lên lịch)" là ngày thường trong tương lai → giữ nguyên', () => {
    expect(defaultDeliveryDate('2026-12-10', TODAY)).toBe('2026-12-10');
  });
  it('mốc rơi vào Chủ nhật → Thứ 7 trước đó', () => {
    expect(defaultDeliveryDate('2026-12-06', TODAY)).toBe('2026-12-05');
  });
  it('mốc trước hôm nay → hôm nay; không có mốc → hôm nay', () => {
    expect(defaultDeliveryDate('2026-11-20', TODAY)).toBe(TODAY);
    expect(defaultDeliveryDate(null, TODAY)).toBe(TODAY);
  });
  it('hôm nay là Chủ nhật, mốc đã qua → Thứ 2 kế tiếp (không giao Chủ nhật, BR-36)', () => {
    expect(defaultDeliveryDate('2026-12-01', '2026-12-06')).toBe('2026-12-07');
    expect(defaultDeliveryDate('2026-12-06', '2026-12-06')).toBe('2026-12-07');
  });
  it('mã nguồn: hai nút mở hộp (không điều hướng), hộp lấy "hôm nay" bằng todayIn theo múi giờ người dùng (G9)', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('<QuickScheduleDialog');
    expect(body).toContain('onClick={() => openSchedule(null)}');
    const dlg = read('position/PairActionDialogs.tsx');
    expect(dlg).toContain("todayIn(user?.timeZone ?? 'UTC')");
    expect(dlg).not.toMatch(/new Date\(|Date\.now\(/);
    expect(dlg).toContain('projection?.tier1.needByDate'); // mốc do server trả (G3)
    expect(dlg).toContain('String(Math.round(po.remainingKg))'); // kg mặc định = PO còn lại server trả
  });
});

describe('AC-POS-01.89: Lưu = tải tuần của cặp, ghép ô, PUT cùng phạm vi cặp', () => {
  it('gửi lại NGUYÊN mọi dòng đã có, điền ô trống của dòng cùng NCC + PO + ghi chú', () => {
    const other = line({ supplierId: 5, poNumber: 'PO-2', planned: [1, null, null, null, null, null, null] });
    const target = line({ planned: [null, 2, null, null, null, null, null] });
    const r = mergeIntoWeek('2026-11-30', [other, target], add());
    expect(r).toEqual({ kind: 'ok', lines: [{ ...other }, { ...target, planned: [null, 2, null, 12.5, null, null, null] }] });
  });
  it('PO chưa có dòng trong tuần → thêm dòng mới, dòng cũ không đổi', () => {
    const other = line({ supplierId: 5, poNumber: 'PO-2', planned: [1, null, null, null, null, null, null] });
    const r = mergeIntoWeek('2026-11-30', [other], add({ date: '2026-12-05' }));
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.lines[0]).toEqual(other);
    expect(r.lines[1]).toEqual({ factoryId: 3, materialId: 17, supplierId: 9, poNumber: 'PO-1', note: null, planned: [null, null, null, null, null, 12.5, null] });
  });
  it('PO đã có lịch đúng ngày đó (dù khác ghi chú) → conflict, không gửi (UX_Plan_Key; server sẽ trả 409)', () => {
    const r = mergeIntoWeek('2026-11-30', [line({ note: 'x', planned: [null, null, null, 3, null, null, null] })], add());
    expect(r).toEqual({ kind: 'conflict', existingTons: 3 });
  });
  it('"PO bổ sung sau": dòng không PO cùng NCC + ghi chú đã có số ngày đó → thêm dòng mới (BR-26a cho trùng ngày)', () => {
    const noPo = line({ poNumber: null, planned: [null, null, null, 4, null, null, null] });
    const r = mergeIntoWeek('2026-11-30', [noPo], add({ poNumber: null }));
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.lines).toHaveLength(2);
  });
  it('ngày ngoài tuần → lỗi lập trình (hộp luôn tải tuần chứa ngày giao)', () => {
    expect(() => mergeIntoWeek('2026-11-30', [], add({ date: '2026-12-07' }))).toThrow(RangeError);
    expect(weekOfDate('2026-12-06')).toBe('2026-11-30');
    expect(weekOfDate('2026-12-07')).toBe('2026-12-07');
  });
  it('kg nguyên → tấn (BR-33); ô kg chỉ nhận số nguyên > 0 (BR-26c)', () => {
    expect(kgToTons(12500)).toBe(12.5);
    expect(kgToTons(1)).toBe(0.001);
    expect(parseKgInput('12.500')).toBe(12500);
    expect(parseKgInput(' 30 000 ')).toBe(30000);
    for (const bad of ['', '0', '-5', 'abc', '1e3', '12,5x']) expect(parseKgInput(bad)).toBeNull();
  });
  it('liên kết "Xem trên Kế hoạch giao": đúng cặp và tuần, không add=1 (không tự mở hộp)', () => {
    expect(planWeekPath(3, 17, '2026-12-03')).toBe('/delivery-plans?factoryId=3&materialId=17&weekStart=2026-11-30');
  });
  it('mã nguồn: GET tuần chỉ lọc factoryId + materialId (không NCC, không ô tìm); PUT gửi cùng factoryId, materialId và lastUpdatedAt của GET', () => {
    const dlg = read('position/PairActionDialogs.tsx');
    expect(dlg).toContain('getWeek({ weekStart, factoryId: String(pair.factoryId), materialId: String(pair.materialId) })');
    expect(dlg).toContain('saveWeek({ weekStart: week.weekStart, factoryId: pair.factoryId, materialId: pair.materialId, lines: merged.lines, lastUpdatedAt: week.lastUpdatedAt })');
    expect(dlg).not.toMatch(/supplierId: String|search:/);
    expect(dlg).toContain("err.status === 409"); // 409 (người khác vừa lưu, trùng PO) hiện trong hộp kèm liên kết
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toMatch(/onSaved=\{\(\{ kg: savedKg, date: savedDate, result \}\) => \{[\s\S]*?changed\(\);/); // tải lại chi tiết
  });
});

const projection = (o: Partial<ProjectionLike> = {}): ProjectionLike => ({
  tier1: { needByDate: '2026-12-10' },
  tier2: { sourceShortage: null },
  deliveries: [
    { date: '2026-12-04', lines: [{ poNumber: 'PO-1', kg: 30000 }] },
    { date: '2026-12-09', lines: [{ poNumber: 'PO-1', kg: 5000 }, { poNumber: 'PO-2', kg: 25000 }] },
  ],
  ...o,
});

describe('AC-POS-01.90: nút "Dùng số đề xuất" lấy ngày + lượng server đã tính (BR-36, G3)', () => {
  it('dòng PO: lần giao đề xuất đầu tiên có PO đó', () => {
    expect(suggestedFill(projection(), 'PO-1', TODAY)).toEqual({ date: '2026-12-04', kg: 30000 });
    expect(suggestedFill(projection(), 'PO-2', TODAY)).toEqual({ date: '2026-12-09', kg: 25000 });
  });
  it('PO không có trong đề xuất, hoặc không có dự phóng → null (nút tắt)', () => {
    expect(suggestedFill(projection(), 'PO-9', TODAY)).toBeNull();
    expect(suggestedFill(null, 'PO-1', TODAY)).toBeNull();
  });
  it('"PO bổ sung sau": thiếu nguồn tầng 2 (ngày bắt đầu thiếu, dời khỏi Chủ nhật; kg làm tròn như BR-36d)', () => {
    expect(suggestedFill(projection({ tier2: { sourceShortage: { fromDate: '2026-12-13', kg: 1234.6 } } }), null, TODAY)).toEqual({ date: '2026-12-12', kg: 1235 });
    expect(suggestedFill(projection(), null, TODAY)).toBeNull();
  });
});

describe('AC-POS-01.91: NCC mặc định của cặp (BR-27d) trả ở GET /position/detail và điền sẵn "PO bổ sung sau"', () => {
  const clock = new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)).asAppClock();
  const admin = toAuthUser(fakeUser(1, 'pos.admin', 'ADMIN', 'x').user);
  it('server: defaultSupplier = NCC dòng PO Pending gần nhất (mức đầu BR-27d), không kèm lead time', async () => {
    const pairs = fixturePairs();
    const target = pairs[0];
    target.lastSupplier = { supplierId: 41, supplierCode: 'VL041', supplierName: 'NCC 41', supplierShortName: 'N41', leadTimeDays: 12 };
    const d = await new GetPositionDetailService(new FakePositionRepository(undefined, pairs), clock).execute({ user: admin, factoryId: target.factoryId, materialId: target.materialId });
    expect(d.defaultSupplier).toEqual({ supplierId: 41, supplierCode: 'VL041', supplierName: 'NCC 41', supplierShortName: 'N41' });
  });
  it('server: cặp chưa có PO nào → null', async () => {
    const pairs = fixturePairs();
    const target = pairs[0];
    target.lastSupplier = null;
    const d = await new GetPositionDetailService(new FakePositionRepository(undefined, pairs), clock).execute({ user: admin, factoryId: target.factoryId, materialId: target.materialId });
    expect(d.defaultSupplier).toBeNull();
  });
  it('mã nguồn: hộp tại chỗ và hộp "Thêm dòng" của Kế hoạch giao điền NCC mặc định cho "PO bổ sung sau"; đổi được', () => {
    const dlg = read('position/PairActionDialogs.tsx');
    expect(dlg).toContain('defaultSupplier ? String(defaultSupplier.supplierId)');
    const add = read('delivery-plans/AddLineDialog.tsx');
    expect(add).toContain('detail.defaultSupplier');
    expect(add).toContain("poNumber === '' && supplierId === ''"); // chỉ điền khi Không PO và ô còn trống
    expect(posVi.quickAdd.supplierDefault('VL041')).toContain('VL041');
    expect(posEn.quickAdd.supplierDefault('VL041')).toContain('VL041');
  });
});

describe('AC-POS-01.92: "Tạo đề nghị mua" trong chi tiết cặp (không có "Tạo PO")', () => {
  it('quyền: purchase-request.create + .view và nhà máy trong phạm vi', () => {
    const planner = { permissions: ['purchase-request.create', 'purchase-request.view'], factoryScope: 'ALL', factoryIds: [] };
    expect(canShowCreatePurchase(planner, 3)).toBe(true);
    expect(canShowCreatePurchase({ ...planner, permissions: ['purchase-request.view'] }, 3)).toBe(false);
    expect(canShowCreatePurchase({ ...planner, factoryScope: 'ASSIGNED', factoryIds: [4] }, 3)).toBe(false);
    expect(canShowCreatePurchase(null, 3)).toBe(false);
  });
  it('điền sẵn: gợi ý mua của cặp (BR-25, server) trước, rồi thiếu nguồn (BR-36d), rồi trống', () => {
    expect(purchasePrefill({ suggestedKg: 4200, supplierId: 7, needByDate: '2026-12-08' }, { fromDate: '2026-12-09', kg: 99 }, 5, TODAY)).toEqual({ qtyKg: '4200', supplierId: '7', needBy: '2026-12-08', source: 'SUGGESTION' });
    expect(purchasePrefill({ suggestedKg: 4200, supplierId: null, needByDate: '2026-12-08' }, null, 5, TODAY).supplierId).toBe('5');
    expect(purchasePrefill(null, { fromDate: '2026-11-28', kg: 1500.4 }, 5, TODAY)).toEqual({ qtyKg: '1500', supplierId: '5', needBy: TODAY, source: 'SHORTAGE' });
    expect(purchasePrefill(null, null, null, TODAY)).toEqual({ qtyKg: '', supplierId: '', needBy: '', source: 'NONE' });
  });
  it('tạo xong: liên kết sang tab Danh sách đề nghị, tìm theo mã và làm nổi dòng vừa tạo', () => {
    expect(purchaseRequestCreatedPath(88, 'PR-2026-0042')).toBe('/purchase-requests?tab=list&search=PR-2026-0042&highlight=88');
  });
  it('mã nguồn: nút đặt cạnh "Thiếu nguồn" và ở khối PO khi có gợi ý; POST /purchase-requests một dòng; không có nút tạo PO', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('shortageAction={shortage ? purchaseButton : null}');
    expect(body).toContain('{pairSuggestion && purchaseButton}');
    expect(read('position/ProjectionSection.tsx')).toContain('{tier2.sourceShortage && shortageAction &&');
    const dlg = read('position/PairActionDialogs.tsx');
    expect(dlg).toContain('await createRequests([');
    expect(`${body}\n${dlg}`).not.toMatch(/createPo|Tạo PO|Create PO/);
    expect(posVi.createPr.button).toBe('Tạo đề nghị mua');
    expect(posEn.createPr.button).toBeTruthy();
  });
});

describe('AC-SUP-07.38: Danh sách đề nghị làm nổi dòng vừa tạo từ chi tiết cặp', () => {
  it('mã nguồn: đọc ?search và ?highlight một lần, cuộn tới, tô dòng, rồi gỡ tham số (F5 không tô lại)', () => {
    const src = read('purchase-requests/RequestListTab.tsx');
    expect(src).toContain("search: searchFromUrl(params)");
    expect(src).toContain('highlightFromUrl(params)');
    expect(src).toContain("next.delete('highlight');");
    expect(src).toContain('selectedKey={detail ? detail.requestId : highlightId}');
  });
});

describe('AC-DEL-03.23: hộp "Thêm dòng" của Kế hoạch giao có Ngày giao + Số tấn tùy chọn', () => {
  it('mã nguồn: ngày là một trong 7 ngày của tuần đang xem; cả hai hoặc không gì; tấn kiểm như ô lưới', () => {
    const src = read('delivery-plans/AddLineDialog.tsx');
    expect(src).toContain('days && days.length === 7');
    expect(src).toContain("(day === '') !== (tons.trim() === '')");
    expect(src).toContain('parseCell(tons)');
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('days={week?.days}');
    expect(dpVi.dialog.day).toBeTruthy();
    expect(dpEn.dialog.tons).toBeTruthy();
  });
});
