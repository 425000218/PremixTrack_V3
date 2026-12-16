// Logic thuần của giao diện Đề nghị điều chuyển (F09, US-SUP-13): nút nào hiện, ô nhập hợp lệ không, tham số lọc và URL.
// Không gọi API, không tính số nghiệp vụ (G3): số dư, đề xuất, ngày cần do server trả. Server vẫn là nơi kiểm quyền và phạm vi nhà máy (G5);
// ở đây chỉ quyết định hiện hay ẩn nút và thanh tab.
import { ApiError, localizeApiMessage } from '../api/client';
import { idOrEmpty } from '../position/pairLinks';
import { TRANSFER_REQUEST_STATUSES, type ManualDirection, type ManualPreviewParams, type ManualTransferFactory, type ManualTransferOptions, type TransferRequest } from './transferRequestApi';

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

/**
 * Ô "Chỉ đang đi đường" lúc mở tab Danh sách TO (AC-LOC-04.5): mở bình thường thì tick sẵn (việc chính là xem hàng trên đường); mở kèm từ khóa
 * trên URL (liên kết "Xem tất cả TO" ở chi tiết cặp, tìm số TO) thì không tick, để không giấu TO đã nhận mà người dùng đang tìm.
 */
export function defaultInTransitOnly(initialSearch: string): boolean {
  return initialSearch.trim() === '';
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
  // `from=position`: cặp trên URL chỉ là ngữ cảnh quay về Vị thế (AC-POS-01.111), không phải bộ lọc của danh sách đề nghị.
  const hasPair = factoryId !== '' && materialId !== '' && params.get('from') !== 'position';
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

/** Sau khi tạo từ chi tiết cặp: mở tab đề nghị đã lọc theo cặp và làm nổi dòng vừa tạo (AC-SUP-14.1). */
export function pairCreatedPath(factoryId: number | string, materialId: number | string, transferRequestId: number): string {
  return `${pairRequestsPath(factoryId, materialId)}&highlight=${transferRequestId}`;
}

/** Id dòng cần làm nổi trên URL; sai định dạng thì null. */
export function highlightFromUrl(params: URLSearchParams): number | null {
  const id = idOrEmpty(params.get('highlight'));
  return id === '' ? null : Number(id);
}

/** Đề nghị đã từng gửi ERP: server lưu ngày xuất dự kiến ngay khi bắt đầu Đồng ý, nên đây cũng là điều kiện server dùng để tra ERP khi Hủy (Q-108). */
export const wasSentToErp = (r: Pick<TransferRequest, 'plannedShipDate'>): boolean => r.plannedShipDate !== null;

export interface SentRowActions {
  /** Có hiện Hủy, Đồng ý và menu phụ trên dòng không. */
  visible: boolean;
  approveLocked: boolean;
  /** Khóa cả Hủy và Hết hạn: đề nghị đã từng gửi ERP mà chưa cấu hình nguồn ghi thì server trả 424 (AC-SUP-14.14). */
  closeLocked: boolean;
}

/** Thao tác trên một dòng (AC-SUP-14.3, .6, .14). Chỉ ẩn hiện nút; server vẫn kiểm quyền và trạng thái (G5). */
export function sentRowActions(r: Pick<TransferRequest, 'requestStatus' | 'plannedShipDate'>, canStatus: boolean, erpWriteConfigured: boolean): SentRowActions {
  return {
    visible: canStatus && r.requestStatus === 'SENT',
    approveLocked: !erpWriteConfigured,
    closeLocked: !erpWriteConfigured && wasSentToErp(r),
  };
}

export type ShipDateCheck = { ok: true; date: string } | { ok: false; reason: 'required' | 'format' | 'past' };

/** Kiểm nhẹ ô ngày xuất dự kiến (AC-SUP-14.4); `today` là hôm nay theo múi giờ ứng dụng. Server kiểm lại và là nơi quyết định (G9). */
export function checkShipDate(text: string, today: string): ShipDateCheck {
  const s = text.trim();
  if (s === '') return { ok: false, reason: 'required' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: false, reason: 'format' };
  return s < today ? { ok: false, reason: 'past' } : { ok: true, date: s };
}

export const ERP_FAILURE_CODES = ['ERP_NOT_CONFIGURED', 'ERP_UNREACHABLE', 'ERP_TIMEOUT', 'ERP_AUTH_REJECTED', 'ERP_GATEWAY_AUTH_REJECTED', 'ERP_BAD_RESPONSE', 'ERP_REJECTED'] as const;
export type ErpFailureCode = (typeof ERP_FAILURE_CODES)[number];

export type ActionFailure = { kind: 'erp'; code: ErpFailureCode } | { kind: 'conflict'; transferNumber: string | null } | { kind: 'network' } | { kind: 'other' };

/** Phân loại lỗi của Đồng ý, Hủy, Hết hạn để hiện đúng câu (AC-SUP-14.8 → .14). 409 mang số TO ở `details` (field `transferNumber`). */
export function classifyActionFailure(err: { status: number; code: string; details: readonly { field?: string; message: string }[] }): ActionFailure {
  if (err.status === 424 && (ERP_FAILURE_CODES as readonly string[]).includes(err.code)) return { kind: 'erp', code: err.code as ErpFailureCode };
  if (err.status === 409) return { kind: 'conflict', transferNumber: err.details.find((d) => d.field === 'transferNumber')?.message ?? null };
  if (err.status === 0) return { kind: 'network' };
  return { kind: 'other' };
}

/** 'YYYY-MM-DD HH:mm:ss' theo APP_TIMEZONE do server trả → 'dd/MM/yyyy HH:mm'; sai dạng thì null (AC-SUP-14.25). */
export function localStamp(value: string | null): string | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(value) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : null;
}

