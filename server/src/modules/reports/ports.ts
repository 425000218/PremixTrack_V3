// Cổng của module Báo cáo (F10, M15). Bước B1 chỉ có khung: chưa có repository nào. Mỗi báo cáo (B2 → B6) thêm interface repository
// gọi `dbo.usp_Report_<Tên>` và token ở đây; service chỉ biết interface (Controller → Service ← Repository).

/** Phạm vi nhà máy đã kiểm (BR-75, G5), truyền xuống repository để SP lọc bằng `@OnlyUserID` (mẫu `usp_Transfer_List`). */
export interface ReportScope {
  /** null = phạm vi ALL (không giới hạn); ngược lại SP chỉ trả dòng của nhà máy gán cho tài khoản này. */
  onlyUserId: number | null;
  /** Nhà máy người dùng chọn ở ô lọc (đã kiểm nằm trong phạm vi); null = mọi nhà máy trong phạm vi. */
  factoryId: number | null;
}
