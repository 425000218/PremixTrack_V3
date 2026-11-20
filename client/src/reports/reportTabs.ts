// Tab của trang Báo cáo (AC-RPT-00.1): thứ tự cố định năm tab, tab đang chọn ghi vào URL `?tab=`. Chỉ hiện tab ĐÃ CÓ (Gói M15 mục 10.1:
// báo cáo bị cắt thì tab không hiện, không để tab rỗng). File thuần: không import React, để test nạp thẳng (server/tests/unit/reportsUi.test.ts).

/** Năm tab theo thứ tự hiện trên trang: Lịch nhập, Nhập theo NCC, Tiêu hao, Biến động dự báo, Theo dõi PO. */
export const REPORT_TAB_KEYS = ['inbound', 'receipts', 'consumption', 'forecast', 'po'] as const;
export type ReportTabKey = (typeof REPORT_TAB_KEYS)[number];

/** Các tab đang có, theo thứ tự chuẩn (bỏ khóa trùng, khóa lạ). */
export function availableTabs(present: readonly string[]): ReportTabKey[] {
  return REPORT_TAB_KEYS.filter((key) => present.includes(key));
}

/** Tab mở theo `?tab=`: khóa lạ, thiếu hoặc chưa có → tab đầu tiên đang có ("Lịch nhập" khi đã có); không có tab nào → null. */
export function resolveReportTab(requested: string | null, available: readonly ReportTabKey[]): ReportTabKey | null {
  const match = available.find((key) => key === requested);
  return match ?? available[0] ?? null;
}
