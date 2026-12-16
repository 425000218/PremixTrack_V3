// Lịch giao ↔ Vị thế (TASK ui-lich-giao-vi-the; US-POS-01 AC-POS-01.22; US-VIE-01 AC-VIE-01.5; US-SUP-06 AC-SUP-06.10 → .14).
// Cùng thông lệ với positionDetailActions.test.ts: logic thuần import thẳng từ client/src; phần React kiểm bằng quét mã nguồn
// (hợp đồng với URL, quyền, i18n). Vòng đi thử bằng trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canShowPlanButtons } from '../../../client/src/position/detailLogic.js';
import {
  dateOrEmpty,
  decideDeliveryPlanLinkAction,
  deliveryPlanPath,
  idOrEmpty,
  openParamOf,
  parseDeliveryPlanLink,
  parseOpenParam,
  positionOpenPath,
  type PlanLineKey,
} from '../../../client/src/position/pairLinks.js';
import { en as dpEn, vi as dpVi } from '../../../client/src/i18n/messages/deliveryPlans.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const q = (query: string) => new URLSearchParams(query);

describe('AC-POS-01.22: /position?…&open=<factoryId>-<materialId> mở khung chi tiết', () => {
  it('open hợp lệ → cặp; sai định dạng → bỏ qua (null)', () => {
    expect(parseOpenParam('3-17')).toEqual({ factoryId: 3, materialId: 17 });
    for (const bad of [null, undefined, '', '3', '3-', '-3', 'a-b', '3-17-1', '0-5', '3-0', '3 -17', '3-17x', '-1-2', '99999999999-1', '3.5-2']) {
      expect(parseOpenParam(bad as string | null | undefined)).toBeNull();
    }
    expect(openParamOf(3, 17)).toBe('3-17');
  });

  it('bộ lọc từ URL của Vị thế: ngày và nhà máy đúng định dạng mới nhận (trước đây regex thiếu dấu \\ nên luôn bỏ)', () => {
    expect(dateOrEmpty('2026-11-14')).toBe('2026-11-14');
    expect(dateOrEmpty('2026-1-4')).toBe('');
    expect(dateOrEmpty('abc')).toBe('');
    expect(idOrEmpty('12')).toBe('12');
    expect(idOrEmpty('1x')).toBe('');
    expect(idOrEmpty('0')).toBe('');
  });

  it('mã nguồn: khung trượt lấy cặp từ URL, đóng khung và đổi dòng dùng replace (không thêm mục lịch sử)', () => {
    const src = read('position/PositionPage.tsx');
    expect(src).toContain("parseOpenParam(params.get('open'))");
    expect(src).toContain('setParams(next, { replace: true })');
    expect(src).toContain("next.delete('open')");
    expect(src).toContain('onClose={() => setOpen(null)}');
    expect(src).not.toMatch(/setSelected/);
  });

  it('mã nguồn: cặp không nằm trong trang đang hiện vẫn mở được, "Dòng trước / Dòng sau" vô hiệu', () => {
    const src = read('position/PositionPage.tsx');
    expect(src).toContain('<Button disabled={selectedIndex <= 0}');
    expect(src).toContain('<Button disabled={selectedIndex < 0 || selectedIndex >= rows.length - 1}');
    expect(src).toContain('if (selectedIndex < 0) return;'); // Alt + ↑/↓ cũng không làm gì
    expect(src).toContain('onLoaded={(info)'); // tiêu đề lấy từ chi tiết khi không có dòng của bảng
  });

  it('mã nguồn: cặp ngoài phạm vi vẫn dùng thông báo 403 của chi tiết cặp, giao diện không tự kiểm (G5)', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('e.status === 403 ? d.forbidden');
    expect(posVi.detail.forbidden).toMatch(/không thuộc nhà máy/);
    expect(posEn.detail.forbidden).toMatch(/not in a factory/);
  });

  it('mã nguồn: "Mở trang đầy đủ" vẫn sang /position/detail', () => {
    expect(read('position/PositionPage.tsx')).toContain('/position/detail?factoryId=${openPair.factoryId}&materialId=${openPair.materialId}');
  });
});

