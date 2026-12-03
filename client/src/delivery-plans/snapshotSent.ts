// NCC "đã gửi" của tuần trong ô chọn của "Chụp lịch" (AC-DEL-02.15 → .17, chủ dự án duyệt 03/12/2026). Hàm thuần: đầu vào là nhật ký tuần của
// snapshotStore (`logOfWeek`), không đọc storage, không thêm trạng thái. NCC đã gửi = còn ÍT NHẤT MỘT phạm vi có đúng NCC đó đang tick "Đã gửi",
// bất kể nhà máy, loại hàng của phạm vi; phạm vi "Tất cả NCC" (supplier '') không tính cho NCC nào.

export function sentSupplierCodes(log: ReadonlyArray<{ scope: { supplier: string }; sent: boolean }>): Set<string> {
  return new Set(log.filter((e) => e.sent && e.scope.supplier !== '').map((e) => e.scope.supplier));
}

/** Chưa gửi lên trước, đã gửi xuống cuối; trong mỗi nhóm giữ thứ tự cũ. Không sửa mảng truyền vào. */
export function sortBySent<T extends { code: string }>(suppliers: readonly T[], sent: ReadonlySet<string>): T[] {
  return [...suppliers.filter((s) => !sent.has(s.code)), ...suppliers.filter((s) => sent.has(s.code))];
}

/** "Đã gửi x/y": chỉ đếm NCC có chuyến trong tuần (NCC đã gửi nhưng không còn chuyến thì không tính). */
export function sentSummary(weekSupplierCodes: readonly string[], sent: ReadonlySet<string>): { sent: number; total: number } {
  const codes = [...new Set(weekSupplierCodes)];
  return { sent: codes.filter((c) => sent.has(c)).length, total: codes.length };
}
