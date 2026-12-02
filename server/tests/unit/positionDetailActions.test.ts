// Thao tác tại chi tiết cặp (TASK ui-chi-tiet-cap-thao-tac; US-LOC-03 AC-LOC-03.6, .7; US-POS-01 AC-POS-01.21; US-LOC-02 AC-LOC-02.6 → .8).
// Client không có bộ chạy component riêng, nên theo thông lệ của dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn
// (hợp đồng với API, quyền, aria, i18n). Số đo cuộn ngang ở 1280 px và 375 px chạy bằng trình duyệt (ghi ở mô tả PR).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canShowCreateBlock,
  canShowReleaseBlock,
  defaultEditableMonth,
  demandActions,
  monthOfSnapshot,
  showPoLineStatus,
} from '../../../client/src/position/detailLogic.js';
import { en, vi } from '../../../client/src/i18n/messages/position.js';
import type { EditableMonth } from '../../../client/src/position/demandOverrideApi.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

const month = (periodMonth: string, hasActiveOverride = false): EditableMonth => ({
  periodMonth,
  defaultEffectiveDate: periodMonth,
  minEffectiveDate: periodMonth,
  current: null,
  hasActiveOverride,
});

describe('AC-LOC-03.6: mục "Nhu cầu tháng" một khối, một nút "Sửa"', () => {
  const nov = month('2026-11-01');
  const dec = month('2026-12-01');

  it('tháng mặc định = tháng của ngày chốt đang xem', () => {
    expect(monthOfSnapshot('2026-11-14')).toBe('2026-11-01');
    expect(defaultEditableMonth([nov, dec], '2026-11-14')).toBe(nov);
    expect(defaultEditableMonth([nov, dec], '2026-12-02')).toBe(dec);
  });

  it('tháng của ngày chốt không còn sửa được → tháng đầu tiên server trả', () => {
    expect(defaultEditableMonth([dec], '2026-10-25')).toBe(dec);
    expect(defaultEditableMonth([nov, dec], null)).toBe(nov);
  });

  it('server không trả tháng nào (chưa nạp ngày chốt) → không có nút nào', () => {
    expect(defaultEditableMonth([], '2026-11-14')).toBeNull();
    expect(demandActions(null, true)).toEqual({ edit: false, clear: false, useForecast: false });
  });

  it('"Bỏ sửa tay" chỉ khi tháng đang có sửa tay; "Dùng Forecast mới" chỉ khi có cờ FORECAST_NEWER_THAN_OVERRIDE', () => {
    expect(demandActions(month('2026-11-01', false), false)).toEqual({ edit: true, clear: false, useForecast: false });
    expect(demandActions(month('2026-11-01', true), false)).toEqual({ edit: true, clear: true, useForecast: false });
    expect(demandActions(month('2026-11-01', true), true)).toEqual({ edit: true, clear: true, useForecast: true });
    // Có cờ nhưng tháng không còn sửa tay: không có gì để quay về Forecast.
    expect(demandActions(month('2026-11-01', false), true).useForecast).toBe(false);
  });

  it('mã nguồn: một khối, đúng một nút "Sửa", hộp thoại có ô chọn tháng, không còn hai thẻ tháng cạnh nhau', () => {
    const src = read('position/DemandOverrideSection.tsx');
    expect(src.match(/\{dd\.edit\}/g)).toHaveLength(1);
    expect(src).not.toMatch(/sm:grid-cols-2/);
    expect(src).not.toMatch(/editableMonths\.map/);
    expect(src).toContain('dd.editDialog.month'); // ô chọn tháng
    expect(src).toContain('months.map');
    expect(src).toContain('dd.sourceManual');
    expect(src).toContain('dd.sourceForecast');
    expect(src).toContain('dd.manualLine(override.createdBy'); // người sửa, ngày áp dụng, lý do
    expect(src).toContain('canEdit'); // quyền demand-override.edit và phạm vi nhà máy
  });

  it('mã nguồn: thân chi tiết đưa ngày chốt, số đang dùng và số sửa tay do server trả (G3: không tính lại)', () => {
    const src = read('position/PositionDetailBody.tsx');
    expect(src).toContain('snapshotDate={detail.snapshotDate}');
    expect(src).toContain('usedKg={p.demandMonthKg}');
    expect(src).toContain('override={p.demandOverride}');
  });

  for (const [lang, m] of [['vi', vi], ['en', en]] as const) {
    it(`chữ nhãn nguồn và dòng người sửa có đủ (${lang})`, () => {
      expect(m.demand.sourceManual).not.toBe(m.demand.sourceForecast);
      const line = m.demand.manualLine('An', '14/11/2026', 'Khách tăng đơn');
      for (const part of ['An', '14/11/2026', 'Khách tăng đơn']) expect(line).toContain(part);
    });
  }
});