describe('AC-VIE-01.5: ô cặp ở Bảng điều khiển mở khung chi tiết trên Vị thế', () => {
  it('đường dẫn có snapshotDate và open đúng', () => {
    expect(positionOpenPath('2026-11-14', 3, 17)).toBe('/position?snapshotDate=2026-11-14&open=3-17');
  });

  it('không có ngày chốt hoặc ngày sai → chỉ có open', () => {
    expect(positionOpenPath(null, 3, 17)).toBe('/position?open=3-17');
    expect(positionOpenPath('14/11/2026', 3, 17)).toBe('/position?open=3-17');
  });

  it('mã nguồn: ô ma trận dùng positionOpenPath, không còn nhảy sang /position/detail', () => {
    const src = read('dashboard/DashboardPage.tsx');
    expect(src).toContain('to={positionOpenPath(snapshotDate, c.factoryId, c.materialId)}');
    expect(src).not.toContain('/position/detail');
  });

  it('mã nguồn: trang /position/detail vẫn có cho link từ Đề nghị mua', () => {
    expect(read('App.tsx')).toContain('position/detail');
    expect(read('purchase-requests/DetailPanels.tsx')).toContain('/position/detail');
  });
});

describe('AC-SUP-06.10: nút "+ Lịch giao" ở mục "PO chưa giao" của chi tiết cặp', () => {
  const pair = { factoryId: 3, materialId: 17 };

  it('nút từng PO có po; nút chung không có po; chỉ id, số PO, from, ngày chốt đi lên URL', () => {
    expect(deliveryPlanPath(pair, '4500123', '2026-11-14')).toBe('/delivery-plans?factoryId=3&materialId=17&po=4500123&add=1&from=position&snapshotDate=2026-11-14');
    expect(deliveryPlanPath(pair, null, '2026-11-14')).toBe('/delivery-plans?factoryId=3&materialId=17&add=1&from=position&snapshotDate=2026-11-14');
    expect(deliveryPlanPath(pair, null, undefined)).toBe('/delivery-plans?factoryId=3&materialId=17&add=1&from=position');
  });

  it('số PO có ký tự đặc biệt được mã hóa, không làm vỡ URL', () => {
    const url = deliveryPlanPath(pair, 'PO 12&x=1', null);
    expect(new URLSearchParams(url.split('?')[1]).get('po')).toBe('PO 12&x=1');
  });

  // Sửa 02/12/2026 (chủ dự án duyệt, AC-POS-01.88): hai nút mở hộp "Thêm lịch giao" ngay tại chỗ thay vì điều hướng sang Kế hoạch giao.
  it('mã nguồn: mỗi dòng PO có "+ Lịch giao" kèm aria, đầu mục có nút chung; cả khung trượt và trang đầy đủ; bấm mở hộp tại chỗ', () => {
    const src = read('position/PositionDetailBody.tsx');
    expect(src).toContain('onClick={() => openSchedule(l)}');
    expect(src).toContain('onClick={() => openSchedule(null)}');
    expect(src).not.toContain('planPath('); // không còn Link sang /delivery-plans
    expect(src).toContain('d.po.addScheduleAria(l.poNumber)');
    expect(src).not.toMatch(/layout === 'drawer' &&[^\n]*openSchedule/); // không giới hạn theo khung
    expect(posVi.detail.po.addSchedule).toBe('+ Lịch giao');
    expect(posVi.detail.po.addScheduleGeneral).toBe('Thêm lịch giao (PO bổ sung sau)');
    expect(posEn.detail.po.addSchedule).toBeTruthy();
    expect(posEn.detail.po.addScheduleGeneral).toBeTruthy();
  });

  it('mã nguồn: nút nằm trong ô số PO, không thêm cột (khung trượt không cuộn ngang, AC-POS-01.21)', () => {
    const src = read('position/PositionDetailBody.tsx');
    expect(src.match(/<th className=\{TH_C\}>/g)?.length).toBe(3); // ô chồng: Số PO + NCC, Ngày tạo + tuổi, Trạng thái dòng (AC-POS-01.26); Còn lại có lớp riêng
    expect(src.lastIndexOf('onClick={() => openSchedule(l)}')).toBeLessThan(src.indexOf('<div>{kg(l.remainingKg)}</div>')); // nút nằm ở dòng dưới của ô Số PO, không thêm cột
  });
});

