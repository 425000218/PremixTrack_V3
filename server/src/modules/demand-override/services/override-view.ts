// Hình dạng trả ra API của nhu cầu sửa tay: bản ghi thô của SP + cờ "dòng mới nhất của tháng" (BR-05b, domain latestOverride).
// Không công thức khác: dòng nào đang áp dụng tại một ngày chốt cụ thể là việc của position/domain/demandOverride.ts.
import { latestOverride } from '../../position/domain/demandOverride.js';
import type { DemandOverrideRow } from '../ports.js';

export interface DemandOverrideView extends DemandOverrideRow {
  /** Dòng mới nhất của (cặp, tháng) — trạng thái hiện tại của tháng đó; dòng cũ hơn là lịch sử. */
  isLatestOfMonth: boolean;
}

/** Đánh dấu dòng mới nhất của từng (cặp, tháng) trong `rows`. */
export function markLatest(rows: DemandOverrideRow[]): DemandOverrideView[] {
  const byGroup = new Map<string, DemandOverrideRow[]>();
  for (const r of rows) {
    const key = `${r.factoryId}|${r.materialId}|${r.periodMonth}`;
    byGroup.set(key, [...(byGroup.get(key) ?? []), r]);
  }
  const latestIds = new Set([...byGroup.values()].map((group) => latestOverride(group)!.overrideId));
  return rows.map((r) => ({ ...r, isLatestOfMonth: latestIds.has(r.overrideId) }));
}
