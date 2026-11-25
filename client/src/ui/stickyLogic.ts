// Logic thuần (không React, không DOM) cho hai thành phần dùng chung: cố định phần đầu khi cuộn (StickyHeaderRegion)
// và nút nổi về đầu/cuối (ScrollJumpButtons). Tiêu đề cột của bảng dính bằng CSS thuần (StickyTableFrame) nên không còn hàm tính độ dịch.
// Tách riêng để test bằng số, không cần trình duyệt (AC-LAY-06.7 → .12).

/** Phần đầu (thanh lọc + thẻ tóm tắt) cao hơn tỉ lệ này của khung nhìn thì KHÔNG cố định: nó chiếm quá nhiều chỗ, dòng dữ liệu chỉ còn một dải hẹp. */
export const MAX_PINNED_REGION_RATIO = 0.4;

export function canPinRegion(regionHeight: number, viewportHeight: number, ratio: number = MAX_PINNED_REGION_RATIO): boolean {
  if (!(viewportHeight > 0) || !(regionHeight >= 0)) return false;
  return regionHeight <= viewportHeight * ratio;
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

/**
 * Nút nổi cuộn vùng nào? `rooms`: độ dư cuộn (scrollHeight − clientHeight) của các vùng theo thứ tự ưu tiên: khung nội dung của trang trước, rồi các khung bảng.
 * Trang cuộn được (dư > ngưỡng) thì nút cuộn trang; trang vừa màn hình (bảng lấp phần còn lại) thì nút cuộn khung bảng dư nhiều nhất; không vùng nào cuộn được → -1 (ẩn nút).
 */
export function pickScrollTarget(rooms: number[]): number {
  if (rooms.length > 0 && rooms[0] > JUMP_MIN_OVERFLOW) return 0;
  let best = -1;
  let bestRoom = JUMP_MIN_OVERFLOW;
  rooms.forEach((room, i) => {
    if (i > 0 && room > bestRoom) {
      best = i;
      bestRoom = room;
    }
  });
  return best;
}
