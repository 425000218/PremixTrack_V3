// Tab của Bảng điều khiển (AC-VIE-01.6): "Tổng quan" (mặc định) và "Ma trận", giữ trên URL (`?tab=matrix`) như trang Danh mục.
// Hàm thuần; giá trị lạ trong URL coi như tab mặc định.
export const DASHBOARD_TABS = ['overview', 'matrix'] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

export function parseDashboardTab(params: URLSearchParams): DashboardTab {
  return params.get('tab') === 'matrix' ? 'matrix' : 'overview';
}

/** Tham số URL sau khi chọn tab: tab mặc định thì gỡ `tab` cho URL gọn; các tham số khác giữ nguyên. */
export function withDashboardTab(params: URLSearchParams, tab: DashboardTab): URLSearchParams {
  const next = new URLSearchParams(params);
  if (tab === 'overview') next.delete('tab');
  else next.set('tab', tab);
  return next;
}
