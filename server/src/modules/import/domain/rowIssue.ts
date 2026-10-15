// Một lỗi (hoặc cảnh báo) gắn với vị trí trong file nạp; dùng chung cho mọi loại file.
export interface RowIssue {
  sheet: string;
  /** Số dòng như Excel (bắt đầu từ 1); không có khi lỗi cấp sheet. */
  row?: number;
  column?: string;
  message: string;
}
