// Workbook Master Data ẢO cho test (BR-30: không dùng file, dữ liệu thật). Mã bắt đầu bằng ZZ để test CSDL dễ nhận ra.
// 2 nhà máy, 3 NL (1 hàng xá), 4 cặp, 2 NCC — đáp án đếm tay của AC-03a.01, AC-03a.02 (plan TASK-B04).
// Có sheet "Vendor Items" kèm cột giá để kiểm parser bỏ qua sheet này (F3, BR-01).
import * as XLSX from 'xlsx';
import type { SheetRows, WorkbookRows } from '../../src/modules/import/infrastructure/parsers/sheet-rows.js';

export function masterWorkbookRows(): WorkbookRows {
  return {
    Plants: [
      ['Mã nhà máy', 'Tên nhà máy', 'Region', 'Type', 'Org codes'],
      ['ZZF1', 'Nhà máy thử 1', 'SOUTH', 'Feed', 'ZZW1'],
      ['ZZF2', 'Nhà máy thử 2', 'north', 'Aqua', 'ZZW2'],
    ],
    Items: [
      ['Item code', 'Item name', 'Category', 'Nhóm', 'Quy cách', 'Bao (kg)', 'UOM', 'Item type'],
      ['ZZM001', 'NL thử A', 'Vitamin', 'Premix', 'Bao 25kg', 25, 'Kg', 'RAW'],
      ['ZZM002', 'NL thử B', 'Khoáng vi lượng', 'Premix', 'Bao 20kg', 20, 'Kg', 'RAW'],
      ['ZZM003', 'NL thử C', 'Đạm', 'Ngoài premix', 'Xá (cân xe)', null, 'Kg', 'RAW'],
    ],
    'Plant Items': [
      ['OU', 'Org code', 'Item code'],
      ['OU1', 'ZZW1', 'ZZM001'],
      ['OU1', 'ZZW1', 'ZZM003'],
      ['OU2', 'ZZW2', 'ZZM001'],
      ['OU2', 'ZZW2', 'ZZM002'],
    ],
    Vendors: [
      ['Vendor account', 'Vendor name', 'Group', 'Country'],
      ['ZZV01', 'NCC thử trong nước', 'LOC_RM', 'Việt Nam'],
      ['ZZV02', 'NCC thử nhập khẩu', 'FOR_NRM', 'Đức'],
    ],
    'Vendor Items': [
      ['Item code', 'Vendor account', 'Unit price'],
      ['ZZM001', 'ZZV01', 12345],
    ],
  };
}

/** Ghi workbook (mảng dòng theo sheet) thành nội dung file .xlsx, để test HTTP gửi như file thật. */
export function toXlsx(workbook: WorkbookRows): Buffer {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(workbook)) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows as SheetRows), name);
  }
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
