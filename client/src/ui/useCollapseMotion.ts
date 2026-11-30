// Gập/mở có chuyển động cho khối `.collapse-grid` (index.css, UI-1, AC-ALL-06.36).
// Khi `open` đổi, trả `moving = true` trong 200ms (+ dự phòng) để thân khối còn hiện trong lúc lưới co từ 1fr về 0fr; hết thời gian mới gắn `hidden`,
// nên khi đã đóng, nội dung vẫn ra khỏi thứ tự Tab và cây trợ năng như trước. Người dùng chọn giảm chuyển động: không có pha "đang chuyển".
// Đổi trạng thái ngay trong lúc vẽ (mẫu "điều chỉnh state khi prop đổi" của React), không qua effect, để lần vẽ đầu sau khi bấm chưa kịp ẩn thân.
import { useEffect, useState } from 'react';

const MOTION_MS = 260; // --dur-base 200ms + dư cho khung hình cuối

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useCollapseMotion(open: boolean): boolean {
  const [prevOpen, setPrevOpen] = useState(open);
  const [moving, setMoving] = useState(false);
  if (prevOpen !== open) {
    setPrevOpen(open);
    setMoving(!prefersReducedMotion());
  }
  useEffect(() => {
    if (!moving) return;
    const timer = window.setTimeout(() => setMoving(false), MOTION_MS);
    return () => window.clearTimeout(timer);
  }, [moving, open]);
  return moving;
}
