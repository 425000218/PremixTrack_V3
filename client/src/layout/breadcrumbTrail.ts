// Đường dẫn "Nhóm › Trang" cho thanh trên (AC-LAY-02.1, .2). File THUẦN (không React, không window) để test nạp thẳng.
// Nhóm và tên trang lấy từ MENU (nguồn duy nhất), không khai báo lặp. Nhóm không có route nên chỉ là chữ; trang là mục cuối.
import { isActivePath, MENU, type MenuGroupKey, type MenuItem } from './menu';

export type Crumb =
  | { kind: 'group'; group: MenuGroupKey }
  | { kind: 'page'; label: MenuItem['label']; to: string; current: boolean };

/**
 * Đường dẫn của `pathname`: [nhóm, trang]. Trang ngoài giao diện (`external`, vd. Swagger) không thuộc vị trí trong ứng dụng nên bị bỏ qua.
 * Đường dẫn con (vd. /position/…) khớp mục cha; mục cha là trang cuối (`current`). Không khớp mục nào (404) → mảng rỗng.
 * Chọn mục khớp DÀI nhất để sau này thêm route con riêng trong MENU không bị mục cha che.
 */
export function buildBreadcrumb(pathname: string, items: readonly MenuItem[] = MENU): Crumb[] {
  let best: MenuItem | null = null;
  for (const m of items) {
    if (m.external || !isActivePath(m.to, pathname)) continue;
    if (!best || m.to.length > best.to.length) best = m;
  }
  if (!best) return [];
  return [
    { kind: 'group', group: best.group },
    { kind: 'page', label: best.label, to: best.to, current: true },
  ];
}
