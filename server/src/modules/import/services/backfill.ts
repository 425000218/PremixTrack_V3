// BR-38 nạp bù: ngày chốt của bộ 5 file nhỏ hơn ngày chốt lớn nhất đã có của 5 loại → báo, và ghi phải có confirmBackfill.
// So sánh ngày bằng domain `isBackfill` (SP usp_Import_GetLatest chỉ trả ngày thô). Không áp cho Master, Forecast.
import { dmy, isBackfill, maxDate } from '../domain/importChanges.js';
import type { DailySetType } from '../domain/dailySet.js';
import { DAILY_SET_TYPES } from '../domain/dailySet.js';
import type { ImportLookupRepository } from '../ports.js';

export interface BackfillInfo {
  /** Ngày chốt mới nhất đã có dữ liệu (lớn nhất của 5 loại). */
  latestSnapshotDate: string;
  /** Ngày chốt của bộ đang nạp (cũ hơn). */
  snapshotDate: string;
}

export async function detectBackfill(lookup: ImportLookupRepository, snapshotDate: string | null): Promise<BackfillInfo | null> {
  if (snapshotDate === null) return null;
  const latest = await lookup.latestSnapshotDates();
  const latestDate = maxDate(DAILY_SET_TYPES.map((t: DailySetType) => latest[t] ?? null));
  return isBackfill(snapshotDate, latestDate) ? { latestSnapshotDate: latestDate!, snapshotDate } : null;
}

export const backfillMessage = (b: BackfillInfo) =>
  `Nạp bù: ngày chốt ${dmy(b.snapshotDate)} cũ hơn ngày chốt mới nhất đã có ${dmy(b.latestSnapshotDate)}; gửi confirmBackfill = true để xác nhận`;

/** Ghi chú của lần nạp bù (sys_Import_Batch.Notes). */
export const backfillNote = (b: BackfillInfo) => `Nạp bù (mới nhất ${dmy(b.latestSnapshotDate)})`;