describe('AC-SUP-06.11: Kế hoạch giao đọc cặp và PO từ URL', () => {
  it('đọc factoryId, materialId, po, from, snapshotDate hợp lệ', () => {
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&po=4500123&add=1&from=position&snapshotDate=2026-11-14'))).toEqual({
      factoryId: '3',
      materialId: '17',
      po: '4500123',
      fromPosition: true,
      snapshotDate: '2026-11-14',
      add: true,
      jump: null, // AC-POS-01.110: URL không có jump
    });
  });

  const lines: PlanLineKey[] = [{ key: 's0', factoryId: 3, materialId: 17, supplierId: 9, poNumber: '4500123' }];
  const base = { canEdit: true, factoryId: 3, materialId: 17, lines };

  it('PO còn trong danh sách → mở hộp, nhà cung cấp theo PO, không có số lượng', () => {
    const action = decideDeliveryPlanLinkAction({ ...base, lines: [], link: { add: true, po: '4500123' }, poOptions: [{ poNumber: '4500123', supplierId: 9 }] });
    expect(action).toEqual({ kind: 'dialog', poNumber: '4500123', supplierId: '9', missingPo: null });
    expect(Object.keys(action)).not.toContain('quantity'); // G3: không tự điền số lượng
  });

  it('không có po (nút chung) → mở hộp ở "không PO", nhà cung cấp để trống', () => {
    expect(decideDeliveryPlanLinkAction({ ...base, link: { add: true, po: '' }, poOptions: [] })).toEqual({ kind: 'dialog', poNumber: '', supplierId: '', missingPo: null });
  });

  it('tuần đang xem đã có dòng cùng nhà máy, NL, NCC, PO → không mở hộp, tô dòng đó', () => {
    const action = decideDeliveryPlanLinkAction({ ...base, link: { add: true, po: '4500123' }, poOptions: [{ poNumber: '4500123', supplierId: 9 }] });
    expect(action).toEqual({ kind: 'highlight', lineKey: 's0' });
  });

  it('dòng cùng PO nhưng khác NCC hoặc là "không PO" thì không tính là trùng', () => {
    const other: PlanLineKey[] = [
      { key: 'a', factoryId: 3, materialId: 17, supplierId: 8, poNumber: '4500123' },
      { key: 'b', factoryId: 3, materialId: 17, supplierId: 9, poNumber: null },
    ];
    const action = decideDeliveryPlanLinkAction({ ...base, lines: other, link: { add: true, po: '4500123' }, poOptions: [{ poNumber: '4500123', supplierId: 9 }] });
    expect(action.kind).toBe('dialog');
  });

  it('mã nguồn: chọn sẵn ô lọc Nhà máy, Nguyên liệu; chỉ tải lưới sau khi kiểm xong cặp; đọc URL một lần', () => {
    const src = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(src).toContain('useState(() => parseDeliveryPlanLink(searchParams))');
    expect(src).toContain('setFactoryId(link.factoryId);');
    expect(src).toContain('setMaterialId(link.materialId);');
    expect(src).toContain('if (!linkReady) return;');
    expect(src).toContain('data-line-key={line.key}');
    expect(src).toContain('scrollIntoView');
  });

  // Sửa 02/12/2026 (AC-DEL-03.23): hộp có thêm Ngày giao + Số tấn TÙY CHỌN do người dùng nhập; liên kết từ Vị thế vẫn chỉ điền sẵn id và số PO (không số lượng, G3).
  it('mã nguồn: hộp "Thêm dòng" nhận điền sẵn không có số lượng; ô ngày + tấn tùy chọn do người dùng nhập', () => {
    const src = read('delivery-plans/AddLineDialog.tsx');
    expect(src).toContain('prefill?: AddLinePrefill');
    const prefillType = src.slice(src.indexOf('export interface AddLinePrefill'), src.indexOf('export interface NewLineCell'));
    expect(prefillType).not.toMatch(/quantity|planned|tons|kg\b/i);
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(page).toContain("const cells: string[] = Array(7).fill('');"); // không nhập ngày + tấn thì dòng mới trống như cũ
    expect(page).toContain('if (cell) cells[cell.day] = cell.tons;');
  });

  it('mã nguồn: tuần mở ra là tuần mặc định (không đặt weekRequest từ URL hay từ ngày đề xuất)', () => {
    const src = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(src).not.toMatch(/setWeekRequest\(link/);
    expect(src).not.toMatch(/planStartSuggestion/);
  });
});

