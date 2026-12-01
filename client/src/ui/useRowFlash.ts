// Dòng vừa cập nhật sáng nhẹ rồi tắt (lớp `.row-flash` ở index.css, AC-ALL-06.35). Gọi `flash(khóa)` sau khi lưu, truyền `rowClassName`
// cho DataTable. Khóa nên gồm giá trị vừa đổi: bảng đang tải lại còn giữ số cũ thì chưa khớp, hiệu ứng chạy đúng lúc số mới hiện.
// Gỡ lớp sau khi chạy xong để dòng dựng lại (đổi trang, sắp xếp) không sáng lần nữa; dòng không xuất hiện (bị lọc mất) thì tự bỏ sau 10 giây.
import { useEffect, useState } from 'react';

/** Dài hơn hiệu ứng 1400ms một chút. */
const SHOWN_MS = 1500;
const WAIT_MS = 10_000;

export function useRowFlash<T>(rows: readonly T[], keyOf: (row: T) => string) {
  const [target, setTarget] = useState<string | null>(null);
  const shown = target !== null && rows.some((r) => keyOf(r) === target);

  useEffect(() => {
    if (target === null) return;
    const timer = window.setTimeout(() => setTarget(null), shown ? SHOWN_MS : WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [target, shown]);

  return { flash: setTarget, rowClassName: (row: T): string => (keyOf(row) === target ? 'row-flash' : '') };
}
