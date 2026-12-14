// Logic thuần của chi tiết cặp (US-LOC-03, US-LOC-02, US-POS-01): chọn tháng mặc định, nút nào hiện, cột nào hiện theo khung.
// Không gọi API, không tính số nghiệp vụ (G3): chỉ chọn từ dữ liệu server đã trả. Server vẫn là nơi kiểm quyền và phạm vi (G5);
// ở đây chỉ quyết định hiện hay ẩn nút.
import type { EditableMonth } from './demandOverrideApi';

/** 'YYYY-MM-DD' → 'YYYY-MM-01': tháng của ngày chốt (khóa tháng của server). */
export const monthOfSnapshot = (snapshotDate: string): string => `${snapshotDate.slice(0, 7)}-01`;

/**
 * Tháng mặc định của hộp Sửa (AC-LOC-03.6): tháng của ngày chốt đang xem; tháng đó không còn sửa được thì tháng đầu tiên server trả.
 * Không có tháng nào sửa được thì null (chưa nạp ngày chốt).
 */
export function defaultEditableMonth(months: readonly EditableMonth[], snapshotDate: string | null | undefined): EditableMonth | null {
  if (months.length === 0) return null;
  const wanted = snapshotDate ? monthOfSnapshot(snapshotDate) : null;
  return months.find((m) => m.periodMonth === wanted) ?? months[0];
}

/** Nút "Bỏ sửa tay" chỉ khi tháng đang có sửa tay; "Dùng Forecast mới" chỉ khi cặp mang cờ FORECAST_NEWER_THAN_OVERRIDE (AC-LOC-03.6). */
export function demandActions(month: EditableMonth | null, forecastNewer: boolean): { edit: boolean; clear: boolean; useForecast: boolean } {
  return {
    edit: month !== null,
    clear: month?.hasActiveOverride === true,
    useForecast: month?.hasActiveOverride === true && forecastNewer,
  };
}

interface Actor {
  permissions: readonly string[];
  factoryScope: string;
  factoryIds: readonly number[];
}

const inScope = (user: Actor, factoryId: number) => user.factoryScope === 'ALL' || user.factoryIds.includes(factoryId);

/** Nút "Khóa hàng": cần `block.create` và cặp thuộc nhà máy được gán (AC-LOC-02.6, AC-LOC-02.8). */
export const canShowCreateBlock = (user: Actor | null, factoryId: number): boolean =>
  user !== null && user.permissions.includes('block.create') && inScope(user, factoryId);

/** Nút "Mở khóa": cần `block.release`, cặp trong phạm vi và lệnh chưa có ngày mở (AC-LOC-02.7, AC-LOC-02.8). */
export const canShowReleaseBlock = (user: Actor | null, factoryId: number, endDate: string | null): boolean =>
  user !== null && endDate === null && user.permissions.includes('block.release') && inScope(user, factoryId);

/** Bảng "PO chưa giao": cột "Trạng thái dòng" chỉ hiện ở trang đầy đủ, khung trượt ẩn để không cuộn ngang (AC-POS-01.21). */
export const showPoLineStatus = (layout: 'page' | 'drawer'): boolean => layout === 'page';

/** Nút "+ Lịch giao" và "Thêm lịch giao (PO bổ sung sau)": cần `delivery-plan.edit` và cặp thuộc nhà máy được gán (AC-SUP-06.10, AC-SUP-06.14). */
export const canShowPlanButtons = (user: Actor | null, factoryId: number): boolean =>
  user !== null && user.permissions.includes('delivery-plan.edit') && inScope(user, factoryId);

/**
 * Nút "Tạo đề nghị mua" ở chi tiết cặp (AC-POS-01.92): cần `purchase-request.create` (tạo) và `purchase-request.view` (đọc gợi ý mua để điền sẵn),
 * cặp thuộc nhà máy được gán. Không có nút "Tạo PO": PO do bộ phận mua hàng tạo trên D365 (đặc tả mục 3).
 */
export const canShowCreatePurchase = (user: Actor | null, factoryId: number): boolean =>
  user !== null && user.permissions.includes('purchase-request.create') && user.permissions.includes('purchase-request.view') && inScope(user, factoryId);

/** Phần của một ngày dự phóng mà việc chọn "ngày có sự kiện" cần đọc (giá trị và trạng thái do server trả, không tính lại, G3). */
export interface ProjectionDayLike {
  plannedKg: number;
  inTransitKg: number;
  plannedOutKg: number;
  plannedInKg: number;
  suggestedKg: number;
  state1: string;
  state2: string;
}

