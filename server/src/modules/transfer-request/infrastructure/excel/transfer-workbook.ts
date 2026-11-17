// Dựng file Excel đề nghị điều chuyển cho người tạo TO trên D365 (US-SUP-13, AC-SUP-13.6; xlsx đã được duyệt). Một sheet, dòng 1 là tiêu đề,
// mỗi đề nghị một dòng. Kiểu ô ghi tường minh: số kg là ô số; ngày là ô số có định dạng ngày (số ngày kể từ 1899-12-30, không phụ thuộc múi giờ
// máy mở file); chữ luôn là ô chữ `t: 's'` nên chuỗi bắt đầu `=`, `+`, `-`, `@` không thể thành công thức.
import * as XLSX from 'xlsx';
import { Injectable } from '@nestjs/common';
import { DATE_FORMAT, excelSerial } from '../../../position/infrastructure/excel/position-workbook.js';
import type { TransferRequestRecord, TransferWorkbookBuilder } from '../../ports.js';

export const EXPORT_SHEET_NAME = 'De nghi dieu chuyen';
export const EXPORT_HEADERS = ['Mã đề nghị', 'Ngày tạo', 'Nhà máy cho', 'Nhà máy nhận', 'Mã NL', 'Tên NL', 'Số lượng (kg)', 'Ngày cần', 'Trạng thái', 'Số TO'] as const;
/** Cột "Trạng thái" ghi chữ tiếng Việt như tiêu đề cột, không ghi mã (người nhận file là người tạo TO trên D365, không dùng mã của ứng dụng). */
export const STATUS_TEXT: Record<TransferRequestRecord['requestStatus'], string> = { SENT: 'Đã gửi', MATCHED: 'Đã khớp TO', EXPIRED: 'Hết hạn', CANCELLED: 'Đã hủy' };

const text = (v: string | null): XLSX.CellObject | null => (v === null || v === '' ? null : { t: 's', v });
const date = (v: string): XLSX.CellObject => ({ t: 'n', v: excelSerial(v), z: DATE_FORMAT });

export function buildTransferWorkbook(requests: readonly TransferRequestRecord[]): Buffer {
  const ws: XLSX.WorkSheet = {};
  const put = (r: number, c: number, cell: XLSX.CellObject | null) => {
    if (cell) ws[XLSX.utils.encode_cell({ r, c })] = cell;
  };
  EXPORT_HEADERS.forEach((h, c) => put(0, c, { t: 's', v: h }));
  requests.forEach((q, i) => {
    const row: (XLSX.CellObject | null)[] = [
      text(q.requestCode),
      date(q.requestDate),
      text(q.fromFactoryCode),
      text(q.toFactoryCode),
      text(q.materialCode),
      text(q.materialName),
      { t: 'n', v: q.requestedQtyKg },
      date(q.needByDate),
      text(STATUS_TEXT[q.requestStatus] ?? q.requestStatus),
      text(q.matchedTransferNumber),
    ];
    row.forEach((cell, c) => put(i + 1, c, cell));
  });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: requests.length, c: EXPORT_HEADERS.length - 1 } });
  ws['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 32 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 16 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, ws, EXPORT_SHEET_NAME);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

@Injectable()
export class XlsxTransferWorkbookBuilder implements TransferWorkbookBuilder {
  build(requests: readonly TransferRequestRecord[]): Buffer {
    return buildTransferWorkbook(requests);
  }
}
