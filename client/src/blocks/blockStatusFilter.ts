// Bộ lọc trạng thái của màn Tồn bị khóa (AC-LOC-02.11, .12): chip "Tất cả · Đang khóa · Đã mở khóa" và hai thẻ bấm được dùng CHUNG một giá trị.
// Giá trị là đúng chuỗi API nhận ở `status` (BR-28: ACTIVE = chưa có ngày kết thúc, RELEASED = đã có); '' = không lọc.
export type StatusFilter = '' | 'ACTIVE' | 'RELEASED';

export const STATUS_FILTERS: readonly StatusFilter[] = ['', 'ACTIVE', 'RELEASED'];

/** Bấm thẻ: thẻ đang chọn thì bấm lại về "Tất cả", thẻ khác thì đặt đúng chip của thẻ đó (cùng cách của dải mức ở Vị thế). */
export function statusAfterCardClick(current: string, clicked: 'ACTIVE' | 'RELEASED'): StatusFilter {
  return current === clicked ? '' : clicked;
}