/**
 * Chỉ số các ngày có sự kiện của bảng dự phóng (AC-POS-01.25, .106), theo thứ tự ngày: ngày đầu, ngày cuối, ngày có kế hoạch giao, TO (kể cả TO chờ xuất, chờ về) hoặc
 * đề xuất khác 0, và ngày mà trạng thái tồn (theo lịch hoặc theo đề xuất) khác ngày liền trước. Chỉ so giá trị và trạng thái server đã trả.
 */
export function projectionEventIndexes(days: readonly ProjectionDayLike[]): number[] {
  const out: number[] = [];
  days.forEach((d, i) => {
    const prev = i > 0 ? days[i - 1] : null;
    const isEvent =
      i === 0 ||
      i === days.length - 1 ||
      d.plannedKg !== 0 ||
      d.inTransitKg !== 0 ||
      d.plannedOutKg !== 0 ||
      d.plannedInKg !== 0 ||
      d.suggestedKg !== 0 ||
      (prev !== null && (d.state1 !== prev.state1 || d.state2 !== prev.state2));
    if (isEvent) out.push(i);
  });
  return out;
}

/** Các mục của thanh nhảy ở khung trượt (AC-POS-01.28); khóa `data-jump` của vùng đích trong PositionDetailBody. */
export const JUMP_KEYS = ['stock', 'demand', 'projection', 'orders', 'blocks'] as const;
export type JumpKey = (typeof JUMP_KEYS)[number] | 'transfer';

/** Các khối chính của danh sách gập/mở ở chi tiết cặp (AC-POS-01.80): cùng khóa với thanh nhảy mục. */
export type MainBlockKey = (typeof JUMP_KEYS)[number];

/**
 * Khối mở sẵn (AC-POS-01.80, chủ dự án duyệt 30/11/2026, UI-5): tồn kho, dự phóng, PO chưa giao. "Nhu cầu tháng" chỉ mở sẵn khi có dự báo mới hơn
 * số sửa tay (cần người dùng xem lại, BR-05a); "Lệnh khóa" đóng, số kg đang khóa đọc ở tiêu đề.
 */
export const blockOpenByDefault = (key: MainBlockKey, forecastNewer: boolean): boolean =>
  key === 'stock' || key === 'projection' || key === 'orders' || (key === 'demand' && forecastNewer);

/** Thanh nhảy mục: thêm "transfer" (trước "blocks") chỉ khi hai mục điều chuyển có dữ liệu để nhảy tới (AC-SUP-13.9); không dữ liệu thì thanh y như cũ. */
export const jumpKeysFor = (hasTransferSection: boolean): readonly JumpKey[] =>
  hasTransferSection ? [...JUMP_KEYS.filter((k) => k !== 'blocks'), 'transfer', 'blocks'] : JUMP_KEYS;

/** Thanh nhảy mục và đệm gọn chỉ ở khung trượt; trang đầy đủ giữ như cũ (AC-POS-01.28, .29). */
export const showJumpBar = (layout: 'page' | 'drawer'): boolean => layout === 'drawer';

/** Bốn khối của nhóm "Chuyển" (AC-POS-01.27, AC-SUP-13.9), đóng mặc định, theo thứ tự hiện. */
export const FOLD_KEYS = ['transit', 'receipts', 'sources', 'requests'] as const;
export type FoldKey = (typeof FOLD_KEYS)[number];

/**
 * Bấm "Chuyển" trên thanh nhảy mục (AC-POS-01.28): nếu chưa mục nào đang mở thì mở mục đầu tiên có dữ liệu để người dùng thấy nội dung ngay;
 * đã có mục mở thì không đổi gì (không đóng mục người dùng đang xem). Không có mục nào có dữ liệu thì trả null.
 */
export function foldToOpenOnJump(available: Readonly<Record<FoldKey, boolean>>, open: Readonly<Record<FoldKey, boolean>>): FoldKey | null {
  if (FOLD_KEYS.some((k) => available[k] && open[k])) return null;
  return FOLD_KEYS.find((k) => available[k]) ?? null;
}

/** Liên kết "Xem tất cả TO của nguyên liệu này" (AC-POS-01.36): chỉ cần `transfer.view`; phạm vi nhà máy của danh sách do server lọc (G5). */
export const canShowTransferLink = (user: Pick<Actor, 'permissions'> | null): boolean => user !== null && user.permissions.includes('transfer.view');
