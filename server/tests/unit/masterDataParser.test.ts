// Chép từ PremixTrack-FE tests/unit/masterDataParser.test.ts (AC-T2.04: parser Master là hàm thuần).
// Khác FE: FE đọc tests/fixtures/master-data-mock.xlsx; bản 3 không đưa file Excel vào repo (BR-30) nên dùng workbook ảo
// dựng trong code (tests/support/masterDataWorkbook.ts) và đổi số đếm, mã cho khớp. Các ca kiểm giữ như FE, thêm 2 ca:
// đọc qua file .xlsx thật sự (read-workbook) và sheet Vendor Items bị bỏ qua.
import { describe, expect, it } from 'vitest';
import { supplierTypeFromGroup, validateMasterData } from '../../src/modules/import/domain/masterData.js';
import { readWorkbook } from '../../src/modules/import/infrastructure/excel/read-workbook.js';
import { parseMasterData } from '../../src/modules/import/infrastructure/parsers/master-data.parser.js';
import type { WorkbookRows } from '../../src/modules/import/infrastructure/parsers/sheet-rows.js';
import { masterWorkbookRows, toXlsx } from '../support/masterDataWorkbook.js';

const fixture = masterWorkbookRows();

describe('parseMasterData với workbook ảo', () => {
  const result = parseMasterData(fixture);

  it('đọc đủ 2 nhà máy, 3 NL, 4 cặp, 2 NCC, không lỗi', () => {
    expect(result.issues).toEqual([]);
    expect(result.data.plants).toHaveLength(2);
    expect(result.data.items).toHaveLength(3);
    expect(result.data.plantItems).toHaveLength(4);
    expect(result.data.vendors).toHaveLength(2);
    expect(result.totalRows).toBe(2 + 3 + 4 + 2);
    expect(validateMasterData(result.data)).toEqual([]);
  });

  it('nhà máy: mã, kho, vùng (viết hoa), loại, số dòng Excel', () => {
    expect(result.data.plants.find((p) => p.factoryCode === 'ZZF2')).toMatchObject({
      warehouseCode: 'ZZW2',
      region: 'NORTH',
      plantType: 'Aqua',
      factoryName: 'Nhà máy thử 2',
      row: 3,
    });
  });

  it('AC-T2.02: Bao (kg) rỗng → bagKg null; có bao → số', () => {
    const bulk = result.data.items.find((i) => i.materialCode === 'ZZM003');
    const bagged = result.data.items.find((i) => i.materialCode === 'ZZM001');
    expect(bulk).toMatchObject({ bagKg: null, materialGroup: 'Ngoài premix', packingSpec: 'Xá (cân xe)' });
    expect(bagged).toMatchObject({ bagKg: 25, category: 'Vitamin', materialGroup: 'Premix' });
  });

  it('AC-T2.01: mọi NCC suy được loại từ Group', () => {
    for (const v of result.data.vendors) {
      const expected = v.vendorGroup.startsWith('LOC_') ? 'LOCAL' : 'IMPORT';
      expect(supplierTypeFromGroup(v.vendorGroup)).toBe(expected);
    }
    expect(result.data.vendors.find((v) => v.supplierCode === 'ZZV02')?.vendorGroup).toBe('FOR_NRM');
  });

  it('sheet Vendor Items (có cột giá) bị bỏ qua (F3, BR-01)', () => {
    expect(Object.keys(result.data)).toEqual(['plants', 'items', 'plantItems', 'vendors']);
  });

  it('đọc được qua file .xlsx thật sự (read-workbook), kết quả như mảng dòng', () => {
    expect(parseMasterData(readWorkbook(toXlsx(fixture)))).toEqual(result);
  });
});

describe('parseMasterData với file sai cấu trúc', () => {
  it('thiếu cột → lỗi nêu đúng tên cột (AC-03.04)', () => {
    const wb: WorkbookRows = { ...fixture, Items: fixture.Items.map((r) => r.slice(0, 5)) };
    const { issues } = parseMasterData(wb);
    expect(issues).toContainEqual({ sheet: 'Items', message: 'Thiếu cột bắt buộc: Bao (kg), UOM, Item type' });
  });

  it('thiếu sheet → lỗi', () => {
    const { Vendors: _omit, ...rest } = fixture;
    expect(parseMasterData(rest).issues).toContainEqual({ sheet: 'Vendors', message: 'Thiếu sheet "Vendors"' });
  });

  it('tiêu đề không ở dòng 1, tên cột có khoảng trắng → vẫn đọc được', () => {
    const shifted: WorkbookRows = {
      ...fixture,
      Plants: [['Báo cáo nhà máy'], [], fixture.Plants[0].map((c) => ` ${String(c)} `), ...fixture.Plants.slice(1)],
    };
    const { data, issues } = parseMasterData(shifted);
    expect(issues).toEqual([]);
    expect(data.plants).toHaveLength(2);
    expect(data.plants[0].row).toBe(4);
  });

  it('ô bắt buộc trống → lỗi dòng đúng số dòng Excel', () => {
    const rows = fixture.Items.map((r) => [...r]);
    rows[2][0] = null; // dòng Excel 3, cột Item code
    const { issues, data } = parseMasterData({ ...fixture, Items: rows });
    expect(issues).toContainEqual({ sheet: 'Items', row: 3, column: 'Item code', message: 'Ô bắt buộc đang trống' });
    expect(data.items).toHaveLength(2);
  });
});