/** Nhà máy cho và nhận theo chiều đã chọn (BR-71); null khi chưa chọn nhà máy còn lại hợp lệ. Chỉ đọc số server trả (G3). */
export function manualRoute(options: ManualTransferOptions, direction: ManualDirection, partnerId: string): { donor: ManualTransferFactory; receiver: ManualTransferFactory } | null {
  const partner = options.partners.find((f) => String(f.factoryId) === partnerId);
  if (!partner) return null;
  return direction === 'OUT' ? { donor: options.viewed, receiver: partner } : { donor: partner, receiver: options.viewed };
}

/** Khóa của khối xem trước: đổi chiều, nhà máy, nguyên liệu hoặc số kg là khối khác, kết quả cũ về muộn không còn chỗ hiện (BR-83). */
export const manualPreviewKey = (p: ManualPreviewParams): string => [p.factoryId, p.partnerFactoryId, p.direction, p.materialId, p.requestedQtyKg].join('|');

export type ManualBlock = { kind: 'NO_PARTNER' } | { kind: 'ZERO_CAP'; factoryCode: string | null };

/** Danh mục, tab "Cặp theo dõi" (bật theo dõi cặp, US-SUP-02). */
export const TRACKED_PAIRS_PATH = '/catalog?tab=pairs';

/**
 * Câu chỉ đường bật theo dõi cặp (BR-71 giữ nguyên, Q-133 phương án A, AC-SUP-15.28, .29): chỉ nhà máy đang theo dõi nguyên liệu mới nhận được.
 * Hiện ở chiều Chuyển đi, và ở cả hai chiều khi không có nhà máy còn lại. Link tới Danh mục cặp chỉ khi có `factory-material.edit` và `catalog.view`.
 */
export function manualTrackingHint(user: Actor | null, direction: ManualDirection, block: ManualBlock | null): { linkTo: string | null } | null {
  if (direction !== 'OUT' && block?.kind !== 'NO_PARTNER') return null;
  return { linkTo: has(user, 'factory-material.edit') && has(user, 'catalog.view') ? TRACKED_PAIRS_PATH : null };
}

/** Lý do khóa hộp Chuyển hàng (AC-SUP-15.4, .11): không có nhà máy còn lại, hoặc bên cho có trần 0 do server trả. */
export function manualBlock(options: ManualTransferOptions, direction: ManualDirection): ManualBlock | null {
  if (options.partners.length === 0) return { kind: 'NO_PARTNER' };
  if (direction === 'OUT') return options.viewed.capKg === 0 ? { kind: 'ZERO_CAP', factoryCode: options.viewed.factoryCode } : null;
  return options.partners.every((f) => f.capKg === 0) ? { kind: 'ZERO_CAP', factoryCode: null } : null;
}

/** Số liệu của bước cảnh báo, đọc nguyên từ `details` của lỗi 400 (BR-73, AC-SUP-15.8). */
export interface ManualWarning {
  requestedKg: number;
  remainingKg: number;
  reserveKg: number;
  capKg: number;
}

export type ManualFailure =
  | { kind: 'warning'; warning: ManualWarning }
  | { kind: 'overCap'; maxKg: number }
  | { kind: 'conflict' }
  | { kind: 'network' }
  | { kind: 'session' }
  | { kind: 'other'; message: string | null };

/** Phân loại lỗi của POST /transfer-requests/manual (AC-SUP-15.6, .8, .12); giao diện không tự suy ra điều kiện xác nhận (G3). */
export function classifyManualFailure(err: unknown): ManualFailure {
  if (!(err instanceof ApiError)) return { kind: 'other', message: null };
  if (err.status === 401) return { kind: 'session' };
  if (err.status === 0) return { kind: 'network' };
  if (err.status === 409) return { kind: 'conflict' };
  const value = (field: string) => {
    const text = err.details.find((d) => d.field === field)?.message;
    return text === undefined || text.trim() === '' ? Number.NaN : Number(text);
  };
  if (err.status === 400 && err.details.some((d) => d.field === 'confirmBelowWarning')) {
    const warning = { requestedKg: value('requestedQtyKg'), remainingKg: value('remainingKg'), reserveKg: value('warningReserveKg'), capKg: value('capKg') };
    if (Object.values(warning).every(Number.isFinite)) return { kind: 'warning', warning };
  }
  if (err.status === 400 && Number.isFinite(value('maxKg'))) return { kind: 'overCap', maxKg: value('maxKg') };
  const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
  return { kind: 'other', message: localizeApiMessage(details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message) };
}

/** Chiều của đề nghị so với nhà máy của cặp đang xem: đi (nhà máy này là bên cho) hay đến. */
export const requestDirection = (r: Pick<TransferRequest, 'fromFactoryId'>, factoryId: number): 'out' | 'in' => (r.fromFactoryId === factoryId ? 'out' : 'in');

/** Tham số lọc gửi API từ trạng thái bộ lọc của danh sách (bỏ giá trị rỗng do toQueryString). */
export function requestListFilters(f: { status: string; fromFactoryId: string; toFactoryId: string; pair: { factoryId: string; materialId: string } }): Record<string, string> {
  return { status: f.status, fromFactoryId: f.fromFactoryId, toFactoryId: f.toFactoryId, factoryId: f.pair.factoryId, materialId: f.pair.materialId };
}
