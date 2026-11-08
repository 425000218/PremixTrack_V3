// Quy tắc cho việc chọn file chốt dự báo (BR-55, BR-57; Q-070, Q-074): tháng được chọn, ngày hiệu lực mặc định và giới hạn,
// ngày tham chiếu để hiện cột "Đang dùng". Hàm thuần: ngày là tham số 'YYYY-MM-DD', không đọc giờ hệ thống (G9).
// Dùng lại hàm tháng/ngày hiệu lực của nhu cầu sửa tay (cùng quy tắc BR-05b) và hàm chọn dự báo của vị thế (G3, một nơi tính).
import type { ErrorDetail } from '../../../common/errors.js';
import { defaultEffectiveDate, editableMonths } from '../../demand-override/domain/overrideRules.js';
import { monthOf } from '../../position/domain/demandOverride.js';
import { pickForecastVersion, type ForecastSelectionRaw, type ForecastSource, type ForecastVersionRef } from '../../position/domain/forecastSelection.js';

export const SELECTION_REASON_MAX_LENGTH = 200;
const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** Ngày cuối của tháng `periodMonth` (ngày 1). */
function lastDayOf(periodMonth: string): string {
  const y = Number(periodMonth.slice(0, 4));
  const m = Number(periodMonth.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * Ngày dùng để tính "Đang dùng" của tháng M: ngày chốt mới nhất C nếu C nằm trong M; tháng đã qua → ngày cuối tháng;
 * tháng sau → ngày 1 của tháng (vị thế sẽ nhìn thấy gì ngày đầu tiên của tháng đó).
 */
export function usageReferenceDate(periodMonth: string, latestSnapshotDate: string): string {
  if (latestSnapshotDate < periodMonth) return periodMonth;
  const last = lastDayOf(periodMonth);
  return latestSnapshotDate > last ? last : latestSnapshotDate;
}

/** Nhãn "Đang dùng" của một version (tháng, nhà máy): SELECTED / DEFAULT nếu đúng là version đang dùng, ngược lại null. */
export function usageOfVersion(
  row: { periodMonth: string; factoryId: number; versionDate: string },
  latestSnapshotDate: string | null,
  versions: (ForecastVersionRef & { periodMonth: string })[],
  selections: (ForecastSelectionRaw & { periodMonth: string })[],
): ForecastSource | null {
  if (latestSnapshotDate === null) return null;
  const reference = usageReferenceDate(row.periodMonth, latestSnapshotDate);
  const pick = pickForecastVersion(
    row.factoryId,
    reference,
    versions.filter((v) => v.periodMonth === row.periodMonth),
    selections.filter((s) => s.periodMonth === row.periodMonth),
  );
  return pick !== null && pick.versionDate === row.versionDate ? pick.source : null;
}

/** Nút "Chọn làm file chốt" bật được: tháng chọn được (Q-070) và ngày bản không sau ngày chốt mới nhất (Q-074). */
export function isSelectable(periodMonth: string, versionDate: string, latestSnapshotDate: string | null): boolean {
  if (latestSnapshotDate === null) return false;
  return editableMonths(latestSnapshotDate).includes(periodMonth) && versionDate <= latestSnapshotDate;
}

export interface NewSelectionInput {
  periodMonth: string;
  /** null = về mặc định. */
  versionDate: string | null;
  /** null = mặc định theo BR-57. */
  effectiveDate: string | null;
}

export type SelectionCheck =
  | { ok: { effectiveDate: string } }
  | { errors: ErrorDetail[] }
  /** Trạng thái không cho thêm dòng (về mặc định khi đang mặc định; file sau ngày chốt mới nhất) → 409. */
  | { conflict: string };

/**
 * Dòng chọn mới có thêm được không. `latestSnapshotDate` = ngày chốt mới nhất đã nạp (null: chưa nạp ngày nào),
 * `latest` = dòng chọn mới nhất hiện có của cùng (tháng, nhà máy).
 */
export function checkNewSelection(
  input: NewSelectionInput,
  latestSnapshotDate: string | null,
  latest: { versionDate: string | null; effectiveDate: string } | null,
): SelectionCheck {
  if (latestSnapshotDate === null) return { errors: [{ field: 'periodMonth', message: 'Chưa nạp ngày chốt nào nên chưa chọn được file chốt' }] };
  const months = editableMonths(latestSnapshotDate);
  if (!months.includes(input.periodMonth)) {
    return { errors: [{ field: 'periodMonth', message: `Chỉ chọn được tháng ${months.map((m) => m.slice(5, 7) + '/' + m.slice(0, 4)).join(' và ')}` }] };
  }
  const effectiveDate = input.effectiveDate ?? defaultEffectiveDate(latestSnapshotDate, input.periodMonth);
  if (monthOf(effectiveDate) !== input.periodMonth) {
    return { errors: [{ field: 'effectiveDate', message: 'Ngày hiệu lực phải nằm trong tháng dự báo' }] };
  }
  const latestAllowed = defaultEffectiveDate(latestSnapshotDate, input.periodMonth);
  if (effectiveDate > latestAllowed) {
    return { errors: [{ field: 'effectiveDate', message: `Không được sau ${dmy(latestAllowed)} (ngày chốt mới nhất, hoặc ngày 1 của tháng sau)` }] };
  }
  if (latest && effectiveDate < latest.effectiveDate) {
    return { errors: [{ field: 'effectiveDate', message: `Không được sớm hơn ngày hiệu lực của lần chọn gần nhất (${dmy(latest.effectiveDate)})` }] };
  }
  if (input.versionDate === null) {
    if (latest === null || latest.versionDate === null) return { conflict: 'Nhà máy đang dùng mặc định trong tháng này, không có gì để đưa về mặc định' };
    return { ok: { effectiveDate } };
  }
  if (input.versionDate > latestSnapshotDate) {
    return { conflict: `File ngày ${dmy(input.versionDate)} sau ngày chốt mới nhất (${dmy(latestSnapshotDate)}), chưa dùng được (Q-074)` };
  }
  return { ok: { effectiveDate } };
}
