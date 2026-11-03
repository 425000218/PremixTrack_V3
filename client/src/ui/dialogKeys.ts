// Quy tắc bàn phím của hộp thoại, tách thành hàm thuần để test không cần trình duyệt (AC-ALL-06.12, server/tests/unit/uiComponents.test.ts).

/** Esc đóng hộp thoại. */
export const isCloseKey = (key: string): boolean => key === 'Escape';

/**
 * Giữ Tab trong hộp thoại. `activeIndex` = vị trí phần tử đang focus trong danh sách phần tử focus được (-1 nếu focus nằm ngoài hộp thoại).
 * Trả vị trí cần focus thủ công, hoặc null để trình duyệt tự chuyển (đang ở giữa danh sách).
 */
export function trapTarget(count: number, activeIndex: number, shift: boolean): number | null {
  if (count === 0) return null;
  if (activeIndex === -1) return shift ? count - 1 : 0;
  if (shift && activeIndex === 0) return count - 1;
  if (!shift && activeIndex === count - 1) return 0;
  return null;
}
