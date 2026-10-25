// Test parser Excel của F03b (chép từ PremixTrack-FE, đổi đường dẫn import) và XlsxImportFileReader với workbook ẢO
// dựng trong code (tests/support/dailySetWorkbooks.ts), không dùng file thật (BR-30). Đáp án đếm tay.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { parseEuropeanNumber, parseForecast } from '../../src/modules/import/infrastructure/parsers/forecast.parser.js';
import { parseMovement } from '../../src/modules/import/infrastructure/parsers/movement.parser.js';
import { parseOnHand } from '../../src/modules/import/infrastructure/parsers/on-hand.parser.js';
import { parsePoPending } from '../../src/modules/import/infrastructure/parsers/po-pending.parser.js';
import { parsePoReceipt } from '../../src/modules/import/infrastructure/parsers/po-receipt.parser.js';
import { parseTransfer } from '../../src/modules/import/infrastructure/parsers/transfer.parser.js';
import type { WorkbookRows } from '../../src/modules/import/infrastructure/parsers/sheet-rows.js';
import { forecastRows, movementRows, onHandRows, poPendingRows, poReceiptRows, SERIAL_20261005, toXlsx, transferRows } from '../support/dailySetWorkbooks.js';

describe('parseOnHand (sheet SOH)', () => {
  it('dò tiêu đề theo tên (dòng tổng ở trên), lấy dòng RAW, tách dòng TRANSIT, bỏ cột giá', () => {
    const r = parseOnHand(onHandRows());
    expect(r.issues).toEqual([]);
    expect(r.totalRows).toBe(5);
    expect(r.skippedRows).toBe(1);
    expect(r.rows).toEqual([
      { sheet: 'SOH', row: 3, orgCode: 'ZZW1', materialCode: 'ZZM001', soh: 100 },
      { sheet: 'SOH', row: 4, orgCode: 'ZZW1', materialCode: 'ZZM003', soh: 500.4 },
      { sheet: 'SOH', row: 5, orgCode: 'ZZW2', materialCode: 'ZZM001', soh: 50 },
      { sheet: 'SOH', row: 6, orgCode: 'ZZW2', materialCode: 'ZZM002', soh: 40 },
    ]);
    expect(r.transitRows).toEqual([{ sheet: 'SOH', row: 7, warehouse: 'ZZW1', materialCode: 'ZZM001', qty: 40 }]); // bỏ hậu tố -Transit
  });

  it('AC-03.04: thiếu sheet → nêu thiếu sheet; thiếu cột → liệt kê ĐÚNG tên cột thiếu', () => {
    expect(parseOnHand({}).issues).toEqual([{ sheet: 'SOH', message: 'Thiếu sheet "SOH"' }]);
    const wb = onHandRows();
    wb.SOH[1] = ['WAREHOUSE', 'ORG CODE', 'ITEM CODE', 'SOH'];
    expect(parseOnHand(wb).issues).toEqual([{ sheet: 'SOH', message: 'Thiếu cột bắt buộc: SUB INV' }]);
  });

  it('SOH không phải số, ô bắt buộc trống → lỗi dòng nêu cột', () => {
    const wb = onHandRows();
    wb.SOH[2][4] = 'abc';
    wb.SOH[3][1] = null;
    const r = parseOnHand(wb);
    expect(r.issues).toEqual([
      { sheet: 'SOH', row: 3, column: 'SOH', message: 'SOH phải là số' },
      { sheet: 'SOH', row: 4, column: 'ORG CODE', message: 'Ô bắt buộc đang trống' },
    ]);
    expect(r.rows).toHaveLength(2);
  });
});

describe('parseMovement (sheet INV46)', () => {
  it('tiêu đề ở dòng 2, tên cột có khoảng trắng hai đầu; ô số trống = 0', () => {
    const wb = movementRows();
    wb.INV46[2][8] = null; // Transfer Out trống
    const r = parseMovement(wb);
    expect(r.issues).toEqual([]);
    expect(r.totalRows).toBe(4);
    expect(r.rows[0]).toEqual({
      sheet: 'INV46',
      row: 3,
      orgCode: 'ZZW1',
      materialCode: 'ZZM001',
      uom: 'Kg',
      qty: { begin: 80, receive: 30, wipIssue: 10, transferIn: 0, transferOut: 0, adjust: 0, closed: 100 },
    });
  });

  it('thiếu cột → nêu tên cột; số sai → lỗi dòng', () => {
    const wb = movementRows();
    wb.INV46[2][5] = 'x';
    expect(parseMovement(wb).issues).toEqual([{ sheet: 'INV46', row: 3, column: 'Qty Receive', message: 'Phải là số' }]);
    expect(parseMovement({ INV46: [['a']] }).issues[0].message).toContain('Thiếu cột bắt buộc: Org Code, Item code, UOM');
  });
});

