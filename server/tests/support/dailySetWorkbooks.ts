// Workbook ẢO của bộ 5 file ngày chốt và Forecast cho test F03b (BR-30: không dùng file, dữ liệu thật). Mã bắt đầu ZZ.
// Một bộ HỢP LỆ và NHẤT QUÁN, đáp án tính tay (ngày chốt C = 05/10/2026, file ghi "Cut off 06h 061026", D = 06/10):
//   Danh mục ảo: nhà máy ZZF1 (kho ZZW1, id 1), ZZF2 (kho ZZW2, id 2); NL ZZM001 (id 11, bao 25 kg), ZZM002 (id 12, bao 20 kg),
//   ZZM003 (id 13, xá), 2300138 (id 14, chỉ cho Forecast vì mã NL của Forecast phải là số); cặp Plant Items:
//   (1,11) (1,13) (2,11) (2,12) (1,14) (2,14); NCC có sẵn ZZV01.
//   On Hand RAW : (1,11)=100  (1,13)=500,4→500  (2,11)=50  (2,12)=40       + TRANSIT ZZW1-Transit ZZM001 = 40
//   Movement MTD: (1,11) 80+30−10=100 (Receive 30)  (1,13) 600−100=500  (2,11) 60−10=50  (2,12) 40=40  → Closed = SOH RAW
//   PO Pending  : ZZ/PO/001 ZZM001 50 kg (NCC mới ZZV99, LOC_RM) và ZZ/PAG/002 ZZM003 1.000 kg (ZZV01) — 50 là bội số bao 25
//   PO receipt  : ZZPOR1 ZZM001 25 kg ngày 05/10 (= Receive 30 − Receive ngày chốt trước 5 = 25; bội số bao 25)
//   Transfer    : ZZTO001 ZZM001 ZZW1→ZZW2 Shipped 40 kg (= TRANSIT 40)
// Khi dùng cùng GIẢ LẬP ngày chốt liền trước 04/10 (Movement ZZ (1,11) Receive 5) thì mọi kiểm chéo BR-15d đều khớp: 0 cảnh báo.
import * as XLSX from 'xlsx';
import type { ReferenceData } from '../../src/modules/import/domain/referenceData.js';
import type { SheetRows, WorkbookRows } from '../../src/modules/import/infrastructure/parsers/sheet-rows.js';
import type { ImportReference } from '../../src/modules/import/ports.js';

/** Số serial Excel của 2026-10-05 (AC-03.06). */
export const SERIAL_20261005 = 46300;

export const SET_FILE_NAMES = {
  onHand: 'On Hand (Cut off 06h 061026).xlsx',
  movement: 'Inventory Movement Report 061026.xlsx',
  poPending: 'PO Pending (Cut off 06h 061026).xlsx',
  poReceipt: 'PO receipt 051026-051026.xlsx',
  transfer: 'TransferOrderInquiryTmp_20261006.xlsx',
} as const;
export type SetKey = keyof typeof SET_FILE_NAMES;

export const FORECAST_FILE_NAME = 'Week 41 2026 Logistic constraints & RM usages 09102026.xlsx';

/** Tham chiếu ảo đúng như mô tả ở đầu file; supplierCodes viết hoa như SP trả. */
export function zzReference(overrides: Partial<ImportReference> = {}): ImportReference {
  const data: ReferenceData = {
    factoryIdByWarehouse: new Map([['ZZW1', 1], ['ZZW2', 2]]),
    factoryIdByCode: new Map([['ZZF1', 1], ['ZZF2', 2]]),
    materialIdByCode: new Map([['ZZM001', 11], ['ZZM002', 12], ['ZZM003', 13], ['2300138', 14]]),
    plantItemPairs: new Set(['1|11', '1|13', '2|11', '2|12', '1|14', '2|14']),
  };
  return {
    data,
    supplierCodes: new Set(['ZZV01']),
    bagKgByMaterial: new Map([[11, 25], [12, 20]]),
    ...overrides,
  };
}

export function onHandRows(): WorkbookRows {
  return {
    SOH: [
      ['Tổng', null, null, null, 730.4],
      ['WAREHOUSE', 'ORG CODE', 'SUB INV', 'ITEM CODE', 'SOH', 'Price Average'],
      ['W', 'ZZW1', 'RAW', 'ZZM001', 100, 9999],
      ['W', 'ZZW1', 'RAW', 'ZZM003', 500.4, 9999],
      ['W', 'ZZW2', 'RAW', 'ZZM001', 50, 9999],
      ['W', 'ZZW2', 'RAW', 'ZZM002', 40, 9999],
      ['W', 'ZZW1-Transit', 'TRANSIT', 'ZZM001', 40, 9999],
    ],
  };
}

const MOVEMENT_HEADER = [
  'OU',
  'Org Code',
  'Item code',
  'UOM',
  ' Begin Onhand Qty ',
  ' Qty Receive ',
  ' Wip Issue Qty ',
  ' Transfer In Qty ',
  ' Transfer Out Qty ',
  ' Adjust Qty ',
  ' Closed Onhand Qty ',
];

