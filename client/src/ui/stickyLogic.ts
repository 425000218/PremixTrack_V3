// Logic thuần (không React, không DOM) cho hai thành phần dùng chung: cố định phần đầu khi cuộn (StickyHeaderRegion, StickyTableFrame)
// và nút nổi về đầu/cuối trang (ScrollJumpButtons). Tách riêng để test bằng số, không cần trình duyệt (AC-LAY-08.x, AC-LAY-09.x).

/** Phần đầu (thanh lọc + thẻ tóm tắt) cao hơn tỉ lệ này của khung nhìn thì KHÔNG cố định: nó chiếm quá nhiều chỗ, dòng dữ liệu chỉ còn một dải hẹp. */
export const MAX_PINNED_REGION_RATIO = 0.4;

export function canPinRegion(regionHeight: number, viewportHeight: number, ratio: number = MAX_PINNED_REGION_RATIO): boolean {
  if (!(viewportHeight > 0) || !(regionHeight >= 0)) return false;
  return regionHeight <= viewportHeight * ratio;
}

/**
 * Độ dịch xuống (px) của hàng tiêu đề bảng để nó "dính" dưới đường `line` (mép dưới của phần đầu đang cố định, hoặc của thanh trên).
 * `tableTop`: mép trên của bảng so với khung nhìn; `tableHeight`, `headHeight`: cao bảng và cao hàng tiêu đề.
 * Bảng còn ở dưới đường dính thì 0; cuộn quá thì dừng ở hàng cuối của bảng để tiêu đề trôi đi cùng bảng, không đè lên phần dưới bảng.
 */
export function headOffset(tableTop: number, line: number, tableHeight: number, headHeight: number): number {
  const wanted = line - tableTop;
  if (!(wanted > 0)) return 0;
  const max = Math.max(0, tableHeight - headHeight);
  return Math.round(Math.min(wanted, max));
}

/** Nút nổi về đầu/cuối: thông số cuộn của vùng cuộn → nút nào cần hiện. */
export interface JumpState {
  scrollable: boolean;
  showUp: boolean;
  showDown: boolean;
}

/** Vùng cuộn cao hơn khung nhìn quá chừng này (px) mới đáng có nút; ở trong chừng này tính là "đang ở đầu/cuối". */
export const JUMP_MIN_OVERFLOW = 120;
export const JUMP_EDGE_PX = 80;
/** Sau chừng này ms đứng yên (không cuộn, không rê chuột/focus vào nút) thì nút mờ hẳn đi, trả lại cột cuối của bảng. */
export const JUMP_IDLE_MS = 2500;

export function jumpState(scrollTop: number, scrollHeight: number, clientHeight: number): JumpState {
  const room = scrollHeight - clientHeight;
  if (!(room > JUMP_MIN_OVERFLOW)) return { scrollable: false, showUp: false, showDown: false };
  return { scrollable: true, showUp: scrollTop > JUMP_EDGE_PX, showDown: room - scrollTop > JUMP_EDGE_PX };
}

/** Đích cuộn của nút: 0 hoặc cuối vùng cuộn. */
export function jumpTarget(direction: 'up' | 'down', scrollHeight: number, clientHeight: number): number {
  return direction === 'up' ? 0 : Math.max(0, scrollHeight - clientHeight);
}