describe('AC-SUP-06.12: tham số URL sai thì bỏ qua, PO không còn thì nêu số PO', () => {
  const none = { factoryId: '', materialId: '', po: '', fromPosition: false, snapshotDate: '', add: false, jump: null };

  it('không phải số, âm, bằng 0, quá dài → bỏ cả cặp (và po, from đi kèm)', () => {
    for (const bad of ['factoryId=abc&materialId=17&po=1&from=position', 'factoryId=3&materialId=-1&po=1', 'factoryId=0&materialId=1', 'factoryId=3', 'materialId=17', 'factoryId=3.5&materialId=2', 'factoryId=99999999999&materialId=1']) {
      expect(parseDeliveryPlanLink(q(bad))).toEqual(none);
    }
    expect(parseDeliveryPlanLink(q(''))).toEqual(none);
  });

  it('po sai (có khoảng trắng, quá dài, ký tự HTML) → coi như không có po; from lạ → không có nút quay lại', () => {
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&po=a%20b')).po).toBe('');
    expect(parseDeliveryPlanLink(q(`factoryId=3&materialId=17&po=${'9'.repeat(51)}`)).po).toBe('');
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&po=%3Cscript%3E')).po).toBe('');
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&from=elsewhere')).fromPosition).toBe(false);
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&snapshotDate=hom-nay')).snapshotDate).toBe('');
  });

  it('PO không còn trong danh sách → hộp vẫn mở ở "không PO" kèm số PO để thông báo', () => {
    const action = decideDeliveryPlanLinkAction({ canEdit: true, factoryId: 3, materialId: 17, lines: [], link: { add: true, po: '4500999' }, poOptions: [{ poNumber: '4500123', supplierId: 9 }] });
    expect(action).toEqual({ kind: 'dialog', poNumber: '', supplierId: '', missingPo: '4500999' });
  });

  it('mã nguồn: cặp phải thuộc nhà máy trong phạm vi và đang theo dõi (isActive) mới chọn sẵn; lỗi tải thì bỏ qua', () => {
    const src = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(src).toContain("fs.some((f) => String(f.factoryId) === link.factoryId)");
    expect(src).toContain('m.isActive');
    expect(src).toContain('.catch(() => undefined)');
    expect(src).toContain('.finally(() => alive && setLinkReady(true))');
  });

  it('mã nguồn: thông báo PO không còn có ở cả VI và EN, nêu số PO', () => {
    expect(dpVi.dialog.poGone('4500999')).toContain('4500999');
    expect(dpEn.dialog.poGone('4500999')).toContain('4500999');
    expect(read('delivery-plans/AddLineDialog.tsx')).toContain('d.poGone(prefillProp.missingPo)');
  });
});