describe('parsePoPending (sheet FINISH PENDING)', () => {
  it('đọc PO và PAG; ngày serial 46300 → 2026-10-05 (AC-03.06); bỏ cột giá', () => {
    const r = parsePoPending(poPendingRows());
    expect(r.issues).toEqual([]);
    expect(r.totalRows).toBe(2);
    expect(r.rows[0]).toMatchObject({
      row: 2,
      warehouse: 'ZZW1',
      vendorCode: 'ZZV99',
      vendorName: 'NCC thử mới',
      vendorGroup: 'LOC_RM',
      poNumber: 'ZZ/PO/001',
      materialCode: 'ZZM001',
      unit: 'Kg',
      orderedQty: 50,
      receivedQty: 0,
      remainingQty: 50,
      deliveryDate: '2026-10-05',
      lineStatus: 'Open Order',
      notePoHd: 'ghi chú HD',
      poNotes: null,
    });
    expect(SERIAL_20261005).toBe(46300);
  });

  it('ngày không phải số serial → lỗi "Ngày không hợp lệ"; ô ngày trống → null', () => {
    const wb = poPendingRows();
    wb['FINISH PENDING'][1][11] = 'hôm qua';
    wb['FINISH PENDING'][2][11] = null;
    const r = parsePoPending(wb);
    expect(r.issues).toEqual([{ sheet: 'FINISH PENDING', row: 2, column: 'Delivery date', message: 'Ngày không hợp lệ' }]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].deliveryDate).toBeNull();
  });
});

describe('parsePoReceipt (sheet POR)', () => {
  it('đọc phiếu; cột PAG = 0 → null; tên cột Quantity có chữ Việt và khoảng trắng', () => {
    const r = parsePoReceipt(poReceiptRows());
    expect(r.issues).toEqual([]);
    expect(r.rows).toEqual([
      {
        sheet: 'POR',
        row: 2,
        warehouse: 'ZZW1',
        vendorCode: 'ZZV01',
        poNumber: 'ZZ/PO/000',
        receiptNumber: 'ZZPOR1',
        inventoryDate: '2026-10-05',
        materialCode: 'ZZM001',
        unit: 'Kg',
        quantity: 25,
        pagNumber: null,
      },
    ]);
  });

  it('ngày nhận trống hoặc không phải số → lỗi; lượng trống → lỗi (lượng nhận bắt buộc)', () => {
    const wb = poReceiptRows();
    wb.POR[1][5] = null;
    wb.POR[1][8] = null;
    expect(parsePoReceipt(wb).issues.map((i) => `${i.column}|${i.message}`)).toEqual(['Quantity / Số lượng|Phải là số', 'Date Delivery|Ngày không hợp lệ hoặc trống']);
  });
});

describe('parseTransfer (sheet Sheet1)', () => {
  it('đọc dòng TO: ngày serial → ISO, ô ngày nhận trống → null, 5 cột lượng', () => {
    const r = parseTransfer(transferRows());
    expect(r.issues).toEqual([]);
    expect(r.rows).toEqual([
      {
        sheet: 'Sheet1',
        row: 2,
        transferNumber: 'ZZTO001',
        materialCode: 'ZZM001',
        fromWarehouse: 'ZZW1',
        toWarehouse: 'ZZW2',
        status: 'Shipped',
        shippedDate: '2026-10-05',
        receivedDate: null,
        qty: { transfer: 40, shipped: 40, received: 0, posted: 0, scrapped: 0 },
      },
    ]);
  });

  it('thiếu cột lượng → liệt kê cột thiếu', () => {
    const wb = transferRows();
    wb.Sheet1[0] = wb.Sheet1[0].filter((c) => c !== 'Scrapped quantity');
    expect(parseTransfer(wb).issues).toEqual([{ sheet: 'Sheet1', message: 'Thiếu cột bắt buộc: Scrapped quantity' }]);
  });
});

