// Trạng thái toàn màn hình (AC-LAY-07.x) cho trang con đọc: AppLayout bọc <Outlet/> bằng provider này. Khối thu gọn được (Card `collapsible`,
// AC-ALL-06.34) tự đóng khi vào toàn màn hình, tự mở lại khi thoát, để bảng dữ liệu có thêm chỗ.
// AC-LAY-06.23: PageHeader "nhận" nút thoát (claim) để đặt nút cùng hàng tiêu đề; AppLayout chỉ vẽ hàng nút thoát riêng khi trang không có PageHeader.
import { createContext, useContext, useEffect, useState } from 'react';

export const FullscreenContext = createContext(false);

export function useFullscreen(): boolean {
  return useContext(FullscreenContext);
}

/** Thoát toàn màn hình và đăng ký "trang tự vẽ nút thoát" (trả hàm hủy đăng ký). null khi ngoài AppLayout. */
export type FullscreenExit = { exit: () => void; claim: () => () => void };
export const FullscreenExitContext = createContext<FullscreenExit | null>(null);

export function useFullscreenExit(): FullscreenExit | null {
  return useContext(FullscreenExitContext);
}

/** Trạng thái mở của một khối thu gọn được: mở khi thường, đóng khi toàn màn hình; người dùng bấm nút vẫn đổi được trong từng chế độ. */
export function useCollapsibleOpen(defaultOpen = true): [boolean, (open: boolean | ((o: boolean) => boolean)) => void] {
  const fullscreen = useFullscreen();
  const [open, setOpen] = useState(defaultOpen && !fullscreen);
  useEffect(() => setOpen(defaultOpen && !fullscreen), [defaultOpen, fullscreen]);
  return [open, setOpen];
}
