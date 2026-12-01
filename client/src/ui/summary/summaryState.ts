// Phần thuần của "gập/mở hàng tổng" (AC-ALL-07.24, chủ dự án yêu cầu 01/12/2026): nhớ bảng nào đang thu gọn hàng tổng Σ.
// Không import React để test chạy được ở server/tests/unit. Khóa localStorage: premixtrack_summary:<bảng>; chỉ lưu "1" (thu gọn) hoặc
// "0" (mở), không có dữ liệu cá nhân hay token. Thư mục ui/summary/ là nơi duy nhất dùng họ khóa này (clientTokenStorage.test.ts).

export interface SummaryStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const SUMMARY_KEY_PREFIX = 'premixtrack_summary';

export function summaryKey(tableId: string): string {
  return `${SUMMARY_KEY_PREFIX}:${tableId}`;
}

/** Đã thu gọn lần trước không; chưa lưu, kho bị chặn hoặc giá trị lạ → mở (mặc định như trước khi có nút). */
export function readSummaryCollapsed(store: SummaryStore | null, tableId: string): boolean {
  if (!store) return false;
  const key = summaryKey(tableId);
  try {
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** Ghi lựa chọn; lỗi ghi bị nuốt và trả false: hàng tổng vẫn gập/mở được trong phiên. */
export function writeSummaryCollapsed(store: SummaryStore | null, tableId: string, collapsed: boolean): boolean {
  if (!store) return false;
  const key = summaryKey(tableId);
  try {
    store.setItem(key, collapsed ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}

/** localStorage của trình duyệt, hoặc null khi không có/bị chặn (chỉ truy cập thuộc tính cũng có thể ném lỗi). */
export function browserSummaryStore(): SummaryStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