describe('parseForecast (sheet RM Usage)', () => {
  it('xoay ma trận NL × nhà máy thành dòng; mã nhà máy = từ đầu ô tiêu đề; số kiểu châu Âu "1.234,56"; bỏ dòng Total', () => {
    const r = parseForecast(forecastRows());
    expect(r.issues).toEqual([]);
    expect(r.sheet).toBe('RM Usage');
    expect(r.materialRows).toBe(1);
    expect(r.totalRows).toBe(2);
    expect(r.rows).toEqual([
      { sheet: 'RM Usage', row: 6, column: 'ZZF1 Nhà máy thử 1', factoryCode: 'ZZF1', materialCode: '2300138', qty: 1234.56 },
      { sheet: 'RM Usage', row: 6, column: 'ZZF2 Nhà máy thử 2', factoryCode: 'ZZF2', materialCode: '2300138', qty: 2000 },
    ]);
  });

  it('ô rỗng = không có nhu cầu (không tạo dòng); ô không phải số → lỗi nhưng vẫn đếm vào totalRows', () => {
    const wb = forecastRows();
    wb['RM Usage'][5][2] = null;
    wb['RM Usage'][5][3] = 'abc';
    const r = parseForecast(wb);
    expect(r.rows).toEqual([]);
    expect(r.totalRows).toBe(1);
    expect(r.issues).toEqual([{ sheet: 'RM Usage', row: 6, column: 'ZZF2 Nhà máy thử 2', message: '"abc" không phải số' }]);
  });

  it('không có dòng "Total" → lỗi thiếu tiêu đề; cột A không phải mã NL số → không có dòng nguyên liệu', () => {
    expect(parseForecast({ 'RM Usage': [['a', 'b']] }).issues).toEqual([{ sheet: 'RM Usage', message: 'Thiếu dòng tiêu đề nhà máy có cột "Total"' }]);
    expect(parseForecast(forecastRows({ materialCode: 'ABC' })).issues).toEqual([
      { sheet: 'RM Usage', message: 'Không có dòng nguyên liệu nào (cột A phải là mã NL dạng số)' },
    ]);
  });

  it('parseEuropeanNumber: chấm nghìn, phẩy thập phân; rỗng → null; chữ → NaN', () => {
    expect(parseEuropeanNumber('1.234,56')).toBe(1234.56);
    expect(parseEuropeanNumber('12.345')).toBe(12345);
    expect(parseEuropeanNumber(7)).toBe(7);
    expect(parseEuropeanNumber('')).toBeNull();
    expect(parseEuropeanNumber(null)).toBeNull();
    expect(parseEuropeanNumber('abc')).toBeNaN();
  });
});

describe('XlsxImportFileReader (đọc file .xlsx thật dựng từ workbook ảo)', () => {
  const reader = new XlsxImportFileReader();
  const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

  type Read = (content: Uint8Array) => { rows: unknown[]; issues: unknown[]; checksum: string };
  const readers: [string, Read][] = [
    ['On Hand', (c) => reader.readOnHand(c)],
    ['Movement', (c) => reader.readMovement(c)],
    ['PO Pending', (c) => reader.readPoPending(c)],
    ['PO receipt', (c) => reader.readPoReceipt(c)],
    ['Transfer', (c) => reader.readTransfer(c)],
    ['Forecast', (c) => reader.readForecast(c)],
  ];

  it('đọc 6 loại file và trả SHA-256 của file gốc', () => {
    const cases: [Read, WorkbookRows, number][] = [
      [readers[0][1], onHandRows(), 4],
      [readers[1][1], movementRows(), 4],
      [readers[2][1], poPendingRows(), 2],
      [readers[3][1], poReceiptRows(), 1],
      [readers[4][1], transferRows(), 1],
      [readers[5][1], forecastRows(), 2],
    ];
    for (const [read, wb, rows] of cases) {
      const content = new Uint8Array(toXlsx(wb));
      const r = read(content);
      expect(r.issues).toEqual([]);
      expect(r.rows).toHaveLength(rows);
      expect(r.checksum).toBe(sha(content));
    }
  });

  it('file hỏng (không phải Excel) → không ném lỗi, trả "Không đọc được file Excel" và vẫn có SHA-256', () => {
    const junk = new TextEncoder().encode('đây không phải xlsx');
    for (const [name, read] of readers) {
      const r = read(junk);
      expect(r.rows, name).toEqual([]);
      expect(r.issues.length, name).toBeGreaterThan(0);
      expect(r.checksum, name).toBe(sha(junk));
    }
  });
});