describe('AC-LOC-03.7: lịch sử sửa tay đóng mặc định, mỗi lần sửa hai dòng, không cuộn ngang', () => {
  const src = read('position/DemandOverrideSection.tsx');

  it('lịch sử là nút "Lịch sử (n)" có aria-expanded, đóng mặc định', () => {
    expect(src).toContain('useState(false)'); // historyOpen
    expect(src).toMatch(/aria-expanded=\{historyOpen\}/);
    expect(src).toMatch(/aria-controls=\{historyId\}/);
    expect(src).toContain('dd.historyToggle(items.length)');
    expect(vi.demand.historyToggle(3)).toBe('Lịch sử (3)');
    expect(en.demand.historyToggle(3)).toBe('History (3)');
  });

  it('không còn bảng (nguyên nhân cuộn ngang 801 px trong khung 678 px): danh sách mục hai dòng, chữ tự xuống dòng', () => {
    expect(src).not.toContain('<table');
    expect(src).not.toContain('min-w-max');
    expect(src).not.toContain('overflow-x-auto');
    expect(src).toContain('[overflow-wrap:anywhere]');
  });

  for (const [lang, m] of [['vi', vi], ['en', en]] as const) {
    it(`đủ 6 thông tin: tháng, kg, ngày áp dụng ở dòng trên; người sửa, thời điểm, lý do ở dòng dưới (${lang})`, () => {
      const top = m.demand.historyTop('11/2026', '12.000 kg', '14/11/2026');
      const bottom = m.demand.historyBottom('An', '14/11/2026 09:30', 'Khách tăng đơn');
      for (const part of ['11/2026', '12.000 kg', '14/11/2026']) expect(top).toContain(part);
      for (const part of ['An', '14/11/2026 09:30', 'Khách tăng đơn']) expect(bottom).toContain(part);
    });
  }

  it('nhãn "Mới nhất" và "Bỏ sửa tay" vẫn hiện; mỗi lần sửa là một mục riêng (AC-LOC-03.4 giữ nguyên)', () => {
    expect(src).toContain('dd.latest');
    expect(src).toContain('dd.clearedCell');
    expect(src).toMatch(/items\.map\(\(i: DemandOverrideItem\) => \(\s*<li key=\{i\.overrideId\}/);
  });
});

describe('AC-POS-01.21: bảng "PO chưa giao" ở khung trượt không cuộn ngang', () => {
  it('cột "Trạng thái dòng" chỉ hiện ở trang đầy đủ', () => {
    expect(showPoLineStatus('page')).toBe(true);
    expect(showPoLineStatus('drawer')).toBe(false);
  });

  const src = read('position/PositionDetailBody.tsx');
  it('mã nguồn: đầu cột và ô trạng thái cùng điều kiện; bảng khung trượt không ép min-w-max', () => {
    expect(src.match(/showPoLineStatus\(layout\)/g)).toHaveLength(2); // th + td
    expect(src).toContain("className={`w-full text-left text-sm ${drawer ? '' : 'min-w-max'}`}");
  });

  it('mã nguồn: khung trượt chỉ hiện mã NCC, tên đầy đủ qua title và tiêu điểm bàn phím; trang đầy đủ vẫn mã · tên', () => {
    expect(src).toContain('tabIndex={0} title={l.supplierName');
    expect(src).toContain('group-focus:block');
    expect(src).toContain('group-hover:block');
    expect(src).toContain('{l.supplierCode} · {l.supplierName}');
  });

  it('dòng trễ hạn nhận vẫn tô và có nhãn', () => {
    expect(src).toContain('bg-danger-soft text-danger-soft-fg');
    expect(src).toContain('{d.po.late}');
  });
});

describe('AC-LOC-02.6: "Khóa hàng" từ chi tiết cặp', () => {
  const body = read('position/PositionDetailBody.tsx');
  const dialogs = read('blocks/BlockDialogs.tsx');

  it('nút chỉ hiện khi có block.create và cặp thuộc nhà máy được gán', () => {
    const user = { permissions: ['block.create'], factoryScope: 'FACTORY', factoryIds: [3] };
    expect(canShowCreateBlock(user, 3)).toBe(true);
    expect(body).toContain('canShowCreateBlock(user, p.factoryId)');
  });

  it('hộp thoại nhận cặp điền sẵn (chỉ đọc) và ngày khóa mặc định = ngày chốt đang xem', () => {
    expect(body).toContain('pair={lockPair}');
    expect(body).toContain('defaultStartDate={detail.snapshotDate}');
    expect(dialogs).toContain('pair?: FixedBlockPair');
    expect(dialogs).toMatch(/<Input \{\.\.\.c\} readOnly value=\{pair\.factoryCode\}/);
    expect(dialogs).toContain('readOnly value={`${pair.materialCode} — ${pair.materialName}`}');
  });

  it('không truyền cặp thì hộp thoại ở trang Tồn bị khóa giữ nguyên (chọn nhà máy, nguyên liệu)', () => {
    expect(dialogs).toContain('pickFactory');
    expect(dialogs).toContain('pickMaterial');
    expect(dialogs).toContain('if (!pair) listFactoryOptions()');
  });

  it('lưu xong tải lại chi tiết và bảng Vị thế phía sau; khung trượt truyền onChanged', () => {
    expect(body).toMatch(/const changed = \(\) => \{\s*setReloadKey\(\(k\) => k \+ 1\);\s*onChanged\?\.\(\);\s*\}/);
    expect(read('position/PositionPage.tsx')).toMatch(/layout="drawer"\s+onChanged=\{\(\) => setReloadKey\(\(k\) => k \+ 1\)\}/);
  });

  it('lỗi 400 của luật BR-28, BR-28a hiện nguyên văn: vẫn dùng errorText của hộp thoại, không kiểm lại ở giao diện', () => {
    expect(dialogs).toContain('errorText(err, t.blocks.create.failed, fmt)');
  });
});

describe('AC-LOC-02.7: "Mở khóa" trên dòng lệnh chưa có ngày mở', () => {
  const user = { permissions: ['block.release'], factoryScope: 'FACTORY', factoryIds: [3] };

  it('chỉ lệnh chưa có ngày mở mới có nút (tránh 409 của AC-LOC-02.4)', () => {
    expect(canShowReleaseBlock(user, 3, null)).toBe(true);
    expect(canShowReleaseBlock(user, 3, '2026-11-10')).toBe(false);
  });

  it('dùng lại hộp thoại mở khóa hiện có; lưu xong tải lại chi tiết và bảng', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('<ReleaseBlockDialog');
    expect(body).toContain("setBlockDialog({ kind: 'release'");
    expect(body.match(/changed\(\);/g)).toHaveLength(5); // sau khóa, sau mở khóa, sau sửa nhu cầu (khối Nhu cầu giữ mở, AC-POS-01.80), sau thêm lịch giao tại chỗ (AC-POS-01.89) và sau tạo đề nghị mua (AC-POS-01.92, sửa 02/12/2026); tạo đề nghị điều chuyển nay chuyển sang tab đề nghị (AC-SUP-14.1) nên không tải lại chi tiết
  });
});

describe('AC-LOC-02.8: thiếu quyền hoặc cặp ngoài nhà máy được gán thì không hiện nút', () => {
  it('thiếu block.create / block.release → không nút', () => {
    const noPerm = { permissions: ['position.view'], factoryScope: 'ALL', factoryIds: [] };
    expect(canShowCreateBlock(noPerm, 3)).toBe(false);
    expect(canShowReleaseBlock(noPerm, 3, null)).toBe(false);
    expect(canShowCreateBlock(null, 3)).toBe(false);
    expect(canShowReleaseBlock(null, 3, null)).toBe(false);
  });

  it('cặp ngoài nhà máy được gán → không nút; phạm vi ALL → có nút', () => {
    const scoped = { permissions: ['block.create', 'block.release'], factoryScope: 'FACTORY', factoryIds: [1, 2] };
    expect(canShowCreateBlock(scoped, 3)).toBe(false);
    expect(canShowReleaseBlock(scoped, 3, null)).toBe(false);
    expect(canShowCreateBlock(scoped, 2)).toBe(true);
    const all = { permissions: ['block.create', 'block.release'], factoryScope: 'ALL', factoryIds: [] };
    expect(canShowCreateBlock(all, 99)).toBe(true);
    expect(canShowReleaseBlock(all, 99, null)).toBe(true);
  });

  it('giao diện chỉ ẩn nút: không thêm lệnh gọi API mới, quyền do server kiểm (G5)', () => {
    const logic = read('position/detailLogic.ts');
    expect(logic).not.toMatch(/apiGet|apiRequest|fetch\(/);
  });
});
