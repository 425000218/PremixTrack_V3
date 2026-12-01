// Phần thuần của bảng 5 loại file (UI-8, AC-SUP-04.41): danh sách loại, mẫu tên file, truy vấn "lần nạp mới nhất".
// Không import React hay module có React, để test ở server/tests/unit import được (CI server không cài thư viện của client).
import type { DatedBatchType } from './importsApi';

export const DAILY_TYPES: readonly DatedBatchType[] = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER'];

/** Mẫu tên file ERP: tên riêng của file nguồn, giống nhau ở hai ngôn ngữ (như ghi chú đầu `i18n/messages/imports.ts`). */
export const FILE_PATTERN: Record<DatedBatchType, string> = {
  ONHAND: 'On Hand (Cut off 06h DDMMYY)',
  MOVEMENT: 'Inventory Movement Report DDMMYY',
  PO_PENDING: 'PO Pending (Cut off 06h DDMMYY)',
  POR: 'PO receipt DDMMYY-DDMMYY',
  TRANSFER: 'TransferOrderInquiry…',
};

/**
 * Truy vấn "lần nạp mới nhất của một loại" cho `GET /imports`: trang 1, 10 dòng (cỡ trang nhỏ nhất server nhận), sắp theo lúc nạp giảm dần;
 * chỉ lấy dòng đầu. Cùng dạng chuỗi với `toQueryString` của bảng chung (page, pageSize, order, sort, bộ lọc).
 */
export function latestBatchQuery(batchType: DatedBatchType): string {
  return new URLSearchParams({ page: '1', pageSize: '10', order: 'desc', sort: 'importedAt', batchType }).toString();
}
