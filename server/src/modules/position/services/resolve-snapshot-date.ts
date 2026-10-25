// Chọn ngày chốt cho vị thế: bỏ trống → ngày mới nhất đã nạp On Hand; ngày chưa nạp → 404 (AC-POS-01.1, đặc tả 5.4).
import { NotFoundError } from '../../../common/errors.js';

export const NO_SNAPSHOT_YET = 'Chưa nạp bộ ngày chốt nào';
export const snapshotNotLoaded = (date: string) => `Chưa nạp ngày chốt ${date}`;

export function resolveSnapshotDate(available: readonly string[], requested: string | undefined): string {
  if (requested === undefined) {
    if (available.length === 0) throw new NotFoundError(NO_SNAPSHOT_YET);
    return available[0];
  }
  if (!available.includes(requested)) throw new NotFoundError(snapshotNotLoaded(requested));
  return requested;
}
