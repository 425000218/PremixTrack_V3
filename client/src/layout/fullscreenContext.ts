// Trạng thái toàn màn hình (AC-LAY-07.x) cho trang con đọc: AppLayout bọc <Outlet/> bằng provider này. Khối thu gọn được (Card `collapsible`,
// AC-ALL-06.34) tự đóng khi vào toàn màn hình, tự mở lại khi thoát, để bảng dữ liệu có thêm chỗ.
import { createContext, useContext, useEffect, useState } from 'react';

export const FullscreenContext = createContext(false);

export function useFullscreen(): boolean {
  return useContext(FullscreenContext);
}

/** Trạng thái mở của một khối thu gọn được: mở khi thường, đóng khi toàn màn hình; người dùng bấm nút vẫn đổi được trong từng chế độ. */
export function useCollapsibleOpen(): [boolean, (open: boolean | ((o: boolean) => boolean)) => void] {
  const fullscreen = useFullscreen();
  const [open, setOpen] = useState(!fullscreen);
  useEffect(() => setOpen(!fullscreen), [fullscreen]);
  return [open, setOpen];
}
