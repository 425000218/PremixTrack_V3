import { describe, expect, it } from 'vitest';
import {
  supplierTypeFromGroup,
  validateMasterData,
  type MasterData,
} from '../../src/modules/import/domain/masterData.js';

function base(): MasterData {
  return {
    plants: [{ sheet: 'Plants', row: 2, factoryCode: 'BD1', factoryName: 'Bình Định 1', region: 'CENTRAL', plantType: 'Feed', warehouseCode: 'BD1' }],
    items: [
      { sheet: 'Items', row: 2, materialCode: '3300150', materialName: 'Vitamin A', category: 'Vitamin', materialGroup: 'Premix', packingSpec: 'Bao 20kg', bagKg: 20, uom: 'Kg', itemType: 'RAW' },
    ],
    plantItems: [{ sheet: 'Plant Items', row: 2, warehouseCode: 'BD1', materialCode: '3300150' }],
    vendors: [{ sheet: 'Vendors', row: 2, supplierCode: 'VL00001', supplierName: 'NCC A', vendorGroup: 'LOC_RM', country: 'Việt Nam' }],
  };
}

const messagesOf = (data: MasterData) => validateMasterData(data).map((i) => `${i.sheet}|${i.row}|${i.column}|${i.message}`);

describe('supplierTypeFromGroup (AC-T2.01)', () => {
  it('LOC_ → LOCAL, FOR_ → IMPORT, khác → null', () => {
    expect(supplierTypeFromGroup('LOC_AFF')).toBe('LOCAL');
    expect(supplierTypeFromGroup('for_nrm')).toBe('IMPORT');
    expect(supplierTypeFromGroup('DOM_RM')).toBeNull();
  });
});

describe('validateMasterData', () => {
  it('dữ liệu đúng → không lỗi', () => {
    expect(validateMasterData(base())).toEqual([]);
  });

  it('Region lạ, nhiều kho trong Org codes', () => {
    const d = base();
    d.plants[0] = { ...d.plants[0], region: 'EAST', warehouseCode: 'BD1, BD9' };
    const msgs = messagesOf(d);
    expect(msgs.some((m) => m.startsWith('Plants|2|Region|'))).toBe(true);
    expect(msgs).toContain('Plants|2|Org codes|Một nhà máy chỉ có một mã kho (Q-019)');
  });

  it('Nhóm lạ, Bao âm, UOM khác Kg', () => {
    const d = base();
    d.items[0] = { ...d.items[0], materialGroup: 'Macro', bagKg: -5, uom: 'Tấn' };
    const msgs = messagesOf(d);
    expect(msgs.some((m) => m.startsWith('Items|2|Nhóm|'))).toBe(true);
    expect(msgs).toContain('Items|2|Bao (kg)|Phải là số dương hoặc để trống');
    expect(msgs).toContain('Items|2|UOM|Đơn vị "Tấn" không phải Kg');
  });

  it('trùng mã (không phân biệt hoa thường)', () => {
    const d = base();
    d.vendors.push({ ...d.vendors[0], row: 3, supplierCode: 'vl00001' });
    expect(messagesOf(d)).toContain('Vendors|3|Vendor account|Trùng với dòng 2');
  });

  it('Group không có tiền tố LOC_/FOR_', () => {
    const d = base();
    d.vendors[0] = { ...d.vendors[0], vendorGroup: 'XYZ' };
    expect(messagesOf(d)).toContain('Vendors|2|Group|Group "XYZ" phải bắt đầu bằng LOC_ hoặc FOR_');
  });

  it('Plant Items tham chiếu mã không có trong file', () => {
    const d = base();
    d.plantItems.push({ sheet: 'Plant Items', row: 3, warehouseCode: 'ZZ', materialCode: '999' });
    const msgs = messagesOf(d);
    expect(msgs).toContain('Plant Items|3|Org code|Mã kho "ZZ" không có trong sheet Plants');
    expect(msgs).toContain('Plant Items|3|Item code|Mã "999" không có trong sheet Items');
  });

  it('quá độ dài cột của schema', () => {
    const d = base();
    d.plants[0] = { ...d.plants[0], factoryCode: 'X'.repeat(11) };
    expect(messagesOf(d)).toContain('Plants|2|Mã nhà máy|Dài quá 10 ký tự');
  });
});
