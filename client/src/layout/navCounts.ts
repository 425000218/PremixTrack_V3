// Số đếm cạnh mục thanh bên (B7, AC-LAY-09.x). File THUẦN: không import React, để test (server/tests/unit/uiNavCounts.test.ts) nạp thẳng.
// Số do server đếm theo quyền và phạm vi nhà máy của người gọi (GET /nav-counts); giao diện chỉ hiển thị, không đếm lại (G3).
import type { MenuItem } from './menu';

export interface NavCounts {
  positionCritical: number | null;
  transfersSent: number | null;
  purchaseRequestsSent: number | null;
}

export type NavCountKey = keyof NavCounts;

/** Mục menu nào hiện số nào (khóa trong NavCounts). */
export const NAV_COUNT_KEY: Readonly<Record<string, NavCountKey>> = {
  '/position': 'positionCritical',
  '/transfers': 'transfersSent',
  '/purchase-requests': 'purchaseRequestsSent',
};

/** Số vượt ngưỡng này hiện "99+" để chip không phình rộng. */
export const NAV_COUNT_CAP = 99;

export interface NavBadge {
  key: NavCountKey;
  count: number;
  /** Chữ trong chip: số, hoặc "99+". */
  text: string;
}

/** Chip của một mục: null khi mục không có số, người gọi không có quyền (null) hoặc số bằng 0 (AC-LAY-09.5). */
export function navBadgeOf(item: Pick<MenuItem, 'to'>, counts: NavCounts | null): NavBadge | null {
  const key = NAV_COUNT_KEY[item.to];
  if (!key || counts === null) return null;
  const count = counts[key];
  if (count === null || count === undefined || !Number.isFinite(count) || count <= 0) return null;
  return { key, count, text: count > NAV_COUNT_CAP ? `${NAV_COUNT_CAP}+` : String(count) };
}
