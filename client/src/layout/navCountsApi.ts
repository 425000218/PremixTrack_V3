// Gọi GET /api/v1/nav-counts (B7). Đã đăng nhập là gọi được; số nào người gọi không có quyền xem thì null.
import { useEffect, useState } from 'react';
import { apiGet } from '../api/client';
import type { NavCounts } from './navCounts';

export async function getNavCounts(signal?: AbortSignal): Promise<NavCounts> {
  return (await apiGet<NavCounts>('/nav-counts', signal)).data;
}

/**
 * Tải số đếm khi vào app và mỗi lần đổi trang (`refreshKey` = đường dẫn), không polling (AC-LAY-09.6). Lỗi mạng hoặc 4xx/5xx → giữ số cũ (hoặc null):
 * số đếm chỉ là gợi ý, không được làm hỏng khung trang.
 */
export function useNavCounts(enabled: boolean, refreshKey: string): NavCounts | null {
  const [counts, setCounts] = useState<NavCounts | null>(null);
  useEffect(() => {
    if (!enabled) {
      setCounts(null);
      return;
    }
    const controller = new AbortController();
    getNavCounts(controller.signal)
      .then(setCounts)
      .catch(() => undefined);
    return () => controller.abort();
  }, [enabled, refreshKey]);
  return counts;
}
