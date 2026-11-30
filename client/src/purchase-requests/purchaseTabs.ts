// Tab của màn Đề nghị mua theo thứ tự quy trình (AC-SUP-07.31, .32): ① Danh sách cần mua (đầu vào từ Kế hoạch giao) → ② Gợi ý
// (tính lượng, tạo đề nghị) → ③ Danh sách đề nghị (theo dõi trạng thái). Giá trị ?tab= giữ nguyên; tab mặc định vẫn là Gợi ý.
// Số bước gắn với tab, không đánh lại khi người dùng thiếu quyền xem một tab: ② luôn là Gợi ý. Hàm thuần.
export const PURCHASE_TABS = ['needs', 'suggestions', 'list'] as const;
export type PurchaseTab = (typeof PURCHASE_TABS)[number];

export const DEFAULT_PURCHASE_TAB: PurchaseTab = 'suggestions';

export const purchaseTabStep = (tab: PurchaseTab) => PURCHASE_TABS.indexOf(tab) + 1;

/** Tab "Danh sách cần mua" chỉ có khi được xem (purchase-need.view). */
export const visiblePurchaseTabs = (canNeedView: boolean): PurchaseTab[] => PURCHASE_TABS.filter((k) => k !== 'needs' || canNeedView);

/** Tab mở theo ?tab=: không có, sai, hoặc tab không được xem → Gợi ý. */
export function activePurchaseTab(param: string | null, visible: readonly PurchaseTab[]): PurchaseTab {
  return visible.find((k) => k === param) ?? DEFAULT_PURCHASE_TAB;
}

/** Tham số URL khi chọn tab: tab mặc định không ghi ?tab=. */
export const purchaseTabParams = (tab: PurchaseTab): Record<string, string> => (tab === DEFAULT_PURCHASE_TAB ? {} : { tab });
