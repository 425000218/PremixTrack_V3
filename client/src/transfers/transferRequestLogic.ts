// Logic thuần của giao diện Đề nghị điều chuyển (F09, US-SUP-13): nút nào hiện, ô nhập hợp lệ không, tham số lọc và URL.
// Không gọi API, không tính số nghiệp vụ (G3): số dư, đề xuất, ngày cần do server trả. Server vẫn là nơi kiểm quyền và phạm vi nhà máy (G5);
// ở đây chỉ quyết định hiện hay ẩn nút và thanh tab.
import { idOrEmpty } from '../position/pairLinks';
import { TRANSFER_REQUEST_STATUSES, type TransferRequest } from './transferRequestApi';

interface Actor {
  permissions: readonly string[];
  factoryScope: string;
}

const has = (user: Actor | null, code: string): boolean => user !== null && user.permissions.includes(code);

/** Tab "Đề nghị điều chuyển" và mục "Đề nghị điều chuyển đang gửi": chỉ cần quyền xem (AC-SUP-13.9, .10); không có thì không gọi API. */
export const canViewTransferRequests = (user: Actor | null): boolean => has(user, 'transfer-request.view');

/** Mục "Nguồn điều chuyển" và nút tạo: cần `transfer-request.create` và phạm vi ALL (BR-66, AC-SUP-13.10). */
export const canCreateTransferRequest = (user: Actor | null): boolean => has(user, 'transfer-request.create') && user?.factoryScope === 'ALL';

/** Nút đổi trạng thái, xác nhận khớp TO: `transfer-request.status` và phạm vi ALL. */
export const canChangeTransferRequestStatus = (user: Actor | null): boolean => has(user, 'transfer-request.status') && user?.factoryScope === 'ALL';

/** Nút xuất Excel và cột chọn dòng: `transfer-request.export` và phạm vi ALL. */
export const canExportTransferRequests = (user: Actor | null): boolean => has(user, 'transfer-request.export') && user?.factoryScope === 'ALL';

/** Số kg người dùng gõ: nguyên, > 0 (AC-SUP-13.3). Trả null khi sai; ≤ dư để server kiểm lại và trả số kg tối đa (AC-SUP-13.4). */
export function parseRequestedKg(text: string): number | null {
  const s = text.trim();
  if (!/^[1-9]\d{0,9}$/.test(s)) return null;
  return Number(s);
}

/** Ngày cần: rỗng = để server dùng mặc định (null); đúng 'YYYY-MM-DD' thì giữ nguyên; sai định dạng → undefined. */
export function parseNeedByDate(text: string): string | null | undefined {
  const s = text.trim();
  if (s === '') return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

/** Tab của màn Điều chuyển (ghi vào URL `?tab=`). */
export const TRANSFER_TABS = ['orders', 'requests'] as const;
export type TransferTab = (typeof TRANSFER_TABS)[number];

/** Tab đang mở theo URL; "requests" chỉ khi có quyền xem, còn lại về "orders" (không gọi API đề nghị khi thiếu quyền). */
export function tabFromUrl(params: URLSearchParams, canView: boolean): TransferTab {
  return canView && params.get('tab') === 'requests' ? 'requests' : 'orders';
}

/** Bộ lọc khởi tạo của danh sách đề nghị từ URL (liên kết từ chi tiết cặp); giá trị sai định dạng bị bỏ. */
export interface RequestUrlFilters {
  status: string;
  factoryId: string;
  materialId: string;
}

export function requestFiltersFromUrl(params: URLSearchParams): RequestUrlFilters {
  const status = params.get('status') ?? '';
  const factoryId = idOrEmpty(params.get('factoryId'));
  const materialId = idOrEmpty(params.get('materialId'));
  const hasPair = factoryId !== '' && materialId !== '';
  return {
    status: (TRANSFER_REQUEST_STATUSES as readonly string[]).includes(status) ? status : '',
    factoryId: hasPair ? factoryId : '',
    materialId: hasPair ? materialId : '',
  };
}

/** Liên kết từ chi tiết cặp sang danh sách đề nghị đã lọc theo cặp (nhà máy là bên cho hoặc nhận) và trạng thái SENT (AC-SUP-13.9). */
export function pairRequestsPath(factoryId: number | string, materialId: number | string): string {
  const q = new URLSearchParams({ tab: 'requests', status: 'SENT', factoryId: String(factoryId), materialId: String(materialId) });
  return `/transfers?${q.toString()}`;
}

/** Tham số API của mục "đang gửi" ở chi tiết cặp: đề nghị SENT có nhà máy là bên cho hoặc bên nhận, đúng nguyên liệu, không phân trang. */
export function pairSentQuery(factoryId: number | string, materialId: number | string): string {
  return new URLSearchParams({ factoryId: String(factoryId), materialId: String(materialId), status: 'SENT', pageSize: 'all', sort: 'needByDate', order: 'asc' }).toString();
}

/** Chiều của đề nghị so với nhà máy của cặp đang xem: đi (nhà máy này là bên cho) hay đến. */
export const requestDirection = (r: Pick<TransferRequest, 'fromFactoryId'>, factoryId: number): 'out' | 'in' => (r.fromFactoryId === factoryId ? 'out' : 'in');

/** Tham số lọc gửi API từ trạng thái bộ lọc của danh sách (bỏ giá trị rỗng do toQueryString). */
export function requestListFilters(f: { status: string; fromFactoryId: string; toFactoryId: string; pair: { factoryId: string; materialId: string } }): Record<string, string> {
  return { status: f.status, fromFactoryId: f.fromFactoryId, toFactoryId: f.toFactoryId, factoryId: f.pair.factoryId, materialId: f.pair.materialId };
}
