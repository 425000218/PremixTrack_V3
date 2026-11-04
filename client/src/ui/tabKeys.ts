// Phím điều hướng của Tabs (US-ALL-06, M4b): hàm thuần để test tĩnh (server/tests/unit/uiComponents.test.ts) nạp được mà không cần React.

/** Vị trí tab kế tiếp theo phím: mũi tên quay vòng, Home/End về hai đầu; phím khác hoặc không có tab trả null. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (current + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