describe('AC-SUP-06.13: nút "← Quay lại Vị thế · <nhà máy> · <nguyên liệu>"', () => {
  it('chỉ có khi from=position (vào từ menu thì không)', () => {
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17&add=1&from=position')).fromPosition).toBe(true);
    expect(parseDeliveryPlanLink(q('factoryId=3&materialId=17')).fromPosition).toBe(false);
    expect(parseDeliveryPlanLink(q('')).fromPosition).toBe(false);
  });

  it('đích quay lại là /position?snapshotDate=…&open=…', () => {
    const link = parseDeliveryPlanLink(q('factoryId=3&materialId=17&add=1&from=position&snapshotDate=2026-11-14'));
    expect(positionOpenPath(link.snapshotDate, link.factoryId, link.materialId)).toBe('/position?snapshotDate=2026-11-14&open=3-17');
  });

  it('nhãn VI và EN có mã nhà máy · mã nguyên liệu', () => {
    expect(dpVi.fromPosition.back('BD · NL01')).toBe('← Quay lại Vị thế · BD · NL01');
    expect(dpEn.fromPosition.back('BD · NL01')).toBe('← Back to Position · BD · NL01');
    expect(dpVi.fromPosition.back('')).toBe('← Quay lại Vị thế');
  });

  it('mã nguồn: bấm qua guard() (hộp hỏi bỏ thay đổi hiện có), đích dựng bằng positionOpenPath', () => {
    const src = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(src).toContain('guard(() => navigate(positionOpenPath(link.snapshotDate, link.factoryId, link.materialId, link.jump)))');
    expect(src).toMatch(/back=\{\s*link\.fromPosition && linkValid\s*\?/);
    expect(src).toContain('window.confirm(dp.unsavedConfirm)');
  });
});

describe('AC-SUP-06.14: thiếu delivery-plan.edit hoặc cặp ngoài nhà máy được gán thì không có nút', () => {
  const user = (permissions: string[], factoryScope = 'ALL', factoryIds: number[] = []) => ({ permissions, factoryScope, factoryIds });

  it('thiếu delivery-plan.edit (VIEWER) → không nút', () => {
    expect(canShowPlanButtons(user(['delivery-plan.view', 'position.view']), 3)).toBe(false);
    expect(canShowPlanButtons(null, 3)).toBe(false);
  });

  it('có quyền: phạm vi ALL → có nút; phạm vi nhà máy gán thì chỉ cặp thuộc nhà máy đó', () => {
    expect(canShowPlanButtons(user(['delivery-plan.edit']), 3)).toBe(true);
    expect(canShowPlanButtons(user(['delivery-plan.edit'], 'ASSIGNED', [3]), 3)).toBe(true);
    expect(canShowPlanButtons(user(['delivery-plan.edit'], 'ASSIGNED', [4]), 3)).toBe(false);
  });

  it('tự gõ URL: người không sửa được chỉ lọc, không mở hộp "Thêm dòng" (kể cả khi PO đã có dòng)', () => {
    const lines: PlanLineKey[] = [{ key: 's0', factoryId: 3, materialId: 17, supplierId: 9, poNumber: '4500123' }];
    const input = { factoryId: 3, materialId: 17, lines, link: { add: true, po: '4500123' }, poOptions: [{ poNumber: '4500123', supplierId: 9 }] };
    expect(decideDeliveryPlanLinkAction({ ...input, canEdit: false })).toEqual({ kind: 'none' });
    expect(decideDeliveryPlanLinkAction({ ...input, canEdit: false, link: { add: true, po: '' } })).toEqual({ kind: 'none' });
  });

  it('mã nguồn: giao diện chỉ ẩn nút, không có API mới; hộp chỉ mở khi canEdit (server vẫn kiểm, G5)', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('canShowPlanButtons(user, p.factoryId)');
    const page = read('delivery-plans/DeliveryPlanPage.tsx');
    expect(page).toContain('canEdit, link, poOptions');
    expect(page).toContain('if (canEdit && link.po)');
  });
});
