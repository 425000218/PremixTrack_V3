// Gọi GET /api/v1/nav-counts (B7). Đã đăng nhập là gọi được; số nào người gọi không có quyền xem thì null.
// Một bản dùng chung cho cả trang (AC-LAY-09.6): tải khi vào app, mỗi 60 giây khi tab đang hiện, và ngay sau mọi thao tác ghi;
// KHÔNG gọi lại theo mỗi lần đổi trang. Lỗi mạng hoặc 4xx/5xx → giữ số cũ (hoặc null): số đếm chỉ là gợi ý, không được làm hỏng khung trang.
import { apiGet } from '../api/client';
import { registerLive } from '../api/dataSync';
import { createLiveResource } from '../api/liveResource';
import { browserPollEnv, useLiveResource } from '../api/useLiveResource';
import type { NavCounts } from './navCounts';

export async function getNavCounts(signal?: AbortSignal, background = false): Promise<NavCounts> {
  return (await apiGet<NavCounts>('/nav-counts', signal, { background })).data;
}

export const navCountsResource = createLiveResource<NavCounts>({
  load: ({ signal, background }) => getNavCounts(signal, background),
  env: browserPollEnv,
});
registerLive(navCountsResource);

export function useNavCounts(enabled: boolean): NavCounts | null {
  return useLiveResource(navCountsResource, enabled);
}
