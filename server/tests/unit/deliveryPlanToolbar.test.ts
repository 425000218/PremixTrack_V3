// Thanh một hàng của Kế hoạch giao (AC-DEL-03.31 → .34): phần thuần và quét tĩnh mã giao diện (không import .tsx).
import * as fs from 'fs';
import { describe, expect, it } from 'vitest';
import * as path from 'path';
import * as bar from '../../../client/src/delivery-plans/toolbarLogic';

const clientDir = path.resolve(__dirname, '../../../client/src');
const read = (p: string) => fs.readFileSync(path.join(clientDir, p), 'utf8').replace(/\r\n/g, '\n');
const toolbar = read('delivery-plans/PlanToolbar.tsx');
const parts = read('delivery-plans/toolbarParts.tsx');
const none = { factoryId: '', supplierId: '', materialId: '', delivery: '' };

describe('AC-DEL-03.31: luôn một hàng, thu gọn theo bậc đo được', () => {
  it('AC-DEL-03.31: tràn thì lên đúng một bậc, vừa (sai số 1px) thì giữ, không quá bậc 3, chưa đo được thì giữ', () => {
    expect(bar.nextLevel(0, 1200, 1000)).toBe(1);
    expect(bar.nextLevel(1, 1100, 1000)).toBe(2);
    expect(bar.nextLevel(2, 1001, 1000)).toBe(2);
    expect(bar.nextLevel(2, 1002, 1000)).toBe(3);
    expect(bar.nextLevel(3, 2000, 700)).toBe(3);
    expect(bar.nextLevel(0, 500, 0)).toBe(0);
  });

  it('AC-DEL-03.31: số trên "Lọc thêm" gồm NL, trạng thái; từ bậc 1 thêm Nhà máy, NCC', () => {
    const all = { factoryId: '1', supplierId: '2', materialId: '3', delivery: 'none' };
    expect(bar.moreFilterCount(none, 0)).toBe(0);
    expect(bar.moreFilterCount(all, 0)).toBe(2);
    expect(bar.moreFilterCount(all, 1)).toBe(4);
    expect(bar.moreFilterCount({ ...none, factoryId: '1' }, 0)).toBe(0);
    expect(bar.moreFilterCount({ ...none, factoryId: '1' }, 2)).toBe(1);
  });

  it('AC-DEL-03.31: thẻ lọc hiện khi có bộ lọc khuất trong "Lọc thêm" hoặc từ hai bộ lọc', () => {
    expect(bar.chipKeys(none, 2)).toEqual([]);
    expect(bar.chipKeys({ ...none, factoryId: '1' }, 0)).toEqual([]);
    expect(bar.chipKeys({ ...none, factoryId: '1' }, 1)).toEqual(['factory']);
    expect(bar.chipKeys({ ...none, materialId: '3' }, 0)).toEqual(['material']);
    expect(bar.chipKeys({ ...none, factoryId: '1', supplierId: '2' }, 0)).toEqual(['factory', 'supplier']);
  });

  it('AC-DEL-03.31: đo bằng ResizeObserver và scrollWidth/clientWidth, hàng không wrap, không điểm gãy px cho bậc; bậc 2 tab còn biểu tượng kèm tên khi rê', () => {
    expect(toolbar).toContain('new ResizeObserver(measure)');
    expect(toolbar).toContain('nextLevel(fit.level, el.scrollWidth, el.clientWidth)');
    expect(toolbar).toContain('flex flex-nowrap items-center');
    expect(toolbar).toContain('tabs(level >= 2)');
    expect(toolbar).toContain('title: iconOnly ? dp.calendar[id] : undefined');
    expect(toolbar).toMatch(/\{level >= 1 && \(\s*<div[^>]*>\s*\{factoryField\}/);
    expect(toolbar).toContain("useMediaQuery('(max-width: 639.98px)')"); // chỉ điện thoại mới dùng mốc px (giữ cách cũ)
    expect(toolbar).toContain('<FilterCard');
  });
});

describe('AC-DEL-03.32: ô tìm cạnh ô ngày, đủ rộng cho chữ gợi ý', () => {
  it('AC-DEL-03.32: thứ tự tab, ô ngày, ô tìm, Nhà máy, NCC, Lọc thêm, hành động; ô tìm co giãn, tối thiểu 220px (min-w-55)', () => {
    const row = toolbar.slice(toolbar.indexOf('data-toolbar'), toolbar.indexOf('{moreOpen && ('));
    const order = ['tabs(level >= 2)', '{week}', "searchInput('pl-8!')", '{level === 0 && (', '{c.more}', '{actions}'].map((s) => row.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(row).toContain("flex-1 ${level === 3 ? 'min-w-28' : 'min-w-55'}");
    expect(toolbar).toContain('<DateInput aria-label={dp.filter.weekStart}');
  });
});

describe('AC-DEL-03.33: ô NCC gõ để tìm', () => {
  const trip = (supplierCode: string, supplierName: string, supplierShortName: string | null = null) => ({ supplierCode, supplierName, supplierShortName });
  const options = bar.weekSupplierOptions(
    [trip('NB003', 'Công ty Muối Bảo Tân', 'Muối Bảo Tân'), trip('VL009', 'Công ty Solathal Nutrition', 'Solathal Nu'), trip('NB004', 'HTX Diêm nghiệp Nam Hòa muối biển'), trip('NB003', 'Công ty Muối Bảo Tân', 'Muối Bảo Tân'), trip('ZZ999', 'Không có mã')],
    new Map([['NB003', 3], ['VL009', 9], ['NB004', 4]]),
  );

  it('AC-DEL-03.33: chỉ NCC có chuyến trong tuần, kèm số chuyến, xếp theo tên hiển thị', () => {
    expect(options.map((o) => [o.code, o.trips])).toEqual([['NB004', 1], ['NB003', 2], ['VL009', 1]]);
  });

  it('AC-DEL-03.33: "muoi" khớp "Muối" (bỏ dấu), khớp đầu chuỗi trước; khớp tên viết tắt, tên đầy đủ, mã', () => {
    expect(bar.matchSuppliers(options, 'muoi').map((o) => o.code)).toEqual(['NB003', 'NB004']);
    expect(bar.matchSuppliers(options, 'SOLATHAL').map((o) => o.code)).toEqual(['VL009']);
    expect(bar.matchSuppliers(options, 'diem nghiep').map((o) => o.code)).toEqual(['NB004']);
    expect(bar.matchSuppliers(options, 'vl009').map((o) => o.code)).toEqual(['VL009']);
    expect(bar.matchSuppliers(options, 'xyz')).toEqual([]);
    expect(bar.matchSuppliers(options, '  ')).toHaveLength(3);
  });

  it('AC-DEL-03.33: ↑ ↓ dừng ở hai đầu; giao diện có Enter, Esc, role combobox/listbox; không thư viện', () => {
    expect(bar.moveActive(0, 'ArrowUp', 3)).toBe(0);
    expect(bar.moveActive(0, 'ArrowDown', 3)).toBe(1);
    expect(bar.moveActive(2, 'ArrowDown', 3)).toBe(2);
    expect(bar.moveActive(0, 'ArrowDown', 0)).toBe(0);
    for (const s of ["e.key === 'Enter'", "e.key === 'Escape'", 'role="combobox"', 'role="listbox"', 'role="option"']) expect(parts).toContain(s);
    expect([...parts.matchAll(/from '([^'.][^']*)'/g)].map((x) => x[1])).toEqual(['react']);
  });
});

describe('AC-DEL-03.34: nút biểu tượng có tên và mô tả', () => {
  it('AC-DEL-03.34: aria-label, aria-describedby trỏ tooltip, hiện sau 250ms khi rê và ngay khi focus bàn phím', () => {
    expect(parts).toContain('const TIP_DELAY_MS = 250');
    expect(parts).toContain('aria-describedby={id}');
    expect(parts).toContain('role="tooltip"');
    expect(parts).toContain("e.target.matches(':focus-visible') && show(0)");
    expect(parts).toContain('onMouseEnter={() => show(TIP_DELAY_MS)}');
  });

  it('AC-DEL-03.34: mô tả lấy chữ trợ giúp sẵn có; điện thoại hiện cả chữ', () => {
    for (const s of ['dp.snap.buttonTitle', 'description={dp.xlsx.title}', '`${dp.suggestTitle}. ${dp.suggestScope}`', 'description={dp.dialog.title}']) expect(toolbar).toContain(s);
    expect(toolbar.match(/showText=\{phone\}/g)).toHaveLength(4);
  });

  it('chuỗi VI và EN của thanh', () => {
    const msgs = read('i18n/messages/deliveryPlans.ts');
    for (const s of ["save: 'Lưu',", 'Lọc thêm', 'Gõ tên viết tắt, tên hoặc mã…', "save: 'Save',", 'More filters', 'Type a short name, name or code…']) expect(msgs).toContain(s);
  });
});
