// Độ mới dữ liệu dùng chung cho chip "Chốt" và thanh cảnh báo (BR-48; AC-LAY-08.6): một request, làm mới mỗi 60 giây khi tab đang hiện
// và ngay sau mọi thao tác ghi. Phát hiện có đợt nạp mới (kể cả do người khác nạp) thì bỏ kho danh mục và tải lại số đếm (AC-ALL-09.5).
import { catalogCache, registerLive } from '../api/dataSync';
import { createLiveResource } from '../api/liveResource';
import { browserPollEnv, useLiveResource } from '../api/useLiveResource';
import { navCountsResource } from '../layout/navCountsApi';
import { getDataFreshness, type DataFreshness } from './dataFreshnessApi';
import { hasNewImport } from './newImport';

export const dataFreshnessResource = createLiveResource<DataFreshness>({
  load: ({ signal, background }) => getDataFreshness(signal, background),
  env: browserPollEnv,
  onData: (next, prev, background) => {
    if (!hasNewImport(prev, next)) return;
    catalogCache.clear(); // ngày chốt mới phải vào ô chọn ở lần mở màn kế tiếp
    // Lượt thường (vừa ghi, mở bảng) thì số đếm đã tải lại cùng lúc hoặc sẽ theo chu kỳ; chỉ đợt phát hiện ở lượt nền mới cần tải thêm.
    if (background) navCountsResource.refresh();
  },
});
registerLive(dataFreshnessResource);

export function useDataFreshness(enabled: boolean): DataFreshness | null {
  return useLiveResource(dataFreshnessResource, enabled);
}
