// Quy tắc bàn phím của Drawer và của bảng bấm-dòng, tách thành hàm thuần để test không cần trình duyệt (server/tests/unit/uiComponents.test.ts).

const FORM_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/**
 * Mũi tên lên/xuống TRÊN MỘT DÒNG BẢNG đang focus: −1 (dòng trước), +1 (dòng sau), null nếu không phải phím đó hoặc focus đang ở ô nhập
 * (mũi tên trong ô chọn, ô số giữ nghĩa riêng).
 */
export function navStep(key: string, tagName: string, editable = false): -1 | 1 | null {
  if (editable || FORM_TAGS.has(tagName.toUpperCase())) return null;
  if (key === 'ArrowUp') return -1;
  if (key === 'ArrowDown') return 1;
  return null;
}

/**
 * Đổi dòng khi panel đang mở: Alt + mũi tên lên/xuống. Mũi tên trơn để dành cho cuộn nội dung panel,
 * nên không dùng làm phím chuyển dòng ở trong panel.
 */
export function drawerStep(key: string, altKey: boolean): -1 | 1 | null {
  if (!altKey) return null;
  if (key === 'ArrowUp') return -1;
  if (key === 'ArrowDown') return 1;
  return null;
}

/** Vị trí dòng sau khi bước `step`; đứng yên ở đầu/cuối danh sách (không xoay vòng); chưa chọn dòng nào (−1) thì vào dòng đầu; danh sách rỗng → −1. */
export function stepIndex(count: number, current: number, step: -1 | 1): number {
  if (count <= 0) return -1;
  if (current < 0) return 0;
  return Math.min(count - 1, Math.max(0, current + step));
}

/** Enter hoặc Space trên dòng đang focus = mở chi tiết (bàn phím thay cho bấm chuột). */
export const isActivateKey = (key: string): boolean => key === 'Enter' || key === ' ';