export function movementRows(): WorkbookRows {
  return {
    INV46: [
      ['Tổng', null, null, null, 0, 0, 0, 0, 0, 0, 0],
      MOVEMENT_HEADER,
      ['OU1', 'ZZW1', 'ZZM001', 'Kg', 80, 30, 10, 0, 0, 0, 100],
      ['OU1', 'ZZW1', 'ZZM003', 'Kg', 600, 0, 100, 0, 0, 0, 500],
      ['OU2', 'ZZW2', 'ZZM001', 'Kg', 60, 0, 10, 0, 0, 0, 50],
      ['OU2', 'ZZW2', 'ZZM002', 'Kg', 40, 0, 0, 0, 0, 0, 40],
    ],
  };
}

const PO_PENDING_HEADER = [
  'Site',
  'Warehouse',
  'Vendor account',
  'VENDOR_NAME',
  'Group',
  'Purchase order/PAG',
  'Item number',
  'Unit',
  'Quantity',
  'Received/Release',
  'Deliver remainder',
  'Delivery date',
  'Line status',
  ' Note(PO-HD) ',
  ' PO Notes ',
  'Unit price',
];

export function poPendingRows(): WorkbookRows {
  return {
    'FINISH PENDING': [
      PO_PENDING_HEADER,
      ['S', 'ZZW1', 'ZZV99', 'NCC thử mới', 'LOC_RM', 'ZZ/PO/001', 'ZZM001', 'Kg', 50, 0, 50, SERIAL_20261005, 'Open Order', 'ghi chú HD', null, 1],
      ['S', 'ZZW1', 'ZZV01', 'NCC thử cũ', 'LOC_RM', 'ZZ/PAG/002', 'ZZM003', 'Kg', 1000, 0, 1000, SERIAL_20261005, 'Effective', null, 'ghi chú PO', 1],
    ],
  };
}

const PO_RECEIPT_HEADER = ['Site', 'WH', 'Code Vendor', 'PO Number', 'POR', 'Date Delivery', 'Code RM', 'Unit', ' Quantity / Số lượng ', 'PAG', 'Truck number', 'Price'];

export function poReceiptRows(): WorkbookRows {
  return {
    POR: [PO_RECEIPT_HEADER, ['S', 'ZZW1', 'ZZV01', 'ZZ/PO/000', 'ZZPOR1', SERIAL_20261005, 'ZZM001', 'Kg', 25, 0, 'T1', 1]],
  };
}

const TRANSFER_HEADER = [
  'Transfer Number',
  'Item No',
  'From Warehouse',
  'To Warehouse',
  'Transfer status',
  'Shipped Date',
  'Received Date',
  'Transfer Quantity',
  'Shipped Qty',
  'Received quantity',
  'Posted Qty to onhand',
  'Scrapped quantity',
];

export function transferRows(): WorkbookRows {
  return {
    Sheet1: [TRANSFER_HEADER, ['ZZTO001', 'ZZM001', 'ZZW1', 'ZZW2', 'Shipped', SERIAL_20261005, null, 40, 40, 0, 0, 0]],
  };
}

/** Forecast ảo: dòng 5 là tiêu đề nhà máy; cột A mã NL (số ≥ 4 chữ số), B tên, C… nhà máy, cột "Total". Mã nhà máy = từ đầu ô. */
export function forecastRows(overrides: { materialCode?: string; factoryTitle?: string } = {}): WorkbookRows {
  const mat = overrides.materialCode ?? '2300138';
  return {
    'RM Usage': [
      ['Logistic constraints & RM usages'],
      [],
      [],
      [],
      ['Mã NL', 'Tên NL', overrides.factoryTitle ?? 'ZZF1 Nhà máy thử 1', 'ZZF2 Nhà máy thử 2', 'Total'],
      [mat, 'NL thử A', '1.234,56', 2000, 3234.56],
      ['Total', null, 1234.56, 2000, 3234.56],
    ],
  };
}

export function toXlsx(workbook: WorkbookRows): Buffer {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(workbook)) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows as SheetRows), name);
  }
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

/** Bộ 5 file hợp lệ dưới dạng { fileName, content } — `edit` sửa workbook từng file trước khi ghi ra xlsx. */
export interface SetFile {
  fileName: string;
  content: Uint8Array;
}

export function validSetFiles(edit: Partial<Record<SetKey, (rows: WorkbookRows) => WorkbookRows>> = {}): SetFile[] {
  const make = (key: SetKey, rows: WorkbookRows): SetFile => ({
    fileName: SET_FILE_NAMES[key],
    content: new Uint8Array(toXlsx(edit[key] ? edit[key]!(rows) : rows)),
  });
  return [
    make('onHand', onHandRows()),
    make('movement', movementRows()),
    make('poPending', poPendingRows()),
    make('poReceipt', poReceiptRows()),
    make('transfer', transferRows()),
  ];
}
