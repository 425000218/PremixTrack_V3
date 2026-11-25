// Dựng file Excel đề nghị mua gửi bộ phận mua hàng (đặc tả 5.8; xlsx đã được duyệt). Một sheet, dòng 1 là tiêu đề, mỗi đề nghị một dòng.
// Cột: mã đề nghị, nhà máy, mã NL, tên NL, NCC (đầy đủ), NCC viết tắt (Q-130, trống nếu chưa có), số kg, ngày cần. Mã đề nghị được ghi vào ghi chú PO trên D365 để khớp lại (BR-27, BR-27b).
// Số kg là ô số; ngày cần là chuỗi YYYY-MM-DD (không phụ thuộc múi giờ máy mở file).
import * as XLSX from 'xlsx';
import { Injectable } from '@nestjs/common';
import type { PurchaseRequestRecord, RequestWorkbookBuilder } from '../../ports.js';

export const EXPORT_SHEET_NAME = 'De nghi mua';
export const EXPORT_HEADERS = ['Mã đề nghị', 'Nhà máy', 'Mã NL', 'Tên NL', 'NCC', 'NCC (viết tắt)', 'Số lượng (kg)', 'Ngày cần'] as const;

export function buildRequestWorkbook(requests: readonly PurchaseRequestRecord[]): Buffer {
  const rows: (string | number)[][] = [
    [...EXPORT_HEADERS],
    ...requests.map((r) => [r.requestCode, r.factoryCode, r.materialCode, r.materialName, r.supplierName ?? '', r.supplierShortName ?? '', r.requestedQtyKg, r.needByDate ?? '']),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 32 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 12 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, EXPORT_SHEET_NAME);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

@Injectable()
export class XlsxRequestWorkbookBuilder implements RequestWorkbookBuilder {
  build(requests: readonly PurchaseRequestRecord[]): Buffer {
    return buildRequestWorkbook(requests);
  }
}
