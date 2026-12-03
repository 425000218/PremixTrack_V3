// Bộ lọc trạng thái của màn Tồn bị khóa (AC-LOC-02.11 → .13): chip "Tất cả · Đang khóa · Đã mở khóa" và hai thẻ bấm được dùng CHUNG một giá trị.
// Giá trị là đúng chuỗi API nhận ở `status` (BR-28: ACTIVE = chưa có ngày kết thúc, RELEASED = đã có); '' = không lọc.
export type StatusFilter = '' | 'ACTIVE' | 'RELEASED';

export const STATUS_FILTERS: readonly StatusFilter[] = ['', 'ACTIVE', 'RELEASED'];

/** Trạng thái khi mở trang: chỉ lệnh đang khóa (AC-LOC-02.13, chủ dự án yêu cầu 03/12/2026). */
export const DEFAULT_STATUS_FILTER: StatusFilter = 'ACTIVE';

/**
 * Giá trị đưa vào countActiveFilters ("Bộ lọc (n)"): hàm đó coi mọi chuỗi khác rỗng là bộ lọc đang bật, nên mặc định phải quy về ''.
 * Không dùng tham số `ignore` vì như vậy "Đã mở khóa" do người dùng chọn cũng mất khỏi số đếm.
 */
export function statusFilterForCount(status: string): string {
  return status === DEFAULT_STATUS_FILTER ? '' : status;
}

/**
 * Câu hiện khi bảng trống. Mặc định (chưa lọc gì) không được báo "khớp bộ lọc", cũng không được báo "chưa có lệnh khóa nào"
 * vì có thể vẫn còn lệnh đã mở khóa.
 */
export function blockEmptyKind(search: string, factoryId: string, status: string): 'emptyFiltered' | 'emptyActive' | 'emptyNoData' {
  if (search.trim() !== '' || factoryId !== '' || statusFilterForCount(status) !== '') return 'emptyFiltered';
  return status === DEFAULT_STATUS_FILTER ? 'emptyActive' : 'emptyNoData';
}

/** Bấm thẻ: thẻ đang chọn thì bấm lại về "Tất cả", thẻ khác thì đặt đúng chip của thẻ đó (cùng cách của dải mức ở Vị thế). */
export function statusAfterCardClick(current: string, clicked: 'ACTIVE' | 'RELEASED'): StatusFilter {
  return current === clicked ? '' : clicked;
}
