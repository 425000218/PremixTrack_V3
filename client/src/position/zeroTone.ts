// AC-POS-01.77 (chủ dự án duyệt phương án A "số 0 mờ", 30/11/2026): chọn kiểu chữ cho số kg trên bảng Vị thế. Hàm thuần, chỉ quyết định
// cách hiển thị theo số server trả; không tính số nào (G3). Số 0 thật vẫn hiện "0", không thành "—" ("—" chỉ dùng khi không có dữ liệu).

/**
 * - `supply`: Đi đường, PO chưa giao, Tồn khóa. Đúng 0 → chữ mờ nét thường; khác 0 giữ như cũ.
 * - `delivery7d`: Giao 7 ngày. Đúng 0 → chữ mờ; khác 0 → chip xanh dương (AC-POS-01.76).
 * - `soh`: SOH. Đúng 0 → đỏ đậm (tín hiệu hết hàng); khác 0 giữ như cũ.
 */
export type ZeroToneKind = 'supply' | 'delivery7d' | 'soh';

export const MUTED_ZERO = 'font-normal text-fg-muted';
export const SOH_ZERO = 'font-bold text-danger';
/** Giao 7 ngày khác 0 (AC-POS-01.76, sửa 30/11/2026 theo phương án A "chip xanh dương"): chip info cùng dáng chip Khóa / Khả dụng của cột SOH. */
export const DELIVERY_PLANNED =
  'inline-flex items-center whitespace-nowrap rounded-chip border border-info/40 bg-info-soft px-1 text-xs leading-[14px] font-semibold tabular-nums text-info-soft-fg';

/** Lớp Tailwind cho ô số; '' = giữ kiểu mặc định của ô (null là không có dữ liệu, ô tự hiện "—"). */
export function zeroTone(kind: ZeroToneKind, value: number | null): string {
  if (value === null) return '';
  if (kind === 'soh') return value === 0 ? SOH_ZERO : '';
  if (value === 0) return MUTED_ZERO;
  return kind === 'delivery7d' ? DELIVERY_PLANNED : '';
}
